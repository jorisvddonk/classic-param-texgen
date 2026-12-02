"""Palettes and quantisation.

The renderer paints in RGB (gradients and shading need it) but the *result* is
a palette-index buffer: every texture ends as indices, with an explicit
transparent index when the manifest asks for one. Quantisation is part of
rendering, not an export step, so the preview and the engine data agree.
"""

from __future__ import annotations

from pathlib import Path

from .model import Palette


class PaletteError(ValueError):
    pass


class ColourTable:
    """RGB palette with nearest-colour lookup and a cache."""

    def __init__(self, colours: list[tuple[int, int, int]], bits: int = 6):
        if len(colours) != 256:
            raise PaletteError(f"expected 256 colours, got {len(colours)}")
        self.colours = colours
        self.bits = bits
        self.scale = 255 / ((1 << bits) - 1) if bits else 1.0
        self._cache: dict[tuple[int, int, int, int], int] = {}

    def nearest(self, rgb, exclude: int | None = None) -> int:
        """Nearest palette entry for an 0..255 RGB colour.

        Palettes store their entries at the declared bit depth (6 bits for the
        classic data), so the input is rescaled before comparing.
        """
        key = (max(0, min(255, int(round(rgb[0])))),
               max(0, min(255, int(round(rgb[1])))),
               max(0, min(255, int(round(rgb[2])))))
        # the exclusion is part of the cache key: white maps to 255 normally
        # and to its neighbour when 255 is the transparent index
        cache_key = (key[0], key[1], key[2], -1 if exclude is None else exclude)
        cached = self._cache.get(cache_key)
        if cached is not None:
            return cached
        scale = ((1 << self.bits) - 1) / 255.0 if self.bits else 1.0
        target = (key[0] * scale, key[1] * scale, key[2] * scale)
        best, index = 1 << 30, 0
        for i, colour in enumerate(self.colours):
            if i == exclude:
                continue
            d = ((target[0] - colour[0]) ** 2
                 + (target[1] - colour[1]) ** 2
                 + (target[2] - colour[2]) ** 2)
            if d < best:
                best, index = d, i
        self._cache[cache_key] = index
        return index

    def to_rgb(self, index: int) -> tuple[int, int, int]:
        r, g, b = self.colours[index]
        return (min(255, round(r * self.scale)),
                min(255, round(g * self.scale)),
                min(255, round(b * self.scale)))


def load_palette(spec: Palette, base: Path) -> ColourTable:
    if spec.colours:
        return ColourTable([tuple(c) for c in spec.colours], spec.bits)
    if not spec.file:
        raise PaletteError("palette has neither file nor colours")
    path = Path(spec.file)
    if not path.is_absolute():
        path = base / path
    if not path.exists():
        raise PaletteError(f"palette not found: {path}")
    raw = path.read_bytes()
    if len(raw) < 768:
        raise PaletteError(f"palette {path} is {len(raw)} bytes, expected 768")
    colours = []
    for i in range(256):
        colours.append((raw[i * 3], raw[i * 3 + 1], raw[i * 3 + 2]))
    return ColourTable(colours, spec.bits)
