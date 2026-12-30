"""Local editor server and render API.

    texgen serve manifests/example.json5

The browser gets a schema-driven editor; the API exposes the same renderer the
CLI uses, in both forms that matter: PNG for display and raw palette indices
for engine data. Edits are applied with `json5edit`, so comments and layout in
a hand-written manifest survive.

Endpoints
    GET  /api/manifest                 {path, text, value, hash}
    GET  /api/schema                   manifest JSON Schema
    GET  /api/textures                 name, size, frames, alpha index
    POST /api/save                     validate and write the manifest file
    GET  /api/render/{name}/{frame}.png
    GET  /api/render/{name}/{frame}.idx     raw indices + X- headers
    GET  /api/render/{name}/{frame}.json    {png: b64, indices: b64, meta}
    GET  /llms.txt                     plain-text docs for AI/LLM agents
    GET  /                            the built web UI, if present
"""

from __future__ import annotations

import base64
import hashlib
import os
import tempfile
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import json5edit
from .manifest import ManifestError, load, loads
from .model import Manifest
from .palette import PaletteError, load_palette
from .preview import frames_to_png
from .render import Rendered, render, render_texture

ROOT = Path(__file__).resolve().parent.parent.parent
WEB_DIST = ROOT / "web" / "dist"
BOOK_DIR = ROOT / "docs" / "book"


class Project:
    """One manifest file, its rendered frames, and comment-safe saving."""

    def __init__(self, path: Path):
        self.path = path.resolve()
        self.text = ""
        self.palette_path = self.path.parent / "missing.256"
        self.golden_path = self.path.with_suffix(".golden.json")
        self.manifest: Manifest | None = None
        self.table = None
        self.rendered: dict[str, Rendered] = {}
        self.previews: dict[str, Rendered] = {}
        self.rendered_dirty = False
        self.mtime = 0.0
        self.hash = ""
        self.reload()

    def _hash(self, text: str) -> str:
        return hashlib.sha256(text.encode()).hexdigest()[:16]

    def file_mtime(self) -> float:
        return self.path.stat().st_mtime_ns

    def _palette_path(self) -> None:
        spec = self.manifest.palette
        self.palette_path = self.path.parent / "missing.256"
        if spec.file:
            candidate = Path(spec.file)
            if not candidate.is_absolute():
                candidate = self.path.parent / candidate
            self.palette_path = candidate

    def reload(self, render_now: bool = True) -> None:
        self.text = self.path.read_text()
        self.mtime = self.file_mtime()
        try:
            self.manifest = load(self.path)
            self.table = load_palette(self.manifest.palette, self.path.parent)
            self._palette_path()
        except (ManifestError, PaletteError) as error:
            raise RuntimeError(str(error)) from error
        self.previews = {}
        self.hash = self._hash(self.text)
        if render_now:
            self.rendered = render(self.manifest, self.table)
            self.rendered_dirty = False
        else:
            self.rendered = {}
            self.rendered_dirty = True

    def save_text(self, text: str) -> None:
        """Validate and atomically write new manifest text, keeping formatting."""
        try:
            manifest = loads(text, str(self.path))
            table = load_palette(manifest.palette, self.path.parent)
        except (ManifestError, PaletteError) as error:
            raise ValueError(str(error)) from error
        handle, temp_name = tempfile.mkstemp(
            dir=self.path.parent, prefix=f".{self.path.name}.", suffix=".tmp")
        try:
            with os.fdopen(handle, "w") as stream:
                stream.write(text)
            os.replace(temp_name, self.path)
        except Exception:
            try:
                os.unlink(temp_name)
            except OSError:
                pass
            raise
        self.text = text
        self.mtime = self.file_mtime()
        self.manifest = manifest
        self.table = table
        self._palette_path()
        self.rendered = {}
        self.previews = {}
        self.rendered_dirty = True
        self.hash = self._hash(text)

    ATOMIC_LIMIT = 100

    def frame(self, name: str, frame: int) -> tuple[Rendered, bytes]:
        if self.rendered_dirty:
            self.rendered = render(self.manifest, self.table)
            self.rendered_dirty = False
        texture = self.rendered.get(name)
        if texture is None and self.manifest is not None:
            spec = self.manifest.textures.get(name)
            if spec is not None and spec.virtual:
                if name not in self.previews:
                    self.previews[name] = render_texture(
                        spec, self.table, self.manifest)
                texture = self.previews[name]
        if texture is None:
            raise HTTPException(404, f"no texture {name!r}")
        if not 0 <= frame < len(texture.frames):
            raise HTTPException(404, f"{name} has {len(texture.frames)} frames")
        return texture, texture.frames[frame]


