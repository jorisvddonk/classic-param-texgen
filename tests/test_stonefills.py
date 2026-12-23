from __future__ import annotations

from pathlib import Path

from texgen.manifest import Manifest
from texgen.palette import load_palette
from texgen.render import render

ROOT = Path(__file__).resolve().parent.parent
PALETTE = load_palette(Manifest.model_validate({
    "version": 1,
    "canvas": {"width": 64, "height": 64},
    "palette": {"file": "grey-palette.256", "bits": 6},
    "textures": {},
}).palette, ROOT / "manifests")


def render_fill(fill: dict, shape: dict | None = None) -> bytes:
    manifest = Manifest.model_validate({
        "version": 1,
        "canvas": {"width": 64, "height": 64},
        "palette": {"file": "grey-palette.256", "bits": 6},
        "textures": {"stone": {"frames": 1, "seed": "stone-fill-test", "ops": [
            {"paint": {"shape": shape or {"kind": "whole"}, "fill": fill}},
        ]}},
    })
    return render(manifest, PALETTE)["stone"].frames[0]


def test_masonry_layout_variants_and_accent_patches():
    base = {
        "kind": "masonry", "cells": 16, "scale": 1, "joint": 1,
        "colours": [[36, 32, 0], [57, 53, 20]], "colour3": [69, 73, 77],
    }
    regular = render_fill(base)
    rough = render_fill({**base, "roughness": 0.85})
    joint = render_fill({**base, "joint": 2})
    patched = render_fill({
        **base, "roughness": 0.3, "split": 0.57,
        "colours2": [[65, 20, 4], [109, 45, 0]],
    })
    assert regular == render_fill(base)
    assert regular != rough
    assert joint != regular
    assert patched != regular
    shaped = render_fill(base, {"kind": "rect", "rect": [8, 8, 56, 56]})
    assert shaped[0] == 0
    assert shaped[31 * 64 + 31] != 0


def test_rockface_cracks_facets_and_inclusions():
    base = {
        "kind": "rockFace", "cells": 14, "scale": 1, "seam": 0.085,
        "warp": 0.65, "contrast": 1.0, "roughness": 0.55, "jitter": 0.85,
        "colours": [[117, 109, 113], [162, 154, 158], [93, 85, 89]],
        "colour3": [32, 32, 40],
    }
    plain = render_fill(base)
    cracked = render_fill({**base, "crack": 0.02})
    faceted = render_fill({**base, "facet": 0.8})
    included = render_fill({
        **base, "colours": [[101, 8, 0], [113, 4, 4]],
        "colours2": [[69, 73, 77], [93, 85, 89]],
        "split": 0.5, "accent": [93, 73, 32],
    })
    assert plain == render_fill(base)
    assert plain != cracked
    assert plain != faceted
    assert included != plain
    shaped = render_fill(base, {"kind": "rect", "rect": [8, 8, 56, 56]})
    assert shaped[0] == 0
    assert shaped[31 * 64 + 31] != 0


def test_cobbles_jitter_seam_and_second_palette():
    base = {
        "kind": "cobbles", "cells": 11, "warp": 0.42, "contrast": 1.5,
        "colours": [[105, 105, 105], [137, 137, 137], [89, 89, 89]],
        "colour3": [53, 57, 61],
    }
    plain = render_fill(base)
    tighter = render_fill({**base, "jitter": 0.4})
    thinner = render_fill({**base, "seam": 0.07})
    patched = render_fill({
        **base, "colours2": [[69, 73, 77], [93, 85, 89]],
        "split": 0.45,
    })
    assert plain == render_fill(base)
    assert plain != tighter
    assert plain != thinner
    assert patched != plain
