from __future__ import annotations

from texgen.manifest import Manifest
from texgen.palette import ColourTable
from texgen.render import render


def table() -> ColourTable:
    return ColourTable(
        [(0, 0, 0), (63, 63, 63), (42, 5, 5), (25, 3, 3), (10, 1, 1)]
        + [(1, 1, 1)] * 251, bits=6)


def build(fill: dict, frames: int = 4) -> Manifest:
    return Manifest.model_validate({
        "version": 1,
        "canvas": {"width": 32, "height": 32},
        "palette": {"colours": [[0, 0, 0]] * 256, "bits": 6},
        "textures": {"t": {"frames": frames, "ops": [
            {"paint": {"shape": {"kind": "whole"},
                       "fill": {"kind": "flat", "colour": [0, 0, 0]}}},
            {"paint": {
                "shape": {"kind": "rect", "rect": [4, 10, 28, 22]},
                "fill": {"kind": "pulseWave", **fill}}},
        ]}},
    })


def test_pulse_wave_animates_along_direction_and_respects_shape():
    fill = {"colour": [169, 22, 22], "colour2": [255, 255, 255],
            "angle": 0, "waves": 1, "speed": 1, "peak": 0.85}
    frames = render(build(fill), table())["t"].frames
    assert len(frames) == 4
    assert len(set(frames)) == 4
    # outside the painted rect stays background index 0
    assert frames[0][0] == 0
    assert frames[0][31 * 32 + 31] == 0
    # reversing direction mirrors the wave phase
    reverse = render(build({**fill, "angle": 180}), table())["t"].frames
    assert reverse != frames


def test_pulse_wave_quadrant_and_levels():
    fill = {"colour": [169, 33, 33], "colour2": [255, 255, 255],
            "scan": "quadrant", "waves": 1, "speed": 1, "peak": 0.85}
    frames = render(build(fill), table())["t"].frames
    assert len(set(frames)) == 4
    dim = render(build({**fill, "levels": [0.3, 0.3, 0.3, 0.3]}),
                 table())["t"].frames
    assert dim != frames
