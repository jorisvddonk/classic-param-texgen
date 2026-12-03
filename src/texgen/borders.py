"""Borders: a frame drawn by expanding the shape, so it follows any silhouette."""

from __future__ import annotations

from .field import Field, dilate, mix
from .model import Border, Rect


def _paint_extended(field: Field, mask: bytearray, outer: bytearray,
                    border: Border, box: Rect) -> None:
    style = border.style
    width = max(0, border.width)
    clip = border.clip
    if clip is None:
        x0, y0, x1, y1 = box
        clip = (x0 - width - 1, y0 - width - 1, x1 + width + 1, y1 + width + 1)
    w, h = field.width, field.height
    highlight, shadow = border.highlight, border.shadow
    for y in range(h):
        base = y * w
        for x in range(w):
            index = base + x
            if mask[index] or not outer[index]:
                continue
            if not (clip[0] <= x < clip[2] and clip[1] <= y < clip[3]):
                continue
            up = y == 0 or not outer[index - w]
            left = x == 0 or not outer[index - 1]
            down = y == h - 1 or not outer[index + w]
            right = x == w - 1 or not outer[index + 1]
            inner = ((y > 0 and mask[index - w]) or (x > 0 and mask[index - 1])
                     or (y < h - 1 and mask[index + w])
                     or (x < w - 1 and mask[index + 1]))
            edge = up or left or down or right
            colour = list(border.colour)
            if style == "bevel":
                if up or left:
                    colour = list(highlight)
                elif down or right:
                    colour = list(shadow)
                else:
                    colour = list(mix(border.colour, highlight, 0.25))
            elif style == "groove":
                if up or left:
                    colour = list(shadow)
                elif down or right:
                    colour = list(highlight)
                else:
                    colour = list(mix(border.colour, shadow, 0.30))
            elif style == "ridge":
                if edge:
                    colour = list(highlight)
            elif style == "outline":
                if not edge:
                    continue
                colour = list(highlight)
            elif style == "double":
                if edge:
                    colour = list(highlight)
                elif inner:
                    colour = list(border.colour)
                else:
                    continue
            elif style == "dashed":
                if (x + y) // 2 % 3 == 0:
                    continue
            elif style == "dotted":
                if not (x % 3 == 0 and y % 3 == 0):
                    continue
                colour = list(highlight)
            elif style == "glow":
                colour = list(mix(highlight, border.colour, 0.5 if inner else 0.15))
            elif style == "gradient":
                f = (y - clip[1]) / max(1, clip[3] - clip[1])
                colour = list(mix(border.colour, highlight, f))
            elif style == "notch":
                if x % 8 < 2 and y % 8 < 2:
                    continue
                if up or left:
                    colour = list(highlight)
            field.rgb[index] = colour


def paint(field: Field, mask: bytearray, border: Border, box: Rect) -> None:
    width = max(0, border.width)
    if width == 0 or border.style == "none":
        return
    outer = dilate(mask, field.width, field.height, width)
    if border.style not in ("raised", "inset"):
        _paint_extended(field, mask, outer, border, box)
        return
    clip = border.clip
    if clip is None:
        x0, y0, x1, y1 = box
        clip = (x0 - width - 1, y0 - width - 1, x1 + width + 1, y1 + width + 1)

    def inside(x: int, y: int) -> bool:
        return clip[0] <= x < clip[2] and clip[1] <= y < clip[3]

    w, h = field.width, field.height
    for y in range(h):
        base = y * w
        for x in range(w):
            if mask[base + x] or not outer[base + x]:
                continue
            if not inside(x, y):
                continue
            field.rgb[base + x] = list(border.colour)

    for y in range(h):
        base = y * w
        for x in range(w):
            if mask[base + x] or not outer[base + x]:
                continue
            if not inside(x, y):
                continue
            up = not outer[base - w] if y else True
            left = not outer[base - 1] if x else True
            down = not outer[base + w] if y < h - 1 else True
            right = not outer[base + 1] if x < w - 1 else True
            if border.style == "inset":
                if up or left:
                    field.rgb[base + x] = list(border.shadow)
                elif down or right:
                    field.rgb[base + x] = list(border.highlight)
            else:
                if up or left:
                    field.rgb[base + x] = list(border.highlight)
                elif down or right:
                    field.rgb[base + x] = list(border.shadow)
