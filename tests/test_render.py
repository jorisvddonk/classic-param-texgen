from __future__ import annotations

from pathlib import Path

from texgen.model import Manifest
from texgen.palette import ColourTable
from texgen.render import render


def table() -> ColourTable:
    colours = []
    for i in range(256):
        colours.append((i % 64, (i * 3) % 64, (i * 7) % 64))
    return ColourTable(colours, bits=6)


def manifest(ops, frames=1, alpha=None) -> Manifest:
    return Manifest.model_validate({
        "version": 1,
        "canvas": {"width": 16, "height": 16},
        "palette": {"colours": [[0, 0, 0]] * 256, "bits": 6},
        "textures": {"t": {"frames": frames, "alpha_index": alpha,
                           "ops": ops}},
    })


def solid(colour):
    return {"paint": {"shape": {"kind": "whole"},
                      "fill": {"kind": "flat", "colour": colour}}}


def test_flat_fill_is_deterministic():
    m = manifest([solid([200, 40, 40])])
    first = render(m, table())["t"].frames[0]
    second = render(m, table())["t"].frames[0]
    assert first == second
    assert len(set(first)) == 1


def test_shape_clips_fill():
    m = manifest([
        solid([0, 0, 0]),
        {"paint": {"shape": {"kind": "rect", "rect": [4, 4, 12, 12]},
                   "fill": {"kind": "flat", "colour": [250, 250, 250]}}},
    ])
    frame = render(m, table())["t"].frames[0]
    assert frame[0] != frame[5 * 16 + 5]      # outside vs inside
    assert frame[8 * 16 + 8] == frame[5 * 16 + 5]


def test_transparent_colour_leaves_layers_underneath():
    background = solid([200, 40, 40])
    keyed = {"paint": {"shape": {"kind": "whole"},
                       "fill": {"kind": "flat", "colour": [0, 0, 0]},
                       "transparent": {"colours": [[0, 0, 0]]}}}
    opaque = {"paint": {"shape": {"kind": "whole"},
                        "fill": {"kind": "flat", "colour": [0, 0, 0]},
                        "transparent": {"colours": [[0, 255, 0]]}}}
    plain = render(manifest([background]), table())["t"].frames[0]
    keyed_frame = render(manifest([background, keyed]), table())["t"].frames[0]
    opaque_frame = render(manifest([background, opaque]), table())["t"].frames[0]
    assert keyed_frame == plain
    assert opaque_frame != plain


def test_transparent_luma_and_ranges():
    background = solid([200, 40, 40])
    dark = {"paint": {"shape": {"kind": "whole"},
                      "fill": {"kind": "flat", "colour": [10, 10, 10]},
                      "transparent": {"luma": [0, 40]}}}
    in_range = {"paint": {"shape": {"kind": "whole"},
                          "fill": {"kind": "flat", "colour": [20, 10, 5]},
                          "transparent": {"ranges": [[[0, 0, 0], [40, 20, 10]]]}}}
    plain = render(manifest([background]), table())["t"].frames[0]
    assert render(manifest([background, dark]), table())["t"].frames[0] == plain
    assert render(manifest([background, in_range]), table())["t"].frames[0] == plain


def mask_table() -> ColourTable:
    return ColourTable([(0, 0, 0), (50, 0, 0), (0, 50, 0), (0, 0, 63)]
                       + [(32, 32, 32)] * 252, bits=6)


def test_stable_mask_freezes_holes_across_frames():
    damage = {"kind": "damage", "colour": [20, 5, 2],
              "colour2": [200, 120, 30], "colour3": [0, 0, 0],
              "cells": 4, "contrast": 1.6, "pulse": 0.9, "speed": 1.0}

    def hole_counts(sample):
        ops = [
            solid([0, 0, 255]),
            {"paint": {"shape": {"kind": "whole"}, "fill": damage,
                       "transparent": {"luma": [0, 60], "as": "holes",
                                       "sample": sample}}},
        ]
        frames = render(manifest(ops, frames=4), mask_table())["t"].frames
        return [sum(1 for value in frame if value == 3) for frame in frames]

    stable = hole_counts("first")
    live = hole_counts("live")
    assert len(set(stable)) == 1
    assert len(set(live)) > 1


