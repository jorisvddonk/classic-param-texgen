# Borders

A border is a ring drawn **outside** the shape by dilation, so it follows
chamfers, circles and polygons.

```json5
{ width: 2, style: "raised",
  colour: [30, 30, 27], highlight: [96, 96, 86], shadow: [6, 6, 6],
  clip: [7, 7, 57, 57] }
```

## 13 styles, live

<div class="texgen-gallery" data-gallery="borders"></div>

The difference is one lit edge: `raised` lights the top/left, `inset` lights the
bottom/right, `none` is a flat ring.

## Fields

| field | type | default | notes |
| --- | --- | --- | --- |
| `width` | int ≥ 0 | `2` | ring thickness in pixels; `0` disables |
| `style` | 13 styles (see below) | `raised` | edge lighting |
| `colour` | `[r,g,b]` | `[26, 26, 24]` | ring body |
| `highlight` | `[r,g,b]` | `[92, 92, 84]` | lit edge |
| `shadow` | `[r,g,b]` | `[6, 6, 6]` | shaded edge |
| `clip` | `[x0,y0,x1,y1]` | shape ± (width+1) | where the ring may paint |

## Styles

- `raised`: the outer edge facing up/left is `highlight`, down/right is `shadow`.
- `inset`: the reverse, for a recessed screen.
- `none`: a flat ring in `colour`.
- `bevel`: lit edges plus a softly mixed body.
- `groove`: recessed edges, darker body.
- `ridge`: both outer edges highlighted.
- `outline`: only the outer boundary, no filled ring.
- `double`: two edge rings with a gap.
- `dashed` / `dotted`: broken rings for warning strips.
- `glow`: bright inner edge fading into the body.
- `gradient`: vertical colour ramp.
- `notch`: ring with square cut-outs every 8 pixels.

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

<div class="texgen-playground" data-samples="borders" data-texture="raised">
<script type="text/plain" class="texgen-source">
{
  canvas: { width: 64, height: 64 },
  textures: {
    raised: {
      ops: [
        { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [8, 10, 14] } } },
        { paint: { shape: { kind: "round", rect: [10, 10, 54, 54], radius: 12 },
                   fill: { kind: "flat", colour: [34, 38, 42] },
                   border: { width: 3, style: "raised", colour: [40, 90, 140],
                             highlight: [150, 210, 255], shadow: [8, 18, 30] } } },
      ],
    },
    inset: {
      ops: [
        { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [8, 10, 14] } } },
        { paint: { shape: { kind: "round", rect: [10, 10, 54, 54], radius: 12 },
                   fill: { kind: "flat", colour: [34, 38, 42] },
                   border: { width: 3, style: "inset", colour: [40, 90, 140],
                             highlight: [150, 210, 255], shadow: [8, 18, 30] } } },
      ],
    },
  },
}
</script>
</div>

