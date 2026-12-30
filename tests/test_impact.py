from __future__ import annotations

from pathlib import Path

from texgen.manifest import Manifest
from texgen.palette import load_palette
from texgen.render import render

ROOT = Path(__file__).resolve().parent.parent
PALETTE = load_palette(Manifest.model_validate({
    "version": 1,
    "canvas": {"width": 64, "height": 64},
    "palette": {"file": "example-palette.256", "bits": 6},
    "textures": {},
}).palette, ROOT / "manifests")


def render_impact(spec: dict, wall: dict | None = None) -> bytes:
    manifest = Manifest.model_validate({
        "version": 1,
        "canvas": {"width": 64, "height": 64},
        "palette": {"file": "example-palette.256", "bits": 6},
        "textures": {"wall": {"frames": 1, "ops": [
            wall or {"paint": {"shape": {"kind": "whole"},
                               "fill": {"kind": "concrete", "colour": [162, 158, 144],
                                        "colour2": [198, 194, 186],
                                        "colour3": [79, 77, 69], "cells": 8}}},
            {"impact": spec},
        ]}},
    })
    return render(manifest, PALETTE)["wall"].frames[0]


def test_impact_is_deterministic_and_zero_count_is_noop():
    spec = {"count": 2, "size": 8, "seed": 77, "splat": 0.6, "pits": 0.4}
    first = render_impact(spec)
    assert first == render_impact(spec)
    assert first != render_impact({**spec, "seed": 78})
    plain = render_impact({"count": 0, "seed": 77})
    assert plain == render_impact({"count": 0, "seed": 999})


def test_impact_layers_change_output():
    base = {"count": 1, "size": 8, "seed": 11, "scorch": 0.5,
            "core": 0.8, "splat": 0.5, "pits": 0.4,
            "cracks": 0.4, "chipped": 0.5, "spread": 2.2}
    plain = render_impact({**base, "scorch": 0, "core": 0, "splat": 0,
                           "pits": 0, "cracks": 0, "chipped": 0})
    for key, value in [("scorch", 1.0), ("core", 1.0), ("splat", 0.9),
                       ("pits", 0.9), ("cracks", 0.9), ("chipped", 0.9)]:
        assert render_impact({**base, key: value}) != render_impact({**base, key: 0})
    assert render_impact({**base, "spread": 3.0}) != render_impact(base)
    assert render_impact({**base, "angle": 45}) != render_impact(base)


def test_impact_origin_anchors_first_stamp():
    wall = {"paint": {"shape": {"kind": "whole"},
                      "fill": {"kind": "flat", "colour": [120, 120, 120]}}}
    base = render_impact({"count": 0}, wall)
    spec = {"count": 1, "size": 4, "seed": 5, "scorch": 0.9, "core": 0.9,
            "splat": 0.5, "pits": 0.5, "spread": 1.8}
    left = render_impact({**spec, "origin": [12, 32]}, wall)
    right = render_impact({**spec, "origin": [52, 32]}, wall)
    assert left != right
    assert left[32 * 64 + 12] != base[32 * 64 + 12]
    assert right[32 * 64 + 52] != base[32 * 64 + 52]
    assert left[32 * 64 + 52] == base[32 * 64 + 52]


def test_blood_origin_anchors_first_stamp():
    from texgen.model import Manifest
    from texgen.render import render

    manifest = Manifest.model_validate({
        "version": 1,
        "canvas": {"width": 64, "height": 64},
        "palette": {"file": "example-palette.256", "bits": 6},
        "textures": {"wall": {"frames": 1, "ops": [
            {"paint": {"shape": {"kind": "whole"},
                       "fill": {"kind": "flat", "colour": [120, 120, 120]}}},
            {"blood": {"count": 1, "size": 5, "seed": 8,
                       "origin": [48, 16]}},
        ]}},
    })
    frame = render(manifest, PALETTE)["wall"].frames[0]
    plain = Manifest.model_validate({
        "version": 1,
        "canvas": {"width": 64, "height": 64},
        "palette": {"file": "example-palette.256", "bits": 6},
        "textures": {"wall": {"frames": 1, "ops": [
            {"paint": {"shape": {"kind": "whole"},
                       "fill": {"kind": "flat", "colour": [120, 120, 120]}}},
            {"blood": {"count": 0}},
        ]}},
    })
    base = render(plain, PALETTE)["wall"].frames[0]
    assert frame[16 * 64 + 48] != base[16 * 64 + 48]
    assert frame[16 * 64 + 16] == base[16 * 64 + 16]


def test_impact_wraps_edges():
    # choose a stamp near the edge by searching a seed with cx/cy near the edge
    for seed in range(200):
        wrapped = render_impact({"count": 1, "size": 9, "seed": seed})
        clipped = render_impact({"count": 1, "size": 9, "seed": seed, "wrap": False})
        if wrapped != clipped:
            break
    else:
        raise AssertionError("expected some stamp to cross an edge")