def test_named_mask_clips_paint_and_can_invert():
    base = [
        solid([0, 0, 255]),
        {"paint": {"shape": {"kind": "whole"},
                   "fill": {"kind": "checker", "colour": [0, 0, 0],
                            "colour2": [0, 200, 0], "cells": 4},
                   "transparent": {"colours": [[0, 0, 0]],
                                   "as": "holes", "sample": "first"}}},
    ]
    clipped = render(manifest(base + [
        {"paint": {"shape": {"kind": "whole"}, "mask": "holes",
                   "fill": {"kind": "flat", "colour": [200, 0, 0]}}},
    ]), mask_table())["t"].frames[0]
    assert len(clipped) == 256
    assert sum(1 for value in clipped if value == 1) == 128

    inverted = render(manifest(base + [
        {"paint": {"shape": {"kind": "whole"}, "mask": "holes",
                   "mask_invert": True,
                   "fill": {"kind": "flat", "colour": [200, 0, 0]}}},
    ]), mask_table())["t"].frames[0]
    assert sum(1 for value in inverted if value == 1) == 128
    assert sum(1 for value in inverted if value == 3) == 128


def test_named_masks_are_exposed_for_preview():
    ops = [
        solid([0, 0, 255]),
        {"paint": {"shape": {"kind": "whole"},
                   "fill": {"kind": "checker", "colour": [0, 0, 0],
                            "colour2": [0, 200, 0], "cells": 4},
                   "transparent": {"colours": [[0, 0, 0]],
                                   "as": "holes", "sample": "first"}}},
    ]
    rendered = render(manifest(ops), mask_table())["t"]
    assert "holes" in rendered.masks
    bitmap = rendered.masks["holes"][0]
    assert len(bitmap) == 256
    assert sum(1 for value in bitmap if value == 255) == 128


def test_alpha_index_is_forced_and_excluded():
    m = manifest([
        solid([255, 255, 255]),
        {"alpha": {"index": 255, "rects": [[0, 0, 16, 4]]}},
    ], alpha=255)
    frame = render(m, table())["t"].frames[0]
    assert all(value == 255 for value in frame[:16 * 4])
    assert all(value != 255 for value in frame[16 * 8:16 * 9])


def test_multiple_alpha_ops_are_unioned():
    m = manifest([
        solid([120, 140, 160]),
        {"alpha": {"index": 255, "rects": [[0, 0, 2, 2]]}},
        {"alpha": {"index": 255, "rects": [[14, 14, 16, 16]]}},
    ], alpha=255)
    frame = render(m, table())["t"].frames[0]
    assert frame[0] == 255
    assert frame[15 * 16 + 15] == 255
    assert frame[8 * 16 + 8] != 255


def _text_chunks(png: bytes) -> dict[str, str]:
    out = {}
    pos = 8
    while pos < len(png):
        length = int.from_bytes(png[pos:pos + 4], "big")
        tag = png[pos + 4:pos + 8]
        data = png[pos + 8:pos + 8 + length]
        if tag == b"tEXt":
            key, _, value = data.partition(b"\x00")
            out[key.decode("latin-1")] = value.decode("latin-1")
        pos += 12 + length
    return out


def test_png_embeds_generator_and_texture_source():
    import json
    rendered = render(manifest([solid([255, 0, 0])]), table())["t"]
    png = rendered.png(0, table())
    assert png == rendered.png(0, table())  # deterministic
    chunks = _text_chunks(png)
    assert chunks["Generator"] == "classic-param-texgen"
    assert chunks["GeneratorVersion"]
    assert chunks["Software"].startswith("classic-param-texgen ")
    assert chunks["Texture"] == "t"
    source = json.loads(chunks["TextureSource"])
    assert source["name"] == "t"
    assert source["ops"][0]["paint"]["fill"]["colour"] == [255, 0, 0]
    assert _text_chunks(rendered.png(0, table(), metadata=False)) == {}


def test_content_kinds_render():
    kinds = ["text", "glyphs", "wave", "bars", "chart", "keys", "fire",
             "static", "broken", "crest", "window", "camera"]
    for kind in kinds:
        content = {"kind": kind, "ink": [200, 200, 200], "lines": ["AB", "CD"]}
        m = manifest([
            solid([0, 0, 0]),
            {"paint": {"shape": {"kind": "rect", "rect": [2, 2, 14, 14]},
                       "fill": {"kind": "flat", "colour": [8, 8, 10]},
                       "content": content}},
        ], frames=3)
        frames = render(m, table())["t"].frames
        assert len(frames) == 3
        assert any(value != frames[0][0] for value in frames[0]), kind


