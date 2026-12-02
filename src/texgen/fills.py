"""Fills: flat colour, measured profiles and brushed metal."""

from __future__ import annotations

from .field import Field, clamp, luma, mix, rnd
from .model import Fill, Rect


def profile_colour(stops: list[tuple[float, tuple[int, int, int]]], y: float,
                   height: int) -> tuple[float, float, float]:
    if not stops:
        return (0, 0, 0)
    position = y / max(1, height)
    if position <= stops[0][0]:
        return tuple(stops[0][1])
    for (p0, c0), (p1, c1) in zip(stops, stops[1:]):
        if position <= p1:
            f = (position - p0) / max(1e-6, p1 - p0)
            return mix(c0, c1, f)
    return tuple(stops[-1][1])


def paint(field: Field, mask: bytearray, fill: Fill, box: Rect, seed: int) -> None:
    if fill.kind == "none":
        return
    if fill.seed:
        seed = fill.seed
    x0, y0, x1, y1 = box
    w = max(1, x1 - x0)
    h = max(1, y1 - y0)

    if fill.kind == "flat" and not fill.brushed:
        for y in range(y0, y1):
            base = y * field.width
            for x in range(x0, x1):
                if mask[base + x]:
                    field.rgb[base + x] = [clamp(fill.colour[0]),
                                           clamp(fill.colour[1]),
                                           clamp(fill.colour[2])]
        return

    for y in range(max(0, y0), min(field.height, y1)):
        base = y * field.width
        for x in range(max(0, x0), min(field.width, x1)):
            if not mask[base + x]:
                continue
            if fill.kind == "profile":
                # stop positions are fractions of the canvas height, so a
                # profile stays registered even when the shape is a sub-rect
                colour = profile_colour(fill.stops, y, field.height)
            elif fill.kind == "brushed":
                # light from the top-left, plus jitter
                f = 0.80 + 0.34 * (1.0 - (y - y0) / h)
                f *= 0.94 + 0.12 * (1.0 - (x - x0) / w)
                f += (rnd(seed + x * 3, y * 29) - 0.5) * (fill.brushed or 0.10)
                colour = (fill.colour[0] * f, fill.colour[1] * f, fill.colour[2] * f)
            else:
                colour = fill.colour
            if fill.brushed and fill.kind != "brushed":
                jitter = (rnd(seed + x * 7, y * 131) - 0.5) * fill.brushed * 255
                colour = (colour[0] + jitter, colour[1] + jitter, colour[2] + jitter)
            field.rgb[base + x] = [clamp(c) for c in colour]


def sample(field: Field, x: int, y: int) -> tuple[float, float, float]:
    px = field.get(x, y)
    return (px[0], px[1], px[2])


def is_light(rgb) -> bool:
    return luma(rgb) > 232
