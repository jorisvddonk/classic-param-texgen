"""Borders: a frame drawn by expanding the shape, so it follows any silhouette."""

from __future__ import annotations

from .field import Field, dilate
from .model import Border, Rect


def paint(field: Field, mask: bytearray, border: Border, box: Rect) -> None:
    width = max(0, border.width)
    if width == 0 or border.style == "none":
        return
    outer = dilate(mask, field.width, field.height, width)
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