def test_border_follows_shape():
    m = manifest([
        solid([0, 0, 0]),
        {"paint": {"shape": {"kind": "chamfer", "rect": [4, 4, 12, 12], "corner": 3},
                   "fill": {"kind": "flat", "colour": [40, 40, 40]},
                   "border": {"width": 2, "style": "raised",
                              "colour": [90, 90, 90],
                              "highlight": [200, 200, 200],
                              "shadow": [5, 5, 5]}}},
    ])
    frame = render(m, table())["t"].frames[0]
    inside = frame[8 * 16 + 8]
    ring = frame[8 * 16 + 3]
    background = frame[0]
    assert inside not in (background, ring)
    assert ring not in (background, inside)


def test_ops_order_matters():
    first = manifest([
        solid([0, 0, 0]),
        {"paint": {"shape": {"kind": "rect", "rect": [4, 4, 12, 12]},
                   "fill": {"kind": "flat", "colour": [200, 0, 0]}}},
        {"paint": {"shape": {"kind": "rect", "rect": [8, 8, 12, 12]},
                   "fill": {"kind": "flat", "colour": [0, 0, 200]}}},
    ])
    second = manifest([
        solid([0, 0, 0]),
        {"paint": {"shape": {"kind": "rect", "rect": [8, 8, 12, 12]},
                   "fill": {"kind": "flat", "colour": [0, 0, 200]}}},
        {"paint": {"shape": {"kind": "rect", "rect": [4, 4, 12, 12]},
                   "fill": {"kind": "flat", "colour": [200, 0, 0]}}},
    ])
    assert (render(first, table())["t"].frames[0]
            != render(second, table())["t"].frames[0])


def test_shape_kind_ignores_the_other_parameter():
    """A stray radius on a chamfer (or corner on a round) must not leak in."""
    base = {"kind": "chamfer", "rect": [4, 4, 12, 12], "corner": 2}
    chamfer = manifest([solid([0, 0, 0]),
                        {"paint": {"shape": dict(base),
                                   "fill": {"kind": "flat", "colour": [200, 0, 0]}}}])
    chamfer_radius = manifest([solid([0, 0, 0]),
                               {"paint": {"shape": {**base, "radius": 5},
                                          "fill": {"kind": "flat", "colour": [200, 0, 0]}}}])
    assert (render(chamfer, table())["t"].frames[0]
            == render(chamfer_radius, table())["t"].frames[0])

    round_shape = {"kind": "round", "rect": [4, 4, 12, 12], "radius": 3}
    plain = manifest([solid([0, 0, 0]),
                      {"paint": {"shape": dict(round_shape),
                                 "fill": {"kind": "flat", "colour": [0, 0, 200]}}}])
    with_corner = manifest([solid([0, 0, 0]),
                            {"paint": {"shape": {**round_shape, "corner": 6},
                                       "fill": {"kind": "flat", "colour": [0, 0, 200]}}}])
    assert render(plain, table())["t"].frames[0] == render(with_corner, table())["t"].frames[0]


def test_round_and_chamfer_differ():
    chamfer = manifest([solid([0, 0, 0]),
                        {"paint": {"shape": {"kind": "chamfer", "rect": [4, 4, 12, 12],
                                             "corner": 3},
                                   "fill": {"kind": "flat", "colour": [200, 0, 0]}}}])
    rounded = manifest([solid([0, 0, 0]),
                        {"paint": {"shape": {"kind": "round", "rect": [4, 4, 12, 12],
                                             "radius": 3},
                                   "fill": {"kind": "flat", "colour": [200, 0, 0]}}}])
    assert render(chamfer, table())["t"].frames[0] != render(rounded, table())["t"].frames[0]


RAMP = [[i % 64, (i * 3) % 64, (i * 7) % 64] for i in range(256)]


def plasma_manifest(context=None):
    ops = [{"paint": {"shape": {"kind": "whole"},
                      "fill": {"kind": "plasma", "colour": [0, 0, 0],
                               "colour2": [63, 40, 10], "scale": 1.4}}}]
    if context:
        ops[0]["paint"]["content"] = context
    return Manifest.model_validate({
        "version": 1,
        "canvas": {"width": 24, "height": 24},
        "palette": {"colours": RAMP, "bits": 6},
        "textures": {"t": {"frames": 4, "ops": ops}},
    })


