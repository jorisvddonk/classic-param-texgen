"""Shape rasterisers.

Every shape becomes a byte mask over the canvas; fills, borders and content all
consume that mask, so clipping has exactly one definition.
"""

from __future__ import annotations

from .field import dilate, erode
from .model import Point, Rect, Shape


def rect_mask(width: int, height: int, rect: Rect, corner: int = 0,
              radius: int = 0) -> bytearray:
    x0, y0, x1, y1 = rect
    mask = bytearray(width * height)
    for y in range(max(0, y0), min(height, y1)):
        inset = max(corner - (y - y0), corner - (y1 - 1 - y), 0)
        a = max(0, x0 + inset)
        b = min(width, x1 - inset)
        if b <= a:
            continue
        base = y * width
        for x in range(a, b):
            if radius:
                dx = min(x - x0, x1 - 1 - x)
                dy = min(y - y0, y1 - 1 - y)
                if dx < radius and dy < radius:
                    if (radius - dx) ** 2 + (radius - dy) ** 2 > radius * radius:
                        continue
            mask[base + x] = 1
    return mask


def poly_mask(width: int, height: int, points: list[Point]) -> bytearray:
    mask = bytearray(width * height)
    if len(points) < 3:
        return mask
    ys = [p[1] for p in points]
    xs = [p[0] for p in points]
    y0, y1 = max(0, int(min(ys))), min(height, int(max(ys)) + 1)
    x0, x1 = max(0, int(min(xs))), min(width, int(max(xs)) + 1)
    n = len(points)
    for y in range(y0, y1):
        base = y * width
        for x in range(x0, x1):
            inside = False
            j = n - 1
            for i in range(n):
                xi, yi = points[i]
                xj, yj = points[j]
                if (yi > y) != (yj > y):
                    if x < (xj - xi) * (y - yi) / (yj - yi) + xi:
                        inside = not inside
                j = i
            if inside:
                mask[base + x] = 1
    return mask


def mask_of(width: int, height: int, shape: Shape) -> bytearray:
    if shape.kind == "whole":
        mask = bytearray(b"\x01") * (width * height)
    elif shape.kind == "mask":
        mask = bytearray(width * height)
        for x0, y0, x1, y1 in shape.rects:
            for y in range(max(0, y0), min(height, y1)):
                base = y * width
                for x in range(max(0, x0), min(width, x1)):
                    mask[base + x] = 1
    elif shape.kind == "polygon":
        mask = poly_mask(width, height, shape.points)
    else:
        # chamfer uses corner, round uses radius; a leftover value from the
        # other kind must not leak into the shape
        corner = shape.corner if shape.kind == "chamfer" else 0
        radius = shape.radius if shape.kind == "round" else 0
        mask = rect_mask(width, height, shape.rect, corner, radius)
    if shape.inset > 0:
        mask = erode(mask, width, height, shape.inset)
    return mask


def bbox(mask: bytearray, width: int, height: int) -> Rect:
    x0, y0, x1, y1 = width, height, 0, 0
    for y in range(height):
        base = y * width
        for x in range(width):
            if mask[base + x]:
                x0, y0 = min(x0, x), min(y0, y)
                x1, y1 = max(x1, x + 1), max(y1, y + 1)
    if x1 <= x0:
        return (0, 0, 0, 0)
    return (x0, y0, x1, y1)


def grow(mask: bytearray, width: int, height: int, steps: int) -> bytearray:
    return dilate(mask, width, height, steps)


def shrink(mask: bytearray, width: int, height: int, steps: int) -> bytearray:
    return erode(mask, width, height, steps)
