"""Fills: flat colour, measured profiles and brushed metal."""

from __future__ import annotations

import math

from .field import Field, clamp, luma, mix, rnd
from .model import Fill, Rect, Transparent


def is_transparent(rgb, spec: Transparent) -> bool:
    """True when this pixel should be keyed out of the painted layer."""
    if spec.luma is not None:
        value = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]
        if spec.luma[0] <= value <= spec.luma[1]:
            return True
    tolerance = max(0, spec.tolerance)
    for colour in spec.colours:
        if (abs(rgb[0] - colour[0]) <= tolerance
                and abs(rgb[1] - colour[1]) <= tolerance
                and abs(rgb[2] - colour[2]) <= tolerance):
            return True
    for low, high in spec.ranges:
        if (low[0] <= rgb[0] <= high[0]
                and low[1] <= rgb[1] <= high[1]
                and low[2] <= rgb[2] <= high[2]):
            return True
    return False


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


def plasma_colour(u: float, v: float, t: float, speed: float,
                  terms: int = 15, freq_x: float = 1.0,
                  freq_y: float = 1.3, phase: float = 0.0) -> float:
    """Demoscene plasma with selectable sine terms."""
    wave = t * speed * 6.283185307179586 + phase
    value = 0.0
    count = 0
    if terms & 1:
        value += math.sin(u * freq_x + wave)
        count += 1
    if terms & 2:
        value += math.sin(v * freq_y - wave * 0.8)
        count += 1
    if terms & 4:
        value += math.sin((u + v) * 0.7 + wave * 1.4)
        count += 1
    if terms & 8:
        value += math.sin(math.hypot(u - 4.0, v - 4.0) * 1.2 - wave)
        count += 1
    if count == 0:
        return 0.5
    return (value / count + 1.0) / 2.0


def _noise2(seed: int, x: float, y: float) -> float:
    ix, iy = int(math.floor(x)), int(math.floor(y))
    fx, fy = x - ix, y - iy
    sx, sy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a = rnd(seed + ix * 374761, iy * 668265)
    b = rnd(seed + (ix + 1) * 374761, iy * 668265)
    c = rnd(seed + ix * 374761, (iy + 1) * 668265)
    d = rnd(seed + (ix + 1) * 374761, (iy + 1) * 668265)
    return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy


def _fbm(seed: int, x: float, y: float, scale: float, octaves: int,
         roughness: float) -> float:
    total, amplitude, norm = 0.0, 1.0, 0.0
    frequency = 1.0
    for _ in range(max(1, octaves)):
        total += _noise2(seed, x / scale * frequency, y / scale * frequency) * amplitude
        norm += amplitude
        amplitude *= max(0.05, min(0.95, roughness))
        frequency *= 2.0
    return total / max(1e-6, norm)


def _voronoi(seed: int, x: float, y: float, scale: float):
    gx, gy = math.floor(x / scale), math.floor(y / scale)
    best, second, best_id = 1e9, 1e9, 0
    for oy in (-1, 0, 1):
        for ox in (-1, 0, 1):
            cx, cy = gx + ox, gy + oy
            px = (cx + rnd(seed + cx * 31, cy * 17 + 3)) * scale
            py = (cy + rnd(seed + cx * 17, cy * 31 + 7)) * scale
            d = math.hypot(x - px, y - py)
            if d < best:
                second, best, best_id = best, d, cx * 92821 + cy * 68917
            elif d < second:
                second = d
    return best, second, best_id


def _mod(value: float, step: float) -> float:
    return value - math.floor(value / step) * step


def _hash01(seed: int, a: int, b: int = 0) -> float:
    return rnd(seed + a * 7919, b * 104729)


def _ramp_colour(ramp, colour, table):
    start = max(0, min(255, ramp.start))
    length = max(1, min(256 - start, ramp.length))
    t = max(0.0, min(1.0, luma(colour) / 255.0))
    first = table.to_rgb(start)
    last = table.to_rgb(start + length - 1)
    if luma(first) >= luma(last):
        t = 1.0 - t
    if ramp.reverse:
        t = 1.0 - t
    index = start + int(round(t * (length - 1)))
    return table.to_rgb(max(0, min(255, index)))


