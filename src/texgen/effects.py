"""Whole-canvas effects, applied in manifest order between paint ops."""

from __future__ import annotations

import array
import math

from .field import Field, clamp, luma, mix, rnd
from .model import (
    Alpha, Bevel, BevelTiles, GridTiles, HexTiles, Blur, Contrast,
                    Dither, Duotone, Edges, Emboss, Glow, Grain, Lines,
                    Sharpen, Tint, Vignette, Shots, Scratches, Stains, Blood,
                    Tile, PaletteShift, Rivets, Greeble, Shade, Rays, Scanlines,
                    Glitch, Shadow, Feather, Starfield, Bezel)

# Brightness multipliers by distance from the diagonal groove, from the
# bevel_tiles recipe. Values below 1 darken, above 1 lighten.
BEVEL_TILES_PROFILE_A = {
    -5: 1.19, -4: 1.36, -3: 1.37, -2: 1.29, -1: 0.36,
    0: 0.19, 1: 0.78, 2: 0.74, 3: 0.81, 4: 0.81, 5: 0.76,
}
BEVEL_TILES_PROFILE_B = {
    -4: 0.82, -3: 0.60, -2: 0.60, -1: 0.60,
    0: 0.19, 1: 0.22, 2: 1.38, 3: 1.38, 4: 1.38, 5: 1.21,
}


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


def bevel_tiles(field: Field, spec: BevelTiles,
                weights: list[float] | None = None) -> None:
    """Overlay two periodic diagonal groove profiles as a diamond-tile bevel."""
    period = max(1, spec.period)
    lut_a = [1.0] * period
    lut_b = [1.0] * period
    for distance, multiplier in BEVEL_TILES_PROFILE_A.items():
        lut_a[distance % period] = multiplier
    for distance, multiplier in BEVEL_TILES_PROFILE_B.items():
        lut_b[distance % period] = multiplier
    base = max(0.0, min(254.0, spec.base))
    light_scale = base / (255.0 - base) if base < 255.0 else 0.0
    if weights is not None:
        # Mirror JS Float32Array storage so Python and TypeScript match.
        weights = array.array("f", weights).tolist()
    for y in range(field.height):
        for x in range(field.width):
            idx = y * field.width + x
            if weights is not None and weights[idx] <= 0.0:
                continue
            f = (lut_a[(x - y - spec.offset_a) % period]
                 * lut_b[(x + y - spec.offset_b) % period])
            px = field.rgb[idx]
            if f < 1.0:
                alpha = max(0.0, min(1.0, (1.0 - f) * spec.strength))
                if weights is not None:
                    alpha *= max(0.0, min(1.0, weights[idx]))
                field.set(x, y, [px[c] * (1.0 - alpha) for c in range(3)])
            else:
                alpha = max(0.0, min(1.0, (f - 1.0) * light_scale * spec.strength))
                if weights is not None:
                    alpha *= max(0.0, min(1.0, weights[idx]))
                field.set(x, y, [px[c] + (255.0 - px[c]) * alpha
                                 for c in range(3)])


def grid_tiles(field: Field, spec: GridTiles) -> None:
    """Overlay crisp rectangular slab bevels: mitred highlights, shadows, grooves."""
    period_x = max(1, spec.period_x)
    period_y = max(1, spec.period_y)
    tile_x = max(1, period_x - max(0, min(period_x - 1, spec.groove_x)))
    tile_y = max(1, period_y - max(0, min(period_y - 1, spec.groove_y)))
    for y in range(field.height):
        v = (y - spec.offset_y) % period_y
        for x in range(field.width):
            u = (x - spec.offset_x) % period_x
            white = False
            alpha = 0.0
            if u >= tile_x or v >= tile_y:
                alpha = 0.82
            else:
                inner = ((v < 1 and u <= tile_x - 1 - v)
                         or (u < 1 and v <= tile_y - 1 - u))
                outer = ((v < 3 and u <= tile_x - 1 - v)
                         or (u < 3 and v <= tile_y - 1 - u))
                if inner:
                    white, alpha = True, 0.27
                elif outer:
                    white, alpha = True, 0.13
                elif u >= tile_x - 3 or v >= tile_y - 3:
                    alpha = 0.40
                elif u >= tile_x - 5 or v >= tile_y - 5:
                    alpha = 0.18
            if alpha <= 0.0:
                continue
            alpha = max(0.0, min(1.0, alpha * spec.strength))
            px = field.rgb[y * field.width + x]
            if white:
                field.set(x, y, [px[c] + (255.0 - px[c]) * alpha
                                 for c in range(3)])
            else:
                field.set(x, y, [px[c] * (1.0 - alpha) for c in range(3)])


def hex_tiles(field: Field, spec: HexTiles) -> None:
    """Beveled hexagon/diamond tile overlay lit from the top left.

    Repeats a small flat-topped hexagon lattice (a diamond plus the short flat
    edge next to it) on a period_x x period_y lattice. Pixels near the lattice
    lines are darkened on the bottom-right side (shadows), lightened on the
    top-left side (highlights), and made nearly black along the grooves; tile
    centres stay untouched.
    """
    px = max(1, int(spec.period_x))
    py = max(1, int(spec.period_y))
    ox = float(spec.offset_x)
    oy = float(spec.offset_y)
    groove = max(0.0, float(spec.groove))
    inner = max(groove, float(spec.inner))
    outer = max(inner, float(spec.outer))
    strength = max(0.0, min(1.0, float(spec.strength)))
    highlight = max(0.0, float(spec.highlight))
    shadow = max(0.0, float(spec.shadow))
    points = (
        ((8.0, 0.0), (16.0, 8.0)),
        ((16.0, 8.0), (8.0, 16.0)),
        ((8.0, 16.0), (0.0, 8.0)),
        ((0.0, 8.0), (8.0, 0.0)),
        ((16.0, 8.0), (24.0, 8.0)),
    )
    base = []
    for (ax, ay), (bx, by) in points:
        abx, aby = bx - ax, by - ay
        base.append((ax, ay, abx, aby,
                     1.0 / max(1e-12, abx * abx + aby * aby)))

    for y in range(field.height):
        cj = math.floor((y - oy) / py)
        for x in range(field.width):
            ci = math.floor((x - ox) / px)
            best = 1e30
            vx = vy = 0.0
            for di in (-1, 0, 1):
                cell_x = ox + (ci + di) * px + 0.5
                for dj in (-1, 0, 1):
                    cell_y = oy + (cj + dj) * py
                    for ax, ay, abx, aby, inv in base:
                        sx = cell_x + ax
                        sy = cell_y + ay
                        t = ((x - sx) * abx + (y - sy) * aby) * inv
                        if t < 0.0:
                            t = 0.0
                        elif t > 1.0:
                            t = 1.0
                        ex = sx + t * abx - x
                        ey = sy + t * aby - y
                        d2 = ex * ex + ey * ey
                        if d2 < best:
                            best = d2
                            vx, vy = ex, ey
            d = math.sqrt(best)
            lit = -(0.5 * vx + vy) > 0.0
            if d < groove:
                white = False
                alpha = 0.82
            elif lit:
                white = True
                if d < inner:
                    alpha = 0.27 * highlight
                elif d < outer:
                    alpha = 0.13 * highlight
                else:
                    alpha = 0.0
            else:
                white = False
                if d < inner:
                    alpha = 0.40 * shadow
                elif d < outer:
                    alpha = 0.18 * shadow
                else:
                    alpha = 0.0
            if alpha <= 0.0:
                continue
            alpha = max(0.0, min(1.0, alpha * strength))
            index = y * field.width + x
            px_rgb = field.rgb[index]
            if white:
                field.rgb[index] = [
                    clamp(px_rgb[c] + (255.0 - px_rgb[c]) * alpha)
                    for c in range(3)]
            else:
                field.rgb[index] = [clamp(px_rgb[c] * (1.0 - alpha))
                                    for c in range(3)]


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


def alpha(indices: bytearray, spec: Alpha, width: int,
          mask: list[float] | None = None) -> None:
    for x0, y0, x1, y1 in spec.rects:
        for y in range(y0, y1):
            base = y * width
            for x in range(x0, x1):
                indices[base + x] = spec.index
    if mask is not None:
        for index, value in enumerate(mask):
            on = value > 0.5
            if spec.mask_invert:
                on = not on
            if on:
                indices[index] = spec.index


