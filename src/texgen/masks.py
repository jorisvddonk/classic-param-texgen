"""Named-mask post-processing shared by the mask consumers.

Masks are 0..1 weights, one per pixel. The transparency producer stores
binary weights; `prepare` can dilate and feather them and blend separate
inside/outside weights before an effect consumes them.
"""

from __future__ import annotations


def _grow(values: list[float], width: int, height: int,
          radius: int) -> list[float]:
    if radius <= 0:
        return list(values)
    out = [0.0] * (width * height)
    for y in range(height):
        for x in range(width):
            best = 0.0
            for oy in range(-radius, radius + 1):
                yy = min(height - 1, max(0, y + oy))
                for ox in range(-radius, radius + 1):
                    xx = min(width - 1, max(0, x + ox))
                    value = values[yy * width + xx]
                    if value > best:
                        best = value
            out[y * width + x] = best
    return out


def _feather(values: list[float], width: int, height: int,
             radius: int) -> list[float]:
    if radius <= 0:
        return list(values)
    out = [0.0] * (width * height)
    for y in range(height):
        for x in range(width):
            total = 0.0
            count = 0
            for oy in range(-radius, radius + 1):
                yy = min(height - 1, max(0, y + oy))
                for ox in range(-radius, radius + 1):
                    xx = min(width - 1, max(0, x + ox))
                    total += values[yy * width + xx]
                    count += 1
            out[y * width + x] = total / count
    return out


def prepare(values: list[float], width: int, height: int,
            grow: int = 0, feather: int = 0,
            infill: float = 1.0, outfill: float = 0.0) -> list[float]:
    # Gate on the original mask boundary so infill can never write into
    # the outfill side (or vice versa). Grow/feather only shape the falloff
    # within each side.
    hard = [1.0 if value > 0.5 else 0.0 for value in values]
    grown = _grow(values, width, height, max(0, grow))
    soft = _feather(grown, width, height, max(0, feather))
    inside = max(0.0, infill)
    outside = max(0.0, outfill)
    return [inside * soft[index] if hard[index]
            else outside * (1.0 - soft[index])
            for index in range(width * height)]