def test_plasma_fill_animates():
    from texgen.palette import ColourTable

    table = ColourTable(RAMP, 6)
    frames = render(plasma_manifest(), table)["t"].frames
    assert len(frames) == 4
    assert len(set(frames)) == 4


def test_plasma_content_animates():
    from texgen.palette import ColourTable

    table = ColourTable(RAMP, 6)
    m = plasma_manifest({"kind": "plasma", "ink": [0, 0, 0],
                         "ink2": [63, 40, 10], "scale": 1.2})
    frames = render(m, table)["t"].frames
    assert len(set(frames)) == 4


def frame_local_manifest():
    return Manifest.model_validate({
        "version": 1,
        "canvas": {"width": 16, "height": 16},
        "palette": {"colours": [[0, 0, 0]] * 256, "bits": 6},
        "textures": {"t": {
            "frames": 3,
            "ops": [solid([10, 20, 30])],
            "frame_ops": {"1": [solid([200, 40, 40])]},
        }},
    })


def test_frame_ops_override_only_that_frame():
    frames = render(frame_local_manifest(), table())["t"].frames
    assert frames[0] == frames[2]        # shared ops
    assert frames[1] != frames[0]        # local ops


def test_frame_ops_absent_changes_nothing():
    plain = manifest([solid([10, 20, 30])], frames=2)
    local = frame_local_manifest()
    # frame 0 is not overridden, so it must be byte-identical to the plain one
    assert render(local, table())["t"].frames[0] == render(plain, table())["t"].frames[0]


def patched_manifest(patches, full=None):
    return Manifest.model_validate({
        "version": 1,
        "canvas": {"width": 16, "height": 16},
        "palette": {"colours": RAMP, "bits": 6},
        "textures": {"t": {
            "frames": 3,
            "ops": [
                {"paint": {"shape": {"kind": "whole"},
                           "fill": {"kind": "flat", "colour": [10, 20, 30]}}},
                {"paint": {"shape": {"kind": "rect", "rect": [4, 4, 12, 12]},
                           "fill": {"kind": "flat", "colour": [40, 50, 60]}}},
            ],
            "frame_patches": patches,
            "frame_ops": full or {},
        }},
    })


def red_paint(colour):
    return {"paint": {"shape": {"kind": "whole"},
                      "fill": {"kind": "flat", "colour": colour}}}


def test_frame_patch_overrides_a_single_op_for_one_frame():
    plain = render(patched_manifest({}), table())["t"].frames
    patched = render(patched_manifest({"1": {"0": red_paint([200, 0, 0])}}),
                     table())["t"].frames
    assert patched[0] == plain[0]
    assert patched[2] == plain[2]
    assert patched[1] != plain[1]
    # the second (unpatched) op still draws its rectangle in the patched frame
    assert patched[1][8 * 16 + 8] != patched[1][0]


def test_frame_patch_out_of_range_is_ignored():
    plain = render(patched_manifest({}), table())["t"].frames
    patched = render(patched_manifest({"1": {"99": red_paint([200, 0, 0])}}),
                     table())["t"].frames
    assert patched == plain


def test_full_frame_ops_wins_over_frame_patches():
    full = [red_paint([200, 0, 0]), red_paint([0, 200, 0])]
    with_patch = render(patched_manifest({"1": {"0": red_paint([0, 0, 200])}},
                                        full={"1": full}), table())["t"].frames
    full_only = render(patched_manifest({}, full={"1": full}),
                       table())["t"].frames
    # the full list renders as-is; the patch is not applied on top of it
    assert with_patch[1] == full_only[1]