def blur(field: Field, spec: Blur,
         mask: list[float] | None = None) -> None:
    radius = max(0, spec.radius)
    if radius == 0:
        return
    # Mirror JS Float32Array mask storage so Python and TypeScript produce
    # identical bytes.
    weights = (None if mask is None
               else array.array("f", mask).tolist())
    for _ in range(max(1, spec.passes)):
        source = [list(px) for px in field.rgb]
        source_weights = (
            None if weights is None
            else [max(0.0, min(1.0, float(value))) for value in weights])
        next_weights = None if source_weights is None else [0.0] * len(weights)
        w, h = field.width, field.height
        for y in range(h):
            for x in range(w):
                sums = [0, 0, 0]
                weight_sum = 0.0
                count = 0
                for oy in range(-radius, radius + 1):
                    yy = min(h - 1, max(0, y + oy))
                    for ox in range(-radius, radius + 1):
                        xx = min(w - 1, max(0, x + ox))
                        at = yy * w + xx
                        px = source[at]
                        sums[0] += px[0]
                        sums[1] += px[1]
                        sums[2] += px[2]
                        if source_weights is not None:
                            weight_sum += source_weights[at]
                        count += 1
                blurred = [sums[0] // count, sums[1] // count,
                           sums[2] // count]
                index = y * w + x
                if source_weights is None:
                    field.rgb[index] = blurred
                    continue
                weight = weight_sum / count
                next_weights[index] = weight
                own = source[index]
                if weight <= 0:
                    field.rgb[index] = own
                elif weight >= 1:
                    field.rgb[index] = blurred
                else:
                    field.rgb[index] = [
                        clamp(own[c] + (blurred[c] - own[c]) * weight)
                        for c in range(3)]
        weights = (None if next_weights is None
                   else array.array("f", next_weights).tolist())


def sharpen(field: Field, spec: Sharpen) -> None:
    source = [list(px) for px in field.rgb]
    w, h = field.width, field.height
    for y in range(h):
        for x in range(w):
            own = source[y * w + x]
            total = [0, 0, 0]
            count = 0
            for oy in (-1, 0, 1):
                yy = min(h - 1, max(0, y + oy))
                for ox in (-1, 0, 1):
                    if ox == 0 and oy == 0:
                        continue
                    xx = min(w - 1, max(0, x + ox))
                    px = source[yy * w + xx]
                    total[0] += px[0]
                    total[1] += px[1]
                    total[2] += px[2]
                    count += 1
            avg = [total[0] / count, total[1] / count, total[2] / count]
            field.rgb[y * w + x] = [clamp(own[c] + (own[c] - avg[c]) * spec.amount)
                                    for c in range(3)]


def tint(field: Field, spec: Tint) -> None:
    amount = max(0.0, min(1.0, spec.amount))
    for index, px in enumerate(field.rgb):
        field.rgb[index] = [clamp(px[c] + (spec.colour[c] - px[c]) * amount)
                            for c in range(3)]


def duotone(field: Field, spec: Duotone) -> None:
    for index, px in enumerate(field.rgb):
        f = max(0.0, min(1.0, luma(px) / 255.0))
        field.rgb[index] = [clamp(spec.colour[c] + (spec.colour2[c] - spec.colour[c]) * f)
                            for c in range(3)]


def contrast(field: Field, spec: Contrast) -> None:
    factor = 1.0 + spec.amount
    for index, px in enumerate(field.rgb):
        field.rgb[index] = [clamp(128 + (px[c] - 128) * factor) for c in range(3)]


def emboss(field: Field, spec: Emboss) -> None:
    source = [list(px) for px in field.rgb]
    w, h = field.width, field.height
    for y in range(h):
        for x in range(w):
            left = source[y * w + max(0, x - 1)]
            right = source[y * w + min(w - 1, x + 1)]
            up = source[max(0, y - 1) * w + x]
            down = source[min(h - 1, y + 1) * w + x]
            delta = ((luma(left) + luma(up)) - (luma(right) + luma(down))) * spec.strength
            px = source[y * w + x]
            field.rgb[y * w + x] = [clamp(px[c] + delta) for c in range(3)]


def edges(field: Field, spec: Edges) -> None:
    source = [list(px) for px in field.rgb]
    w, h = field.width, field.height
    for y in range(h):
        for x in range(w):
            here = luma(source[y * w + x])
            left = luma(source[y * w + max(0, x - 1)])
            up = luma(source[max(0, y - 1) * w + x])
            if abs(here - left) + abs(here - up) >= spec.threshold:
                field.rgb[y * w + x] = list(spec.colour)


def dither(field: Field, spec: Dither) -> None:
    levels = max(2, spec.levels)
    bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
    step = 255.0 / (levels - 1)
    for y in range(field.height):
        for x in range(field.width):
            shift = (bayer[y % 4][x % 4] / 16.0 - 0.5) * step
            field.rgb[y * field.width + x] = [
                clamp(round((px + shift) / step) * step)
                for px in field.rgb[y * field.width + x]
            ]


def vignette(field: Field, spec: Vignette) -> None:
    cx, cy = field.width / 2.0, field.height / 2.0
    maxd = max(1.0, (cx * cx + cy * cy) ** 0.5)
    for y in range(field.height):
        for x in range(field.width):
            d = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5 / maxd
            f = max(0.0, 1.0 - spec.amount * d * d)
            px = field.rgb[y * field.width + x]
            field.rgb[y * field.width + x] = [
                clamp(px[c] * f + spec.colour[c] * (1 - f)) for c in range(3)
            ]


def shade(field: Field, spec: Shade) -> None:
    """Blend toward ``colour`` from one screen edge over ``falloff`` height."""
    amount = max(0.0, min(1.0, spec.amount))
    falloff = max(1e-6, spec.falloff)
    power = max(0.01, spec.power)
    h = max(1, field.height)
    for y in range(field.height):
        u = y / h if spec.edge == "top" else 1.0 - y / h
        f = max(0.0, 1.0 - min(1.0, u / falloff) ** power) * amount
        if f <= 0.0:
            continue
        base = y * field.width
        for x in range(field.width):
            px = field.rgb[base + x]
            field.rgb[base + x] = [
                clamp(px[c] + (spec.colour[c] - px[c]) * f) for c in range(3)]


def glow(field: Field, spec: Glow,
         mask: list[float] | None = None) -> None:
    radius = max(1, spec.radius)
    threshold = spec.threshold
    falloff = max(1e-6, spec.falloff)
    source = [list(px) for px in field.rgb]
    w, h = field.width, field.height
    for y in range(h):
        for x in range(w):
            total = 0.0
            count = 0
            for oy in range(-radius, radius + 1):
                yy = min(h - 1, max(0, y + oy))
                for ox in range(-radius, radius + 1):
                    xx = min(w - 1, max(0, x + ox))
                    total += max(0.0, luma(source[yy * w + xx]) - threshold)
                    count += 1
            strength = total / count / falloff * spec.amount
            if mask is not None:
                strength *= mask[y * w + x]
            if strength > 0:
                px = source[y * w + x]
                field.rgb[y * w + x] = [clamp(px[c] + spec.colour[c] * strength)
                                        for c in range(3)]


def warp(field: Field, spec: Warp) -> None:
    from .fills import _fbm

    source = [list(px) for px in field.rgb]
    w, h = field.width, field.height
    for y in range(h):
        for x in range(w):
            dx = (_fbm(spec.seed, x, y, max(1.0, spec.scale), 3, 0.5) - 0.5) * spec.amount * 2
            dy = (_fbm(spec.seed + 17, x, y, max(1.0, spec.scale), 3, 0.5) - 0.5) * spec.amount * 2
            sx = min(w - 1, max(0, int(x + dx)))
            sy = min(h - 1, max(0, int(y + dy)))
            field.rgb[y * w + x] = list(source[sy * w + sx])


def soften(field: Field, spec: Soften) -> None:
    w, h = field.width, field.height
    amount = max(0.0, min(1.0, spec.amount))
    for _ in range(max(1, spec.passes)):
        source = [list(px) for px in field.rgb]
        for y in range(h):
            for x in range(w):
                total = [0.0, 0.0, 0.0]
                count = 0
                for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                    if 0 <= ny < h and 0 <= nx < w:
                        px = source[ny * w + nx]
                        total[0] += px[0]; total[1] += px[1]; total[2] += px[2]
                        count += 1
                if not count:
                    continue
                px = source[y * w + x]
                field.rgb[y * w + x] = [
                    clamp(px[c] + (total[c] / count - px[c]) * amount)
                    for c in range(3)]


def striate(field: Field, spec: Striate, seed: int) -> None:
    """Add soft directional streaks on top of the existing surface.

    Unlike a stripes fill this never replaces the mottling: it only adds or
    subtracts a few luminance levels, so concrete keeps its grain and metal
    keeps its dirt.
    """
    from .fills import _fbm

    w, h = field.width, field.height
    angle = math.radians(spec.angle)
    ca, sa = math.cos(angle), math.sin(angle)
    period = max(2, spec.period)
    amount = spec.amount
    contrast = max(0.2, spec.contrast)
    for y in range(h):
        for x in range(w):
            u = x * ca + y * sa
            wobble = _fbm(spec.seed + 91, x, y, max(2.0, period * 0.5),
                          2, 0.55) - 0.5
            value = math.sin((u + wobble * period * max(0.0, spec.scale))
                             / period * 6.283185307179586)
            value = (0.5 + 0.5 * value) ** contrast * 2.0 - 1.0
            delta = value * amount
            index = y * w + x
            if delta:
                px = field.rgb[index]
                field.rgb[index] = [clamp(px[c] + delta) for c in range(3)]


def rays(field: Field, spec: Rays) -> None:
    """Paint straight radial energy veins with a soft glow and branches."""
    w, h = field.width, field.height
    if spec.origin is not None:
        ox, oy = spec.origin
    else:
        ox, oy = w / 2.0, h / 2.0
    core = [0.0] * (w * h)
    glow = [0.0] * (w * h)
    radius = max(0.5, spec.glow_radius)

    def stamp(x0, y0, x1, y1, s0, s1, width):
        pad = radius + width + 1.0
        bx0 = max(0, int(math.floor(min(x0, x1) - pad)))
        bx1 = min(w - 1, int(math.ceil(max(x0, x1) + pad)))
        by0 = max(0, int(math.floor(min(y0, y1) - pad)))
        by1 = min(h - 1, int(math.ceil(max(y0, y1) + pad)))
        dx, dy = x1 - x0, y1 - y0
        seg2 = dx * dx + dy * dy
        if seg2 < 1e-9:
            return
        for py in range(by0, by1 + 1):
            for px in range(bx0, bx1 + 1):
                t = ((px - x0) * dx + (py - y0) * dy) / seg2
                t = max(0.0, min(1.0, t))
                qx, qy = x0 + dx * t, y0 + dy * t
                d = math.hypot(px - qx, py - qy)
                strength = s0 + (s1 - s0) * t
                idx = py * w + px
                if d <= width + 0.55:
                    v = strength * max(0.0, 1.0 - d / (width + 0.55))
                    if v > core[idx]:
                        core[idx] = v
                if d < radius:
                    g = strength * (1.0 - d / radius) ** 2 * spec.glow_amount
                    if g > glow[idx]:
                        glow[idx] = g

    count = max(0, spec.count)
    for i in range(count):
        ang = (2.0 * math.pi * (i + (rnd(spec.seed, i * 17 + 1) - 0.5)
                                * 2.0 * spec.jitter) / max(1, count))
        length = spec.length * (0.55 + 0.45 * rnd(spec.seed, i * 17 + 2))
        ca, sa = math.cos(ang), math.sin(ang)
        sx0, sy0 = ox + spec.start * ca, oy + spec.start * sa
        ex, ey = ox + (spec.start + length) * ca, oy + (spec.start + length) * sa
        stamp(sx0, sy0, ex, ey, 1.0, max(0.0, spec.falloff), spec.width)
        if rnd(spec.seed, i * 17 + 5) < spec.branch:
            frac = 0.28 + 0.34 * rnd(spec.seed, i * 17 + 6)
            bx, by = ox + (spec.start + length * frac) * ca, oy + (spec.start + length * frac) * sa
            side = 1.0 if rnd(spec.seed, i * 17 + 7) < 0.5 else -1.0
            ba = ang + side * (0.5 + 0.45 * rnd(spec.seed, i * 17 + 8))
            blen = length * (0.24 + 0.30 * rnd(spec.seed, i * 17 + 9))
            s_mid = 1.0 - (1.0 - spec.falloff) * frac
            s_end = max(0.0, spec.falloff * 0.85)
            stamp(bx, by, bx + blen * math.cos(ba), by + blen * math.sin(ba),
                  s_mid, s_end, spec.width * 0.85)
        # glowing tip
        tip_x, tip_y = ex, ey
        for py in range(max(0, int(math.floor(tip_y - 3))), min(h, int(math.ceil(tip_y + 3)) + 1)):
            for px in range(max(0, int(math.floor(tip_x - 3))), min(w, int(math.ceil(tip_x + 3)) + 1)):
                d = math.hypot(px - tip_x, py - tip_y)
                idx = py * w + px
                if d <= 1.6:
                    v = 0.55 * (1.0 - d / 1.8)
                    if v > core[idx]:
                        core[idx] = v
                if d < radius:
                    g = 0.55 * (1.0 - d / radius) ** 2 * spec.glow_amount
                    if g > glow[idx]:
                        glow[idx] = g

    for idx in range(w * h):
        px = field.rgb[idx]
        g = glow[idx]
        if g > 0.0:
            field.rgb[idx] = [clamp(px[c] + spec.glow[c] * g) for c in range(3)]
            px = field.rgb[idx]
        v = core[idx]
        if v > 0.0:
            f = max(0.0, min(1.0, v))
            field.rgb[idx] = [clamp(px[c] + (spec.colour[c] - px[c]) * f)
                              for c in range(3)]


def scanlines(field: Field, spec: Scanlines) -> None:
    amount = max(0.0, min(1.0, spec.amount))
    period = max(2, spec.period)
    for y in range(field.height):
        if (y - spec.offset) % period != 0:
            continue
        base = y * field.width
        for x in range(field.width):
            px = field.rgb[base + x]
            field.rgb[base + x] = [
                clamp(px[c] + (spec.colour[c] - px[c]) * amount)
                for c in range(3)]


def glitch(field: Field, spec: Glitch) -> None:
    """Shift horizontal tear bands, optionally only inside a circular lens."""
    w, h = field.width, field.height
    if spec.origin is not None:
        ox, oy = spec.origin
    else:
        ox, oy = w / 2.0, h / 2.0
    radius = max(0.0, spec.radius)
    source = [list(px) for px in field.rgb]
    for band in spec.bands:
        y0 = max(0, min(h - 1, band.y))
        y1 = max(y0 + 1, min(h, band.y + max(1, band.height)))
        shift = int(band.shift)
        for y in range(y0, y1):
            base = y * w
            for x in range(w):
                if radius > 0.0:
                    if math.hypot(x + 0.5 - ox, y + 0.5 - oy) > radius:
                        continue
                    sx = x + shift
                    if math.hypot(sx + 0.5 - ox, y + 0.5 - oy) > radius:
                        continue
                else:
                    sx = (x + shift) % w
                if 0 <= sx < w:
                    field.rgb[base + x] = list(source[base + sx])
        # tint the top edge of the tear across the full row
        top = y0 * w
        amount = max(0.0, min(1.0, spec.highlight_amount))
        for x in range(w):
            px = field.rgb[top + x]
            field.rgb[top + x] = [
                clamp(px[c] + spec.highlight[c] * amount) for c in range(3)]


def shadow(field: Field, spec: Shadow, mask: bytearray) -> None:
    """Darken pixels outside a shape, fading linearly over `distance`."""
    w, h = field.width, field.height
    distance = max(1, int(spec.distance))
    amount = max(0.0, min(1.0, spec.amount))
    if amount <= 0.0:
        return
    inf = float(distance + 1)
    dist = [0.0 if mask[i] else inf for i in range(w * h)]
    root2 = 1.4142135623730951
    # two-pass chamfer distance transform outside the shape
    for y in range(h):
        for x in range(w):
            i = y * w + x
            if dist[i] == 0.0:
                continue
            d = dist[i]
            if x > 0:
                d = min(d, dist[i - 1] + 1.0)
            if y > 0:
                d = min(d, dist[i - w] + 1.0)
                if x > 0:
                    d = min(d, dist[i - w - 1] + root2)
                if x < w - 1:
                    d = min(d, dist[i - w + 1] + root2)
            dist[i] = d
    for y in range(h - 1, -1, -1):
        for x in range(w - 1, -1, -1):
            i = y * w + x
            if dist[i] == 0.0:
                continue
            d = dist[i]
            if x < w - 1:
                d = min(d, dist[i + 1] + 1.0)
            if y < h - 1:
                d = min(d, dist[i + w] + 1.0)
                if x < w - 1:
                    d = min(d, dist[i + w + 1] + root2)
                if x > 0:
                    d = min(d, dist[i + w - 1] + root2)
            dist[i] = d
    for i in range(w * h):
        d = dist[i]
        if d <= 0.0 or d >= distance:
            continue
        f = amount * (1.0 - d / distance)
        px = field.rgb[i]
        field.rgb[i] = [clamp(px[c] + (spec.colour[c] - px[c]) * f)
                        for c in range(3)]


def feather(field: Field, spec: Feather, mask: bytearray) -> None:
    """Soften the edge of a shape by blending its boundary band with blur."""
    w, h = field.width, field.height
    radius = max(0, int(spec.radius))
    band = max(1, int(spec.width))
    amount = max(0.0, min(1.0, spec.amount))
    if radius == 0 or amount <= 0.0:
        return
    root2 = 1.4142135623730951
    inf = float(band + 1)

    def chamfer(zeros: list[bool]) -> list[float]:
        dist = [0.0 if zeros[i] else inf for i in range(w * h)]
        for y in range(h):
            for x in range(w):
                i = y * w + x
                if dist[i] == 0.0:
                    continue
                d = dist[i]
                if x > 0:
                    d = min(d, dist[i - 1] + 1.0)
                if y > 0:
                    d = min(d, dist[i - w] + 1.0)
                    if x > 0:
                        d = min(d, dist[i - w - 1] + root2)
                    if x < w - 1:
                        d = min(d, dist[i - w + 1] + root2)
                dist[i] = d
        for y in range(h - 1, -1, -1):
            for x in range(w - 1, -1, -1):
                i = y * w + x
                if dist[i] == 0.0:
                    continue
                d = dist[i]
                if x < w - 1:
                    d = min(d, dist[i + 1] + 1.0)
                if y < h - 1:
                    d = min(d, dist[i + w] + 1.0)
                    if x < w - 1:
                        d = min(d, dist[i + w + 1] + root2)
                    if x > 0:
                        d = min(d, dist[i + w - 1] + root2)
                dist[i] = d
        return dist

    inside = [bool(mask[i]) for i in range(w * h)]
    dist_out = chamfer(inside)
    dist_in = chamfer([not flag for flag in inside])
    source = [list(px) for px in field.rgb]
    blurred = [[0.0, 0.0, 0.0] for _ in range(w * h)]
    for y in range(h):
        for x in range(w):
            sums = [0.0, 0.0, 0.0]
            count = 0
            for oy in range(-radius, radius + 1):
                yy = min(h - 1, max(0, y + oy))
                for ox in range(-radius, radius + 1):
                    xx = min(w - 1, max(0, x + ox))
                    px = source[yy * w + xx]
                    sums[0] += px[0]; sums[1] += px[1]; sums[2] += px[2]
                    count += 1
            blurred[y * w + x] = [sums[0] // count, sums[1] // count,
                                  sums[2] // count]
    for i in range(w * h):
        d = dist_in[i] if inside[i] else dist_out[i]
        if d <= 0.0 or d > band:
            continue
        f = amount * max(0.0, 1.0 - (d - 1.0) / (band + 1))
        own = source[i]
        blur = blurred[i]
        field.rgb[i] = [clamp(own[c] + (blur[c] - own[c]) * f)
                        for c in range(3)]


def starfield(field: Field, spec: Starfield) -> None:
    """Scatter deterministic point stars with rare cross flares."""
    w, h = field.width, field.height
    count = max(0, int(spec.count))
    dim_share = max(0.0, min(1.0, spec.dim_share))
    mid_share = max(0.0, min(1.0, spec.mid_share))
    warm_share = max(0.0, min(1.0, spec.warm_share))
    flare_share = max(0.0, min(1.0, spec.flare_share))
    for i in range(count):
        x = min(w - 1, max(0, int(rnd(spec.seed, i * 7 + 1) * w)))
        y = min(h - 1, max(0, int(rnd(spec.seed, i * 7 + 2) * h)))
        roll = rnd(spec.seed, i * 7 + 3)
        index = y * w + x
        if roll < dim_share:
            field.rgb[index] = [float(c) for c in spec.dim]
        elif roll < dim_share + mid_share:
            field.rgb[index] = [float(c) for c in spec.mid]
        else:
            colour = (spec.warm if rnd(spec.seed, i * 7 + 4) < warm_share
                      else spec.bright)
            field.rgb[index] = [float(c) for c in colour]
            for d, (dx, dy) in enumerate(((1, 0), (-1, 0), (0, 1), (0, -1))):
                if rnd(spec.seed, i * 31 + 11 + d) < flare_share:
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h:
                        field.rgb[ny * w + nx] = [float(c) for c in spec.mid]


def bezel(field: Field, spec: Bezel) -> None:
    """Apply diagonal bezel lighting and bright top-left edge chamfers."""
    w, h = field.width, field.height
    edge = max(0, int(spec.edge))
    edge2 = edge * 2
    for y in range(h):
        for x in range(w):
            light = 1.0 + spec.strength * (
                0.5 - (0.7 * x / w + 0.3 * y / h))
            if x < edge or y < edge:
                light += spec.highlight
            elif x < edge2 or y < edge2:
                light += spec.highlight2
            if x >= w - edge or y >= h - edge:
                light -= spec.shadow
            px = field.rgb[y * w + x]
            field.rgb[y * w + x] = [clamp(px[c] * light) for c in range(3)]


def relief(field: Field, spec: Relief) -> None:
    import math

    source = [luma(px) for px in field.rgb]
    w, h = field.width, field.height
    dx = math.cos(math.radians(spec.angle))
    dy = math.sin(math.radians(spec.angle))
    for y in range(h):
        for x in range(w):
            left = source[y * w + max(0, x - 1)]
            right = source[y * w + min(w - 1, x + 1)]
            up = source[max(0, y - 1) * w + x]
            down = source[min(h - 1, y + 1) * w + x]
            delta = ((right - left) * dx + (down - up) * dy) * spec.strength
            px = field.rgb[y * w + x]
            field.rgb[y * w + x] = [clamp(px[c] + delta) for c in range(3)]


def cracks(field: Field, spec: Cracks) -> None:
    from .fills import _voronoi

    w, h = field.width, field.height
    for y in range(h):
        for x in range(w):
            d1, d2, _ = _voronoi(spec.seed, x, y, max(2.0, spec.cells))
            if d2 - d1 < max(0.2, spec.amount * 2.2):
                px = field.rgb[y * w + x]
                field.rgb[y * w + x] = [clamp(px[c] + (spec.colour[c] - px[c]) * 0.8)
                                        for c in range(3)]


def veins(field: Field, spec: Veins) -> None:
    from .fills import _voronoi

    w, h = field.width, field.height
    for y in range(h):
        for x in range(w):
            d1, d2, _ = _voronoi(spec.seed, x, y, max(2.0, spec.cells))
            if d2 - d1 < max(0.2, spec.amount * 2.2):
                px = field.rgb[y * w + x]
                f = 0.55 + 0.45 * max(0.0, 1.0 - (d2 - d1))
                field.rgb[y * w + x] = [clamp(px[c] + (spec.colour[c] - px[c]) * f)
                                        for c in range(3)]


def erode(field: Field, spec: Erode) -> None:
    from .fills import _fbm

    w, h = field.width, field.height
    for y in range(h):
        for x in range(w):
            delta = (_fbm(spec.seed, x, y, max(1.0, spec.scale), 3, 0.55) - 0.5) * spec.amount * 255
            px = field.rgb[y * w + x]
            field.rgb[y * w + x] = [clamp(px[c] + delta) for c in range(3)]


def oxide(field: Field, spec: Oxide) -> None:
    from .fills import _fbm

    w, h = field.width, field.height
    for y in range(h):
        for x in range(w):
            n = _fbm(spec.seed, x, y, max(1.0, spec.scale), 3, 0.6)
            threshold = 1.0 - max(0.01, spec.amount)
            if n > threshold:
                f = min(1.0, (n - threshold) / max(0.01, spec.amount))
                px = field.rgb[y * w + x]
                field.rgb[y * w + x] = [clamp(px[c] + (spec.colour[c] - px[c]) * f * 0.9)
                                        for c in range(3)]


def speckle(field: Field, spec: Speckle) -> None:
    w, h = field.width, field.height
    for y in range(h):
        for x in range(w):
            r = rnd(spec.seed + x * 13, y * 29)
            if r >= spec.amount:
                continue
            colour = spec.dark if rnd(spec.seed + 7, x * 31 + y * 17) < 0.55 else spec.light
            px = field.rgb[y * w + x]
            field.rgb[y * w + x] = [clamp(px[c] + (colour[c] - px[c]) * 0.8)
                                    for c in range(3)]


def facet(field: Field, spec: Facet) -> None:
    from .fills import _voronoi

    w, h = field.width, field.height
    for y in range(h):
        for x in range(w):
            d1, d2, cid = _voronoi(spec.seed, x, y, max(2.0, spec.cells))
            shade = (rnd(spec.seed + 3, cid) - 0.5) * spec.strength * 120
            if d2 - d1 < 0.7:
                shade -= spec.strength * 35
            px = field.rgb[y * w + x]
            field.rgb[y * w + x] = [clamp(px[c] + shade) for c in range(3)]


def shots(field: Field, spec: Shots) -> None:
    import math
    from .fills import _fbm

    w, h = field.width, field.height
    for i in range(max(0, spec.count)):
        cx = int(rnd(spec.seed, i * 11 + 1) * w)
        cy = int(rnd(spec.seed, i * 11 + 2) * h)
        radius = max(1.0, spec.size * (0.45 + rnd(spec.seed, i * 11 + 3) * 0.9))
        reach = int(radius + 2)
        for y in range(max(0, cy - reach), min(h, cy + reach + 1)):
            for x in range(max(0, cx - reach), min(w, cx + reach + 1)):
                d = math.hypot(x - cx, y - cy)
                if d <= radius:
                    f = 0.85 * (1.0 - d / radius) + 0.15
                    px = field.rgb[y * w + x]
                    field.rgb[y * w + x] = [clamp(px[c] + (spec.colour[c] - px[c]) * f)
                                            for c in range(3)]
                elif d <= radius + 1.6:
                    px = field.rgb[y * w + x]
                    field.rgb[y * w + x] = [clamp(px[c] + (spec.rim[c] - px[c]) * 0.6)
                                            for c in range(3)]
        for k in range(3):
            a = rnd(spec.seed + i, k * 7 + 4) * 6.283185307179586
            length = radius * (1.2 + rnd(spec.seed + i, k * 7 + 5))
            edge = min(0.65, 0.2 + _fbm(spec.seed + i, k, 0, 4, 2, 0.5))
            field.line(cx, cy, int(cx + math.cos(a) * length),
                       int(cy + math.sin(a) * length),
                       mix(spec.colour, spec.rim, edge))


def impact(field: Field, spec: Impact) -> None:
    """Stamp wall damage clusters.

    Each stamp combines a soft irregular scorch/grime halo, an organic dark
    crater core, a broken chipped rim, radial splatter streaks and droplets,
    scattered pitting and fine radial cracks.  Positions/dimensions are fully
    deterministic; wrap=True stamps across edges so textures tile cleanly.
    """
    import math
    from .fills import _fbm

    w, h = field.width, field.height

    def smoothstep(edge0: float, edge1: float, x: float) -> float:
        t = (x - edge0) / max(1e-9, edge1 - edge0)
        t = max(0.0, min(1.0, t))
        return t * t * (3.0 - 2.0 * t)

    def wrap_delta(v: float, n: int) -> float:
        if not spec.wrap:
            return v
        if v > n * 0.5:
            v -= n
        elif v < -n * 0.5:
            v += n
        return v

    shift_x = shift_y = 0
    if spec.origin is not None:
        shift_x = int(spec.origin[0]) - int(rnd(spec.seed, 1) * w)
        shift_y = int(spec.origin[1]) - int(rnd(spec.seed, 2) * h)
    for i in range(max(0, spec.count)):
        cx = int(rnd(spec.seed, i * 29 + 1) * w) + shift_x
        cy = int(rnd(spec.seed, i * 29 + 2) * h) + shift_y
        radius = max(2.0, spec.size * (0.65 + 0.65 * rnd(spec.seed, i * 29 + 3)))
        ang = math.radians(spec.angle) + (rnd(spec.seed, i * 29 + 4) - 0.5) * 0.5
        ca, sa = math.cos(ang), math.sin(ang)
        elong = 1.0 + 0.55 * rnd(spec.seed, i * 29 + 5)
        reach = int(math.ceil(radius * max(1.5, spec.spread) * 1.35)) + 2

        nrays = max(0, int(math.floor(0.5 + spec.splat * 6)))
        rays = []
        for k in range(nrays):
            ra = rnd(spec.seed + i * 97, k * 7 + 1) * math.pi * 2
            ln = radius * (1.0 + rnd(spec.seed + i * 97, k * 7 + 2)
                           * spec.spread * 0.55)
            wd = 0.8 + rnd(spec.seed + i * 97, k * 7 + 3) * 1.7
            rays.append((math.cos(ra), math.sin(ra), ln, wd))

        ncracks = max(0, int(math.floor(0.5 + spec.cracks * 4)))
        cracks = []
        for k in range(ncracks):
            ra = rnd(spec.seed + i * 101, k * 7 + 1) * math.pi * 2
            ln = radius * (1.0 + rnd(spec.seed + i * 101, k * 7 + 2) * 1.0)
            wd = 0.45 + rnd(spec.seed + i * 101, k * 7 + 3) * 0.45
            cracks.append((math.cos(ra), math.sin(ra), ln, wd))

        npits = max(0, int(math.floor(0.5 + spec.pits * 9)))
        pits = []
        for k in range(npits):
            pa = rnd(spec.seed + i * 103, k * 7 + 1) * math.pi * 2
            pd = radius * (0.3 + math.sqrt(rnd(spec.seed + i * 103, k * 7 + 2))
                           * spec.spread * 0.65)
            pr = 0.5 + rnd(spec.seed + i * 103, k * 7 + 3) * 0.9
            pdark = 0.45 + rnd(spec.seed + i * 103, k * 7 + 4) * 0.45
            pits.append((cx + math.cos(pa) * pd, cy + math.sin(pa) * pd, pr, pdark))

        ndrops = max(0, int(math.floor(0.5 + spec.splat * 9)))
        drops = []
        for k in range(ndrops):
            da = rnd(spec.seed + i * 107, k * 7 + 1) * math.pi * 2
            dd = radius * (0.9 + math.sqrt(rnd(spec.seed + i * 107, k * 7 + 2))
                           * spec.spread * 0.9)
            dr = 0.4 + rnd(spec.seed + i * 107, k * 7 + 3) * 0.95
            drops.append((cx + math.cos(da) * dd, cy + math.sin(da) * dd, dr))

        core_seed = spec.seed + i * 151
        halo_seed = spec.seed + i * 157
        for oy in range(-reach, reach + 1):
            yy = cy + oy
            if spec.wrap:
                py = yy % h
            elif yy < 0 or yy >= h:
                continue
            else:
                py = yy
            dy0 = float(oy)
            for ox in range(-reach, reach + 1):
                xx = cx + ox
                if spec.wrap:
                    px_ = xx % w
                elif xx < 0 or xx >= w:
                    continue
                else:
                    px_ = xx
                dx0 = float(ox)
                # elliptical warp around the chosen direction
                rotu = (dx0 * ca + dy0 * sa) / elong
                rotv = -dx0 * sa + dy0 * ca
                r = math.hypot(rotu, rotv) / radius
                if r > max(1.5, spec.spread) * 1.3:
                    continue
                n_halo = _fbm(halo_seed, rotu, rotv, max(2.0, radius * 0.85), 3, 0.55)
                n_core = _fbm(core_seed, rotu, rotv, max(1.6, radius * 0.48), 3, 0.55)
                n_det = _fbm(core_seed + 19, dx0, dy0, max(1.6, radius * 0.3), 2, 0.5)
                idx = py * w + px_
                base = field.rgb[idx]
                pr0, pg0, pb0 = base[0], base[1], base[2]

                def mix_to(target, f):
                    nonlocal pr0, pg0, pb0
                    f = max(0.0, min(1.0, f))
                    pr0 += (target[0] - pr0) * f
                    pg0 += (target[1] - pg0) * f
                    pb0 += (target[2] - pb0) * f

                if spec.scorch > 0.0:
                    hd = r / max(0.5, spec.spread) + (n_halo - 0.5) * 0.55
                    if hd < 1.0:
                        fh = ((1.0 - hd) ** 1.55) * spec.scorch * (0.5 + 0.7 * n_det)
                        mix_to(spec.dirt, min(0.74, fh))

                if spec.splat > 0.0:
                    for rx, ry, ln, wd in rays:
                        along = dx0 * rx + dy0 * ry
                        if 0.45 * radius <= along <= ln:
                            wob = (n_det - 0.5) * 1.2 * min(1.0, along / radius)
                            perp = abs(-dx0 * ry + dy0 * rx + wob)
                            half = wd * (0.25 + 0.75 * (1.0 - along / ln)) * (0.65 + 0.6 * n_det)
                            if perp < half:
                                mix_to(spec.colour, min(0.72, spec.splat * (0.25 + 0.45 * (1.0 - along / ln))))
                    for dcx, dcy, dr in drops:
                        ddx = wrap_delta(xx - dcx, w)
                        ddy = wrap_delta(yy - dcy, h)
                        dd = math.hypot(ddx, ddy)
                        if dd < dr:
                            mix_to(spec.colour, 0.12 + 0.6 * (1.0 - dd / dr))

                if spec.pits > 0.0:
                    for pcx, pcy, pr, pdark in pits:
                        ddx = wrap_delta(xx - pcx, w)
                        ddy = wrap_delta(yy - pcy, h)
                        dd = math.hypot(ddx, ddy)
                        if dd < pr:
                            mix_to(spec.colour if n_det > 0.45 else spec.dirt,
                                   min(0.68, (1.0 - dd / pr) * pdark * (0.55 + 0.5 * n_det)))

                core_d = r + (n_core - 0.5) * 0.75
                if spec.core > 0.0 and core_d < 0.66:
                    fc = (1.0 - smoothstep(0.15, 0.66, core_d)) * spec.core
                    mix_to(spec.colour, min(0.93, fc * (0.82 + 0.3 * n_core)))
                if spec.chipped > 0.0:
                    ring = abs(core_d - 0.63)
                    if ring < 0.28:
                        fr = ((1.0 - smoothstep(0.0, 0.28, ring))
                              * spec.chipped * smoothstep(0.22, 0.62, n_det))
                        if fr > 0.01:
                            mix_to(spec.rim, min(0.78, fr * 0.92))

                if spec.cracks > 0.0:
                    for rx, ry, ln, wd in cracks:
                        along = dx0 * rx + dy0 * ry
                        if 0.42 * radius < along < ln:
                            wobble = (n_halo - 0.5) * 2.5 * min(1.0, along / radius)
                            perp = abs(-dx0 * ry + dy0 * rx + wobble)
                            half = wd * (1.0 - 0.78 * along / ln)
                            if perp < half:
                                mix_to(spec.colour, min(0.48, 0.5 * (1.0 - 0.65 * along / ln)))

                field.rgb[idx] = [clamp(pr0), clamp(pg0), clamp(pb0)]


def scratches(field: Field, spec: Scratches) -> None:
    import math

    w, h = field.width, field.height
    for i in range(max(0, spec.count)):
        x0 = int(rnd(spec.seed, i * 13 + 1) * w)
        y0 = int(rnd(spec.seed, i * 13 + 2) * h)
        a = rnd(spec.seed, i * 13 + 3) * 6.283185307179586
        length = max(2.0, spec.length * (0.4 + rnd(spec.seed, i * 13 + 4)))
        x1 = int(x0 + math.cos(a) * length)
        y1 = int(y0 + math.sin(a) * length)
        field.line(x0, y0, x1, y1, spec.colour)


def stains(field: Field, spec: Stains) -> None:
    import math
    from .fills import _fbm

    w, h = field.width, field.height
    for i in range(max(0, spec.count)):
        cx = int(rnd(spec.seed, i * 17 + 1) * w)
        cy = int(rnd(spec.seed, i * 17 + 2) * h)
        radius = max(2.0, spec.size * (0.5 + rnd(spec.seed, i * 17 + 3)))
        reach = int(radius + 2)
        for y in range(max(0, cy - reach), min(h, cy + reach + 1)):
            for x in range(max(0, cx - reach), min(w, cx + reach + 1)):
                d = math.hypot(x - cx, y - cy) / radius
                if d > 1.2:
                    continue
                n = _fbm(spec.seed + i, x, y, 4.0, 3, 0.55)
                if d < 0.75 + n * 0.35:
                    f = spec.amount * max(0.0, 1.0 - d)
                    px = field.rgb[y * w + x]
                    field.rgb[y * w + x] = [clamp(px[c] + (spec.colour[c] - px[c]) * f)
                                            for c in range(3)]


def blood(field: Field, spec: Blood) -> None:
    """Stamp organic blood splashes with radial streaks and droplets."""
    from .fills import _fbm

    w, h = field.width, field.height

    def smoothstep(edge0: float, edge1: float, x: float) -> float:
        t = (x - edge0) / max(1e-9, edge1 - edge0)
        t = max(0.0, min(1.0, t))
        return t * t * (3.0 - 2.0 * t)

    def wrap_delta(v: float, n: int) -> float:
        if not spec.wrap:
            return v
        if v > n * 0.5:
            v -= n
        elif v < -n * 0.5:
            v += n
        return v

    shift_x = shift_y = 0
    if spec.origin is not None:
        shift_x = int(spec.origin[0]) - int(rnd(spec.seed, 1) * w)
        shift_y = int(spec.origin[1]) - int(rnd(spec.seed, 2) * h)
    for i in range(max(0, spec.count)):
        cx = int(rnd(spec.seed, i * 29 + 1) * w) + shift_x
        cy = int(rnd(spec.seed, i * 29 + 2) * h) + shift_y
        radius = max(2.0, spec.size * (0.65 + 0.65 * rnd(spec.seed, i * 29 + 3)))
        ang = math.radians(spec.angle) + (rnd(spec.seed, i * 29 + 4) - 0.5) * 0.5
        ca, sa = math.cos(ang), math.sin(ang)
        elong = 1.0 + 0.55 * rnd(spec.seed, i * 29 + 5)
        reach = int(math.ceil(radius * max(1.5, spec.spread) * 1.35)) + 2

        nrays = max(0, int(math.floor(0.5 + spec.splat * 5)))
        rays = []
        for k in range(nrays):
            ra = rnd(spec.seed + i * 91, k * 7 + 1) * math.pi * 2
            ln = radius * (1.0 + rnd(spec.seed + i * 91, k * 7 + 2)
                           * spec.spread * 0.55)
            wd = 0.7 + rnd(spec.seed + i * 91, k * 7 + 3) * 1.5
            rays.append((math.cos(ra), math.sin(ra), ln, wd))

        ndrops = max(0, int(math.floor(0.5 + spec.droplets * 10)))
        drops = []
        for k in range(ndrops):
            da = rnd(spec.seed + i * 97, k * 7 + 1) * math.pi * 2
            dd = radius * (0.9 + math.sqrt(rnd(spec.seed + i * 97, k * 7 + 2))
                           * spec.spread * 0.9)
            dr = 0.4 + rnd(spec.seed + i * 97, k * 7 + 3) * 1.1
            drops.append((cx + math.cos(da) * dd, cy + math.sin(da) * dd, dr))

        core_seed = spec.seed + i * 151
        detail_seed = core_seed + 19
        for oy in range(-reach, reach + 1):
            yy = cy + oy
            if spec.wrap:
                py = yy % h
            elif yy < 0 or yy >= h:
                continue
            else:
                py = yy
            dy0 = float(oy)
            for ox in range(-reach, reach + 1):
                xx = cx + ox
                if spec.wrap:
                    px_ = xx % w
                elif xx < 0 or xx >= w:
                    continue
                else:
                    px_ = xx
                dx0 = float(ox)
                rotu = (dx0 * ca + dy0 * sa) / elong
                rotv = -dx0 * sa + dy0 * ca
                r = math.hypot(rotu, rotv) / radius
                if r > max(1.5, spec.spread) * 1.3:
                    continue
                n_core = _fbm(core_seed, rotu, rotv, max(1.6, radius * 0.5), 3, 0.55)
                n_det = _fbm(detail_seed, dx0, dy0, max(1.5, radius * 0.3), 2, 0.5)
                idx = py * w + px_
                out = list(field.rgb[idx])

                def mix_to(target, f):
                    f = max(0.0, min(1.0, f))
                    for c in range(3):
                        out[c] += (target[c] - out[c]) * f

                core_d = r + (n_core - 0.5) * 0.9
                if core_d < 0.74:
                    f = (1.0 - smoothstep(0.18, 0.74, core_d)) * 0.95
                    if n_det < 0.42:
                        target = spec.dark
                    elif n_det < 0.68:
                        target = spec.colour
                    else:
                        target = spec.bright
                    mix_to(target, min(0.95, f * (0.75 + 0.35 * n_core)))

                ring = abs(core_d - 0.76)
                if ring < 0.20:
                    fr = (1.0 - smoothstep(0.0, 0.20, ring)) * 0.35
                    mix_to(spec.edge, fr)

                for rx, ry, ln, wd in rays:
                    along = dx0 * rx + dy0 * ry
                    if 0.3 * radius <= along <= ln:
                        wob = (n_det - 0.5) * 1.2 * min(1.0, along / radius)
                        perp = abs(-dx0 * ry + dy0 * rx + wob)
                        half = wd * (0.25 + 0.75 * (1.0 - along / ln)) * (0.6 + 0.6 * n_det)
                        if perp < half:
                            target = spec.bright if n_det > 0.55 else spec.colour
                            mix_to(target, min(0.88, spec.splat
                                               * (0.35 + 0.5 * (1.0 - along / ln))))

                for dcx, dcy, dr in drops:
                    ddx = wrap_delta(xx - dcx, w)
                    ddy = wrap_delta(yy - dcy, h)
                    dd = math.hypot(ddx, ddy)
                    if dd < dr:
                        target = spec.bright if n_det > 0.6 else spec.colour
                        mix_to(target, min(0.92, 0.5 + 0.5 * (1.0 - dd / dr)))

                field.rgb[idx] = [clamp(out[c]) for c in range(3)]


def _smoothstep(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return t * t * (3.0 - 2.0 * t)


def _quiet_cut(source: list[list[float]], w: int, h: int, axis: int, blend: int) -> int:
    """The adjacent column/row pair with the least colour difference.

    Blending the edge bands toward a half-shifted copy whose seam falls on
    this quiet pair keeps detail and makes the wrapped edge continuous.
    """
    n = w if axis == 0 else h
    best, best_cost = 1, None
    candidates = list(range(1, min(blend, n - 1) + 1)) + list(range(max(1, n - blend), n))
    for i in candidates:
        cost = 0.0
        if axis == 0:
            for y in range(h):
                a, b = y * w + i - 1, y * w + i
                cost += (abs(source[a][0] - source[b][0])
                         + abs(source[a][1] - source[b][1])
                         + abs(source[a][2] - source[b][2]))
        else:
            for x in range(w):
                a, b = (i - 1) * w + x, i * w + x
                cost += (abs(source[a][0] - source[b][0])
                         + abs(source[a][1] - source[b][1])
                         + abs(source[a][2] - source[b][2]))
        if best_cost is None or cost < best_cost:
            best, best_cost = i, cost
    return best


def _adjacent_cost(source: list[list[float]], w: int, h: int,
                   axis: int, i: int) -> float:
    """Mean RGB distance between adjacent columns (axis 0) or rows (axis 1)."""
    total = 0.0
    count = 0
    if axis == 0:
        for y in range(0, h, 2):
            a, b = y * w + i - 1, y * w + i
            total += (abs(source[a][0] - source[b][0])
                      + abs(source[a][1] - source[b][1])
                      + abs(source[a][2] - source[b][2]))
            count += 3
    else:
        for x in range(0, w, 2):
            a, b = (i - 1) * w + x, i * w + x
            total += (abs(source[a][0] - source[b][0])
                      + abs(source[a][1] - source[b][1])
                      + abs(source[a][2] - source[b][2]))
            count += 3
    return total / max(1, count)


def _already_tiles(source: list[list[float]], w: int, h: int) -> bool:
    """True when the texture already wraps as well as its own edge detail.

    A sparse strong feature (a border groove, a trim line) legitimately makes
    the wrap step bigger than the *median* pixel step, so compare against both
    a high percentile of the interior steps and the step right next to the
    edges.  Blending those textures would erase the very feature that makes
    them tile.
    """
    total = 0.0
    count = 0
    for y in range(0, h, 2):
        a, b = y * w + w - 1, y * w
        total += (abs(source[a][0] - source[b][0])
                  + abs(source[a][1] - source[b][1])
                  + abs(source[a][2] - source[b][2]))
        count += 3
    wrap_x = total / max(1, count)
    total, count = 0.0, 0
    for x in range(0, w, 2):
        a, b = (h - 1) * w + x, x
        total += (abs(source[a][0] - source[b][0])
                  + abs(source[a][1] - source[b][1])
                  + abs(source[a][2] - source[b][2]))
        count += 3
    wrap_y = total / max(1, count)
    diffs: list[float] = []
    stepx = max(1, w // 64)
    for i in range(1, w, stepx):
        diffs.append(_adjacent_cost(source, w, h, 0, i))
    stepy = max(1, h // 64)
    for i in range(1, h, stepy):
        diffs.append(_adjacent_cost(source, w, h, 1, i))
    diffs.sort()
    high = (diffs[min(len(diffs) - 1, int(len(diffs) * 0.9))]
            if diffs else 0.0)
    local_x = max(_adjacent_cost(source, w, h, 0, 1),
                  _adjacent_cost(source, w, h, 0, w - 1))
    local_y = max(_adjacent_cost(source, w, h, 1, 1),
                  _adjacent_cost(source, w, h, 1, h - 1))
    return (wrap_x <= max(high, local_x) * 1.1 + 2.0
            and wrap_y <= max(high, local_y) * 1.1 + 2.0)

def tile(field: Field, spec: Tile, cut=None):
    w, h = field.width, field.height
    blend = max(1, min(spec.blend, w // 2, h // 2))
    source = [list(px) for px in field.rgb]
    if cut is not None and cut[0] == 0 and cut[1] == 0:
        # the quality gate chose not to blend on the first frame
        return (0, 0)
    if cut is None:
        if not spec.force and _already_tiles(source, w, h):
            return (0, 0)
        ox = _quiet_cut(source, w, h, 0, blend)
        oy = _quiet_cut(source, w, h, 1, blend)
    else:
        ox, oy = cut
        ox = max(1, min(w - 1, ox))
        oy = max(1, min(h - 1, oy))
    for y in range(h):
        my = (_smoothstep(y / blend) if y < blend
              else _smoothstep((h - 1 - y) / blend) if y >= h - blend else 1.0)
        for x in range(w):
            mx = (_smoothstep(x / blend) if x < blend
                  else _smoothstep((w - 1 - x) / blend) if x >= w - blend else 1.0)
            m = mx * my
            if m >= 0.999:
                continue
            sx, sy = (x + ox) % w, (y + oy) % h
            original = source[y * w + x]
            shifted = source[sy * w + sx]
            field.rgb[y * w + x] = [clamp(original[c] * m + shifted[c] * (1.0 - m))
                                    for c in range(3)]
    return (ox, oy)


def palette_ramp(field: Field, spec, table) -> None:
    """Replace each pixel with a palette entry chosen by its luminance.

    The palette segment is sampled directly, so the texture uses the real
    palette ramp instead of relying on dithering to fake extra tones.
    """
    start = max(0, min(255, spec.start))
    length = max(1, min(256 - start, spec.length))
    colours = [table.to_rgb(start + i) for i in range(length)]
    lums = [0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] for c in colours]
    bright_first = lums[0] >= lums[-1]
    source = [0.299 * px[0] + 0.587 * px[1] + 0.114 * px[2]
              for px in field.rgb]
    low, high = (min(source), max(source)) if spec.normalize else (0.0, 255.0)
    span = max(1e-6, high - low)
    for index, luma in enumerate(source):
        t = max(0.0, min(1.0, (luma - low) / span))
        if not bright_first:
            t = 1.0 - t
        if spec.reverse:
            t = 1.0 - t
        field.rgb[index] = list(colours[int(round(t * (length - 1)))])


def palette_shift(indices: bytearray, spec: PaletteShift, frame: int,
                  width: int, height: int) -> None:
    start = max(0, min(255, spec.start))
    length = max(1, min(256 - start, spec.length))
    shift = int(frame * spec.speed * spec.step * spec.direction)
    period = max(1, 2 * (length - 1))
    if spec.mode == "reflect" or spec.mode == "pingpong":
        shift %= period
    else:
        shift %= length
    rects = spec.rects or [(0, 0, width, height)]
    for x0, y0, x1, y1 in rects:
        for y in range(max(0, y0), min(height, y1)):
            base = y * width
            for x in range(max(0, x0), min(width, x1)):
                index = indices[base + x]
                if not (start <= index < start + length):
                    continue
                if spec.mode == "reflect":
                    pos = (index - start + shift) % period
                    if pos >= length:
                        pos = period - pos
                    indices[base + x] = start + pos
                else:
                    indices[base + x] = start + ((index - start + shift) % length)


def rivets(field: Field, spec: Rivets) -> None:
    import math

    w, h = field.width, field.height
    spacing = max(4, spec.spacing)
    size = max(1, spec.size)
    for y in range(spacing // 2, h, spacing):
        for x in range(spacing // 2, w, spacing):
            for oy in range(-size, size + 1):
                for ox in range(-size, size + 1):
                    if ox * ox + oy * oy > size * size:
                        continue
                    px, py = x + ox, y + oy
                    if not (0 <= px < w and 0 <= py < h):
                        continue
                    target = (spec.colour if ox + oy < 0
                              else spec.shadow if ox + oy > 0 else spec.colour)
                    base = field.rgb[py * w + px]
                    field.rgb[py * w + px] = [clamp(base[c] + (target[c] - base[c]) * 0.75)
                                              for c in range(3)]


def greeble(field: Field, spec: Greeble) -> None:
    w, h = field.width, field.height
    for i in range(max(0, spec.count)):
        x = int(rnd(spec.seed, i * 19 + 1) * w)
        y = int(rnd(spec.seed, i * 19 + 2) * h)
        bw = max(1, int(spec.size * (0.4 + rnd(spec.seed, i * 19 + 3))))
        bh = max(1, int(spec.size * (0.4 + rnd(spec.seed, i * 19 + 4))))
        for py in range(max(0, y), min(h, y + bh)):
            for px in range(max(0, x), min(w, x + bw)):
                base = field.rgb[py * w + px]
                edge = px == x or py == y
                target = spec.highlight if edge else spec.colour
                field.rgb[py * w + px] = [clamp(base[c] + (target[c] - base[c]) * 0.7)
                                          for c in range(3)]


def _fx_smooth(a: float, b: float, x: float) -> float:
    if b == a:
        return 0.0 if x < a else 1.0
    u = max(0.0, min(1.0, (x - a) / (b - a)))
    return u * u * (3.0 - 2.0 * u)


def _fx_jitter(x: int, y: int, frame: int) -> float:
    v = math.sin(x * 12.9898 + y * 78.233 + frame * 37.719) * 43758.5453
    return (v - math.floor(v)) - 0.5


def _fx_ramp(spec) -> list[tuple[int, int, int]]:
    return [(clamp(c[0]), clamp(c[1]), clamp(c[2])) for c in spec.colours]


def _fx_fireball(field: Field, spec, frame: int, frames: int, seed: int) -> None:
    ramp = _fx_ramp(spec)
    n = len(ramp)
    w, h = field.width, field.height
    cx, cy = w / 2.0, h / 2.0
    rmax = min(w, h) * spec.radius
    t = frame / (frames - 1) if frames > 1 else 0.5
    grow = 0.24 + 0.76 * (1.0 - (1.0 - min(1.0, t / 0.62)) ** 2.1)
    tail = 0.78 if frames <= 5 else 0.87
    shrink = 1.0 - tail * _fx_smooth(0.38, 1.0, t)
    rscale = grow * shrink * spec.scale
    spread = 0.05 + 0.95 * (1.0 - (1.0 - min(1.0, t / 0.92)) ** 1.9)
    cool = (1.0 - 0.82 * _fx_smooth(0.34, 1.0, t)) * spec.cooling
    base = (seed + spec.seed) & 0xFFFFFFFF

    parts: list[tuple[float, float, float, float]] = []
    count = max(0, int(spec.particles))
    for k in range(count):
        ang = 6.283185307179586 * rnd(base + 11, k * 7 + 1)
        radf = (0.12 + 0.74 * rnd(base + 13, k * 7 + 2)) * spread
        sizef = (0.15 + 0.19 * rnd(base + 17, k * 7 + 3)) * rscale
        phase = 6.283185307179586 * rnd(base + 19, k * 7 + 4)
        weight = 0.7 + 0.3 * rnd(base + 23, k * 7 + 5)
        ang += 0.16 * t + 0.04 * math.sin(t * 4.0 + phase)
        px = cx + math.cos(ang) * rmax * radf
        py = cy + math.sin(ang) * rmax * radf
        parts.append((px, py, max(0.75, rmax * sizef), weight))
    center_r = rmax * (0.50 * rscale) * (1.0 - _fx_smooth(0.48, 0.78, t))
    if center_r > 0.5:
        parts.append((cx, cy, center_r, 1.15))
    dc = max(0, int(spec.debris))
    if t > 0.05 and dc:
        for k in range(dc):
            ang = (6.283185307179586 * k / dc + 0.27
                   + (rnd(base + 31, k * 7 + 1) - 0.5) * 0.70)
            dist = (rmax * (0.35 + 0.85 * spread)
                    * (0.70 + 0.55 * rnd(base + 37, k * 7 + 2)))
            sizef = max(0.65, rmax * (
                0.016 + 0.020 * rnd(base + 41, k * 7 + 3)))
            ht = 0.35 + 0.35 * rnd(base + 43, k * 7 + 4)
            parts.append((cx + math.cos(ang) * dist,
                          cy + math.sin(ang) * dist, sizef, ht))

    values = [0.0] * (w * h)
    for px, py, pr, ht in parts:
        reach = int(math.ceil(pr)) + 1
        x0, x1 = max(0, int(math.floor(px)) - reach), min(
            w - 1, int(math.floor(px)) + reach)
        y0, y1 = max(0, int(math.floor(py)) - reach), min(
            h - 1, int(math.floor(py)) + reach)
        if x0 > x1 or y0 > y1:
            continue
        inv = 1.0 / (pr * pr)
        for y in range(y0, y1 + 1):
            dy = y + 0.5 - py
            dy2 = dy * dy
            row = y * w
            for x in range(x0, x1 + 1):
                dx = x + 0.5 - px
                q = (dx * dx + dy2) * inv
                if q < 1.0:
                    values[row + x] += ht * (1.0 - q) * (1.0 - q * 0.35)

    alpha = bytearray(b"\x01") * (w * h)
    for y in range(h):
        row = y * w
        for x in range(w):
            f = values[row + x]
            if f <= 0.0:
                continue
            nv = (math.sin(x * 0.31 + y * 0.17 + frame * 0.9)
                  + math.sin(x * 0.13 - y * 0.29 - frame * 0.5 + 1.7)
                  + math.sin(x * 0.47 + y * 0.41 + frame * 1.3 + 0.4)) / 3.0
            f2 = f * (1.0 + 0.34 * nv)
            if f2 < 0.14:
                continue
            heat = (f2 ** 0.72) * cool
            pos = (heat * 2.8 - 0.22
                   + nv * 0.55 * (1.0 - cool * 0.4))
            pos = max(0.0, min(n - 1.0, pos))
            jv = _fx_jitter(x, y, frame)
            idx = max(0, min(n - 1, int(math.floor(pos + 0.5 + jv * 0.45))))
            c = ramp[idx]
            field.rgb[row + x] = [c[0], c[1], c[2]]
            alpha[row + x] = 0
    field.alpha = alpha


def _fx_ring(field: Field, spec, frame: int, frames: int, seed: int) -> None:
    ramp = _fx_ramp(spec)
    n = len(ramp)
    w, h = field.width, field.height
    cx, cy = w / 2.0, h / 2.0
    rmax = min(w, h) * spec.radius
    t = frame / (frames - 1) if frames > 1 else 0.5
    ring_r = rmax * (0.06 + 0.94 * (t ** spec.curve))
    tenv = ((0.45 + 0.55 * _fx_smooth(0.05, 0.50, t))
            * (1.0 - 0.50 * _fx_smooth(0.48, 1.0, t)))
    thickness = max(1.0, rmax * spec.thickness * tenv)
    fade = 1.0 - spec.fade * _fx_smooth(0.48, 1.0, t)
    cool = 1.0 - 0.50 * t
    base = (seed + spec.seed) & 0xFFFFFFFF
    alpha = bytearray(b"\x01") * (w * h)
    for y in range(h):
        row = y * w
        for x in range(w):
            dx, dy = x + 0.5 - cx, y + 0.5 - cy
            r = math.hypot(dx, dy)
            ang = math.atan2(dy, dx)
            val = 0.0
            d = abs(r - ring_r) / thickness
            if d < 1.0:
                band = 1.0 - d * d
                seg = 0.6 + 0.4 * math.sin(ang * 5.0 + t * 2.2)
                brk = 0.72 + 0.28 * math.sin(ang * 3.0 - t * 4.0 + 0.8)
                if t > 0.55:
                    brk *= max(0.0, 1.0 - (t - 0.55) / 0.45 * 0.55)
                val = max(val, band * brk * seg * fade)
            if t < 0.28:
                core = rmax * 0.17 * (1.0 - t / 0.28)
                if core > 0.4:
                    cd = r / core
                    if cd < 1.0:
                        val = max(val, (1.0 - cd * cd) * 1.5)
            if val <= 0.16:
                continue
            nv = (math.sin(x * 0.33 + y * 0.21 + frame * 1.1)
                  + math.sin(x * 0.17 - y * 0.41 - frame * 0.7)) / 2.0
            pos = (val * 1.4 + 0.15) * cool * n - 1.0 + nv * 0.6
            pos = max(0.0, min(n - 1.0, pos))
            jv = _fx_jitter(x, y, frame)
            idx = max(0, min(n - 1, int(math.floor(pos + 0.5 + jv * 0.4))))
            c = ramp[idx]
            field.rgb[row + x] = [c[0], c[1], c[2]]
            alpha[row + x] = 0

    dc = max(0, int(spec.debris))
    if t >= 0.15 and dc:
        for k in range(dc):
            ang = (6.283185307179586 * k / dc
                   + (rnd(base + 51, k * 5 + 1) - 0.5) * 0.6)
            dist = (rmax * (0.15 + 0.95 * t)
                    * (0.70 + 0.45 * rnd(base + 53, k * 5 + 2)))
            sx = cx + math.cos(ang) * dist
            sy = cy + math.sin(ang) * dist
            sr = 0.7 + 0.8 * rnd(base + 57, k * 5 + 3)
            for y in range(max(0, int(math.floor(sy - sr - 1.0))),
                           min(h, int(math.floor(sy + sr + 1.0)) + 2)):
                for x in range(max(0, int(math.floor(sx - sr - 1.0))),
                               min(w, int(math.floor(sx + sr + 1.0)) + 2)):
                    d = math.hypot(x + 0.5 - sx, y + 0.5 - sy)
                    if d <= sr:
                        idx2 = max(0, min(n - 1, int(
                            (1.0 - d / sr) * (n * 0.5)
                            + n * 0.25 * (0.4 + 0.6 * t))))
                        c = ramp[idx2]
                        field.rgb[y * w + x] = [c[0], c[1], c[2]]
                        alpha[y * w + x] = 0
    field.alpha = alpha


def explosion(field: Field, spec, frame: int, frames: int, seed: int) -> None:
    """Render an animated explosion/fireball or shockwave ring sprite."""
    if spec.kind == "ring":
        _fx_ring(field, spec, frame, frames, seed)
    else:
        _fx_fireball(field, spec, frame, frames, seed)


def spark(field: Field, spec, frame: int, frames: int, seed: int) -> None:
    """Render an animated starburst sparkle or muzzle flash sprite."""
    ramp = _fx_ramp(spec)
    n = len(ramp)
    w, h = field.width, field.height
    cx, cy = w / 2.0, h / 2.0
    rad = min(w, h)
    t = frame / (frames - 1) if frames > 1 else 0.5
    base = (seed + spec.seed) & 0xFFFFFFFF
    if spec.style == "flash":
        keys = (0.52, 0.98, 0.31)
    else:
        keys = (0.55, 0.82, 1.0, 0.80, 0.55)
    fi = t * (len(keys) - 1)
    j = int(math.floor(fi))
    ft = fi - j
    env = keys[j] * (1.0 - ft) + keys[min(len(keys) - 1, j + 1)] * ft
    core_r = rad * spec.core * (0.72 + 0.28 * env)
    ray_len = rad * spec.radius * (0.45 + 0.55 * env)
    rays = max(1, int(spec.rays))
    rays_data = []
    for k in range(rays):
        ang = (6.283185307179586 * k / rays + 0.18 * t
               + (rnd(base + 31, k * 5 + 1) - 0.5) * 0.16)
        lf = 0.65 + 0.35 * rnd(base + 37, k * 5 + 2)
        wf = 0.8 + 0.5 * rnd(base + 41, k * 5 + 3)
        rays_data.append((ang, lf, wf))
    alpha = bytearray(b"\x01") * (w * h)
    for y in range(h):
        row = y * w
        for x in range(w):
            dx, dy = x + 0.5 - cx, y + 0.5 - cy
            r = math.hypot(dx, dy)
            ang = math.atan2(dy, dx)
            val = 0.0
            core_r_eff = core_r * (
                0.70 + 0.38 * abs(math.cos(
                    ang * (rays * 0.5) + 0.35
                    + 0.22 * math.sin(t * 6.283185307179586 + 1.2))))
            if r < core_r_eff:
                q = r / core_r_eff
                val = max(val, (1.0 - q * q) * 1.18)
            for ra, lf, wf in rays_data:
                da = abs((ang - ra + math.pi) % 6.283185307179586 - math.pi)
                lm = ray_len * lf
                if r > lm or r < 1.0:
                    continue
                halfw = (0.035 + 0.075 * (1.0 - r / lm)) * wf + 0.015
                if da < halfw:
                    s = (1.0 - da / halfw) * (1.0 - r / lm) ** 0.60
                    val = max(val, s * 1.25 * env)
            if val <= 0.22:
                continue
            pos = val * 0.85 * n + 0.15
            jv = _fx_jitter(x, y, frame)
            pos = max(0.0, min(n - 1.0, pos + jv * 0.45))
            idx = max(0, min(n - 1, int(math.floor(pos + 0.5))))
            c = ramp[idx]
            field.rgb[row + x] = [c[0], c[1], c[2]]
            alpha[row + x] = 0
    field.alpha = alpha
