"""Keep the committed golden hashes honest.

The TypeScript engine and the browser verify against
`manifests/*.golden.json`; if the Python renderer changes, this test fails
before the browser starts reporting phantom mismatches.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import pytest

from texgen import load, load_palette, render

ROOT = Path(__file__).resolve().parent.parent
CASES = [
    (ROOT / "manifests" / "example.json5", ROOT / "manifests" / "example.golden.json"),
    (ROOT / "manifests" / "misc-slots.json5", ROOT / "manifests" / "misc-slots.golden.json"),
    (ROOT / "manifests" / "transparency.json5",
     ROOT / "manifests" / "transparency.golden.json"),
    (ROOT / "manifests" / "masks.json5",
     ROOT / "manifests" / "masks.golden.json"),
    (ROOT / "manifests" / "brushedmetal.json5",
     ROOT / "manifests" / "brushedmetal.golden.json"),
    (ROOT / "manifests" / "references.json5",
     ROOT / "manifests" / "references.golden.json"),
    (ROOT / "manifests" / "fx.json5",
     ROOT / "manifests" / "fx.golden.json"),
    (ROOT / "manifests" / "maskbits.json5",
     ROOT / "manifests" / "maskbits.golden.json"),
    (ROOT / "manifests" / "pulsewave.json5",
     ROOT / "manifests" / "pulsewave.golden.json"),
    (ROOT / "manifests" / "cobbles.json5",
     ROOT / "manifests" / "cobbles.golden.json"),
    (ROOT / "manifests" / "rock-cobbles.json5",
     ROOT / "manifests" / "rock-cobbles.golden.json"),
    (ROOT / "manifests" / "rock-fine.json5",
     ROOT / "manifests" / "rock-fine.golden.json"),
    (ROOT / "manifests" / "rock-strata.json5",
     ROOT / "manifests" / "rock-strata.golden.json"),
    (ROOT / "manifests" / "rock-jungle.json5",
     ROOT / "manifests" / "rock-jungle.golden.json"),
    (ROOT / "manifests" / "metal-panels.json5",
     ROOT / "manifests" / "metal-panels.golden.json"),
    (ROOT / "manifests" / "metal-bulkheads.json5",
     ROOT / "manifests" / "metal-bulkheads.golden.json"),
    (ROOT / "manifests" / "metal-concrete.json5",
     ROOT / "manifests" / "metal-concrete.golden.json"),
    (ROOT / "manifests" / "impact.json5",
     ROOT / "manifests" / "impact.golden.json"),
    (ROOT / "manifests" / "planet.json5",
     ROOT / "manifests" / "planet.golden.json"),
]


@pytest.mark.parametrize("manifest_path,golden_path", CASES)
def test_golden_matches_python_engine(manifest_path, golden_path):
    manifest = load(manifest_path)
    table = load_palette(manifest.palette, manifest_path.parent)
    rendered = render(manifest, table)
    golden = json.loads(golden_path.read_text())

    assert len(rendered) == golden["counts"]["textures"]
    frames = 0
    for name, texture in rendered.items():
        expected = golden["textures"][name]
        joined = hashlib.sha256()
        for frame, indices in enumerate(texture.frames):
            frames += 1
            assert hashlib.sha256(indices).hexdigest() == expected["frames"][frame], \
                f"{name}.{frame:02d}"
            joined.update(indices)
        assert joined.hexdigest() == expected["sha256"], name
    assert frames == golden["counts"]["frames"]
