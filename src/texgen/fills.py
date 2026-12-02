"""Fills: flat colour, measured profiles and brushed metal."""

from __future__ import annotations

import math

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


def plasma_colour(u: float, v: float, t: float, speed: float) -> float:
    """Classic demoscene plasma: summed sines, normalised to 0..1."""
    phase = t * speed * 6.283185307179586
    value = (math.sin(u + phase)
             + math.sin(v * 1.3 - phase * 0.8)
             + math.sin((u + v) * 0.7 + phase * 1.4)
             + math.sin(math.hypot(u - 4.0, v - 4.0) * 1.2 - phase))
    return (value / 4.0 + 1.0) / 2.0


def paint(field: Field, mask: bytearray, fill: Fill, box: Rect, seed: int,
          frame: int = 0, frames: int = 1) -> None:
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
            if fill.kind == "plasma":
                t = frame / (frames - 1) if frames > 1 else 0.5
                u = (x - x0) / w * 6.283185307179586 * max(0.01, fill.scale)
                v = (y - y0) / h * 6.283185307179586 * max(0.01, fill.scale)
                colour = mix(fill.colour, fill.colour2,
                             plasma_colour(u, v, t, fill.speed))
            elif fill.kind == "profile":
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
