# Tweens

Any numeric field can be animated with a tween track on the texture:

```json5
{
  frames: 16,
  ops: [
    { name: "hatch",
      paint: { shape: { kind: "whole" },
               fill: { kind: "paletteBands", colour: [10,10,20],
                       colour2: [220,60,40], colour3: [40,200,90],
                       cells: 5, offset_x: 0 } } },
  ],
  animate: [
    { path: "ops.hatch.fill.offset_x", from: 0, to: 36,
      duration: 15, ease: "linear" },
    { path: "ops.hatch.fill.cells", from: 4, to: 12,
      duration: 15, ease: "sine", pingpong: true },
  ],
}
```

Paths are dotted and relative to the texture: list indices are numeric,
dictionary keys are strings. Ops can be named (`{ name: "hatch", paint: … }`)
and the name used instead of an index: `ops.hatch.fill.offset_x`. Integers stay integers; floats stay floats. This
works for shape rects, fill scales/cells/offsets/speeds, content parameters,
border/trim sizes and filter fields.

## Fields

| field | default | meaning |
| --- | --- | --- |
| `path` | — | `ops.0.fill.cells`, `ops.hatch.fill.cells`, `ops.2.shape.rect.0`, … |
| `from` | — | value at the start |
| `to` | — | value at the end |
| `duration` | `0` | frames; `0` uses `texture.frames - 1` |
| `delay` | `0` | frames before the tween starts |
| `ease` | `sine` | `linear`, `sine`, `quad`, `cubic` or `step` |
| `loop` | `true` | repeat within the texture duration |
| `pingpong` | `false` | reverse at the end instead of jumping back |

## Editor

The inspector has a **numeric tweens** panel. Select an op, press **+ tween a
number**, and the default path targets that op's fill (or shape rect). Edit the
path and values there; the canvas re-renders on every change.

## Live tween

<div class="texgen-playground" data-samples="animations" data-texture="tween">
<script type="text/plain" class="texgen-source">
{
  canvas: { width: 64, height: 64 },
  textures: {
    tween: {
      frames: 12,
      ops: [
        { name: "hatch",
          paint: { shape: { kind: "whole" },
                   fill: { kind: "paletteBands", colour: [10,10,20],
                           colour2: [220,60,40], colour3: [40,200,90],
                           cells: 5, offset_x: 0 } } },
        { paint: { shape: { kind: "round", rect: [14,14,50,50], radius: 8 },
                   fill: { kind: "flat", colour: [8,10,12] },
                   content: { kind: "paletteBars", ink: [220,170,40],
                              ink2: [50,200,160] } } },
      ],
      animate: [
        { path: "ops.hatch.fill.offset_x", from: 0, to: 36,
          duration: 11, ease: "linear" },
        { path: "ops.0.fill.cells", from: 4, to: 12,
          duration: 11, ease: "sine", pingpong: true },
        { path: "ops.1.shape.rect.0", from: 10, to: 18,
          duration: 11, ease: "quad" },
      ],
    },
  },
}
</script>
</div>

<div class="tg-callout"><b>Offsets:</b> the primitive palette fills expose
<code>offset_x</code> and <code>offset_y</code> so sliding pattern coordinates
can be tweened without moving the shape mask.</div>
