# Why palette indices first

The renderer paints in RGB and outputs **indices**. That order is deliberate.

## The output is the contract

Classic engines do not store RGBA textures; they store one index per pixel and a
256-entry palette. If this tool produced RGBA and quantised at export time, the
preview would be a lie: the artist would tune gradients and shading that the
engine then flattens.

Quantising as part of rendering means:

- the preview is what the engine loads,
- an unrepresentable colour is visible immediately (the editor shows the
  nearest palette entry and its distance),
- golden hashes compare indices and catch palette mistakes, not just geometry.

## RGB is still needed internally

Shading, gradients and borders need arithmetic; doing it on indices would be
wrong (palette order is not brightness order). So the field is RGB and the last
step is a nearest-colour lookup.

Two details keep that honest:

1. **The transparent index is excluded** from the search. Otherwise a white
   highlight could quantise onto index 255 and punch a hole in an opaque area.
   This was a real bug before it was a rule.
2. **Transparency is forced afterwards** from measured/declared rects, so the
   alpha shape is exact even if the painted colours are close to the index.

## Palettes are data

A palette is 768 bytes at a stated bit depth (6 for classic data, 8 for modern).
Scaling lives in one place — `ColourTable` / `Palette` — so a 6-bit palette
displays correctly and a manifest's 0..255 colours still mean what they look
like.

## What this rules out

- No dithering: a manifest must use colours the palette can represent, or accept
  banding.
- No per-pixel alpha: the format has an index, not an alpha channel.
- No implicit palette generation: the palette is an input, not an output.

