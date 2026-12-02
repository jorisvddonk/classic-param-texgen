# Why palette indices first

The renderer paints in RGB and outputs **indices**. That order is deliberate.

## The palette, live

<div class="texgen-gallery" data-gallery="palette"></div>

Every swatch is an index. The renderer chooses the nearest one *while drawing*,
so what you see is already the constrained result.

<div class="tg-diagram">
<svg viewBox="0 0 760 150" role="img" aria-label="RGB field to nearest palette index">
  <g font-family="monospace" font-size="11" text-anchor="middle">
    <rect x="8" y="38" width="170" height="74" rx="8" fill="#0f1722" stroke="#2f4a68"/>
    <text x="93" y="64" fill="#59d7ff">RGB field</text>
    <text x="93" y="82" fill="#7f93a8" font-size="9">float-ish 0..255 per channel</text>
    <rect x="228" y="38" width="170" height="74" rx="8" fill="#0f1722" stroke="#3c6a48"/>
    <text x="313" y="64" fill="#8dff9b">nearest()</text>
    <text x="313" y="82" fill="#7f93a8" font-size="9">distance in palette bit depth</text>
    <rect x="448" y="38" width="140" height="74" rx="8" fill="#0e1a25" stroke="#2f4a68"/>
    <text x="518" y="64" fill="#d7e6f5">index 0..255</text>
    <text x="518" y="82" fill="#7f93a8" font-size="9">one byte per pixel</text>
    <rect x="622" y="38" width="130" height="74" rx="8" fill="#0e1a25" stroke="#6a4c2c"/>
    <text x="687" y="64" fill="#ffca7a">preview</text>
    <text x="687" y="82" fill="#7f93a8" font-size="9">palette lookup</text>
    <g stroke="#2f4a68" stroke-width="1.5" fill="none">
      <path d="M178 75 H 228"/><path d="M398 75 H 448"/><path d="M588 75 H 622"/>
    </g>
  </g>
</svg>
</div>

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

