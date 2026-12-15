"""Command line: render a manifest, check it, or dump its JSON Schema."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .manifest import ManifestError, load
from .palette import PaletteError, load_palette
from .render import render


def _write_png(path: Path, rendered, table, frame: int, metadata: bool = True) -> None:
    from .preview import frames_to_png
    path.write_bytes(frames_to_png(rendered, frame, table, metadata=metadata))


def cmd_render(args: argparse.Namespace) -> int:
    manifest = load(args.manifest)
    base = Path(args.manifest).resolve().parent
    table = load_palette(manifest.palette, base)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    rendered = render(manifest, table)

    wanted = set(args.texture or [])
    for name, texture in rendered.items():
        if wanted and name not in wanted:
            continue
        raw = out / "raw"
        raw.mkdir(exist_ok=True)
        for frame, indices in enumerate(texture.frames):
            (raw / f"{name}.{frame:02d}.idx").write_bytes(indices)
        if args.png:
            still = out / "png"
            still.mkdir(exist_ok=True)
            for frame in range(len(texture.frames)):
                _write_png(still / f"{name}.{frame:02d}.png", texture, table,
                           frame, metadata=not args.no_metadata)
        print(f"{name}: {len(texture.frames)} frame(s) "
              f"{texture.width}x{texture.height}")
    return 0


def cmd_check(args: argparse.Namespace) -> int:
    manifest = load(args.manifest)
    base = Path(args.manifest).resolve().parent
    table = load_palette(manifest.palette, base)
    rendered = render(manifest, table)
    missing = []
    for name, texture in rendered.items():
        if not texture.frames:
            missing.append(name)
            continue
        for frame, indices in enumerate(texture.frames):
            if len(indices) != texture.width * texture.height:
                raise SystemExit(f"{name} frame {frame}: {len(indices)} bytes")
    virtual = sum(1 for texture in manifest.textures.values() if texture.virtual)
    print(f"{len(rendered)} textures ok"
          + (f", {virtual} virtual" if virtual else "")
          + (f", {len(missing)} empty" if missing else ""))
    return 0


def cmd_bundle(args: argparse.Namespace) -> int:
    """Write a static, server-free copy of the editor plus its data."""
    import shutil

    from . import json5edit

    manifest_path = Path(args.manifest).resolve()
    out = Path(args.out)
    web_dist = Path(__file__).resolve().parent.parent.parent / "web" / "dist"
    if not (web_dist / "index.html").exists():
        raise SystemExit(f"build the web UI first: (cd web && npm run build)")
    out.mkdir(parents=True, exist_ok=True)
    shutil.copytree(web_dist, out, dirs_exist_ok=True)
    data = out / "data"
    data.mkdir(exist_ok=True)

    text = manifest_path.read_text()
    spec = json.loads(__import__("json").dumps(load(manifest_path).palette.model_dump()))
    if spec.get("file"):
        source = Path(spec["file"])
        if not source.is_absolute():
            source = manifest_path.parent / source
        (data / "palette.256").write_bytes(source.read_bytes())
        text = json5edit.set_value(text, ("palette", "file"), "palette.256")
    (data / "manifest.json5").write_text(text)

    golden = manifest_path.with_suffix(".golden.json")
    if args.golden:
        golden = Path(args.golden)
    if golden.exists():
        (data / "golden.json").write_text(golden.read_text())
    print(f"static bundle -> {out} (open index.html from any static server)")
    return 0


def cmd_serve(args: argparse.Namespace) -> int:
    from .server import serve
    serve(args.manifest, host=args.host, port=args.port)
    return 0


def cmd_schema(args: argparse.Namespace) -> int:
    from .model import Manifest
    print(json.dumps(Manifest.model_json_schema(), indent=2))
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="texgen")
    parser.add_argument("--version", action="version", version="texgen 0.1.0")
    sub = parser.add_subparsers(dest="command", required=True)

    render_parser = sub.add_parser("render", help="render a manifest")
    render_parser.add_argument("manifest")
    render_parser.add_argument("--out", default="out")
    render_parser.add_argument("--png", action="store_true")
    render_parser.add_argument("--no-metadata", action="store_true",
                               help="omit generator/source metadata from PNGs")
    render_parser.add_argument("--texture", action="append",
                               help="only these texture names (repeatable)")
    render_parser.set_defaults(func=cmd_render)

    check_parser = sub.add_parser("check", help="validate and render in memory")
    check_parser.add_argument("manifest")
    check_parser.set_defaults(func=cmd_check)

    schema_parser = sub.add_parser("schema", help="print the manifest JSON Schema")
    schema_parser.set_defaults(func=cmd_schema)

    bundle_parser = sub.add_parser("bundle", help="static, server-free editor")
    bundle_parser.add_argument("manifest")
    bundle_parser.add_argument("--out", default="dist-web")
    bundle_parser.add_argument("--golden")
    bundle_parser.set_defaults(func=cmd_bundle)

    serve_parser = sub.add_parser("serve", help="run the editor server")
    serve_parser.add_argument("manifest")
    serve_parser.add_argument("--host", default="127.0.0.1")
    serve_parser.add_argument("--port", type=int, default=8765)
    serve_parser.set_defaults(func=cmd_serve)

    args = parser.parse_args(argv)
    try:
        return args.func(args)
    except (ManifestError, PaletteError) as error:
        print(f"texgen: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
