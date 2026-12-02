# /// script
# requires-python = ">=3.11"
# dependencies = []
# ///
"""Render every frame and write SHA-256 hashes as a golden file.

    uv run tools/render_hashes.py manifests/misc-slots.json5 manifests/misc-slots.golden.json

The TypeScript engine (web/src/engine) and the browser validation page compare
against this file. Any pixel that drifts shows up as a hash mismatch and as a
per-frame byte count, so "it looks the same" is never the check.
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

from texgen import load, load_palette, render  # noqa: E402


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print(__doc__, file=sys.stderr)
        return 2
    manifest_path = Path(argv[0])
    out_path = Path(argv[1])
    manifest = load(manifest_path)
    table = load_palette(manifest.palette, manifest_path.resolve().parent)
    rendered = render(manifest, table)

    entries = {}
    frames_total = 0
    for name, texture in rendered.items():
        frame_hashes = []
        joined = hashlib.sha256()
        for indices in texture.frames:
            digest = hashlib.sha256(indices).hexdigest()
            frame_hashes.append(digest)
            joined.update(indices)
            frames_total += 1
        entries[name] = {
            "width": texture.width,
            "height": texture.height,
            "alpha_index": texture.alpha_index,
            "frames": frame_hashes,
            "sha256": joined.hexdigest(),
        }

    payload = {
        "format": "texgen-golden",
        "version": 1,
        "manifest": str(manifest_path),
        "engine": "python",
        "counts": {"textures": len(entries), "frames": frames_total},
        "textures": entries,
    }
    out_path.write_text(json.dumps(payload, indent=1) + "\n")
    print(f"{len(entries)} textures, {frames_total} frames -> {out_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
