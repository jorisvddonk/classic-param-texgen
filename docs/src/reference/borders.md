# Borders

A border is a ring drawn **outside** the shape by dilation, so it follows
chamfers, circles and polygons.

```json5
{ width: 2, style: "raised",
  colour: [30, 30, 27], highlight: [96, 96, 86], shadow: [6, 6, 6],
  clip: [7, 7, 57, 57] }
```

## Fields

| field | type | default | notes |
| --- | --- | --- | --- |
| `width` | int ≥ 0 | `2` | ring thickness in pixels; `0` disables |
| `style` | `raised` \| `inset` \| `none` | `raised` | edge lighting |
| `colour` | `[r,g,b]` | `[26, 26, 24]` | ring body |
| `highlight` | `[r,g,b]` | `[92, 92, 84]` | lit edge |
| `shadow` | `[r,g,b]` | `[6, 6, 6]` | shaded edge |
| `clip` | `[x0,y0,x1,y1]` | shape ± (width+1) | where the ring may paint |

## Styles

- `raised`: the outer edge facing up/left is `highlight`, the one facing
  down/right is `shadow`. Reads as a bezel standing proud of the plate.
- `inset`: the reverse, for a recessed screen.
- `none`: a flat ring in `colour`.

## Clipping

Without `clip`, the border may paint up to `width + 1` pixels beyond the shape's
bounding box. On a screen that sits inside a larger plate, that is usually what
you want. If the plate is tight, pass a clip rectangle.

## How it is drawn

1. dilate the shape mask by `width`
2. fill `dilated − mask` with `colour`
3. scan the ring: if the pixel has no ring neighbour above or to the left, it is
   an outer edge and takes `highlight` (or `shadow` when `inset`)

Because it is derived from the mask, a border on a `round` shape is curved
without any special casing.

