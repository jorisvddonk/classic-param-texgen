# Trims

A trim is a coloured distance band measured **inward** (`in`) or **outward**
(`out`) from a shape's edge. Unlike `border`, a paint can hold a list of trims,
applied in order, so one polygon can carry several nested outlines:

```json5
{ paint: {
    shape: { kind: "polygon", points: [[8,4],[56,8],[52,56],[6,50]] },
    fill: { kind: "flat", colour: [18, 18, 18] },
    trim: [
      { side: "in",  size: 48, colour: [0, 0, 0] },     // black interior
      { side: "in",  size: 2,  colour: [63, 0, 0] },    // red inner border
      { side: "out", size: 2,  colour: [0, 0, 63],
        style: "raised", highlight: [30,30,63], shadow: [0,0,16] },
    ],
  } }
```

That single paint renders a black polygon with a red inner outline and a lit
blue outer outline. In the editor, select a paint op and press **+ edge trim**;
the band list is edited with add/remove buttons, number fields and colour
pickers. Large `in` sizes fill the whole interior; later trims then
overwrite the edge bands, so the list reads outside-in (or inside-out) like
layers.

## 13 styles, live

<div class="texgen-gallery" data-gallery="trims"></div>

Left to right: no trim, a 2px `in` band, a 2px `out` band, and the stacked
black/red/blue example. The last tile is a raised inner rim.

## Fields

| field | type | default | notes |
| --- | --- | --- | --- |
| `side` | `in` \| `out` | `in` | band inside or outside the shape |
| `size` | int ≥ 0 | `2` | band thickness in pixels; `0` disables the entry |
| `colour` | `[r,g,b]` | `[0, 0, 0]` | band body |
| `style` | 13 styles (see below) | `none` | optional edge lighting |
| `highlight` | `[r,g,b]` | `[92, 92, 84]` | lit edge |
| `shadow` | `[r,g,b]` | `[6, 6, 6]` | shaded edge |

## Play with the stack

<div class="texgen-playground" data-samples="trims" data-texture="stack">
<script type="text/plain" class="texgen-source">
{
  canvas: { width: 64, height: 64 },
  textures: {
    stack: {
      ops: [
        { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [8, 10, 14] } } },
        { paint: {
            shape: { kind: "polygon", points: [[12, 8], [52, 8], [52, 56], [12, 56]] },
            fill: { kind: "flat", colour: [26, 28, 30] },
            trim: [
              { side: "in", size: 64, colour: [0, 0, 0] },
              { side: "in", size: 3, colour: [70, 4, 6] },
              { side: "out", size: 3, colour: [8, 10, 64], style: "raised",
                highlight: [40, 42, 100], shadow: [2, 2, 20] },
            ] } },
      ],
    },
    rim: {
      ops: [
        { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [8, 10, 14] } } },
        { paint: { shape: { kind: "round", rect: [10, 10, 54, 54], radius: 12 },
                   fill: { kind: "flat", colour: [30, 32, 34] },
                   trim: [{ side: "in", size: 4, colour: [60, 64, 68], style: "raised",
                            highlight: [190, 210, 230], shadow: [4, 6, 10] }] } },
      ],
    },
  },
}
</script>
</div>

## Distance

Bands use the same 4-neighbour steps as `dilate`/`erode`: `size: 1` is the ring
of pixels touching the outside (for `in`) or the shape (for `out`), `size: 2`
adds the next ring, and so on. On diagonals a 2-pixel band is therefore
Manhattan-thick, matching the existing border and inset behaviour.

Patch indices in `frame_patches` refer to positions in the shared `ops` list.
Editing the shared list structure directly (rather than through the editor)
can therefore shift what a patch replaces.

An `out` trim paints outside the shape mask, so it is a cheap way to add an
outline or a colour key around a polygon without dilating the fill itself.

## Styles

- `raised`: the outer edge facing up/left is `highlight`, down/right is `shadow`
- `inset`: the reverse
- `none`: a flat band in `colour`
- `bevel` / `groove` / `ridge`: lit, recessed and double-lit bands
- `outline`: only the band edge
- `double`: inner and outer rings, empty middle
- `dashed` / `dotted`: broken indicator bands
- `glow`: inner-to-outer fade
- `gradient`: distance-based ramp
- `pulse`: animated highlight, driven by the frame number

Only the outermost edge of the band is shaded, so a large `in` trim acts as a
flat fill with a one-pixel lit rim.

## Ordering

Trims run after `fill` and `border`, and before `content`, in list order. Later
entries paint over earlier ones. Repeating side/size entries is allowed and is
how multi-colour borders are built.

## With masks

Because a trim follows any silhouette, it works on `mask` shapes too. That
pairs with the editor's **mask from colour** button: click a pixel, turn that
colour into a mask layer, then add `in`/`out` trims to outline or key it.