def test_brushed_metal_supports_colour_and_angle():
    import numpy as np
    from texgen.field import Field
    from texgen.fills import paint
    from texgen.model import Fill

    w = h = 32
    mask = bytearray([1]) * (w * h)

    def render(colour, angle):
        field = Field(w, h)
        paint(field, mask,
              Fill(kind="brushedMetal", colour=colour, angle=angle,
                   cells=8, contrast=1.6),
              (0, 0, w, h), 1234)
        return np.array(field.rgb, dtype=float).reshape(h, w, 3)

    def corr(a, b):
        a = a - a.mean()
        b = b - b.mean()
        return float((a * b).sum() / np.sqrt((a * a).sum() * (b * b).sum()))

    def luma(img):
        return 0.299 * img[:, :, 0] + 0.587 * img[:, :, 1] + 0.114 * img[:, :, 2]

    grey = render([180, 180, 180], 0)
    assert np.array_equal(grey[:, :, 0], grey[:, :, 1])
    red = render([180, 40, 20], 0)
    assert red[:, :, 0].max() > red[:, :, 1].max() > red[:, :, 2].max()
    assert np.allclose(red[:, :, 0] / red[:, :, 0].mean(),
                       grey[:, :, 0] / grey[:, :, 0].mean(), atol=0.02)

    vertical = luma(render([180, 180, 180], 0))
    assert corr(vertical[:, :-1], vertical[:, 1:]) < corr(vertical[:-1, :], vertical[1:, :])
    horizontal = luma(render([180, 180, 180], 90))
    assert corr(horizontal[:-1, :], horizontal[1:, :]) < corr(horizontal[:, :-1], horizontal[:, 1:])


def _multi_manifest(textures):
    return Manifest.model_validate({
        "version": 1,
        "canvas": {"width": 16, "height": 16},
        "palette": {"colours": [[0, 0, 0]] * 256, "bits": 6},
        "textures": textures,
    })


def test_reference_splices_another_textures_ops():
    base_ops = [solid([200, 40, 40]), {"contrast": {"amount": 0.4}}]
    manifest = _multi_manifest({
        "base": {"frames": 1, "seed": "shared", "ops": base_ops},
        "copy": {"frames": 1, "seed": "shared",
                 "ops": [{"reference": "base"}]},
        "decorated": {"frames": 1, "seed": "shared",
                      "ops": [{"reference": "base"}, solid([20, 80, 200])]},
    })
    rendered = render(manifest, table())
    assert rendered["copy"].frames == rendered["base"].frames
    assert rendered["decorated"].frames != rendered["base"].frames


def test_reference_uses_the_referenced_textures_frame_ops():
    red = [solid([200, 40, 40]), solid([200, 40, 40])]
    green = [solid([20, 200, 40]), solid([20, 200, 40])]
    manifest = _multi_manifest({
        "base": {"frames": 2, "seed": "shared",
                 "frame_ops": {"0": red, "1": green}},
        "copy": {"frames": 2, "seed": "shared",
                 "ops": [{"reference": "base"}]},
    })
    rendered = render(manifest, table())
    assert rendered["copy"].frames == rendered["base"].frames


def test_reference_errors_on_unknown_name_and_cycle():
    import pytest

    unknown = _multi_manifest({
        "a": {"ops": [{"reference": "missing"}]},
    })
    with pytest.raises(ValueError, match="unknown reference"):
        render(unknown, table())

    cycle = _multi_manifest({
        "a": {"ops": [{"reference": "b"}]},
        "b": {"ops": [{"reference": "a"}]},
    })
    with pytest.raises(ValueError, match="reference cycle"):
        render(cycle, table())


def test_reference_exposes_masks_to_later_ops():
    manifest = _multi_manifest({
        "base": {"frames": 1, "seed": "shared", "ops": [
            solid([0, 0, 0]),
            {"paint": {"shape": {"kind": "whole"},
                       "fill": {"kind": "checker", "colour": [0, 0, 0],
                                "colour2": [0, 200, 0], "cells": 4},
                       "transparent": {"colours": [[0, 0, 0]],
                                       "as": "holes", "sample": "first"}}},
        ]},
        "child": {"frames": 1, "seed": "shared", "ops": [
            {"reference": "base"},
            {"paint": {"shape": {"kind": "whole"}, "mask": "holes",
                       "fill": {"kind": "flat", "colour": [200, 0, 0]}}},
        ]},
    })
    rendered = render(manifest, table())
    assert "holes" in rendered["base"].masks
    assert "holes" in rendered["child"].masks


def test_virtual_textures_are_not_rendered_but_can_be_referenced():
    base_ops = [solid([200, 40, 40]), {"contrast": {"amount": 0.4}}]
    manifest = _multi_manifest({
        "base": {"virtual": True, "frames": 1, "seed": "shared",
                 "ops": base_ops},
        "child": {"frames": 1, "seed": "shared",
                  "ops": [{"reference": "base"}]},
    })
    rendered = render(manifest, table())
    assert set(rendered) == {"child"}

    direct = _multi_manifest({
        "base": {"frames": 1, "seed": "shared", "ops": base_ops},
    })
    assert rendered["child"].frames == render(direct, table())["base"].frames
