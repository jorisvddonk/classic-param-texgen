# Shapes

Shapes are byte masks. `paint.shape`, `paint.clip` and the alpha rects all use
the same geometry model.

```json5
{ kind: "chamfer", rect: [2, 2, 62, 62], corner: 10, inset: 0 }
```

## Fields

| field | type | default | applies to |
| --- | --- | --- | --- |
| `kind` | `whole` \| `rect` \| `chamfer` \| `round` \| `polygon` \| `mask` | `whole` | all |
| `rect` | `[x0, y0, x1, y1]` | none | rect, chamfer, round |
| `corner` | int ≥ 0 | `0` | chamfer |
| `radius` | int ≥ 0 | `0` | round |
| `points` | `[x, y][]` (≥3) | `[]` | polygon |
| `rects` | `[x0,y0,x1,y1][]` | `[]` | mask |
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
- `mask` — the union of the `rects`. Intended for pixel-exact data exported from
  another tool, not for hand authoring.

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

