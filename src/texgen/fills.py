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


def _mod(value: float, step: float) -> float:
    return value - math.floor(value / step) * step


def _hash01(seed: int, a: int, b: int = 0) -> float:
    return rnd(seed + a * 7919, b * 104729)


def paint(field: Field, mask: bytearray, fill: Fill, box: Rect, seed: int,
          frame: int = 0, frames: int = 1) -> None:
    if fill.kind == "none":
        return
    if fill.seed:
        seed = fill.seed
    x0, y0, x1, y1 = box
    w = max(1, x1 - x0)
    h = max(1, y1 - y0)
    colour2 = fill.colour2
    t = frame / (frames - 1) if frames > 1 else 0.5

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
            elif fill.kind == "checker":
                cell = max(1, fill.cells)
                cell_colour = (colour2 if ((x - x0) // cell + (y - y0) // cell) % 2
                               else fill.colour)
                colour = cell_colour
            elif fill.kind == "stripes":
                angle = math.radians(fill.angle)
                u = (x - x0) * math.cos(angle) + (y - y0) * math.sin(angle)
                step = max(1, fill.cells)
                colour = colour2 if int(math.floor(u / step)) % 2 else fill.colour
            elif fill.kind == "dots":
                cell = max(2, fill.cells)
                dx = _mod(x - x0 + 0.5, cell) - cell / 2.0
                dy = _mod(y - y0 + 0.5, cell) - cell / 2.0
                radius = cell * (0.18 + 0.22 * (1.0 - (y - y0) / h))
                colour = colour2 if dx * dx + dy * dy <= radius * radius else fill.colour
            elif fill.kind == "grid":
                cell = max(2, fill.cells)
                line = max(1, cell // 4)
                colour = (colour2 if (x - x0) % cell < line or (y - y0) % cell < line
                          else fill.colour)
            elif fill.kind == "rings":
                cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
                radius = math.hypot(x - cx, y - cy) / max(1.0, min(w, h) / 2.0)
                wave = 0.5 + 0.5 * math.sin(radius * max(1, fill.cells) * 3.141592653589793
                                            - t * fill.speed * 6.283185307179586)
                colour = mix(fill.colour, colour2, wave)
            elif fill.kind == "radial":
                cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
                radius = min(1.0, math.hypot(x - cx, y - cy)
                             / max(1.0, math.hypot(w, h) / 2.0))
                colour = mix(fill.colour, colour2, radius * max(0.01, fill.scale))
            elif fill.kind == "swirl":
                cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
                dx, dy = x - cx, y - cy
                radius = math.hypot(dx, dy) / max(1.0, min(w, h) / 2.0)
                angle = math.atan2(dy, dx) + radius * max(1, fill.cells) * 0.35
                wave = 0.5 + 0.5 * math.sin(angle * 3.0 + radius * 7.0
                                            + t * fill.speed * 6.283185307179586)
                colour = mix(fill.colour, colour2, wave)
            elif fill.kind == "noise":
                cell = max(1, fill.cells)
                gx, gy = (x - x0) // cell, (y - y0) // cell
                n = (_hash01(seed, gx, gy) * 0.6
                     + _hash01(seed + 17, gx * 3 + 1, gy * 5 + 2) * 0.4)
                n = min(1.0, max(0.0, (n - 0.5) * fill.contrast + 0.5))
                colour = mix(fill.colour, colour2, n)
            elif fill.kind == "scanlines":
                cell = max(2, fill.cells)
                band = 0 if (y - y0) % cell < max(1, cell // 2) else 1
                f = (x - x0) / w
                colour = mix(fill.colour, colour2, (0.2 if band == 0 else 0.7) + f * 0.1)
            elif fill.kind == "carbon":
                cell = max(2, fill.cells)
                a = int(math.floor((x - x0) / cell)) + int(math.floor((y - y0) / cell))
                b = int(math.floor((x - x0 - y + y0) / cell))
                colour = colour2 if (a + b) % 2 else fill.colour
            elif fill.kind == "hex":
                cell = max(3, fill.cells)
                row = int(math.floor((y - y0) / cell))
                offset = (cell // 2) if row % 2 else 0
                col = int(math.floor((x - x0 + offset) / cell))
                cx = x0 + col * cell - offset + cell / 2.0
                cy = y0 + row * cell + cell / 2.0
                radius = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
                colour = colour2 if radius > cell * 0.36 else fill.colour
            elif fill.kind == "bricks":
                cell = max(2, fill.cells)
                row = int(math.floor((y - y0) / cell))
                offset = (cell // 2) if row % 2 else 0
                mort = ((x - x0 + offset) % (cell * 2) < 1
                        or (y - y0) % cell < 1)
                colour = colour2 if mort else fill.colour
            elif fill.kind == "gradient":
                angle = math.radians(fill.angle)
                u = ((x - x0) / w) * math.cos(angle) + ((y - y0) / h) * math.sin(angle)
                v = min(1.0, max(0.0, (u + 1.0) / 2.0))
                colour = mix(fill.colour, colour2, v * max(0.01, fill.scale))
            elif fill.kind == "diamonds":
                cell = max(2, fill.cells)
                dx = abs((x - x0) % cell - cell / 2.0)
                dy = abs((y - y0) % cell - cell / 2.0)
                colour = colour2 if dx + dy < cell * 0.5 else fill.colour
            elif fill.kind == "waves":
                phase = t * fill.speed * 6.283185307179586
                u = (x - x0) / w * 3.141592653589793 * 2 * max(1, fill.cells)
                v = (y - y0) / h * 3.141592653589793 * 2
                colour = mix(fill.colour, colour2,
                             0.5 + 0.5 * math.sin(u + v + phase))
            elif fill.kind == "voronoi":
                cell = max(3, fill.cells)
                gx, gy = int(math.floor((x - x0) / cell)), int(math.floor((y - y0) / cell))
                best, best_id = 1e9, 0
                for oy in (-1, 0, 1):
                    for ox in (-1, 0, 1):
                        px = x0 + (gx + ox) * cell + _hash01(seed, gx + ox, gy + oy) * cell
                        py = y0 + (gy + oy) * cell + _hash01(seed + 3, gx + ox, gy + oy) * cell
                        d = (x - px) ** 2 + (y - py) ** 2
                        if d < best:
                            best = d
                            best_id = (gx + ox) * 31 + (gy + oy) * 17
                colour = mix(fill.colour, colour2, _hash01(seed + 9, best_id, 1))
            elif fill.kind == "circuit":
                cell = max(2, fill.cells)
                gx, gy = int(math.floor((x - x0) / cell)), int(math.floor((y - y0) / cell))
                trace = _hash01(seed, gx, gy)
                on_line = (x - x0) % cell < 1 or (y - y0) % cell < 1
                spark = trace > 0.86 and ((x - x0) % cell < 3 or (y - y0) % cell < 3)
                colour = colour2 if on_line or spark else fill.colour
            elif fill.kind == "halftone":
                cell = max(2, fill.cells)
                dx = abs((x - x0) % cell - cell / 2.0)
                dy = abs((y - y0) % cell - cell / 2.0)
                radius = cell * (0.10 + 0.40 * (1.0 - (y - y0) / h))
                colour = colour2 if dx * dx + dy * dy <= radius * radius else fill.colour
            elif fill.kind == "camo":
                cell = max(1, fill.cells)
                gx, gy = (x - x0) // cell, (y - y0) // cell
                n = (_hash01(seed, gx, gy) * 0.55
                     + _hash01(seed + 5, gx * 2, gy * 3) * 0.30
                     + _hash01(seed + 11, gx * 5, gy * 7) * 0.15)
                colour = mix(fill.colour, colour2, 1.0 if n > 0.58 else 0.0)
            elif fill.kind == "hologram":
                cell = max(2, fill.cells)
                scan = 0.25 if (y - y0) % cell < max(1, cell // 2) else 0.5
                shimmer = 0.5 + 0.5 * math.sin(
                    (x - x0) / w * 12.0 + (y - y0) / h * 5.0
                    + t * fill.speed * 6.283185307179586)
                colour = mix(fill.colour, colour2, min(1.0, scan + shimmer * 0.35))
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
