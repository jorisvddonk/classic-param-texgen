"""Whole-canvas effects, applied in manifest order between paint ops."""

from __future__ import annotations

from .field import Field, luma, rnd
from .model import Alpha, Bevel, Grain, Lines


def bevel(field: Field, spec: Bevel) -> None:
    """Lift an edge that borders something darker, sink one that borders brighter."""
    source = [list(px) for px in field.rgb]
    for y in range(1, field.height):
        for x in range(1, field.width):
            index = y * field.width + x
            here = source[index]
            delta = 0.0
            for neighbour in (source[index - field.width], source[index - 1]):
                if neighbour == here:
                    continue
                gap = luma(neighbour) - luma(here)
                if abs(gap) > spec.gap:
                    continue
                delta += gap * spec.strength
            if delta:
                field.add(x, y, max(-spec.clamp, min(spec.clamp, delta)))


def lines(field: Field, spec: Lines, segments) -> None:

    for x0, y0, x1, y1 in segments:
        x0, y0, x1, y1 = int(round(x0)), int(round(y0)), int(round(x1)), int(round(y1))
        dx, dy = abs(x1 - x0), -abs(y1 - y0)
        sx = 1 if x0 < x1 else -1
        sy = 1 if y0 < y1 else -1
        err = dx + dy
        while True:
            rgb = field.get(x0, y0)
            local = spec.shade if luma(rgb) >= 120 else spec.shade_dark
            field.set(x0, y0, [rgb[0] + local, rgb[1] + local, rgb[2] + local])
            if x0 == x1 and y0 == y1:
                break
            e2 = 2 * err
            if e2 >= dy:
                err += dy
                x0 += sx
            if e2 <= dx:
                err += dx
                y0 += sy


def grain(field: Field, spec: Grain, seed: int) -> None:
    if spec.amount <= 0:
        return
    amount = spec.amount * 255
    for y in range(field.height):
        for x in range(field.width):
            if luma(field.rgb[y * field.width + x]) > spec.clean_above:
                continue
            n = (rnd(seed + x * 7, y * 131) - 0.5) * amount
            if n:
                field.add(x, y, n)


def alpha(indices: bytearray, spec: Alpha, width: int) -> None:
    for x0, y0, x1, y1 in spec.rects:
        for y in range(y0, y1):
            base = y * width
            for x in range(x0, x1):
                indices[base + x] = spec.index
