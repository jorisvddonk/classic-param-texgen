"""Named-mask post-processing shared by the mask consumers.

Masks are 0..1 weights, one per pixel. The transparency producer stores
binary weights; `prepare` can dilate and feather them and blend separate
inside/outside weights before an effect consumes them.
"""

from __future__ import annotations


def prepare(values: list[float], width: int, height: int,
            grow: int = 0, feather: int = 0,
            infill: float = 1.0, outfill: float = 0.0) -> list[float]:
    out = list(values)
    radius = max(0, grow)
    if radius:
        source = out
        out = [0.0] * (width * height)
        for y in range(height):
            for x in range(width):
                best = 0.0
                for oy in range(-radius, radius + 1):
                    yy = min(height - 1, max(0, y + oy))
                    for ox in range(-radius, radius + 1):
                        xx = min(width - 1, max(0, x + ox))
                        value = source[yy * width + xx]
                        if value > best:
                            best = value
                out[y * width + x] = best
    radius = max(0, feather)
    if radius:
        source = out
        out = [0.0] * (width * height)
        for y in range(height):
            for x in range(width):
                total = 0.0
                count = 0
                for oy in range(-radius, radius + 1):
                    yy = min(height - 1, max(0, y + oy))
                    for ox in range(-radius, radius + 1):
                        xx = min(width - 1, max(0, x + ox))
                        total += source[yy * width + xx]
                        count += 1
                out[y * width + x] = total / count
    inside = max(0.0, infill)
    outside = max(0.0, outfill)
    if inside != 1.0 or outside != 0.0:
        out = [inside * value + outside * (1.0 - value) for value in out]
    return out
