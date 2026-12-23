# Draw shapes and bezels

A `paint` op is a shape, a fill, and optionally a border and content. Shapes are
masks: fills, borders and content are all clipped by them, so a shape is the
only place geometry is defined.

## Shape menu, live

<div class="texgen-gallery" data-gallery="shapes"></div>

Six kinds, one rasteriser. A `mask` is just pre-painted data; the others are
generated from numbers.

## Pick a shape

```json5
{ paint: { shape: { kind: "rect", rect: [8, 8, 56, 56] }, fill: { colour: [40, 40, 40] } } }
```

| kind | needs | use for |
| --- | --- | --- |
| `whole` | — | the base of the canvas |
| `rect` | `rect` | panels, strips, screen areas |
| `chamfer` | `rect`, `corner` | octagonal bezels and terminals |
| `round` | `rect`, `radius` | capsules, lamps, buttons |
| `polygon` | `points` (≥3) | measured or arbitrary silhouettes |
| `mask` | `rects` / `ellipses` / `circles` / `bits` / `ref` | pixel-exact or pre-painted areas, or a reusable named mask |

There are **36 kinds** in total: the table shows the core six, and the other 30
(`ellipse`, `ring`, `regular`, `star`, `gear`, `cross`, `capsule`, `arch`,
`diamond`, `triangle`, `pentagon`, `hexagon`, `heptagon`, `octagon`, `nonagon`,
`decagon`, `frame`, `grid`, `stripes`, `checker`, `waveplate`, `arrow`, `blob`,
`chevron`, `tshape`, `lshape`, `ushape`, `hshape`, `semicircle`, `quarter`) are
documented with live tiles in [Shapes](../reference/shapes.md).

`rect` and `points` use texture pixels; `rect` is `[x0, y0, x1, y1]` with `x1`
and `y1` exclusive. `inset: n` shrinks the shape by `n` pixels after
rasterising.

## Shrink without moving

```json5
{ shape: { kind: "chamfer", rect: [2, 2, 62, 62], corner: 10, inset: 1 } }
```

`inset` is easier than hand-adjusting four numbers and keeps chamfers even.

## Bezels, live

<div class="texgen-gallery" data-gallery="borders"></div>

The ring is dilation, not a second rectangle: it follows every corner of the
silhouette.

## Add a bezel

Borders are drawn by **dilating the shape**, so they follow chamfers, polygons
and circles instead of being rectangle strokes:

```json5
{ paint: {
    shape: { kind: "chamfer", rect: [10, 10, 54, 54], corner: 6 },
    fill: { kind: "flat", colour: [7, 8, 9] },
    border: { width: 2, style: "raised",
              colour: [30, 30, 27],
              highlight: [96, 96, 86],
              shadow: [6, 6, 6] },
  } }
```

`style: "raised"` lights the edge facing up/left; `"inset"` swaps highlight and
shadow. `width` is in pixels. The border is clipped to
`rect ± (width + 1)` unless you pass an explicit `clip`.

## Clip a shape to a rectangle

A detected silhouette can be bigger than the area you want to paint. `clip`
intersects the shape with a rectangle and also becomes the box content is laid
out in:

```json5
{ paint: {
    shape: { kind: "polygon", points: [[3,20],[60,20],[60,46],[3,46]] },
    clip:  { kind: "rect", rect: [7, 22, 58, 43] },
    fill:  { kind: "flat", colour: [6, 7, 8] },
    content: { kind: "text", lines: ["AUTHORISED", "PERSONNEL"] },
  } }
```

This is how a screen polygon that includes the surrounding plate still centres
its text inside the screen rect.

## Order matters

Ops paint in order. A border drawn before a later fill will be covered. Typical
order inside a texture:

1. base plate (`whole` + flat/brushed)
2. panels and details
3. `bevel` (shades every boundary at once)
4. screens (`paint` + border + content)
5. `lines`, `grain`, `alpha`

See [Ops](../reference/ops.md) for the exact effects.

