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
    ("fills.json5", 21),
    ("content.json5", 40),
    ("borders.json5", 10),
    ("trims.json5", 10),
    ("ops.json5", 29),
    ("animations2.json5", 21),
    ("naturalfills.json5", 10),
    ("planet.json5", 4),
    ("naturalops.json5", 8),
    ("damageops.json5", 4),
    ("impact.json5", 6),
    ("plasmaterms.json5", 10),
    ("paletteanim.json5", 13),
    ("tweens.json5", 2),
    ("mech.json5", 9),
    ("mech-slots.json5", 44),
    ("jungle-mech.json5", 6),
    ("brushedmetal.json5", 3),
    ("references.json5", 2),
    ("fx.json5", 5),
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


def test_animated_tile_has_no_side_shift():
    """The tile wrap cut must be chosen once, not per animated frame."""
    from pathlib import Path

    import numpy as np

    root = Path(__file__).resolve().parent.parent
    manifest = load("mech-slots.json5", root / "manifests" / "mech-slots.json5")
    table = load_palette(manifest.palette, root / "manifests")
    rendered = render(manifest, table)["alienRock_1"]

    def edges(frame):
        idx = np.frombuffer(frame, dtype=np.uint8)
        rgb = np.array([table.to_rgb(int(i)) for i in idx], dtype=float)
        g = (0.299 * rgb[:, 0] + 0.587 * rgb[:, 1]
             + 0.114 * rgb[:, 2]).reshape(64, 64)
        return np.abs(4 * g[1:-1, 1:-1] - g[:-2, 1:-1] - g[2:, 1:-1]
                      - g[1:-1, :-2] - g[1:-1, 2:])

    base = edges(rendered.frames[0])
    for frame in rendered.frames[1:]:
        current = edges(frame)
        scores = []
        for dy in (-2, -1, 0, 1, 2):
            for dx in (-2, -1, 0, 1, 2):
                shifted = np.roll(np.roll(base, dy, 0), dx, 1)[2:-2, 2:-2]
                scores.append((np.abs(shifted - current[2:-2, 2:-2]).mean(), dx, dy))
        assert min(scores)[1:] == (0, 0), "tile wrap shifted between frames"


def test_tile_gate_leaves_seamless_field_untouched():
    """The gate must be a no-op when the edges already match."""
    from texgen.effects import tile
    from texgen.field import Field
    from texgen.model import Tile

    field = Field(16, 16)
    for y in range(16):
        for x in range(16):
            # edges agree (40); the interior steps by 20, so the wrap is quiet
            shade = 40 if x in (0, 15) else 60 + (y % 2) * 3
            field.rgb[y * 16 + x] = [shade, shade, shade]
    before = [list(px) for px in field.rgb]
    cut = tile(field, Tile(blend=4))
    assert cut == (0, 0)
    assert [list(px) for px in field.rgb] == before


def test_tile_gate_blends_strong_seam():
    """A real seam must still be cross-faded away."""
    from texgen.effects import tile
    from texgen.field import Field
    from texgen.model import Tile

    field = Field(16, 16)
    for y in range(16):
        for x in range(16):
            shade = 10 if x < 8 else 200
            field.rgb[y * 16 + x] = [shade, shade, shade]
    wrap_before = abs(field.rgb[0][0] - field.rgb[15][0])
    cut = tile(field, Tile(blend=4))
    assert cut != (0, 0)
    wrap_after = abs(field.rgb[0][0] - field.rgb[15][0])
    assert wrap_after < wrap_before


