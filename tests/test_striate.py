from __future__ import annotations

from texgen.manifest import Manifest
from texgen.palette import ColourTable
from texgen.render import render

GREY = ColourTable([(i, i, i) for i in range(256)], bits=8)


def render_striate(spec: dict) -> list[int]:
    manifest = Manifest.model_validate({
        "version": 1,
        "canvas": {"width": 32, "height": 32},
        "palette": {"file": "example-palette.256", "bits": 6},
        "textures": {"t": {"frames": 1, "ops": [
            {"paint": {"shape": {"kind": "whole"},
                       "fill": {"kind": "flat", "colour": [128, 128, 128]}}},
            {"striate": spec},
        ]}},
    })
    return list(render(manifest, GREY)["t"].frames[0])


def test_striate_creates_directional_bands():
    # No wobble, vertical bands: every row repeats the same x pattern.
    vertical = render_striate({"amount": 20, "period": 8, "angle": 0,
                               "scale": 0, "contrast": 1.0, "seed": 0})
    row = vertical[16 * 32:16 * 32 + 32]
    assert len(set(row)) > 2
    assert all(vertical[y * 32:(y + 1) * 32] == row for y in range(32))
    assert row != [row[0]] * 32

    # Rotating to 90 degrees rotates the bands: columns repeat along y.
    horizontal = render_striate({"amount": 20, "period": 8, "angle": 90,
                                 "scale": 0, "contrast": 1.0, "seed": 0})
    col = [horizontal[y * 32 + 16] for y in range(32)]
    assert len(set(col)) > 2
    assert all(len(set(horizontal[y * 32:(y + 1) * 32])) == 1
               for y in range(32))
