"""Edge trims: distance bands inside and outside a shape."""

from __future__ import annotations

from texgen import trims
from texgen.field import Field
from texgen.model import Manifest, Trim
from texgen.palette import ColourTable
from texgen.render import render

W = H = 16


def box_mask(x0=6, y0=6, x1=10, y1=10):
    mask = bytearray(W * H)
    for y in range(y0, y1):
        for x in range(x0, x1):
            mask[y * W + x] = 1
    return mask


def pixel(field, x, y):
    return field.rgb[y * W + x]


def test_outfill_extents_outside_the_shape():
    field = Field(W, H)
    trims.paint(field, box_mask(), [Trim(side="out", size=2, colour=(10, 20, 30))])
    assert pixel(field, 5, 8) == [10, 20, 30]      # 1 px out
    assert pixel(field, 4, 8) == [10, 20, 30]      # 2 px out
    assert pixel(field, 3, 8) == [0, 0, 0]         # 3 px out, untouched
    assert pixel(field, 8, 8) == [0, 0, 0]         # inside, untouched


def test_infill_stays_inside_the_shape():
    field = Field(W, H)
    trims.paint(field, box_mask(), [Trim(side="in", size=1, colour=(10, 20, 30))])
    assert pixel(field, 6, 8) == [10, 20, 30]      # edge
    assert pixel(field, 9, 8) == [10, 20, 30]      # other edge
    assert pixel(field, 7, 8) == [0, 0, 0]         # interior
    assert pixel(field, 5, 8) == [0, 0, 0]         # outside


def test_large_infill_covers_the_whole_interior():
    field = Field(W, H)
    trims.paint(field, box_mask(), [Trim(side="in", size=99, colour=(1, 2, 3))])
    for y in range(6, 10):
        for x in range(6, 10):
            assert pixel(field, x, y) == [1, 2, 3]


def test_trims_layer_in_order():
    field = Field(W, H)
    trims.paint(field, box_mask(), [
        Trim(side="in", size=99, colour=(0, 0, 0)),
        Trim(side="in", size=1, colour=(200, 0, 0)),
        Trim(side="out", size=1, colour=(0, 0, 200)),
    ])
    assert pixel(field, 7, 8) == [0, 0, 0]         # black interior
    assert pixel(field, 6, 8) == [200, 0, 0]       # red inner border
    assert pixel(field, 5, 8) == [0, 0, 200]       # blue outer border
    assert pixel(field, 4, 8) == [0, 0, 0]         # nothing beyond the trim


def test_trim_style_lights_outer_edges():
    field = Field(W, H)
    trims.paint(field, box_mask(), [Trim(
        side="in", size=2, colour=(20, 20, 20), style="raised",
        highlight=(200, 0, 0), shadow=(0, 0, 200),
    )])
    assert pixel(field, 8, 6) == [200, 0, 0]       # top edge lit
    assert pixel(field, 6, 8) == [200, 0, 0]       # left edge lit
    assert pixel(field, 8, 9) == [0, 0, 200]       # bottom edge shaded
    assert pixel(field, 9, 8) == [0, 0, 200]       # right edge shaded


def test_trim_size_zero_is_a_no_op():
    field = Field(W, H)
    trims.paint(field, box_mask(), [Trim(side="in", size=0, colour=(9, 9, 9))])
    assert all(value == [0, 0, 0] for value in field.rgb)


def test_render_applies_trims_from_a_manifest():
    colours = [(i % 64, (i * 3) % 64, (i * 7) % 64) for i in range(256)]
    base = {
        "version": 1,
        "canvas": {"width": W, "height": H},
        "palette": {"colours": colours, "bits": 6},
    }
    plain = Manifest.model_validate({**base, "textures": {"t": {"ops": [
        {"paint": {"shape": {"kind": "polygon",
                             "points": [[8, 2], [14, 8], [8, 14], [2, 8]]},
                   "fill": {"kind": "flat", "colour": [30, 30, 30]}}},
    ]}}})
    trimmed = Manifest.model_validate({**base, "textures": {"t": {"ops": [
        {"paint": {"shape": {"kind": "polygon",
                             "points": [[8, 2], [14, 8], [8, 14], [2, 8]]},
                   "fill": {"kind": "flat", "colour": [30, 30, 30]},
                   "trim": [
                       {"side": "in", "size": 99, "colour": [0, 0, 0]},
                       {"side": "in", "size": 1, "colour": [63, 0, 0]},
                       {"side": "out", "size": 1, "colour": [0, 0, 63]},
                   ]}},
    ]}}})
    table = ColourTable(colours, bits=6)
    plain_frame = render(plain, table)["t"].frames[0]
    trimmed_frame = render(trimmed, table)["t"].frames[0]
    assert plain_frame != trimmed_frame
    # the centre is black; a pixel one step outside the diamond is blue-ish
    assert trimmed_frame[8 * W + 8] != plain_frame[8 * W + 8]
