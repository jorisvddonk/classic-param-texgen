"""Planet fill: deterministic sphere mapping, parameters and docs/editor wiring."""

from __future__ import annotations

import json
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


def render_texture(ops: list[dict]) -> bytes:
    manifest = Manifest.model_validate({
        "version": 1,
        "canvas": {"width": 64, "height": 64},
        "palette": {"file": "grey-palette.256", "bits": 6},
        "textures": {"world": {"frames": 1, "seed": "planet-test", "ops": ops}},
    })
    return render(manifest, PALETTE)["world"].frames[0]


def render_planet(fill: dict, background: list[int] | None = None,
                  shape: dict | None = None) -> bytes:
    ops: list[dict] = []
    if background is not None:
        ops.append({"paint": {
            "shape": {"kind": "whole"},
            "fill": {"kind": "flat", "colour": background},
        }})
    ops.append({"paint": {
        "shape": shape or {"kind": "whole"},
        "fill": fill,
    }})
    return render_texture(ops)


BASE = {
    "kind": "planet",
    "colour": [8, 28, 72],
    "colour2": [28, 78, 38],
    "colour3": [176, 168, 128],
    "accent": [230, 238, 246],
    "cells": 9,
    "scale": 1,
    "split": 0.55,
    "contrast": 1.7,
    "octaves": 4,
    "roughness": 0.55,
    "cloud": 0.55,
    "ice": True,
}


def test_planet_is_deterministic_and_keeps_elliptical_footprint():
    bg = [6, 8, 14]
    frame = render_planet(BASE, background=bg)
    assert frame == render_planet(BASE, background=bg)
    background_only = render_texture([{"paint": {
        "shape": {"kind": "whole"},
        "fill": {"kind": "flat", "colour": bg},
    }}])
    # corners lie outside the inscribed ellipse, so they keep the background
    for i in (0, 63, 63 * 64, 63 * 64 + 63):
        assert frame[i] == background_only[i]
    assert frame[32 * 64 + 32] != background_only[32 * 64 + 32]
    shaped = render_planet(BASE, background=bg,
                           shape={"kind": "ellipse", "rect": [8, 8, 56, 56]})
    assert shaped[0] == background_only[0]


def test_planet_fields_change_the_world():
    plain = render_planet({**BASE, "cloud": 0, "ice": False})
    assert plain == render_planet({**BASE, "cloud": 0, "ice": False})
    assert render_planet(BASE) != plain
    assert render_planet({**BASE, "cloud": 0}) != render_planet(
        {**BASE, "cloud": 0, "ice": False})
    assert render_planet({**BASE, "cloud": 0.9}) != render_planet(
        {**BASE, "cloud": 0.2})
    assert render_planet({**BASE, "scale": 1.8}) != render_planet(BASE)
    assert render_planet({**BASE, "split": 0.3}) != render_planet(
        {**BASE, "split": 0.68})
    assert render_planet({**BASE, "accent": [240, 180, 90]}) != render_planet(BASE)


def test_planet_zero_accent_falls_back_to_icy_white():
    zero = {**BASE, "accent": [0, 0, 0]}
    explicit = {**BASE, "accent": [220, 232, 238]}
    assert render_planet(zero) == render_planet(explicit)


def test_planet_is_in_schema_docs_and_editor_lists():
    schema = json.dumps(Manifest.model_json_schema())
    for token in ('"planet"', '"cloud"', '"ice"'):
        assert token in schema
    docs = (ROOT / "docs" / "src" / "reference" / "fills.md").read_text()
    for token in ("`planet`", "`cloud`", "`ice`", "`accent`"):
        assert token in docs
    fields = (ROOT / "web" / "src" / "fields.js").read_text()
    assert '"planet"' in fields
    gallery = (ROOT / "web" / "src" / "docs" / "galleries.ts").read_text()
    assert 'label: "planet"' in gallery
    autocomplete = (ROOT / "web" / "src" / "docs" / "autocomplete.ts").read_text()
    assert '"planet"' in autocomplete
    assert '"cloud"' in autocomplete and '"ice"' in autocomplete
