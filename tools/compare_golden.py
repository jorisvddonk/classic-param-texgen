# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=1.26", "pydantic>=2.6", "json5>=0.9"]
# ///
"""Compare a manifest's output with golden frames from another renderer.

    uv run tools/compare_golden.py manifests/misc-slots.json5 /tmp/golden

Used while porting upstream project's painter: it exports both the manifest
and the frames it currently produces, then this checks the port byte-for-byte.
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

from texgen import load, load_palette, render  # noqa: E402


def main(argv: list[str]) -> int:
    manifest_path = Path(argv[0])
    golden = Path(argv[1])
    manifest = load(manifest_path)
    table = load_palette(manifest.palette, manifest_path.resolve().parent)
    rendered = render(manifest, table)

    checked = failed = 0
    for name, texture in rendered.items():
        for frame, indices in enumerate(texture.frames):
            path = golden / f"{name}.{frame:02d}.idx"
            if not path.exists():
                print(f"missing golden: {path.name}")
                failed += 1
                continue
            expected = path.read_bytes()
            checked += 1
            if expected != indices:
                diff = sum(1 for a, b in zip(expected, indices) if a != b)
                print(f"{name}.{frame:02d}: {diff} of {len(indices)} bytes differ")
                failed += 1
    print(f"{checked} frames compared, {failed} differ")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
