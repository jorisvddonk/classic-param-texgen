from __future__ import annotations

import base64
from pathlib import Path

import pytest

from texgen import load, load_palette, render, shapes
from texgen.manifest import Manifest, ManifestError, loads
from texgen.model import Shape
from texgen.shapes import decode_bits, encode_bits, mask_of

ROOT = Path(__file__).resolve().parent.parent


def test_bits_roundtrip_and_rect_equivalence():
    width = height = 16
    rects = [[2, 3, 10, 7], [6, 9, 14, 13]]
    direct = mask_of(width, height, Shape(kind="mask", rects=rects))
    encoded = encode_bits(direct, width, height)
    decoded = decode_bits(encoded, width, height)
    assert decoded == direct
    # padded (untrimmed) base64 is accepted too
    raw = bytearray((width * height + 7) // 8)
    for index, value in enumerate(direct):
        if value:
            raw[index >> 3] |= 1 << (index & 7)
    padded = base64.b64encode(bytes(raw)).decode()
    assert decode_bits(padded, width, height) == direct
    assert mask_of(width, height,
                   Shape(kind="mask", rects=[], bits=encoded)) == direct


def test_ellipse_and_circle_mask_primitives():
    width = height = 32
    ellipse = mask_of(width, height,
                      Shape(kind="mask", ellipses=[[4, 6, 28, 22]]))
    assert sum(ellipse) > 0
    # circle convenience matches an ellipse with square bounds
    circle = mask_of(width, height,
                     Shape(kind="mask", circles=[[16, 16, 9]]))
    square_ellipse = mask_of(
        width, height, Shape(kind="mask", ellipses=[[7, 7, 25, 25]]))
    assert circle == square_ellipse


def test_named_masks_reuse_and_inset():
    manifest = Manifest.model_validate({
        "version": 1,
        "canvas": {"width": 16, "height": 16},
        "palette": {"colours": [[0, 0, 0]] * 256, "bits": 6},
        "masks": {
            "dot": {"ellipses": [[4, 4, 12, 12]]},
            "ring": {"ref": "dot", "rects": [[0, 0, 1, 16]]},
        },
        "textures": {
            "t": {"ops": [
                {"paint": {"shape": {"kind": "mask", "ref": "dot"},
                           "fill": {"kind": "flat", "colour": [60, 0, 0]}}},
                {"paint": {"shape": {"kind": "whole"}, "mask": "ring",
                           "mask_invert": True,
                           "fill": {"kind": "flat", "colour": [0, 60, 0]}}},
            ]},
        },
    })
    from texgen.palette import ColourTable
    table = ColourTable([(0, 0, 0), (15, 0, 0), (0, 15, 0)]
                        + [(5, 5, 5)] * 253, bits=6)
    frame = render(manifest, table)["t"].frames[0]
    # centre dot stays red; the left strip stays black; the rest is green
    assert frame[8 * 16 + 8] == 1
    assert frame[0 * 16 + 0] == 0
    assert frame[15 * 16 + 15] == 2


def test_named_mask_shape_and_consumer_render():
    path = ROOT / "manifests" / "maskbits.json5"
    m = load(path)
    table = load_palette(m.palette, path.parent)
    rendered = render(m, table)
    assert set(rendered) == {
        "primitives", "virtual_refs", "blurred", "alpha_masked",
        "pulse_linear", "pulse_quad", "named_consumers"}
    alpha = rendered["alpha_masked"].frames[0]
    assert alpha[10 * 32 + 10] != 255      # inside hole (inverted mask -> kept)
    assert alpha[0] == 255                 # outside -> transparent
    assert alpha[31 * 32 + 31] == 255
    assert all(t.frames and len(t.frames[0]) == 32 * 32
               for t in rendered.values())


def test_masked_blur_only_affects_mask_weight():
    from texgen.model import Manifest
    from texgen.palette import ColourTable
    table = ColourTable([(0, 0, 0), (15, 15, 15), (8, 8, 8)]
                        + [(3, 3, 3)] * 253, bits=6)
    base = {
        "version": 1,
        "canvas": {"width": 16, "height": 16},
        "palette": {"colours": [[0, 0, 0]] * 256, "bits": 6},
        "masks": {"left": {"rects": [[0, 0, 8, 16]]}},
    }

    def ops(extra):
        return [
            {"paint": {"shape": {"kind": "rect", "rect": [0, 0, 6, 16]},
                       "fill": {"kind": "flat", "colour": [63, 63, 63]}}},
            *extra,
        ]

    plain = Manifest.model_validate({
        **base,
        "textures": {"t": {"ops": ops([])}},
    })
    masked = Manifest.model_validate({
        **base,
        "textures": {"t": {"ops": ops([
            {"blur": {"radius": 2, "mask": "left",
                      "infill": 1, "outfill": 0}}])}},
    })
    a = render(plain, table)["t"].frames[0]
    b = render(masked, table)["t"].frames[0]
    # outside the mask the pixels are untouched; near the edge inside the
    # mask the blurred result changes
    assert a[8 * 16 + 12] == b[8 * 16 + 12]
    assert a[8 * 16 + 5] != b[8 * 16 + 5]


def test_paint_mask_includes_border_and_out_trim():
    from texgen.model import Manifest
    from texgen.palette import ColourTable
    table = ColourTable([(0, 0, 0), (63, 63, 63), (20, 0, 0), (0, 20, 0)]
                        + [(1, 1, 1)] * 252, bits=6)
    base = {
        "version": 1,
        "canvas": {"width": 16, "height": 16},
        "palette": {"colours": [[0, 0, 0]] * 256, "bits": 6},
    }

    def texture(extra):
        return {"ops": [
            {"paint": {"shape": {"kind": "whole"},
                       "fill": {"kind": "flat", "colour": [0, 0, 0]}}},
            {"name": "box",
             "paint": {"shape": {"kind": "rect", "rect": [6, 6, 10, 10]},
                       "fill": {"kind": "flat", "colour": [255, 255, 255]},
                       **extra}},
            {"paint": {"shape": {"kind": "whole"}, "mask": "box",
                       "mask_invert": True,
                       "fill": {"kind": "flat", "colour": [255, 255, 255]}}},
        ]}

    manifest = Manifest.model_validate({
        **base,
        "textures": {
            "bordered": texture({
                "border": {"width": 1, "style": "raised",
                           "colour": [81, 0, 0],
                           "highlight": [81, 0, 0],
                           "shadow": [81, 0, 0]}}),
            "trimmed": texture({
                "trim": [{"side": "out", "size": 2,
                          "colour": [0, 81, 0]}]}),
        },
    })
    bordered = render(manifest, table)["bordered"].frames[0]
    trimmed = render(manifest, table)["trimmed"].frames[0]
    # shape + border pixel (x=5) are inside the named mask; x=4 is outside
    assert bordered[8 * 16 + 8] == 1
    assert bordered[8 * 16 + 5] == 2
    assert bordered[8 * 16 + 4] == 1
    # outward trim extends the named mask by 2 pixels (x=4 inside, x=3 out)
    assert trimmed[8 * 16 + 4] == 3
    assert trimmed[8 * 16 + 3] == 1


def test_named_paint_shape_and_previous_mask():
    from texgen.model import Manifest
    from texgen.palette import ColourTable
    table = ColourTable([(0, 0, 0), (15, 15, 15), (8, 8, 8)]
                        + [(3, 3, 3)] * 253, bits=6)
    base = {
        "version": 1,
        "canvas": {"width": 16, "height": 16},
        "palette": {"colours": [[0, 0, 0]] * 256, "bits": 6},
    }
    paint = lambda extra: [
        {"paint": {"shape": {"kind": "whole"},
                   "fill": {"kind": "flat", "colour": [0, 0, 0]}}},
        {"name": "label",
         "paint": {"shape": {"kind": "rect", "rect": [0, 0, 6, 16]},
                   "fill": {"kind": "flat", "colour": [63, 63, 63]}}},
        *extra,
    ]
    plain = Manifest.model_validate({**base, "textures": {
        "t": {"ops": paint([])}}})
    named = Manifest.model_validate({**base, "textures": {
        "t": {"ops": paint([
            {"blur": {"radius": 2, "mask": "label",
                      "infill": 1, "outfill": 0}}])}}})
    previous = Manifest.model_validate({**base, "textures": {
        "t": {"ops": paint([
            {"blur": {"radius": 2, "mask": "@previous",
                      "infill": 1, "outfill": 0}}])}}})
    a = render(plain, table)["t"].frames[0]
    b = render(named, table)["t"].frames[0]
    c = render(previous, table)["t"].frames[0]
    assert a != b and b == c
    assert a[8 * 16 + 12] == b[8 * 16 + 12]
    assert any(a[i] != b[i] for i in range(16 * 16))


def test_named_mask_errors():
    base = {
        "version": 1,
        "canvas": {"width": 8, "height": 8},
        "palette": {"colours": [[0, 0, 0]] * 256},
        "masks": {"a": {"ref": "b"}, "b": {"ref": "a"},
                  "bad": {"bits": "!!!!"}},
        "textures": {},
    }
    m = Manifest.model_validate(base)
    with pytest.raises(ValueError, match="cycle"):
        shapes.mask_of(8, 8, Shape(kind="mask", ref="a"), m)
    with pytest.raises(ValueError, match="unknown mask"):
        shapes.mask_of(8, 8, Shape(kind="mask", ref="nope"), m)
    with pytest.raises(ValueError, match="invalid base64"):
        shapes.mask_of(8, 8, Shape(kind="mask", ref="bad"), m)
    with pytest.raises(ManifestError):
        loads('{ palette: { colours: [[0,0,0]] }, textures: { t: { ops: ['
              '{ paint: { shape: { kind: "mask" } } }] } } }')
