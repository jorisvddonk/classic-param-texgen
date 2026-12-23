from __future__ import annotations

from texgen.manifest import Manifest
from texgen.palette import load_palette
from texgen.render import render
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PALETTE = load_palette(Manifest.model_validate({
    "version": 1,
    "canvas": {"width": 64, "height": 64},
    "palette": {"file": "grey-palette.256", "bits": 6},
    "textures": {},
}).palette, ROOT / "manifests")


def build(fill: dict, shape: dict | None = None) -> Manifest:
    return Manifest.model_validate({
        "version": 1,
        "canvas": {"width": 64, "height": 64},
        "palette": {"file": "grey-palette.256", "bits": 6},
        "textures": {"cobble": {"frames": 1, "seed": "cobbles-test", "ops": [
            {"paint": {
                "shape": shape or {"kind": "whole"},
                "fill": {"kind": "cobbles", **fill},
            }},
        ]}},
    })


def render_indices(fill: dict, shape: dict | None = None) -> bytes:
    manifest = build(fill, shape)
    return render(manifest, PALETTE)["cobble"].frames[0]


def test_cobbles_deterministic_and_shaped():
    fill = {
        "colours": [[105, 105, 105], [137, 137, 137], [89, 89, 89]],
        "colour3": [32, 32, 34], "cells": 9, "warp": 0.5,
    }
    first = render_indices(fill)
    assert first == render_indices(fill)
    # outside a shape stays unpainted (palette index 0)
    shaped = render_indices(fill, {"kind": "rect", "rect": [8, 8, 56, 56]})
    assert shaped[0] == 0
    assert shaped[31 * 64 + 31] != 0


def test_cobbles_vary_with_stones_mortar_and_params():
    base = {
        "colours": [[105, 105, 105], [121, 121, 121], [137, 137, 137]],
        "colour3": [32, 32, 34], "cells": 9, "contrast": 1.8, "warp": 0.5,
    }
    plain = render_indices(base)
    red = render_indices({**base, "colours": [[135, 20, 12], [155, 32, 18]]})
    crowded = render_indices({**base, "cells": 7})
    coarser = render_indices({**base, "cells": 11})
    assert plain != red
    assert plain != crowded
    assert crowded != coarser
    # fallback to colour/colour2 plus scale and offsets
    fallback = render_indices({
        "colour": [132, 128, 120], "colour2": [168, 162, 150],
        "colour3": [28, 26, 22], "cells": 7, "scale": 1.2,
        "offset_x": 3, "offset_y": 2,
    })
    assert len(fallback) == 64 * 64
    assert fallback != plain
