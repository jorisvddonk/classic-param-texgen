"""Original sprite effects: explosion fireballs/rings and sparks."""

from __future__ import annotations

from texgen.model import Manifest
from texgen.palette import ColourTable
from texgen.render import render


def table() -> ColourTable:
    colours = []
    for i in range(256):
        colours.append((i % 64, (i * 3) % 64, (i * 7) % 64))
    return ColourTable(colours, bits=6)


def manifest(ops, frames=1, width=16, height=16, alpha=255) -> Manifest:
    return Manifest.model_validate({
        "version": 1,
        "canvas": {"width": 16, "height": 16},
        "palette": {"colours": [[0, 0, 0]] * 256, "bits": 6},
        "textures": {"fx": {"frames": frames, "width": width,
                            "height": height, "alpha_index": alpha,
                            "ops": ops}},
    })


def test_explosion_emits_animated_sprite_with_alpha():
    spec = {"kind": "fireball", "radius": 0.7, "particles": 18, "debris": 10,
            "colours": [[20, 0, 0], [200, 40, 10], [255, 240, 180]]}
    rendered = render(manifest([{"explosion": spec}], frames=5), table())["fx"]
    assert rendered.alpha_index == 255
    assert len(rendered.frames) == 5
    assert len(set(rendered.frames)) == 5
    # detached pixels use the alpha key, solid pixels do not
    assert 255 in rendered.frames[2]
    assert any(value != 255 for value in rendered.frames[2])
    assert rendered.frames[2] != rendered.frames[3]


def test_ring_and_fireball_are_distinct():
    common = {"radius": 0.7, "colours": [[30, 0, 0], [220, 60, 10],
                                         [255, 240, 180]]}
    fire = render(manifest([{"explosion": common}], frames=4), table())["fx"]
    ring = render(manifest([{"explosion": {"kind": "ring", **common}}],
                           frames=4), table())["fx"]
    assert fire.frames[1] != ring.frames[1]
    assert 255 in ring.frames[1]


def test_spark_pulse_and_flash_differ():
    colours = [[255, 100, 0], [255, 220, 60], [255, 255, 240]]
    pulse = render(manifest([{"spark": {"colours": colours, "rays": 10,
                                        "radius": 0.7, "core": 0.2,
                                        "style": "pulse"}}], frames=5),
                   table())["fx"]
    flash = render(manifest([{"spark": {"colours": colours, "rays": 10,
                                        "radius": 0.7, "core": 0.2,
                                        "style": "flash"}}], frames=5),
                   table())["fx"]
    assert 255 in pulse.frames[2]
    assert pulse.frames[2] != flash.frames[2]
    assert len(set(pulse.frames)) > 1


def test_effect_alpha_works_without_alpha_op():
    # no {alpha: ...} op: the effect's transparent pixels still key out
    spec = {"colours": [[255, 100, 0], [255, 255, 240]], "radius": 0.8,
            "core": 0.25}
    rendered = render(manifest([{"spark": spec}], frames=1), table())["fx"]
    frame = rendered.frames[0]
    assert frame[0] == 255 and frame[-1] == 255
    assert any(value != 255 for value in frame)
