"""Whole-canvas effects, applied in manifest order between paint ops."""

from __future__ import annotations

from .field import Field, clamp, luma, rnd
from .model import (Alpha, Bevel, Blur, Contrast, Dither, Duotone, Edges,
                    Emboss, Glow, Grain, Lines, Sharpen, Tint, Vignette)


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


def blur(field: Field, spec: Blur) -> None:
    radius = max(0, spec.radius)
    if radius == 0:
        return
    for _ in range(max(1, spec.passes)):
        source = [list(px) for px in field.rgb]
        w, h = field.width, field.height
        for y in range(h):
            for x in range(w):
                sums = [0, 0, 0]
                count = 0
                for oy in range(-radius, radius + 1):
                    yy = min(h - 1, max(0, y + oy))
                    for ox in range(-radius, radius + 1):
                        xx = min(w - 1, max(0, x + ox))
                        px = source[yy * w + xx]
                        sums[0] += px[0]
                        sums[1] += px[1]
                        sums[2] += px[2]
                        count += 1
                field.rgb[y * w + x] = [sums[0] // count, sums[1] // count,
                                        sums[2] // count]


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


def glow(field: Field, spec: Glow) -> None:
    radius = max(1, spec.radius)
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
                    total += max(0.0, luma(source[yy * w + xx]) - 110.0)
                    count += 1
            strength = total / count / 145.0 * spec.amount
            if strength > 0:
                px = source[y * w + x]
                field.rgb[y * w + x] = [clamp(px[c] + spec.colour[c] * strength)
                                        for c in range(3)]