def paint(field: Field, mask: bytearray, fill: Fill, box: Rect, seed: int,
          frame: int = 0, frames: int = 1, table=None) -> None:
    if fill.kind == "none":
        return
    if fill.seed:
        seed = fill.seed
    x0, y0, x1, y1 = box
    w = max(1, x1 - x0)
    h = max(1, y1 - y0)
    colour2 = fill.colour2
    colour3 = fill.colour3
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
                             plasma_colour(u, v, t, fill.speed, fill.terms,
                                           fill.freq_x, fill.freq_y,
                                           fill.phase))
            elif fill.kind == "panels":
                cell = max(4, fill.cells)
                px, py = x + fill.offset_x, y + fill.offset_y
                row = py // cell
                shift = cell // 2 if row % 2 else 0
                col = (px + shift) // cell
                lx, ly = (px + shift) % cell, py % cell
                shade = rnd(seed + col * 13, row * 29)
                colour = mix(fill.colour, colour2, 0.22 + shade * 0.72)
                if lx < 1 or ly < 1:
                    colour = mix(colour, fill.colour3, 0.8)
                elif lx < 2 or ly < 2:
                    colour = mix(colour, colour2, 0.4)
                if (lx - 2) ** 2 + (ly - 2) ** 2 <= 1.5:
                    colour = mix(colour, colour2, 0.85)
                elif (lx - (cell - 3)) ** 2 + (ly - (cell - 3)) ** 2 <= 1.5:
                    colour = mix(colour, colour3, 0.6)
            elif fill.kind == "vent":
                cell = max(4, fill.cells)
                px, py = x + fill.offset_x, y + fill.offset_y
                band = py % cell
                if band < cell * 0.58:
                    f = 0.35 + 0.4 * (1.0 - band / (cell * 0.58))
                    colour = mix(fill.colour, colour2, f)
                    if band < 1:
                        colour = mix(colour, colour2, 0.6)
                    elif band > cell * 0.45:
                        colour = mix(colour, fill.colour3, 0.45)
                else:
                    colour = mix(fill.colour3, fill.colour, 0.35)
                if px % max(cell * 2, 8) < 2:
                    colour = mix(colour, fill.colour3, 0.7)
            elif fill.kind == "pipes":
                cell = max(4, fill.cells)
                px, py = x + fill.offset_x, y + fill.offset_y
                period = cell * 2
                local = px % period
                if local < cell:
                    f = local / max(1, cell - 1)
                    shade = math.sin(f * 3.141592653589793)
                    colour = mix(fill.colour, colour2, 0.18 + shade * 0.8)
                    if 0.25 < f < 0.4:
                        colour = mix(colour, colour3, 0.55)
                    elif f > 0.82:
                        colour = mix(colour, fill.colour3, 0.6)
                else:
                    colour = mix(fill.colour3, fill.colour, 0.3)
                if py % max(cell * 3, 10) < 2:
                    colour = mix(colour, colour2, 0.55)
            elif fill.kind == "grate":
                cell = max(4, fill.cells)
                px, py = x + fill.offset_x, y + fill.offset_y
                lx, ly = px % cell, py % cell
                if lx < 2 or ly < 2:
                    colour = mix(fill.colour, colour2, 0.55)
                    if lx == 0 or ly == 0:
                        colour = mix(colour, colour2, 0.75)
                else:
                    colour = mix(fill.colour3, fill.colour, 0.25)
            elif fill.kind == "hexPlate":
                cell = max(4, fill.cells)
                px, py = x + fill.offset_x, y + fill.offset_y
                row = py // cell
                offset = cell // 2 if row % 2 else 0
                col = (px + offset) // cell
                cx = col * cell - offset + cell / 2
                cy = row * cell + cell / 2
                radius = math.hypot(px + 0.5 - cx, py + 0.5 - cy)
                shade = rnd(seed + col * 11, row * 23)
                colour = mix(fill.colour, colour2, 0.2 + shade * 0.75)
                if radius > cell * 0.43:
                    colour = mix(colour, fill.colour3, 0.8)
                elif radius > cell * 0.35:
                    colour = mix(colour, colour2, 0.35)
                if radius < 1.8:
                    colour = mix(colour, colour2, 0.8)
            elif fill.kind == "concrete":
                px, py = x + fill.offset_x, y + fill.offset_y
                n = _fbm(seed + 81, px, py, max(2.0, fill.cells), fill.octaves,
                         fill.roughness)
                colour = mix(fill.colour, colour2,
                             max(0.0, min(1.0, n * fill.contrast)))
                pores = _fbm(seed + 83, px, py, max(2.0, fill.cells) * 1.9,
                             2, 0.6)
                if pores > 0.72:
                    colour = mix(colour, fill.colour3, 0.7)
                elif pores < 0.16:
                    colour = mix(colour, colour2, 0.35)
                cracks = _fbm(seed + 85, px, py, max(2.0, fill.cells) * 3.1,
                              2, 0.55)
                if abs(cracks - 0.5) < 0.025:
                    colour = mix(colour, fill.colour3, 0.75)
            elif fill.kind == "steel":
                px, py = x + fill.offset_x, y + fill.offset_y
                grain = _fbm(seed + 87, px, py, max(1.0, fill.cells), 3, 0.5)
                streak = 0.5 + 0.5 * math.sin((py + grain * 5.0) * 0.75)
                colour = mix(fill.colour, colour2,
                             0.18 + streak * 0.58 + grain * 0.18)
                scuff = rnd(seed + px * 13, py * 29)
                if scuff > 0.965:
                    colour = mix(colour, fill.colour3, 0.65)
            elif fill.kind == "paletteBands":
                cell = max(2, fill.cells)
                offset = int(t * fill.speed * cell * 4)
                band = ((x + fill.offset_x + y + fill.offset_y + offset) // cell) % 3
                colour = [fill.colour, colour2, fill.colour3][band]
            elif fill.kind == "colorPulse":
                pulse = 0.5 + 0.5 * math.sin(t * fill.speed * 6.283185307179586 + fill.phase)
                colour = mix(fill.colour, colour2, pulse)
            elif fill.kind == "mosaicShift":
                cell = max(2, fill.cells)
                sx = x + fill.offset_x + int(t * fill.speed * cell * 2)
                sy = y + fill.offset_y - int(t * fill.speed * cell * 2)
                pick = int(_fbm(seed + 71, sx // cell, sy // cell, 1.0, 1, 0.5) * 3) % 3
                colour = [fill.colour, colour2, fill.colour3][pick]
            elif fill.kind == "hatchFlow":
                cell = max(2, fill.cells)
                band = ((x + fill.offset_x + y + fill.offset_y
                         + int(t * fill.speed * 24)) // cell) % 3
                colour = [fill.colour, colour2, fill.colour3][band]
            elif fill.kind == "dotWave":
                cell = max(2, fill.cells)
                cx = (x + fill.offset_x - x0) % cell - cell / 2.0
                cy = (y + fill.offset_y - y0) % cell - cell / 2.0
                phase = 0.5 + 0.5 * math.sin((x + fill.offset_x + y + fill.offset_y) * 0.2
                                             + t * fill.speed * 6.283185307179586)
                radius = cell * (0.12 + phase * 0.32)
                colour = colour2 if cx * cx + cy * cy <= radius * radius else fill.colour
            elif fill.kind == "paletteNoise":
                n = _fbm(seed + 73, x + fill.offset_x + t * fill.speed * 20,
                         y + fill.offset_y, max(2.0, fill.cells),
                         fill.octaves, fill.roughness)
                index = 0 if n < 0.36 else 1 if n < 0.66 else 2
                colour = [fill.colour, colour2, fill.colour3][index]
            elif fill.kind == "damage":
                n = _fbm(seed + 61, x, y, max(1.0, fill.cells), fill.octaves,
                         fill.roughness)
                damaged = mix(fill.colour, colour2, n)
                pits = _fbm(seed + 67, x, y, max(1.0, fill.cells) * 1.8,
                            fill.octaves, fill.roughness)
                if pits > 0.62:
                    damaged = mix(damaged, fill.colour3, 0.85)
                elif pits > 0.55:
                    damaged = mix(damaged, colour2, 0.55)
                colour = damaged
            elif fill.kind == "rock":
                n = _fbm(seed, x, y, max(1.0, fill.cells), fill.octaves,
                         fill.roughness)
                n = max(0.0, min(1.0, (n - 0.5) * fill.contrast + 0.5))
                colour = mix(fill.colour, colour2, n)
                crack = abs(_fbm(seed + 31, x, y, max(1.0, fill.cells) * 2.2,
                                 fill.octaves, fill.roughness) - 0.5)
                if crack < 0.035:
                    colour = mix(colour, fill.colour3, 0.85)
                if n > 0.82:
                    colour = mix(colour, fill.colour3, 0.35)
            elif fill.kind == "lava":
                phase = t * fill.speed * 6.283185307179586
                warp = _fbm(seed + 5, x, y, max(1.0, fill.cells) * 2.0,
                            fill.octaves, fill.roughness) * fill.warp * 10.0
                u = x / max(1.0, fill.cells) + warp
                v = y / max(1.0, fill.cells) - warp * 0.7
                n = (math.sin(u + phase) + math.sin(v * 1.4 - phase * 0.8)
                     + math.sin((u + v) * 0.7 + phase * 1.5)) / 3.0
                n = max(0.0, min(1.0, (n + 1.0) / 2.0))
                colour = mix(fill.colour, colour2, n ** 1.4)
                if n > 0.72:
                    colour = mix(colour, fill.colour3,
                                 min(1.0, (n - 0.72) * 3.2))
            elif fill.kind == "magma":
                n = _fbm(seed + 9, x, y, max(1.0, fill.cells), fill.octaves,
                         fill.roughness)
                crust = max(0.0, min(1.0, (n - 0.5) * fill.contrast + 0.5))
                colour = mix(fill.colour, colour2, crust * 0.55)
                crack = abs(_fbm(seed + 19, x, y, max(1.0, fill.cells) * 3.0,
                                 fill.octaves, fill.roughness) - 0.5)
                if crack < 0.028 + 0.006 * math.sin(t * fill.speed * 6.283185307179586):
                    colour = mix(fill.colour3, colour2, 0.35 + 0.65 * crust)
            elif fill.kind == "ice":
                d1, d2, cid = _voronoi(seed + 3, x, y, max(2.0, fill.cells))
                facet = rnd(seed + 23, cid)
                colour = mix(fill.colour, colour2, 0.25 + facet * 0.65)
                edge = d2 - d1
                if edge < 0.8:
                    colour = mix(colour, fill.colour3, 0.8 - edge * 0.7)
            elif fill.kind == "crystal":
                d1, d2, cid = _voronoi(seed + 7, x, y, max(2.0, fill.cells))
                facet = rnd(seed + 41, cid)
                band = 0.5 + 0.5 * math.sin(facet * 24.0 + (x + y) * 0.08)
                colour = mix(fill.colour, colour2, 0.2 + band * 0.75)
                if d2 - d1 < 0.9:
                    colour = mix(colour, fill.colour3, 0.85)
            elif fill.kind == "metal":
                grain = _fbm(seed + 13, x, y, max(1.0, fill.cells),
                             fill.octaves, fill.roughness)
                streak = 0.5 + 0.5 * math.sin((y + grain * 12.0) * 0.9)
                f = streak * 0.65 + grain * 0.35
                colour = mix(fill.colour, colour2, f)
                if grain > 0.78:
                    colour = mix(colour, fill.colour3, 0.35)
            elif fill.kind == "rust":
                grain = _fbm(seed + 17, x, y, max(1.0, fill.cells),
                             fill.octaves, fill.roughness)
                streak = 0.5 + 0.5 * math.sin((y + grain * 9.0) * 0.8)
                rust_colour = mix(fill.colour, colour2,
                                  streak * 0.55 + grain * 0.25)
                patch = _fbm(seed + 29, x, y, max(1.0, fill.cells) * 1.7,
                             fill.octaves, fill.roughness)
                if patch > 0.58:
                    rust_colour = mix(rust_colour, fill.colour3,
                                      min(1.0, (patch - 0.58) * 2.4))
                colour = rust_colour
            elif fill.kind == "sand":
                n = _fbm(seed + 37, x, y, max(1.0, fill.cells), fill.octaves,
                         fill.roughness)
                ridge = 0.5 + 0.5 * math.sin((x * 0.08 + n * 8.0) * 3.0)
                f = 0.35 + n * 0.5 + ridge * 0.15
                colour = mix(fill.colour, colour2, max(0.0, min(1.0, f)))
            elif fill.kind == "marble":
                n = _fbm(seed + 43, x, y, max(1.0, fill.cells), fill.octaves,
                         fill.roughness)
                warp = _fbm(seed + 47, x * 0.5, y * 0.5, max(1.0, fill.cells),
                            fill.octaves, fill.roughness) * 12.0
                vein = abs(math.sin((x + y * 0.45 + warp) * 0.12 + n * 4.0))
                colour = mix(fill.colour, colour2, vein ** 3)
                if vein < 0.10:
                    colour = mix(colour, fill.colour3, 0.8)
            elif fill.kind == "water":
                phase = t * fill.speed * 6.283185307179586
                u = x / max(1.0, fill.cells)
                v = y / max(1.0, fill.cells)
                n = (math.sin(u * 2.2 + phase) + math.sin(v * 2.7 - phase * 0.8)
                     + math.sin((u + v) * 1.7 + phase * 1.3)) / 3.0
                f = 0.5 + 0.5 * n
                colour = mix(fill.colour, colour2, f)
                if abs(n) > 0.72:
                    colour = mix(colour, fill.colour3, 0.55)
            elif fill.kind == "checker":
                cell = max(1, fill.cells)
                cell_colour = (colour2 if ((x + fill.offset_x - x0) // cell
                                           + (y + fill.offset_y - y0) // cell) % 2
                               else fill.colour)
                colour = cell_colour
            elif fill.kind == "stripes":
                angle = math.radians(fill.angle)
                u = ((x + fill.offset_x - x0) * math.cos(angle)
                     + (y + fill.offset_y - y0) * math.sin(angle))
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
            if fill.pulse:
                lum = max(0.0, min(1.0, (0.299 * colour[0] + 0.587 * colour[1]
                                         + 0.114 * colour[2]) / 255.0))
                wave = 0.5 + 0.5 * math.sin(
                    t * (0.5 + fill.speed * 0.25) * math.tau + fill.phase)
                colour = mix(colour, colour2, fill.pulse * wave * lum * lum)
            if fill.mode == "palette" and fill.palette is not None and table is not None:
                ramp = fill.palette
                if fill.palette2 is not None:
                    mask_n = _fbm(seed + 991, x, y,
                                  max(2.0, fill.cells) * 2.0, 2, 0.5)
                    if mask_n > fill.split:
                        ramp = fill.palette2
                colour = _ramp_colour(ramp, colour, table)
            if fill.brushed and fill.kind != "brushed":
                jitter = (rnd(seed + x * 7, y * 131) - 0.5) * fill.brushed * 255
                colour = (colour[0] + jitter, colour[1] + jitter, colour[2] + jitter)
            field.rgb[base + x] = [clamp(c) for c in colour]


def sample(field: Field, x: int, y: int) -> tuple[float, float, float]:
    px = field.get(x, y)
    return (px[0], px[1], px[2])


def is_light(rgb) -> bool:
    return luma(rgb) > 232
