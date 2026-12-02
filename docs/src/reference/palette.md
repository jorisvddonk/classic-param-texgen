# Palette and alpha

## Palette, live

<div class="texgen-gallery" data-gallery="palette"></div>

Every tile is one of the 256 quantisation targets. Hover for the index and the
8-bit RGB the engine writes to a PNG.

## Palette

```json5
{ palette: { file: "pal.256", bits: 6 } }
{ palette: { colours: [[0,0,0], /* … 256 entries … */], bits: 8 } }
```

| field | type | default | notes |
| --- | --- | --- | --- |
| `file` | string | none | path relative to the manifest |
| `colours` | `[r,g,b][]` | `[]` | inline alternative; exactly 256 |
| `bits` | int | `6` | bits per channel stored in the palette |

A `.256` file is 768 bytes: 256 entries × R,G,B. With `bits: 6`, entries hold
0..63; the renderer scales to 0..255 for previews (`255/63`).

Exactly one of `file` and `colours` must resolve; a 256-entry requirement is
enforced.

## Quantisation

Every finished frame is converted to indices by nearest colour:

- Input RGB is rounded to integers and clamped to 0..255.
- The search is squared Euclidean distance over the palette's channels.
- The first minimum wins (stable).
- `alpha_index` is skipped during the search so an opaque pixel can never land
  on the transparent index.

There is no dithering: the manifest's colours should already be palette-friendly
or the result will band. The editor shows the nearest entry and the distance for
every colour picker for exactly this reason.

## Transparency

`alpha_index` names a palette entry that means "transparent". It is:

1. excluded from quantisation, and
2. forced onto the pixels listed in the `alpha` op's `rects`.

The PNG preview writes alpha 0 for those pixels; the `.idx` file keeps the
index, because engines store the transparency index rather than an alpha channel.

## Colours in manifests

All colours in a manifest are **0..255 RGB**, even when the palette is 6-bit. The
renderer scales on the way in. Writing `[63, 0, 0]` against a 6-bit palette
therefore means "the brightest red entry", not "63/255 red".

