# Shapes

Shapes are byte masks. `paint.shape`, `paint.clip` and the alpha rects all use
the same geometry model.

```json5
{ kind: "chamfer", rect: [2, 2, 62, 62], corner: 10, inset: 0 }
```

## All 36 kinds, rendered live

<div class="texgen-gallery" data-gallery="shapes"></div>

Hover a tile for its geometry; click one to load the exact manifest into the
playground below. Every silhouette is a byte mask from the same rasteriser used
by the CLI.

## Fields

| field | type | default | applies to |
| --- | --- | --- | --- |
| `kind` | `whole` \| `rect` \| `chamfer` \| `round` \| `polygon` \| `mask` | `whole` | all |
| `rect` | `[x0, y0, x1, y1]` | none | rect, chamfer, round |
| `corner` | int ≥ 0 | `0` | chamfer |
| `radius` | int ≥ 0 | `0` | round |
| `points` | `[x, y][]` (≥3) | `[]` | polygon |
| `rects` | `[x0,y0,x1,y1][]` | `[]` | mask |
| `ellipses` | `[x0,y0,x1,y1][]` | `[]` | mask (bounding boxes) |
| `circles` | `[cx,cy,r][]` | `[]` | mask |
| `bits` | base64 string | none | mask (1 bit/pixel, LSB first) |
| `ref` | string | none | mask (named mask from top-level `masks`) |
| `width`, `height` | int | texture size | mask `bits` dimensions |
| `inset` | int ≥ 0 | `0` | all (shrinks after rasterising) |

`x1`/`y1` are exclusive, matching the renderer's loops. Coordinates are texture
pixels and may exceed the canvas; drawing is clipped.

## Kinds

- `whole` — fills the canvas. Use it for the base layer.
- `rect` — axis-aligned rectangle.
- `chamfer` — rectangle with all four corners cut by `corner` pixels
  diagonally.
- `round` — rectangle with rounded corners of `radius`.
- `polygon` — even-odd fill of the point list. Points may be concave; order
  matters.
- `mask` — the union of `rects`, `ellipses`, `circles`, `bits` and/or a
  referenced named mask (`ref`). Use `ellipses`/`circles` for round shapes,
  `bits` for pixel-exact data, and `ref` to reuse a top-level
  [`masks`](manifest.md#reusable-masks) definition. `rects` remains supported.

### Extended family

Thirty more kinds share the same `rect` box and rasteriser:

| group | kinds |
| --- | --- |
| curves | `ellipse`, `ring`, `capsule`, `arch`, `blob`, `semicircle`, `quarter` |
| regular polygons | `regular`, `diamond`, `triangle`, `pentagon`, `hexagon`, `heptagon`, `octagon`, `nonagon`, `decagon` |
| decorated | `star`, `gear`, `cross`, `arrow`, `chevron`, `tshape`, `lshape`, `ushape`, `hshape` |
| patterns | `frame`, `grid`, `stripes`, `checker`, `waveplate` |

| field | type | default | used by |
| --- | --- | --- | --- |
| `sides` | int | `0` (auto) | regular, star, gear |
| `teeth` | int | `0` (auto) | star, gear |
| `depth` | int 0..100 | `45` | star, gear: inner radius % |
| `thickness` | int | `40` | ring, cross, frame, grid, stripes, arrow, chevron |
| `spacing` | int | `8` | grid, stripes, checker |
| `waves` | int | `3` | waveplate |
| `amplitude` | int | `3` | waveplate |
| `angle` | degrees | `0` | regular, star, gear, stripes |
| `power` | float | `2.0` | blob: superellipse exponent |
| `direction` | `up`/`down`/`left`/`right` | `right` | arrow, chevron |

<div class="texgen-playground" data-samples="shapes" data-texture="round">
<script type="text/plain" class="texgen-source">
{
  canvas: { width: 64, height: 64 },
  textures: {
    round: {
      ops: [
        { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [8, 10, 14] } } },
        { paint: { shape: { kind: "round", rect: [10, 10, 54, 54], radius: 14 },
                   fill: { kind: "flat", colour: [60, 150, 200] } } },
      ],
    },
    chamfer: {
      ops: [
        { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [8, 10, 14] } } },
        { paint: { shape: { kind: "chamfer", rect: [10, 10, 54, 54], corner: 14 },
                   fill: { kind: "flat", colour: [60, 150, 200] } } },
      ],
    },
    polygon: {
      ops: [
        { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [8, 10, 14] } } },
        { paint: { shape: { kind: "polygon",
                            points: [[32, 6], [40, 24], [58, 24], [44, 36], [50, 56],
                                     [32, 44], [14, 56], [20, 36], [6, 24], [24, 24]] },
                   fill: { kind: "flat", colour: [60, 150, 200] } } },
      ],
    },
  },
}
</script>
</div>

## chamfer vs round

A shape uses only the parameter of its own kind: `chamfer` reads `corner`,
`round` reads `radius`. A leftover value from the other kind is ignored, so
switching kind always changes the silhouette. The editor hides the irrelevant
field and seeds the new kind's value from the old one when it is still zero.

## Inset

`inset` erodes the mask by N pixels. It is applied after the shape is
rasterised, so a chamfer stays even:

```json5
{ kind: "chamfer", rect: [2, 2, 62, 62], corner: 10, inset: 1 }
```

## Clipping

`paint.clip` is a second shape. The painted mask is the intersection; the
clip's bounding box becomes the layout box for `content`, which is how text
centres on the screen rectangle rather than on a shape's silhouette.

## Gotchas

- A `mask` with thousands of one-pixel rects is slow to rasterise in the
  browser; merge rects before exporting.
- `polygon` points are floats; the rasteriser samples pixel centres.
- `inset` larger than half the shape results in an empty mask and the paint op
  is skipped.

