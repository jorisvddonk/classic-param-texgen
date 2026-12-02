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
    POST /api/edit                     apply edits / inserts / deletes, save
    GET  /api/render/{name}/{frame}.png
    GET  /api/render/{name}/{frame}.idx     raw indices + X- headers
    GET  /api/render/{name}/{frame}.json    {png: b64, indices: b64, meta}
    GET  /                            the built web UI, if present
"""

from __future__ import annotations

import base64
import hashlib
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
        self.history: list[str] = []
        self.redo_stack: list[str] = []
        self.mtime = 0.0
        self.hash = ""
        self.reload()

    def _hash(self, text: str) -> str:
        return hashlib.sha256(text.encode()).hexdigest()[:16]

    def file_mtime(self) -> float:
        return self.path.stat().st_mtime_ns

    def reload(self) -> None:
        self.text = self.path.read_text()
        self.mtime = self.file_mtime()
        self.history.clear()
        self.redo_stack.clear()
        try:
            self.manifest = load(self.path)
            self.table = load_palette(self.manifest.palette, self.path.parent)
            spec = self.manifest.palette
            if spec.file:
                candidate = Path(spec.file)
                if not candidate.is_absolute():
                    candidate = self.path.parent / candidate
                self.palette_path = candidate
        except (ManifestError, PaletteError) as error:
            raise RuntimeError(str(error)) from error
        self.rendered = render(self.manifest, self.table)
        self.hash = self._hash(self.text)

    ATOMIC_LIMIT = 100

    def adopt(self, text: str) -> None:
        """Validate a text and make it the current document."""
        candidate = self.path.with_suffix(".json5.tmp")
        candidate.write_text(text)
        try:
            manifest = loads(text, str(candidate))
            table = load_palette(manifest.palette, self.path.parent)
            rendered = render(manifest, table)
        finally:
            candidate.unlink(missing_ok=True)
        self.path.write_text(text)
        self.mtime = self.file_mtime()
        self.text = text
        self.manifest = manifest
        self.table = table
        self.rendered = rendered
        self.hash = self._hash(text)

    def undo(self) -> dict:
        if not self.history:
            raise ValueError("nothing to undo")
        previous = self.history.pop()
        self.redo_stack.append(self.text)
        self.adopt(previous)
        return self.state()

    def redo(self) -> dict:
        if not self.redo_stack:
            raise ValueError("nothing to redo")
        following = self.redo_stack.pop()
        self.history.append(self.text)
        self.adopt(following)
        return self.state()

    def state(self) -> dict:
        return {"ok": True, "hash": self.hash, "text": self.text,
                "can_undo": bool(self.history),
                "can_redo": bool(self.redo_stack)}

    def apply(self, updates, inserts=(), deletes=(), moves=()) -> dict:
        text = self.text
        for path, value in updates:
            text = json5edit.set_value(text, tuple(path), value)
        for path, index, value in inserts:
            text = json5edit.insert_value(text, tuple(path), int(index), value)
        for path, index in deletes:
            text = json5edit.delete_value(text, tuple(path), int(index))
        for path, source_index, target in moves:
            text = json5edit.move_value(text, tuple(path), int(source_index),
                                        int(target))
        candidate = self.path.with_suffix(".json5.tmp")
        candidate.write_text(text)
        try:
            manifest = loads(text, str(candidate))
            table = load_palette(manifest.palette, self.path.parent)
            # validate and re-render only the textures the edit touched
            names = set()
            for path in [p for p, _ in updates] + [p for p, _, _ in inserts] \
                    + [p for p, _ in deletes] + [p for p, _, _ in moves]:
                if len(path) >= 2 and path[0] == "textures":
                    names.add(str(path[1]))
            if names and all(name in manifest.textures for name in names):
                rendered = dict(self.rendered)
                for name in names:
                    rendered[name] = render_texture(manifest.textures[name], table)
            else:
                rendered = render(manifest, table)
        except Exception as error:
            candidate.unlink(missing_ok=True)
            raise ValueError(str(error)) from error
        candidate.unlink(missing_ok=True)
        self.history.append(self.text)
        if len(self.history) > self.ATOMIC_LIMIT:
            self.history.pop(0)
        self.redo_stack.clear()
        self.path.write_text(text)
        self.mtime = self.file_mtime()
        self.text = text
        self.manifest = manifest
        self.table = table
        self.rendered = rendered
        self.hash = self._hash(text)
        return self.state()

    def frame(self, name: str, frame: int) -> tuple[Rendered, bytes]:
        texture = self.rendered.get(name)
        if texture is None:
            raise HTTPException(404, f"no texture {name!r}")
        if not 0 <= frame < len(texture.frames):
            raise HTTPException(404, f"{name} has {len(texture.frames)} frames")
        return texture, texture.frames[frame]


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
            "can_undo": bool(project.history),
            "can_redo": bool(project.redo_stack),
            "value": project.manifest.model_dump(exclude_none=True),
        }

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
                    "frames": len(texture.frames),
                    "alpha_index": texture.alpha_index,
                }
                for name, texture in project.rendered.items()
            ],
        }

    @app.post("/api/edit")
    async def edit(request: Request):
        body = await request.json()
        updates = body.get("updates", [])
        inserts = body.get("inserts", [])
        deletes = body.get("deletes", [])
        moves = body.get("moves", [])
        try:
            return project.apply(updates, inserts, deletes, moves)
        except (json5edit.JSON5Error, ValueError) as error:
            raise HTTPException(422, str(error)) from error
        except FileNotFoundError as error:
            raise HTTPException(404, str(error)) from error

    @app.post("/api/undo")
    def undo():
        try:
            return project.undo()
        except Exception as error:
            raise HTTPException(422, str(error)) from error

    @app.post("/api/redo")
    def redo():
        try:
            return project.redo()
        except Exception as error:
            raise HTTPException(422, str(error)) from error

    @app.post("/api/restore")
    async def restore(request: Request):
        body = await request.json()
        text = body.get("text")
        if not isinstance(text, str):
            raise HTTPException(422, "body needs a text field")
        project.history.append(project.text)
        project.redo_stack.clear()
        try:
            project.adopt(text)
        except Exception as error:
            project.history.pop()
            raise HTTPException(422, str(error)) from error
        return project.state()

    @app.post("/api/reload")
    def reload_manifest():
        refresh()
        return {"ok": True, "hash": project.hash}

    @app.get("/api/render/{name}/{frame}.png")
    def render_png(name: str, frame: int):
        texture, _ = project.frame(name, frame)
        png = frames_to_png(texture, frame, project.table)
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
    def render_both(name: str, frame: int):
        texture, indices = project.frame(name, frame)
        png = frames_to_png(texture, frame, project.table)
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
