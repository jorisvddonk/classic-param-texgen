"""The drawing surface: an RGB field with an optional clip mask.

All drawing goes through a single surface so that clipping, masking and the
effect passes have one definition. Effects (bevel, lines, grain, alpha) receive
the same object and mutate it in place.
"""

from __future__ import annotations

import math
import zlib
from typing import Iterable

from .model import RGB, Rect


def clamp(value: float) -> int:
    return 0 if value < 0 else 255 if value > 255 else int(round(value))


def luma(rgb: RGB) -> float:
    return 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]


def mix(a: RGB, b: RGB, t: float) -> RGB:
    return (a[0] + (b[0] - a[0]) * t,
            a[1] + (b[1] - a[1]) * t,
            a[2] + (b[2] - a[2]) * t)


def rnd(seed: int, i: int) -> float:
    """Stable pseudo-random 0..1, identical on every platform."""
    x = (seed * 1103515245 + i * 2654435761 + 0x9E3779B9) & 0xFFFFFFFF
    x ^= x >> 15
    x = (x * 2246822519) & 0xFFFFFFFF
    x ^= x >> 13
    return (x & 0xFFFFFF) / 16777215.0


class Field:
    def __init__(self, width: int, height: int):
        self.width = width
        self.height = height
        self.rgb: list[list[int]] = [[0, 0, 0] for _ in range(width * height)]
        self.mask: bytearray | None = None
        # Pixels an effect keys out (1 = transparent). The renderer writes
        # the texture alpha index over these after quantisation.
        self.alpha: bytearray = bytearray(width * height)

    # -- clipping ---------------------------------------------------------
    def _visible(self, x: int, y: int) -> bool:
        if not (0 <= x < self.width and 0 <= y < self.height):
            return False
        return self.mask is None or bool(self.mask[y * self.width + x])

    def clipped(self, mask: bytearray | None):
        """Context manager-ish helper: set and restore the clip mask."""
        class _Clip:
            def __init__(self, field: "Field", new):
                self.field, self.previous = field, field.mask
                field.mask = new

            def __enter__(self):
                return self.field

            def __exit__(self, *exc):
                self.field.mask = self.previous
                return False

        return _Clip(self, mask)

    # -- primitives -------------------------------------------------------
    def set(self, x: int, y: int, rgb: Iterable[float]) -> None:
        if not self._visible(x, y):
            return
        self.rgb[y * self.width + x] = [clamp(rgb[0]), clamp(rgb[1]), clamp(rgb[2])]

    def get(self, x: int, y: int) -> list[int]:
        if 0 <= x < self.width and 0 <= y < self.height:
            return self.rgb[y * self.width + x]
        return [0, 0, 0]

    def add(self, x: int, y: int, delta: float) -> None:
        if not self._visible(x, y):
            return
        px = self.rgb[y * self.width + x]
        self.rgb[y * self.width + x] = [clamp(px[0] + delta),
                                        clamp(px[1] + delta),
                                        clamp(px[2] + delta)]

    def rect(self, x0: int, y0: int, x1: int, y1: int, rgb: Iterable[float]) -> None:
        colour = [clamp(rgb[0]), clamp(rgb[1]), clamp(rgb[2])]
        for y in range(max(0, y0), min(self.height, y1)):
            base = y * self.width
            for x in range(max(0, x0), min(self.width, x1)):
                if self.mask is not None and not self.mask[base + x]:
                    continue
                self.rgb[base + x] = colour

    def line(self, x0: int, y0: int, x1: int, y1: int, rgb: Iterable[float]) -> None:
        dx, dy = abs(x1 - x0), -abs(y1 - y0)
        sx = 1 if x0 < x1 else -1
        sy = 1 if y0 < y1 else -1
        err = dx + dy
        while True:
            self.set(x0, y0, rgb)
            if x0 == x1 and y0 == y1:
                break
            e2 = 2 * err
            if e2 >= dy:
                err += dy
                x0 += sx
            if e2 <= dx:
                err += dx
                y0 += sy

    def disc(self, cx: float, cy: float, r: float, rgb: Iterable[float]) -> None:
        for y in range(int(cy - r), int(cy + r) + 1):
            for x in range(int(cx - r), int(cx + r) + 1):
                if (x - cx) ** 2 + (y - cy) ** 2 <= r * r:
                    self.set(x, y, rgb)

    # -- masks ------------------------------------------------------------
    def mask_of(self, rects: Iterable[Rect]) -> bytearray:
        mask = bytearray(self.width * self.height)
        for x0, y0, x1, y1 in rects:
            for y in range(max(0, y0), min(self.height, y1)):
                base = y * self.width
                for x in range(max(0, x0), min(self.width, x1)):
                    mask[base + x] = 1
        return mask


def seed_of(text: str) -> int:
    return zlib.crc32(text.encode())


def dilate(mask: bytearray, width: int, height: int, steps: int) -> bytearray:
    out = bytearray(mask)
    for _ in range(max(0, steps)):
        src = bytearray(out)
        for y in range(1, height - 1):
            base = y * width
            for x in range(1, width - 1):
                if src[base + x]:
                    continue
                if (src[base + x - 1] or src[base + x + 1]
                        or src[base - width + x] or src[base + width + x]):
                    out[base + x] = 1
    return out


def erode(mask: bytearray, width: int, height: int, steps: int) -> bytearray:
    out = bytearray(mask)
    for _ in range(max(0, steps)):
        src = bytearray(out)
        for y in range(1, height - 1):
            base = y * width
            for x in range(1, width - 1):
                if not src[base + x]:
                    continue
                if not (src[base + x - 1] and src[base + x + 1]
                        and src[base - width + x] and src[base + width + x]):
                    out[base + x] = 0
    return out


def wave(u: float, phase: float, seed: int) -> float:
    return (math.sin(u * 9 + phase * 6 + seed % 7) * 0.5
            + math.sin(u * 21 - phase * 9) * 0.3
            + math.sin(u * 4 + phase * 3) * 0.2)
