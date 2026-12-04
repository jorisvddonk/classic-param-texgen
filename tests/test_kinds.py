"""Every extended shape, fill and content kind renders deterministically."""

from __future__ import annotations

import json5
import pytest

from texgen.model import Manifest
from texgen.palette import load_palette
from texgen.render import render


def load(name: str, path) -> Manifest:
    data = json5.loads(path.read_text())
    return Manifest.model_validate(data)


@pytest.mark.parametrize("name,count", [
    ("shapes.json5", 30),
    ("fills.json5", 20),
    ("content.json5", 40),
    ("borders.json5", 10),
    ("trims.json5", 10),
    ("ops.json5", 10),
    ("animations2.json5", 21),
    ("naturalfills.json5", 10),
    ("naturalops.json5", 8),
    ("damageops.json5", 4),
    ("plasmaterms.json5", 10),
    ("paletteanim.json5", 13),
    ("tweens.json5", 2),
    ("mech.json5", 9),
    ("mech-slots.json5", 34),
    ("jungle-mech.json5", 2),
])
def test_extended_kind_manifest(name, count, tmp_path):
    from pathlib import Path

    root = Path(__file__).resolve().parent.parent
    manifest = load(name, root / "manifests" / name)
    table = load_palette(manifest.palette, root / "manifests")
    first = render(manifest, table)
    second = render(manifest, table)
    assert len(first) == count
    for texture in first.values():
        assert texture.frames
        assert first[texture.name].frames == second[texture.name].frames


def test_every_fill_kind_is_documented():
    """The fill reference must name every kind the model accepts."""
    from pathlib import Path
    from typing import get_args

    from texgen.model import Fill

    root = Path(__file__).resolve().parent.parent
    docs = (root / "docs" / "src" / "reference" / "fills.md").read_text()
    kinds = get_args(Fill.model_fields["kind"].annotation)
    missing = [kind for kind in kinds if f"`{kind}`" not in docs]
    assert not missing, f"fills.md is missing {missing}"