def _normalised_texture(name: str, texture, canvas) -> object:
    """Normalise defaults the way the browser's parseManifest does."""
    if not isinstance(texture, dict):
        return texture
    out = dict(texture)
    out["name"] = name
    frames = out.get("frames")
    out["frames"] = max(1, frames if isinstance(frames, (int, float)) else 1)
    cw = canvas.get("width", 64) if isinstance(canvas, dict) else 64
    ch = canvas.get("height", 64) if isinstance(canvas, dict) else 64
    if out.get("width") is None:
        out["width"] = cw
    if out.get("height") is None:
        out["height"] = ch
    return out


def create_app(path: str | Path) -> FastAPI:
    project = Project(Path(path))
    app = FastAPI(title="classic-param-texgen", version="0.1.0")
    app.state.project = project

    def refresh():
        try:
            project.reload()
        except RuntimeError as error:
            raise HTTPException(422, str(error)) from error

    @app.get("/api/manifest")
    def manifest():
        # the file can change under us (git checkout, another editor): adopt
        # it instead of undoing into a state that no longer exists on disk
        if project.path.exists() and project.file_mtime() != project.mtime:
            project.reload()
        return {
            "path": str(project.path),
            "text": project.text,
            "hash": project.hash,
            "value": project.manifest.model_dump(exclude_none=True,
                                                 by_alias=True),
        }

    @app.post("/api/save")
    async def save_manifest(request: Request):
        try:
            body = await request.json()
        except Exception:
            raise HTTPException(400, "expected a JSON body")
        text = body.get("text") if isinstance(body, dict) else None
        if not isinstance(text, str):
            raise HTTPException(400, "text is required")
        texture = body.get("texture")
        if texture is not None and not isinstance(texture, str):
            raise HTTPException(400, "texture must be a string")
        base_hash = body.get("base_hash")
        base_texture = body.get("base_texture")
        if isinstance(base_hash, str):
            if project.path.exists() and project.file_mtime() != project.mtime:
                try:
                    project.reload(render_now=False)
                except RuntimeError as error:
                    raise HTTPException(422, str(error)) from error
            if base_hash != project.hash:
                if texture and isinstance(base_texture, dict):
                    # A texture save merges only that texture's span into disk.
                    # An unrelated disk change must not block it: reject stale
                    # saves only when this texture itself changed on disk.
                    try:
                        disk = json5edit.parse(project.text).value
                    except json5edit.JSON5Error as error:
                        raise HTTPException(422, str(error)) from error
                    disk_textures = (disk.get("textures", {})
                                     if isinstance(disk, dict) else {})
                    current = (disk_textures.get(texture)
                               if isinstance(disk_textures, dict) else None)
                    canvas = (disk.get("canvas", {})
                              if isinstance(disk, dict) else {})
                    if (current is None
                            or _normalised_texture(texture, current, canvas)
                            != _normalised_texture(texture, base_texture, canvas)):
                        raise HTTPException(
                            409,
                            f"texture {texture!r} changed on disk since it was loaded")
                else:
                    raise HTTPException(
                        409, "manifest changed on disk since it was loaded")
        target_text = text
        if texture:
            # Merge just this texture's span from the browser text into the
            # current file text, keeping every other line on disk untouched.
            try:
                local = json5edit.parse(text)
                disk = json5edit.parse(project.text)
            except json5edit.JSON5Error as error:
                raise HTTPException(422, str(error)) from error
            local_span = local.spans.get(("textures", texture))
            if local_span is None:
                raise HTTPException(
                    422, f"no texture {texture!r} in submitted manifest")
            disk_span = disk.spans.get(("textures", texture))
            if disk_span is not None:
                target_text = (project.text[:disk_span[0]]
                               + text[local_span[0]:local_span[1]]
                               + project.text[disk_span[1]:])
            else:
                value = local.value["textures"][texture]
                target_text = json5edit.insert_key(
                    project.text, ("textures",), texture, value)
        try:
            project.save_text(target_text)
        except ValueError as error:
            raise HTTPException(422, str(error)) from error
        except OSError as error:
            raise HTTPException(500, str(error)) from error
        result = {
            "ok": True,
            "path": str(project.path),
            "hash": project.hash,
            "text": project.text,
        }
        if texture:
            result["texture"] = texture
        return result

    @app.get("/api/palette.bin")
    def palette_bin():
        path = project.palette_path
        return Response(path.read_bytes(), media_type="application/octet-stream",
                        headers={"Cache-Control": "no-store"})

    @app.get("/api/golden")
    def golden():
        path = project.golden_path
        if not path.exists():
            raise HTTPException(404, f"no golden file at {path}")
        return Response(path.read_text(), media_type="application/json")

    @app.get("/api/palette")
    def palette():
        return {
            "bits": project.table.bits,
            "colours": [[round(c[0] * project.table.scale),
                         round(c[1] * project.table.scale),
                         round(c[2] * project.table.scale)]
                        for c in project.table.colours],
        }

    @app.get("/api/schema")
    def schema():
        return JSONResponse(Manifest.model_json_schema())

    @app.get("/api/textures")
    def textures():
        return {
            "hash": project.hash,
            "textures": [
                {
                    "name": name,
                    "width": texture.width,
                    "height": texture.height,
                    "frames": texture.frames,
                    "alpha_index": texture.alpha_index,
                    "virtual": bool(texture.virtual),
                }
                for name, texture in project.manifest.textures.items()
            ],
        }

    @app.get("/api/render/{name}/{frame}.png")
    def render_png(name: str, frame: int, metadata: bool = True):
        texture, _ = project.frame(name, frame)
        png = frames_to_png(texture, frame, project.table, metadata=metadata)
        return Response(png, media_type="image/png",
                        headers={"X-Manifest-Hash": project.hash})

    @app.get("/api/render/{name}/{frame}.idx")
    def render_idx(name: str, frame: int):
        texture, indices = project.frame(name, frame)
        return Response(
            indices, media_type="application/octet-stream",
            headers={
                "X-Manifest-Hash": project.hash,
                "X-Width": str(texture.width),
                "X-Height": str(texture.height),
                "X-Frames": str(len(texture.frames)),
                "X-Alpha-Index": "-1" if texture.alpha_index is None
                                 else str(texture.alpha_index),
                "Access-Control-Expose-Headers": "*",
            })

    @app.get("/api/render/{name}/{frame}.json")
    def render_both(name: str, frame: int, metadata: bool = True):
        texture, indices = project.frame(name, frame)
        png = frames_to_png(texture, frame, project.table, metadata=metadata)
        return {
            "name": name,
            "frame": frame,
            "frames": len(texture.frames),
            "width": texture.width,
            "height": texture.height,
            "alpha_index": texture.alpha_index,
            "png": base64.b64encode(png).decode(),
            "indices": base64.b64encode(indices).decode(),
            "manifest_hash": project.hash,
        }

    @app.get("/llms.txt", include_in_schema=False)
    def llms_txt():
        for path in (BOOK_DIR / "llms.txt",
                     ROOT / "docs" / "src" / "llms.txt"):
            if path.exists():
                return Response(path.read_text(), media_type="text/plain")
        raise HTTPException(404, "no llms.txt")

    @app.get("/llms-full.txt", include_in_schema=False)
    def llms_full_txt():
        source = ROOT / "docs" / "src"
        if not source.exists():
            raise HTTPException(404, "no docs source")
        order = [source / "ai.md", source / "index.md",
                 source / "SUMMARY.md"]
        seen = {path for path in order if path.exists()}
        rest = sorted(path for path in source.rglob("*.md")
                      if path not in seen)
        parts = ["# classic-param-texgen — full documentation\n"]
        for path in [*order, *rest]:
            if not path.exists():
                continue
            parts.append(f"\n\n<!-- {path.relative_to(source)} -->\n\n")
            parts.append(path.read_text())
        return Response("".join(parts), media_type="text/plain")

    if (ROOT / "docs" / "src").exists():
        app.mount("/markdown", StaticFiles(directory=ROOT / "docs" / "src"),
                  name="markdown")

    if (BOOK_DIR / "index.html").exists():
        app.mount("/book", StaticFiles(directory=BOOK_DIR, html=True), name="book")

    if (WEB_DIST / "index.html").exists():
        # mounted last: the API routes above win, everything else is the app
        app.mount("/", StaticFiles(directory=WEB_DIST, html=True), name="web")
    else:
        @app.get("/")
        def index():
            return HTMLResponse(
                "<h1>classic-param-texgen</h1>"
                "<p>API is up. Build <code>web/</code> for the editor, or use "
                "the endpoints directly:</p>"
                "<ul>"
                "<li><a href='/api/manifest'>/api/manifest</a></li>"
                "<li><a href='/api/textures'>/api/textures</a></li>"
                "<li><a href='/api/schema'>/api/schema</a></li>"
                "</ul>")

    return app


def serve(path: str | Path, host: str = "127.0.0.1", port: int = 8765) -> None:
    import uvicorn

    uvicorn.run(create_app(path), host=host, port=port, log_level="warning")
