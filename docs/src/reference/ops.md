# Ops

A texture is an ordered list. Each op either paints or applies an effect to the
whole canvas. Order is significant: later ops cover earlier ones. Any op can
carry an optional `name`, which can be used in [tweens](tweens.md) instead of
its list index: `{ name: "hatch", paint: { … } }` → `ops.hatch.fill.cells`.

## How the op examples work

Every op has its own section below with a live example tile tailored to
that op. Each tile starts from a simple, suitable base surface and applies
only the documented op on top, so its effect is easy to see. Hover a tile
to read its key knobs, or click a tile to load it into the nearest live
playground.

## `paint`

<div class="texgen-gallery" data-gallery="ops" data-op="paint"></div>

```json5
{ paint: {
    shape: { kind: "rect", rect: [8, 8, 56, 56] },
    fill: { kind: "flat", colour: [40, 40, 40] },
    border: { width: 2, style: "raised" },
    trim: [{ side: "in", size: 2, colour: [63, 0, 0] }],
    content: { kind: "glyphs" },
    clip: { kind: "rect", rect: [0, 0, 64, 64] },
  } }
```

| field | required | effect |
| --- | --- | --- |
| `shape` | yes | the mask everything else is clipped to |
| `fill` | no | paints inside the mask (default flat black) |
| `border` | no | ring drawn outside the mask, following its silhouette |
| `trim` | no | ordered `in`/`out` colour bands, see [Trims](trims.md) |
| `content` | no | generated screen content, clipped to the mask |
| `clip` | no | intersects the mask and becomes the content's layout box |
| `transparent` | no | colour-keyed pixels leave the layers underneath visible |

### Per-op transparency

Add `transparent` to a paint op and matching pixels are not composited, so
whatever was painted earlier shows through. This is how you put lava over a
background and let the dark rock/crust punch holes in it.

```json5
{ paint: {
    shape: { kind: "whole" },
    fill: { kind: "damage", colour: [10, 8, 6], colour2: [220, 120, 40] },
    transparent: { luma: [0, 45] },   // key out dark pixels
  } }
```

| field | effect |
| --- | --- |
| `colours` | key pixels within `tolerance` (per channel) of any listed RGB |
| `ranges` | key pixels inside any inclusive `[low, high]` RGB range |
| `luma` | key pixels whose luminance is inside `[low, high]` |
| `tolerance` | per-channel slack for `colours`, default `0` |

At least one of `colours`, `ranges` or `luma` is required. The key applies to
the whole paint op, including its border, trim and content.

### Named masks

A transparency key can publish its keyed pixels as a named mask:

```json5
{ paint: {
    shape: { kind: "whole" },
    fill: { kind: "damage", … },
    transparent: { luma: [0, 55], as: "holes", sample: "first" },
  } }
```

| field | effect |
| --- | --- |
| `as` | name used by later ops |
| `sample` | `"live"` recomputes each frame; `"first"` freezes its first rendered frame |
| `publish` | `"keyed"` (default) marks keyed-out pixels; `"opaque"` marks the pixels that were composited |

A paint op can also publish its touched-pixel mask simply by giving the op a
`name` (the same optional name used by tween paths): any later `paint.mask`,
`blur.mask` or `glow.mask` can reference it. That mask is the union of the
shape, the border's dilated ring, and any outward trims — every pixel the
paint op can paint. The special name `@previous` always means that mask for
the immediately preceding paint op, so
`{ blur: { radius: 1, mask: "@previous" } }` blurs only that layer:

```json5
{ textures: { sign: { ops: [
  { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [10, 10, 12] } } },
  { name: "label", paint: { shape: { kind: "mask", rects: [[4, 4, 12, 8]] },
                            fill: { kind: "flat", colour: [220, 220, 220] } } },
  { blur: { radius: 1, mask: "label" } },   // or mask: "@previous"
] } } }
```

Once named, the mask can clip a later paint op:

```json5
{ paint: { shape: { kind: "whole" }, mask: "holes",
           fill: { kind: "flat", colour: [255, 180, 60] } } }
```

or focus an effect. `infill` and `outfill` are weights for inside and outside
the mask: `1 / 0` is inside only, `0 / 1` outside only, and `1 / 1` both.
They are gated to the mask boundary, so a large `infill` cannot draw into the
outfill side. `grow` expands the mask before use, and `feather` softens the
falloff within each side:

```json5
{ glow: { radius: 2, amount: 0.8, colour: [255, 160, 60],
          mask: "holes", infill: 1, outfill: 0.35,
          grow: 1, feather: 1 } }
```

Glow also exposes the bloom tuning that used to be hardcoded:

| field | default | effect |
| --- | --- | --- |
| `threshold` | `110` | source luma below this contributes no glow |
| `falloff` | `145` | luma range above the threshold for full strength; higher is dimmer |

Masks are available to ops after the producer. A `live` mask follows an
animated key; a `first` mask stays fixed across the animation. Each named mask
also gets a tab in the editor preview: selecting it splits the view into the
texture and that mask.

Top-level [`masks`](manifest.md#reusable-masks) definitions are also available
by name anywhere in the manifest, even before any producer, and can be used
either as `paint.mask` / `glow.mask` / `blur.mask` or as a paint shape
(`shape: { kind: "mask", ref: "name" }`). `blur.mask` blurs only around the
masked region: the mask weight spreads with the blur kernel and blends the
blurred and original pixels (using the same `grow`, `feather`, `infill` and
`outfill` controls as glow), so a paint layer's edges soften into their
neighbours instead of the whole canvas blurring.

### Live example: infill glow through stable holes

The lava layer keys out its dark crust once at frame 0 (`sample: "first"`), so
the holes stay put while the lava pulses. The glow is then masked to those
holes and feathered, making the crystal underneath catch the light.

<div class="texgen-playground" data-samples="general" data-texture="mask-glow">
<script type="text/plain" class="texgen-source">
{
  canvas: { width: 64, height: 64 },
  textures: {
    "mask-glow": {
      frames: 8,
      seed: "mask-glow-demo",
      ops: [
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "crystal", colour: [4, 16, 26],
                           colour2: [50, 220, 215], colour3: [4, 44, 54],
                           cells: 9 } } },
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "damage", colour: [18, 5, 2],
                           colour2: [255, 150, 30], colour3: [0, 0, 0],
                           cells: 10, contrast: 1.7, octaves: 3,
                           roughness: 0.55, speed: 1.2, pulse: 0.75 },
                   transparent: { luma: [0, 55], as: "holes",
                                  sample: "first" } } },
        { glow: { radius: 3, amount: 0.9, colour: [255, 160, 60],
                  mask: "holes", grow: 1, feather: 1 } },
        { grain: { amount: 0.02 } },
      ],
    },
  },
}
</script>
</div>

### Live example: lava over crystal

The background is a faceted teal crystal. The lava layer on top keys out its
own dark crust, so the crystal shows through the holes instead of being covered.

<div class="texgen-playground" data-samples="general" data-texture="lava-over-crystal">
<script type="text/plain" class="texgen-source">
{
  canvas: { width: 64, height: 64 },
  textures: {
    "lava-over-crystal": {
      frames: 8,
      seed: "transparency-demo",
      ops: [
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "crystal", colour: [4, 16, 26],
                           colour2: [50, 220, 215], colour3: [4, 44, 54],
                           cells: 9 } } },
        { glow: { radius: 2, amount: 0.45, colour: [80, 240, 230] } },
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "damage", colour: [18, 5, 2],
                           colour2: [255, 150, 30], colour3: [0, 0, 0],
                           cells: 10, contrast: 1.7, octaves: 3,
                           roughness: 0.55, speed: 1.2, pulse: 0.75 },
                   transparent: { luma: [0, 55] } } },
        { grain: { amount: 0.02 } },
        { glow: { radius: 2, amount: 0.35, colour: [255, 160, 60] } },
      ],
    },
  },
}
</script>
</div>

## `bevel`

<div class="texgen-gallery" data-gallery="ops" data-op="bevel"></div>

```json5
{ bevel: { strength: 0.06, clamp: 10, gap: 110 } }
```

Walks the canvas and adjusts each pixel by the difference to the pixel above and
to the left: lighter next to darker, darker next to lighter. `gap` skips pairs
whose luma differs by more than the value (a plate against a white surround, for
example), and `clamp` limits the adjustment per pixel.

| field | default |
| --- | --- |
| `strength` | `0.06` |
| `clamp` | `10` |
| `gap` | `110` |

## `bevelTiles`

<div class="texgen-gallery" data-gallery="ops" data-op="bevelTiles"></div>

```json5
{ bevelTiles: { period: 32, offset_a: 16, offset_b: 15, base: 54, strength: 1 } }
```

Overlays a seamless diamond-tile bevel on any surface. Two periodic diagonal
groove profiles (one keyed by `x - y`, one by `x + y`) are multiplied together;
distances that darken become a black-alpha shadow and distances that lighten
become a white-alpha highlight. `base` is the reference flat-face brightness
used to convert the highlight multiplier into alpha, and `strength` scales the
overlay (for a stronger 3D effect, `1.3`). Keep `period` set to a divisor of
the canvas size and the pattern tiles cleanly.

| field | default | effect |
| --- | --- | --- |
| `period` | `32` | groove repeat in pixels |
| `offset_a` | `16` | shift of the `x - y` groove family |
| `offset_b` | `15` | shift of the `x + y` groove family |
| `base` | `54` | reference tile-face brightness (0-255) |
| `strength` | `1` | overlay alpha scale |
| `mask` | `null` | optional named mask limiting where the bevel applies |
| `infill` | `1` | weight inside the mask |
| `outfill` | `0` | weight outside the mask |
| `grow` | `0` | expand the mask before beveling |
| `feather` | `0` | soften the mask falloff |

The optional mask controls use the same weights as [`glow`](#glow), so
`infill: 0, outfill: 1` applies the bevel only outside a named window/shape
mask while leaving masked areas flat.

### Another example: embossed diamond plate

```json5
{ ops: [
    { paint: { shape: { kind: "whole" },
               fill: { kind: "steel", colour: [72, 84, 96],
                       colour2: [132, 146, 160], cells: 7 } } },
    { bevelTiles: { period: 16, offset_a: 8, offset_b: 7,
                    base: 64, strength: 1.35 } },
  ] }
```

## `gridTiles`

<div class="texgen-gallery" data-gallery="ops" data-op="gridTiles"></div>

```json5
{ gridTiles: { period_x: 64, period_y: 32, offset_x: 34, offset_y: 19,
               groove_x: 3, groove_y: 4, strength: 1 } }
```

Overlays crisp rectangular slabs on any surface: dark grooves on the right and
bottom of each tile, soft stepped shadows just inside them, and mitred white
highlights on the top and left edges. The tile centres stay transparent, and
the pattern wraps seamlessly when the periods divide the canvas size.

| field | default | effect |
| --- | --- | --- |
| `period_x` | `64` | horizontal tile repeat in pixels |
| `period_y` | `32` | vertical tile repeat in pixels |
| `offset_x` | `34` | horizontal origin of the slab layout |
| `offset_y` | `19` | vertical origin of the slab layout |
| `groove_x` | `3` | right-side groove thickness |
| `groove_y` | `4` | bottom groove thickness |
| `strength` | `1` | overlay alpha scale |

### Another example: square steel slabs

```json5
{ ops: [
    { paint: { shape: { kind: "whole" },
               fill: { kind: "steel", colour: [46, 54, 62],
                       colour2: [130, 140, 150], cells: 7 } } },
    { gridTiles: { period_x: 32, period_y: 32, offset_x: 8, offset_y: 12,
                   groove_x: 2, groove_y: 3, strength: 1.3 } },
  ] }
```

## `hexTiles`

<div class="texgen-gallery" data-gallery="ops" data-op="hexTiles"></div>

```json5
{ hexTiles: { period_x: 24, period_y: 16, offset_x: 0, offset_y: 0,
              groove: 0.6, inner: 1.8, outer: 2.9, strength: 1,
              highlight: 1, shadow: 1 } }
```

Overlays a seamless lattice of flat-topped stretched hexagons and small
diamonds on any surface. Thin dark grooves mark the tile edges; the top-left
side of every groove gets soft white highlights and the bottom-right side gets
soft black shadows, leaving tile centres untouched. Default periods repeat
every 24 px across and 16 px down.

| field | default | effect |
| --- | --- | --- |
| `period_x` | `24` | horizontal tile repeat in pixels |
| `period_y` | `16` | vertical tile repeat in pixels |
| `offset_x` | `0` | horizontal lattice origin |
| `offset_y` | `0` | vertical lattice origin |
| `groove` | `0.6` | groove half-width in pixels |
| `inner` | `1.8` | stronger highlight/shadow band half-width |
| `outer` | `2.9` | soft highlight/shadow falloff half-width |
| `strength` | `1` | overall overlay alpha scale |
| `highlight` | `1` | scale for the top-left white highlight bands |
| `shadow` | `1` | scale for the bottom-right black shadow bands |

### Another example: tight hex lattice

```json5
{ ops: [
    { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [56, 64, 72] } } },
    { hexTiles: { period_x: 16, period_y: 12, offset_x: 4, offset_y: 2,
                  groove: 0.5, inner: 1.4, outer: 2.2, strength: 1.25 } },
  ] }
```

## `lines`

<div class="texgen-gallery" data-gallery="ops" data-op="lines"></div>

```json5
{ lines: { width: 1, shade: -22, shade_dark: -14 } }
```

Draws the texture's `guides` as one-pixel grooves. `shade` applies on light
pixels, `shade_dark` on dark ones; `width` is reserved.

## `grain`

<div class="texgen-gallery" data-gallery="ops" data-op="grain"></div>

```json5
{ grain: { amount: 0.01, clean_above: 232 } }
```

Adds deterministic per-pixel noise. Pixels brighter than `clean_above` are left
untouched so white surrounds stay clean. `amount` is a fraction of full scale
(`0.01` ≈ ±1.3 levels).

## `alpha`

<div class="texgen-gallery" data-gallery="ops" data-op="alpha"></div>

```json5
{ alpha: { index: 255, rects: [[0, 0, 3, 64], [61, 0, 64, 64]] } }
```

After quantisation, forces every pixel in `rects` to `index`. The same index is
excluded during quantisation, so no opaque pixel can accidentally become
transparent. Set `texture.alpha_index` too; the editor and exporters use it.

Alpha can also come from a named mask — a named paint op's footprint, a
`transparent.as` mask, a top-level `masks` definition, or `"@previous"`:

```json5
{ alpha: { index: 255, mask: "holes" } }
{ alpha: { index: 255, mask: "holes", mask_invert: true } }
```

Pixels where the mask weight is above `0.5` become transparent (or the outside
when `mask_invert: true`); `rects` and `mask` are combined as a union. Multiple
`alpha` ops are unioned too, so adding a new one never discards earlier alpha
masks. In the editor, select an alpha op and click **draw alpha** (or press `B`)
to paint the transparent pixels directly; strokes are saved as compressed
`alpha.rects` runs. **alpha from colour** picks a pixel and auto-adds an
`alpha` op covering every pixel of that palette index.

### Another example: cut-out corners

```json5
{ alpha_index: 255,
  ops: [
    { paint: { shape: { kind: "rect", rect: [8, 8, 56, 56] },
               fill: { kind: "gradient", colour: [40, 90, 140],
                       colour2: [230, 170, 80], angle: 45 } } },
    { alpha: { index: 255, rects: [[8, 8, 18, 18], [46, 8, 56, 18],
                                   [8, 46, 18, 56], [46, 46, 56, 56]] } },
  ] }
```

## `blur`

<div class="texgen-gallery" data-gallery="ops" data-op="blur"></div>

Box-blurs the canvas, softening edges and high-frequency noise. `passes`
applies the kernel more than once. The optional named-mask controls use the
same `infill` / `outfill` / `grow` / `feather` weights as
[`glow`](#glow), so you can blur only one layer instead of the whole plate.

```json5
{ blur: { radius: 2, passes: 1 } }
```

| field | default | effect |
| --- | --- | --- |
| `radius` | 1 | box-blur radius in pixels |
| `passes` | 1 | number of blur passes |
| `mask` | `null` | optional named mask to focus the blur |
| `infill` | 1 | weight inside the mask |
| `outfill` | 0 | weight outside the mask |
| `grow` | 0 | expand the mask before blurring |
| `feather` | 0 | soften the mask falloff |

## `soften`

<div class="texgen-gallery" data-gallery="ops" data-op="soften"></div>

Blends each pixel with its four orthogonal neighbours. It is a subtle
softening pass, useful for taking the hard edge off dither or noise without
the wide averaging of a box blur.

```json5
{ soften: { amount: 0.5, passes: 1 } }
```

| field | default | effect |
| --- | --- | --- |
| `amount` | 0.5 | 0..1 blend toward the neighbour average |
| `passes` | 1 | number of softening passes |

### Another example: doubled softness

```json5
{ ops: [
    { paint: { shape: { kind: "whole" },
               fill: { kind: "checker", cells: 8 } } },
    { soften: { amount: 0.85, passes: 3 } },
  ] }
```

## `sharpen`

<div class="texgen-gallery" data-gallery="ops" data-op="sharpen"></div>

Unsharp-masks each pixel against the average of its eight neighbours.
Good for crisping up plasma, crystal or noisy edges before quantisation.

```json5
{ sharpen: { amount: 0.6 } }
```

| field | default | effect |
| --- | --- | --- |
| `amount` | 0.6 | edge boost multiplier |

## `tint`

<div class="texgen-gallery" data-gallery="ops" data-op="tint"></div>

Washes every pixel toward a single colour by `amount`. Useful for ambient
lighting, dust, rust atmosphere and palette unification.

```json5
{ tint: { colour: [220, 120, 40], amount: 0.45 } }
```

| field | default | effect |
| --- | --- | --- |
| `colour` | `[40,80,140]` | target wash colour |
| `amount` | 0.35 | 0..1 mix toward `colour` |

## `duotone`

<div class="texgen-gallery" data-gallery="ops" data-op="duotone"></div>

Maps luminance onto a two-colour gradient: dark pixels become `colour` and
bright pixels become `colour2`. Ideal for false-colour readouts, terminals
and stylised metal or stone.

```json5
{ duotone: { colour: [8, 12, 40], colour2: [240, 220, 120] } }
```

| field | default | effect |
| --- | --- | --- |
| `colour` | `[10,20,50]` | colour at black |
| `colour2` | `[220,200,120]` | colour at white |

## `contrast`

<div class="texgen-gallery" data-gallery="ops" data-op="contrast"></div>

Pushes colours away from mid-grey by `1 + amount`. Positive values increase
contrast; negative values flatten it.

```json5
{ contrast: { amount: 0.5 } }
```

| field | default | effect |
| --- | --- | --- |
| `amount` | 0.3 | contrast factor added to 1 |

## `emboss`

<div class="texgen-gallery" data-gallery="ops" data-op="emboss"></div>

Adds a diagonal embossed relief: each pixel is offset by the luminance
difference between its upper/left and lower/right neighbours. Great for
making flat fills and patterns look stamped.

```json5
{ emboss: { strength: 0.8 } }
```

| field | default | effect |
| --- | --- | --- |
| `strength` | 0.8 | relief multiplier |

## `edges`

<div class="texgen-gallery" data-gallery="ops" data-op="edges"></div>

Replaces pixels where the luminance difference from the left plus from above
reaches `threshold` with a flat outline colour. Useful for blueprints,
circuit masks and detecting shape boundaries.

```json5
{ edges: { threshold: 22, colour: [220, 240, 255] } }
```

| field | default | effect |
| --- | --- | --- |
| `threshold` | 28 | minimum summed edge difference |
| `colour` | `[220,240,255]` | edge pixel colour |

## `dither`

<div class="texgen-gallery" data-gallery="ops" data-op="dither"></div>

Quantises the canvas into `levels` brightness steps using a 4×4 ordered
Bayer matrix. It creates classic patterned gradients and retro shading.

```json5
{ dither: { levels: 4 } }
```

| field | default | effect |
| --- | --- | --- |
| `levels` | 4 | number of quantisation levels |

## `vignette`

<div class="texgen-gallery" data-gallery="ops" data-op="vignette"></div>

Darkens the corners by blending toward `colour` with a radial quadratic
falloff. It frames a panel or screen naturally without adding a border.

```json5
{ vignette: { amount: 0.7, colour: [0, 0, 0] } }
```

| field | default | effect |
| --- | --- | --- |
| `amount` | 0.55 | 0..1 corner darkening strength |
| `colour` | `[0,0,0]` | corner colour |

## `shade`

<div class="texgen-gallery" data-gallery="ops" data-op="shade"></div>

Fades from one edge toward a colour over a fraction of the canvas height —
the vertical title-band dimmer that lets a bright wordmark sit over a busy
backdrop. `falloff` is the fraction of the height affected, `power` bends the
ramp, and `edge` picks the top or bottom.

```json5
{ shade: { amount: 0.55, falloff: 0.62, power: 1.4,
           colour: [0, 0, 0], edge: "top" } }
```

| field | default | effect |
| --- | --- | --- |
| `amount` | 0.55 | strength at the chosen edge (0..1) |
| `falloff` | 0.62 | fraction of height covered by the fade |
| `power` | 1.4 | ramp exponent |
| `colour` | `[0,0,0]` | colour blended toward |
| `edge` | `"top"` | `"top"` or `"bottom"` |

### Another example: bottom title band

```json5
{ ops: [
    { paint: { shape: { kind: "whole" },
               fill: { kind: "gradient", colour: [40, 88, 132],
                       colour2: [235, 190, 110], angle: 90 } } },
    { shade: { amount: 0.85, falloff: 0.45, power: 2.0,
               colour: [4, 6, 12], edge: "bottom" } },
  ] }
```

## `glow`

<div class="texgen-gallery" data-gallery="ops" data-op="glow"></div>

Blooms bright pixels into their surroundings with a box-kernel glow. Pixels
below `threshold` contribute nothing; `falloff` spreads the brightness
range. Optional named-mask controls focus the bloom on one layer, with
`infill` / `outfill` / `grow` / `feather` shaping.

```json5
{ glow: { radius: 3, amount: 0.8, colour: [120, 180, 255] } }
```

| field | default | effect |
| --- | --- | --- |
| `radius` | 2 | bloom radius in pixels |
| `amount` | 0.5 | glow blend strength |
| `colour` | `[120,180,255]` | bloom tint |
| `mask` | `null` | optional named mask |
| `infill` | 1 | weight inside the mask |
| `outfill` | 0 | weight outside the mask |
| `grow` | 0 | expand the mask before blooming |
| `feather` | 0 | soften the mask falloff |
| `threshold` | 110 | minimum source luma that glows |
| `falloff` | 145 | luma range above threshold for full strength |

## `warp`

<div class="texgen-gallery" data-gallery="ops" data-op="warp"></div>

Distorts the canvas by displacing each pixel with two layered value-noise
fields. `amount` is the maximum pixel shift and `scale` controls how broad
the bends are. Keeps edges intact instead of replacing the texture.

```json5
{ warp: { amount: 4, scale: 10, seed: 0 } }
```

| field | default | effect |
| --- | --- | --- |
| `amount` | 4 | maximum displacement in pixels |
| `scale` | 10 | noise scale (larger = smoother bends) |
| `seed` | 0 | noise seed |

## `relief`

<div class="texgen-gallery" data-gallery="ops" data-op="relief"></div>

Lights the existing luminance as a height field from `angle`, adding or
subtracting brightness from the local gradient. This is what makes flat
checker and patterned fills read as raised or inset surfaces.

```json5
{ relief: { strength: 1.0, angle: 45 } }
```

| field | default | effect |
| --- | --- | --- |
| `strength` | 1.0 | gradient light multiplier |
| `angle` | 45 | lighting direction in degrees |

## `striate`

<div class="texgen-gallery" data-gallery="ops" data-op="striate"></div>

Adds directional light/dark bands (a sine brightness wave) *on top of* the
existing surface; it never replaces the fill, so concrete keeps its grain and
metal keeps its dirt. Bands repeat every `period` pixels across the direction
set by `angle`. `amount` is the brightness delta, `contrast` shapes the wave
(above 1 narrows the bright peaks into thin streaks; below 1 gives broad soft
waves), and `scale` adds fbm wobble that bends the bands (0 keeps them straight).
Think raking light across stone strata, corrugated panels or brushed metal.

```json5
{ striate: { amount: 24, period: 10, angle: 45, scale: 0.5, contrast: 2.6, seed: 0 } }
```

| field | default | effect |
| --- | --- | --- |
| `amount` | 10 | brightness delta of the light/dark bands |
| `period` | 8 | spacing between bands in pixels |
| `angle` | 0 | band direction in degrees |
| `scale` | 0.4 | wobble that bends the bands (0 = straight) |
| `contrast` | 1.0 | band shape: >1 thin bright streaks, <1 broad soft waves |
| `seed` | 0 | wobble seed |

### Another example: raking steel streaks

```json5
{ ops: [
    { paint: { shape: { kind: "whole" },
               fill: { kind: "steel", colour: [76, 84, 94],
                       colour2: [146, 156, 168], cells: 7 } } },
    { striate: { amount: 18, period: 6, angle: 20, scale: 0.35,
                 contrast: 1.8, seed: 7 } },
  ] }
```

## `source`

<div class="texgen-gallery" data-gallery="ops" data-op="source"></div>

Draws an exact palette-index bitmap from a source `.idx` file into the canvas.
The indices go through the manifest palette like painted pixels, so use a
palette the bitmap was rendered against for a faithful copy. `offset_x` /
`offset_y` place it and `wrap: true` tiles it.

The repository ships one self-made demo bitmap at
`manifests/source-demo/screen-panel.idx` (rendered from `example.json5`).

```json5
{ source: { file: "source-demo/screen-panel.idx", width: 64, height: 64 } }
```

| field | default | effect |
| --- | --- | --- |
| `file` | required | manifest-relative `...idx` path (resolved under `manifests/` by the CLI; bundled in the browser engine) |
| `width` | required | source width in pixels |
| `height` | required | source height in pixels |
| `offset_x` | 0 | horizontal destination offset |
| `offset_y` | 0 | vertical destination offset |
| `wrap` | false | wrap destination coordinates across edges |
| `blend` | `"replace"` | `"replace"` or `"screen"` (screen keeps black transparent for light overlays) |

## `reference`

<div class="texgen-gallery" data-gallery="ops" data-op="reference"></div>

Splice another texture's definitions into this texture at this point:

```json5
{ textures: {
    base: { seed: "panel", ops: [ /* base surface */ ] },
    variant: { seed: "panel", ops: [
      { reference: "base" },
      /* extra ops build on top of the shared definition */
      { tint: { colour: [220, 120, 40], amount: 0.25 } },
    ] },
  } }
```

The referenced texture's **effective ops for the current frame** are expanded
inline: its `frame_ops`/`frame_patches` selection and `animate` tweens apply
first, then its ops are inserted. References can nest. The referencing texture
supplies the seed, size, palette, frame count and masks; named masks published
by the referenced ops are available to later ops in the referencing texture.
`lines` still uses the referencing texture's `guides`.

References must name a texture in the same manifest. Unknown names and cycles
are render errors.

Set `virtual: true` on a texture to keep it as a reusable definition without
emitting it in the rendered output. Virtual textures still participate in
references, nested references and animation, and are skipped by `render()`
and the browser's `renderManifest()`.

## `rays`

<div class="texgen-gallery" data-gallery="ops" data-op="rays"></div>

Straight radial energy veins / cables radiating from a point (default: canvas
centre), each with a bright core, additive glow, optional straight branch and a
lit tip. Useful for red laser veins, cracks or circuit roots around an eye,
reactor or core. Painted in manifest order, so a later lens or housing op covers
the convergence point.

```json5
{ rays: { count: 17, length: 120, origin: [160, 100], width: 1.1,
          colour: [244, 44, 24], glow: [178, 22, 12],
          glow_radius: 3.5, glow_amount: 0.6, branch: 0.5,
          jitter: 0.22, falloff: 0.3, seed: 4 } }
```

| field | default | effect |
| --- | --- | --- |
| `count` | 16 | number of radial veins |
| `length` | 110 | base vein length in pixels |
| `start` | 0 | inner start radius from the origin |
| `width` | 1 | core line half-width |
| `colour` | `[244,44,24]` | bright core colour |
| `glow` | `[178,22,12]` | additive halo colour |
| `glow_radius` | 3.5 | halo falloff radius |
| `glow_amount` | 0.6 | halo strength |
| `branch` | 0.5 | probability of adding one straight branch |
| `jitter` | 0.22 | angular irregularity |
| `falloff` | 0.3 | core strength at the vein tip |
| `origin` | canvas centre | `[x,y]` origin point |
| `seed` | 0 | layout seed |

### Another example: branching amber veins

```json5
{ ops: [
    { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [10, 12, 16] } } },
    { rays: { count: 24, length: 40, width: 0.9,
              colour: [255, 170, 40], glow: [255, 80, 20],
              glow_radius: 5, glow_amount: 0.4, branch: 0.75,
              jitter: 0.5, seed: 9 } },
  ] }
```

## `rays` trait notes

`rays` only adds light; use it after rock/metal and before the lens housing.

## `scanlines`

<div class="texgen-gallery" data-gallery="ops" data-op="scanlines"></div>

Darkens every Nth row toward a colour, for CRT / monitor scanlines over a
finished screen. It is an effect, not a fill, so it preserves the art beneath.

```json5
{ scanlines: { period: 2, offset: 0, amount: 0.14, colour: [0, 0, 0] } }
```

| field | default | effect |
| --- | --- | --- |
| `period` | 2 | row period in pixels |
| `offset` | 0 | row phase offset |
| `amount` | 0.14 | darkening strength (0..1) |
| `colour` | `[0,0,0]` | colour blended toward |

### Another example: CRT terminal

```json5
{ ops: [
    { paint: { shape: { kind: "rect", rect: [8, 8, 56, 56] },
               fill: { kind: "flat", colour: [10, 14, 18] },
               content: { kind: "terminal", ink: [90, 240, 180],
                          lines: ["> LINK", "READY"] } } },
    { scanlines: { period: 3, offset: 1, amount: 0.35, colour: [0, 8, 12] } },
  ] }
```

## `glitch`

<div class="texgen-gallery" data-gallery="ops" data-op="glitch"></div>

Shift horizontal tear bands by a few pixels (CRT / tape glitch), optionally
restricted to a circle around `origin` so an eye or screen tears inside its
housing while the frame stays put. The top row of each band gets a tinted
`highlight` edge.

```json5
{ glitch: { bands: [ { y: 24, height: 3, shift: 4 },
                     { y: 30, height: 2, shift: -3 } ],
            origin: [32, 32], radius: 22,
            highlight: [100, 20, 14], highlight_amount: 0.35 } }
```

| field | default | effect |
| --- | --- | --- |
| `bands` | `[]` | list of `{ y, height, shift }` tear bands |
| `origin` | canvas centre | circle centre for `radius > 0` |
| `radius` | 0 | restrict shifting to pixels within this circle (0 = whole rows) |
| `highlight` | `[100,20,14]` | tint added to each band's top row |
| `highlight_amount` | 0.35 | tint strength (0..1) |

### Another example: circular localized tear

```json5
{ ops: [
    { paint: { shape: { kind: "whole" },
               fill: { kind: "checker", cells: 6,
                       colour: [44, 86, 140], colour2: [214, 178, 96] } } },
    { glitch: { bands: [{ y: 12, height: 5, shift: 6 },
                        { y: 32, height: 4, shift: -7 },
                        { y: 48, height: 6, shift: 5 }],
                origin: [32, 32], radius: 22,
                highlight: [130, 28, 18], highlight_amount: 0.55 } },
  ] }
```

## `shadow`

<div class="texgen-gallery" data-gallery="ops" data-op="shadow"></div>

Ambient shadow cast outside a shape onto whatever is already painted. Pixels
outside the shape are blended toward `colour` with a linear falloff over
`distance` pixels; paint the shape itself afterwards so it covers the inner
edge.

```json5
{ shadow: { shape: { kind: "round", rect: [12, 12, 52, 52], radius: 12 },
            distance: 7, amount: 0.42, colour: [0, 0, 0] } }
```

| field | default | effect |
| --- | --- | --- |
| `shape` | `whole` | shape that casts the shadow |
| `distance` | 7 | falloff distance in pixels outside the shape |
| `amount` | 0.42 | darkening at the shape edge (0..1) |
| `colour` | `[0,0,0]` | shadow colour blended toward |

### Another example: deep drop shadow

```json5
{ ops: [
    { paint: { shape: { kind: "whole" },
               fill: { kind: "plasma", colour: [210, 190, 150],
                       colour2: [245, 235, 210] } } },
    { shadow: { shape: { kind: "round", rect: [18, 18, 46, 46], radius: 8 },
                distance: 12, amount: 0.7, colour: [10, 8, 24] } },
    { paint: { shape: { kind: "round", rect: [18, 18, 46, 46], radius: 8 },
               fill: { kind: "flat", colour: [74, 128, 176] } } },
  ] }
```

## `feather`

<div class="texgen-gallery" data-gallery="ops" data-op="feather"></div>

Soften the hard boundary of a shape instead of blurring the whole canvas: a
band of `width` pixels on both sides of the silhouette is blended toward a box
blur of `radius`, fading out away from the edge. Put it after painting the
shape so plate, outline and background mix into a soft edge.

```json5
{ feather: { shape: { kind: "round", rect: [12, 12, 52, 52], radius: 12 },
             radius: 1, width: 3, amount: 0.65 } }
```

| field | default | effect |
| --- | --- | --- |
| `shape` | `whole` | shape whose boundary is softened |
| `radius` | 1 | box blur radius in pixels |
| `width` | 3 | band thickness each side of the edge |
| `amount` | 0.65 | blend strength at the edge (0..1) |

### Another example: wide soft edge

```json5
{ ops: [
    { paint: { shape: { kind: "whole" },
               fill: { kind: "checker", cells: 4,
                       colour: [30, 60, 100], colour2: [180, 210, 230] } } },
    { paint: { shape: { kind: "round", rect: [12, 12, 52, 52], radius: 12 },
               fill: { kind: "flat", colour: [230, 190, 90] } } },
    { feather: { shape: { kind: "round", rect: [12, 12, 52, 52], radius: 12 },
                 radius: 2, width: 5, amount: 0.95 } },
  ] }
```

## `starfield`

<div class="texgen-gallery" data-gallery="ops" data-op="starfield"></div>

Scatter deterministic point stars over the canvas. Each star is either `dim`,
`mid` or `bright`/`warm`; bright stars may get a one-pixel cross flare. Combine
with the `nebula` fill for a space backdrop.

```json5
{ starfield: { count: 900, dim: [78, 88, 110], mid: [165, 180, 215],
               bright: [255, 255, 255], warm: [255, 225, 185],
               dim_share: 0.72, mid_share: 0.25, warm_share: 0.3,
               flare_share: 0.2, seed: 17 } }
```

| field | default | effect |
| --- | --- | --- |
| `count` | 400 | number of stars |
| `dim`, `mid`, `bright`, `warm` | cool blue / white / warm | star colours |
| `dim_share` | 0.72 | fraction of stars at `dim` |
| `mid_share` | 0.25 | next fraction at `mid`; remainder are bright |
| `warm_share` | 0.30 | fraction of bright stars that use `warm` |
| `flare_share` | 0.20 | chance of each flare arm around a bright star |
| `seed` | 0 | layout seed |

### Another example: stars over a nebula

```json5
{ ops: [
    { paint: { shape: { kind: "whole" },
               fill: { kind: "nebula", colour: [4, 4, 12],
                       colour2: [40, 20, 70], colour3: [120, 70, 150],
                       cells: 4, seed: 5 } } },
    { starfield: { count: 220, seed: 23, dim_share: 0.55,
                   mid_share: 0.3, warm_share: 0.45, flare_share: 0.35 } },
  ] }
```

## `bezel`

<div class="texgen-gallery" data-gallery="ops" data-op="bezel"></div>

Panel bezel lighting: a diagonal brightness falloff across the canvas plus a
bright chamfer along the top and left edges and a dark edge along the bottom
and right. Apply it over a plate or stone screen to give the frame depth.

```json5
{ bezel: { strength: 0.14, edge: 2, highlight: 0.16,
           highlight2: 0.07, shadow: 0.08 } }
```

| field | default | effect |
| --- | --- | --- |
| `strength` | 0.14 | diagonal lighting multiplier spread |
| `edge` | 2 | chamfer band thickness in pixels |
| `highlight` | 0.16 | brightness boost on the outer top/left edge |
| `highlight2` | 0.07 | boost on the second edge band |
| `shadow` | 0.08 | darkening on the bottom/right edge |

### Another example: heavy protective bezel

```json5
{ ops: [
    { paint: { shape: { kind: "whole" },
               fill: { kind: "concrete", colour: [86, 92, 100],
                       colour2: [132, 140, 148], colour3: [54, 58, 64],
                       cells: 10, contrast: 0.45 } } },
    { bezel: { strength: 0.5, edge: 3, highlight: 0.4,
               highlight2: 0.2, shadow: 0.3 } },
  ] }
```

## `cracks`

<div class="texgen-gallery" data-gallery="ops" data-op="cracks"></div>

Draws a Voronoi fracture network: pixels close to a cell boundary are
blended toward `colour`. `cells` controls the fracture scale and `amount`
the crack width/sensitivity.

```json5
{ cracks: { amount: 0.8, colour: [8, 6, 4], cells: 8, seed: 0 } }
```

| field | default | effect |
| --- | --- | --- |
| `amount` | 0.8 | crack width/sensitivity |
| `colour` | `[4,4,4]` | crack colour |
| `cells` | 8 | Voronoi cell density |
| `seed` | 0 | layout seed |

## `veins`

<div class="texgen-gallery" data-gallery="ops" data-op="veins"></div>

Highlights Voronoi cell edges as bright mineral or energy seams. The same
cell layout as `cracks`, but tuned for glowing veins against dark rock.

```json5
{ veins: { amount: 0.8, colour: [240, 220, 140], cells: 8, seed: 0 } }
```

| field | default | effect |
| --- | --- | --- |
| `amount` | 0.8 | vein width/sensitivity |
| `colour` | `[240,220,140]` | vein colour |
| `cells` | 8 | Voronoi cell density |
| `seed` | 0 | layout seed |

## `erode`

<div class="texgen-gallery" data-gallery="ops" data-op="erode"></div>

Weathers a surface with layered noise erosion, breaking up flat colour into
worn blotches. `scale` controls the patch size and `amount` the wear depth.

```json5
{ erode: { amount: 0.35, scale: 7, seed: 0 } }
```

| field | default | effect |
| --- | --- | --- |
| `amount` | 0.35 | erosion depth |
| `scale` | 7 | erosion patch scale |
| `seed` | 0 | noise seed |

## `oxide`

<div class="texgen-gallery" data-gallery="ops" data-op="oxide"></div>

Adds rust/corrosion patches on metal, blending toward `colour` where noise
and surface structure permit. Works well over steel or brushed metal plates.

```json5
{ oxide: { amount: 0.5, colour: [150, 70, 30], scale: 8, seed: 0 } }
```

| field | default | effect |
| --- | --- | --- |
| `amount` | 0.5 | corrosion coverage/strength |
| `colour` | `[150,70,30]` | rust colour |
| `scale` | 8 | corrosion patch scale |
| `seed` | 0 | noise seed |

## `speckle`

<div class="texgen-gallery" data-gallery="ops" data-op="speckle"></div>

Scatters deterministic pits and flecks across the surface. Each affected
pixel gets either `light` or `dark`, making pitted concrete, foil or worn
stone. `scale` changes the clump size.

```json5
{ speckle: { amount: 0.12, scale: 3, light: [220, 220, 210], dark: [8, 8, 8], seed: 0 } }
```

| field | default | effect |
| --- | --- | --- |
| `amount` | 0.12 | fraction of affected pixels |
| `scale` | 3 | speckle clump scale |
| `light` | `[220,220,210]` | light fleck colour |
| `dark` | `[8,8,8]` | dark pit colour |
| `seed` | 0 | layout seed |

## `facet`

<div class="texgen-gallery" data-gallery="ops" data-op="facet"></div>

Shades the canvas as a low-poly crystal by giving each Voronoi cell a
deterministic facet shade. Works best on already-gradiented or plasma
surfaces; use `cells` for facet size and `strength` for contrast.

```json5
{ facet: { cells: 9, strength: 0.6, seed: 0 } }
```

| field | default | effect |
| --- | --- | --- |
| `cells` | 9 | facet count/density |
| `strength` | 0.6 | facet shading strength |
| `seed` | 0 | layout seed |

## `shots`

<div class="texgen-gallery" data-gallery="ops" data-op="shots"></div>

Stamps simple round impact spots: a dark circular crater, a bright rim and
radial spokes. It is lightweight and grid-friendly; for layered wall damage
with scorch, chipped rims, splatter and cracks use [`impact`](#impact).

```json5
{ shots: { count: 6, size: 5, colour: [6, 4, 3], rim: [220, 210, 190], seed: 0 } }
```

| field | default | effect |
| --- | --- | --- |
| `count` | 6 | number of spots |
| `size` | 5 | crater radius in pixels |
| `colour` | `[6,4,3]` | crater centre colour |
| `rim` | `[220,210,190]` | bright rim colour |
| `seed` | 0 | deterministic layout seed |

## `impact`

<div class="texgen-gallery" data-gallery="ops" data-op="impact"></div>

`impact` stamps coherent damage clusters onto an existing surface instead of
single round spots. Each stamp is built from an irregular dark crater core, a
broken bright chipped rim, a soft scorch/grime halo, radial splatter streaks
with satellite droplets, scattered pitting and fine radial cracks. It is
deterministic from `seed`, and `wrap: true` (default) lets stamps cross tile
edges cleanly.

<div class="texgen-playground" data-samples="damage" data-texture="shot-burst">
<script type="text/plain" class="texgen-source">
{
  canvas: { width: 64, height: 64 },
  palette: { file: "misc-palette.256", bits: 6 },
  textures: {
    "shot-burst": {
      ops: [
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "concrete", colour: [150, 146, 132],
                           colour2: [198, 194, 186], colour3: [70, 66, 58], cells: 7 } } },
        { impact: { count: 1, size: 9, colour: [14, 9, 8], rim: [226, 218, 204],
                    dirt: [70, 36, 30], scorch: 0.22, core: 0.85, splat: 0.95,
                    pits: 0.35, cracks: 0.5, chipped: 0.15, spread: 2.0, seed: 3 } },
      ],
    },
    "scorch-smear": {
      ops: [
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "steel", colour: [120, 128, 136],
                           colour2: [190, 198, 206], colour3: [44, 50, 56], cells: 7 } } },
        { impact: { count: 3, size: 10, colour: [12, 10, 8], rim: [150, 148, 140],
                    dirt: [38, 32, 27], scorch: 0.95, core: 0.28, splat: 0.1,
                    pits: 0.35, cracks: 0.08, chipped: 0.1, spread: 2.5,
                    angle: 15, seed: 63 } },
      ],
    },
    "spalled-wall": {
      ops: [
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "concrete", colour: [156, 152, 138],
                           colour2: [198, 194, 186], colour3: [79, 77, 69], cells: 8 } } },
        { impact: { count: 3, size: 9, colour: [24, 22, 19], rim: [228, 222, 210],
                    dirt: [104, 96, 84], scorch: 0.35, core: 0.55, splat: 0.12,
                    pits: 0.95, cracks: 0.55, chipped: 0.95, spread: 2.4, seed: 25 } },
      ],
    },
    "blast-crater": {
      ops: [
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "concrete", colour: [162, 158, 144],
                           colour2: [198, 194, 186], colour3: [79, 77, 69], cells: 7 } } },
        { impact: { count: 1, size: 15, colour: [16, 14, 12], rim: [218, 212, 198],
                    dirt: [58, 52, 44], scorch: 0.85, core: 0.98, splat: 0.6,
                    pits: 0.65, cracks: 0.75, chipped: 0.85, spread: 2.0, seed: 0 } },
      ],
    },
  },
}
</script>
</div>

```json5
{ impact: {
    count: 2, size: 9, seed: 14,
    origin: [32, 32],         // anchor first stamp at x,y
    colour: [12, 10, 8],      // dark crater / splatter
    rim: [220, 214, 200],     // exposed chipped rim
    dirt: [42, 34, 28],       // scorch/grime halo
    scorch: 0.70, core: 0.85, splat: 0.55, pits: 0.40,
    cracks: 0.35, chipped: 0.60, spread: 2.2,
    angle: 0, wrap: true,
  } }
```

| field | default | effect |
| --- | --- | --- |
| `count` | `3` | number of impact clusters |
| `size` | `8` | base crater radius in pixels |
| `colour` | `[10,8,7]` | crater core, splatter streaks and droplets |
| `rim` | `[205,195,175]` | chipped/exposed rim colour |
| `dirt` | `[42,34,28]` | soft scorch/grime wash colour |
| `scorch` | `0.55` | 0..1 soot/grime halo strength (raised to 0.95 for smoke smears) |
| `core` | `0.85` | 0..1 irregular dark core strength (lower for pure smears) |
| `splat` | `0.5` | 0..1 radial splatter streaks + satellite droplets |
| `pits` | `0.35` | 0..1 scattered pitting/speckle |
| `cracks` | `0.3` | 0..1 fine radial cracks |
| `chipped` | `0.55` | 0..1 broken bright rim around the crater |
| `spread` | `2.2` | outer scorch halo radius as a multiple of `size` |
| `angle` | `0` | degrees; biases the elliptical warp/direction |
| `wrap` | `true` | wrap stamps across tile edges for seamless tiling |
| `origin` | `null` | optional `[x, y]` pixel anchor for the first stamp; extra stamps keep their seed-relative offsets (in the editor, click **pick** by position, then click the texture) |
| `seed` | `0` | deterministic stamp layout |

## `scratches`

<div class="texgen-gallery" data-gallery="ops" data-op="scratches"></div>

Draws random straight surface scratches in a single colour. Great for worn
metal, glass and bulkhead panels; `count` and `length` control the density
and reach.

```json5
{ scratches: { count: 12, length: 16, colour: [220, 220, 210], seed: 0 } }
```

| field | default | effect |
| --- | --- | --- |
| `count` | 12 | number of scratches |
| `length` | 16 | maximum scratch length in pixels |
| `colour` | `[220,220,210]` | scratch colour |
| `seed` | 0 | deterministic layout seed |

## `stains`

<div class="texgen-gallery" data-gallery="ops" data-op="stains"></div>

Paints organic irregular spills, blood or acid decals. Each stain is a soft
blotch with satellite droplets; use `amount` to control opacity and `size`
the spill radius.

```json5
{ stains: { count: 4, size: 12, colour: [80, 10, 12], amount: 0.6, seed: 0 } }
```

| field | default | effect |
| --- | --- | --- |
| `count` | 4 | number of stain blobs |
| `size` | 12 | base stain radius in pixels |
| `colour` | `[80,10,12]` | stain colour |
| `amount` | 0.6 | 0..1 stain opacity |
| `seed` | 0 | deterministic layout seed |

## `blood`

<div class="texgen-gallery" data-gallery="ops" data-op="blood"></div>

Stamps an organic blood splatter cluster: an irregular red splash body with
dark dried blotches, bright fresh streaks, radial splatter rays, satellite
droplets and a brownish edge stain. It is deterministic from `seed`; `wrap`
lets splatters cross tile edges cleanly.

```json5
{ blood: { count: 1, size: 8, angle: 0, spread: 2.4, splat: 0.8,
           droplets: 0.8, origin: [32, 32], seed: 0 } }
```

| field | default | effect |
| --- | --- | --- |
| `count` | `1` | number of splatter clusters |
| `size` | `7` | base splash radius in pixels |
| `colour` | `[160,8,0]` | main blood red |
| `bright` | `[200,8,0]` | fresh bright red highlights |
| `dark` | `[92,0,0]` | dark dried blood tone |
| `edge` | `[86,32,26]` | brownish stain edge |
| `spread` | `2.4` | splatter/droplet reach as a multiple of `size` |
| `splat` | `0.8` | 0..1 radial streak strength |
| `droplets` | `0.8` | 0..1 satellite droplet density |
| `angle` | `0` | degrees; biases the splash elongation |
| `wrap` | `true` | wrap stamps across tile edges |
| `origin` | `null` | optional `[x, y]` pixel anchor for the first stamp; extra stamps keep their seed-relative offsets (in the editor, click **pick** by position, then click the texture) |
| `seed` | `0` | deterministic layout seed |

### Another example: multiple splatters

```json5
{ ops: [
    { paint: { shape: { kind: "whole" },
               fill: { kind: "concrete", colour: [158, 156, 148],
                       colour2: [194, 192, 184], colour3: [126, 124, 118],
                       cells: 10, contrast: 0.45 } } },
    { blood: { count: 3, size: 7, spread: 2.8, splat: 0.9,
               droplets: 0.95, angle: 35, seed: 13 } },
  ] }
```

## `rivets`

<div class="texgen-gallery" data-gallery="ops" data-op="rivets"></div>

Stamps a regular grid of rivet heads with a bright cap and drop shadow —
ideal for riveted steel plates, mech panels and bulkheads. `spacing` sets
the grid pitch and `size` the rivet radius.

```json5
{ rivets: { spacing: 12, size: 2, colour: [150, 150, 145], shadow: [20, 20, 22], seed: 0 } }
```

| field | default | effect |
| --- | --- | --- |
| `spacing` | 12 | grid spacing in pixels |
| `size` | 2 | rivet radius in pixels |
| `colour` | `[150,150,145]` | rivet cap colour |
| `shadow` | `[20,20,22]` | drop-shadow colour |
| `seed` | 0 | jitter seed |

## `greeble`

<div class="texgen-gallery" data-gallery="ops" data-op="greeble"></div>

Adds small mechanical blocks and raised details for kit-bashed tech panels
and machinery. `count` controls how many blocks, `size` their base size, and
`colour` / `highlight` shade the faces.

```json5
{ greeble: { count: 18, size: 5, colour: [90, 90, 88], highlight: [190, 190, 180], seed: 0 } }
```

| field | default | effect |
| --- | --- | --- |
| `count` | 18 | number of blocks |
| `size` | 5 | block size in pixels |
| `colour` | `[90,90,88]` | block body colour |
| `highlight` | `[190,190,180]` | top highlight colour |
| `seed` | 0 | deterministic layout seed |

## `tile`

<div class="texgen-gallery" data-gallery="ops" data-op="tile"></div>

`tile` makes a texture wrap. It first checks whether the texture already
wraps: the colour jump across the left/right and top/bottom seams is compared
with both a high percentile of the interior pixel-to-pixel steps and the step
immediately beside the edges. If the seam is no worse, the op does nothing.
This matters for structured tiles (grids, borders, half-grooves, trim bands at
the edges) where an unnecessary cross-fade would erase or smear the pattern;
a sparse strong edge feature is not a seam.

When the seam *is* stronger than the interior, it finds the quietest adjacent
column and row pair within the outer blend band (the least colour difference),
shifts a copy so the wrap seam falls on that pair, then cross-fades the outer
`blend` pixels into that copy with a smoothstep mask. Because the edge samples
a normal adjacent pair instead of a flat average, the texture keeps its detail
and the seam is no stronger than an ordinary pixel-to-pixel step. `blend`
controls the feather width. Set `force: true` to always apply the blend even
when the seam heuristic thinks the texture already wraps.

```json5
{ tile: { blend: 8 } }
```

| field | default | effect |
| --- | --- | --- |
| `blend` | `8` | cross-fade feather width in pixels |
| `force` | `false` | skip the already-tiles check and always blend |

| field | ops | default |
| --- | --- | --- |
| `amount` | warp, cracks, veins, erode, oxide, speckle | varies |
| `scale` | warp, erode, oxide | `7–10` |
| `cells` | cracks, veins, facet | `8` |
| `strength` | relief, facet | `0.6–1.0` |
| `angle` | relief, striate | `45` / `0` |
| `period` | striate | `8` | stripe spacing in pixels |
| `amount` | striate | `10` | luminance delta of the streaks |
| `colour` | cracks, veins, oxide | op-specific |
| `light`, `dark` | speckle | light/dark flecks |
| `seed` | warp, cracks, veins, erode, oxide, speckle, facet, shots, impact, scratches, stains | `0` |
| `count`, `size`, `length` | shots, impact, scratches, stains | op-specific |
| `rim` | shots, impact | crater rim colour |
| `dirt`, `scorch`, `core`, `splat`, `pits`, `cracks`, `chipped`, `spread`, `wrap` | impact | wall-damage layers and tile wrapping |
| `blend` | tile | `8` |
| `force` | tile | `false` |

## `paletteShift`

<div class="texgen-gallery" data-gallery="ops" data-op="paletteShift"></div>

```json5
{ paletteShift: { start: 0, length: 256, step: 1, speed: 1,
                  direction: 1, mode: "cycle" } }
```

Applied **after quantisation**, cycling palette indices in `[start, start+length)`
by `frame × speed × step × direction`. `mode: "pingpong"` reverses the shift at the end; `mode: "reflect"` bounces each index at the ramp ends instead of wrapping, which avoids bright/dark speckles in animated ramps.
Optional `rects` restrict the shift to regions. This is true palette cycling:
arrange a palette segment as a colour loop and the texture animates without
repainting any pixels.

### Another example: pingpong cycle

```json5
{ frames: 8,
  ops: [
    { paint: { shape: { kind: "whole" },
               fill: { kind: "plasma", colour: [30, 50, 80],
                       colour2: [210, 160, 70] } } },
    { paletteShift: { start: 0, length: 256, step: 1, speed: 1,
                      direction: 1, mode: "pingpong" } },
  ] }
```

## `paletteRamp`

<div class="texgen-gallery" data-gallery="ops" data-op="paletteRamp"></div>

`paletteRamp` replaces each pixel with a colour sampled from a contiguous
palette segment `[start, start + length)`, chosen by that pixel's luminance.
With `normalize` (the default) the field's darkest pixel maps to one end of the
ramp and the brightest to the other, so a whole texture uses the ramp rather
than a handful of flat colours. `reverse` flips the direction.

```json5
{ paletteRamp: { start: 48, length: 32 } }  // the grey ramp
```

This is how the rock batch gets 16–32 real palette tones per surface without
ordered dithering; pair it with `paletteShift` over the same range for animated
lava.

### Another example: reversed ramp

```json5
{ ops: [
    { paint: { shape: { kind: "whole" },
               fill: { kind: "plasma", colour: [18, 24, 40],
                       colour2: [235, 225, 190] } } },
    { paletteRamp: { start: 32, length: 32, normalize: true, reverse: true } },
  ] }
```

## `explosion`

<div class="texgen-gallery" data-gallery="ops" data-op="explosion"></div>

Generate an original animated explosion sprite: a fireball that expands, cools
and breaks into drifting chunks/dust (`kind: "fireball"`, the default), or an
expanding shockwave ring with a short core flash and debris (`kind: "ring"`).
It paints RGB **and** a transparent-pixel mask; set the texture's
`alpha_index` (usually `255`) so the empty pixels key out. No `alpha` op is
needed.

```json5
{
  frames: 7,
  alpha_index: 255,
  ops: [
    { explosion: {
        colours: [[85, 0, 0], [190, 4, 0], [255, 97, 4], [255, 180, 24],
                  [255, 247, 40], [251, 255, 178]],
        radius: 0.52, particles: 28, debris: 16,
    } },
  ],
}
```

`colours` is the ramp from outer/coolest to inner/hottest. The effect is
deterministic and both engines render identical bytes.

| field | default | effect |
| --- | --- | --- |
| `kind` | `"fireball"` | `"fireball"` or `"ring"` |
| `colours` | fire ramp | at least two RGB stops, outer → inner |
| `radius` | `0.50` | maximum extent as a fraction of `min(width, height)` |
| `seed` | `0` | added to the texture seed |
| `particles` | `36` | fireball blob count |
| `debris` | `24` | drifting chunk/speck count (also ring debris) |
| `cooling` | `1.0` | cooling multiplier; lower cools/darkens faster |
| `scale` | `1.0` | particle size multiplier |
| `thickness` | `0.30` | ring band thickness relative to `radius` |
| `fade` | `0.30` | late-ring fade amount |
| `curve` | `1.30` | ring growth exponent |

### Another example: expanding ring

```json5
{ frames: 7, alpha_index: 255,
  ops: [
    { explosion: { kind: "ring", radius: 0.72, thickness: 0.34,
                   fade: 0.35, debris: 10, seed: 4 } },
  ] }
```

## `spark`

<div class="texgen-gallery" data-gallery="ops" data-op="spark"></div>

Generate an animated starburst sparkle or muzzle flash: an irregular hot core
with tapered rays. Like `explosion`, it writes its own transparent-pixel mask
and uses the texture's `alpha_index`.

```json5
{
  frames: 5,
  width: 32,
  height: 30,
  alpha_index: 255,
  ops: [
    { spark: {
        colours: [[255, 97, 4], [255, 178, 24], [255, 247, 40],
                  [243, 247, 251]],
        rays: 10, radius: 0.40, core: 0.072, style: "pulse",
    } },
  ],
}
```

| field | default | effect |
| --- | --- | --- |
| `colours` | fire/white ramp | at least two RGB stops, outer → inner |
| `rays` | `10` | ray spokes (varied length and width) |
| `radius` | `0.40` | maximum ray extent as a fraction of `min(width, height)` |
| `core` | `0.072` | hot-core radius as a fraction of `min(width, height)` |
| `style` | `"pulse"` | `"pulse"` (sparkle swell) or `"flash"` (muzzle fade) |
| `seed` | `0` | added to the texture seed |

### Another example: muzzle flash

```json5
{ frames: 4, alpha_index: 255,
  ops: [
    { spark: { rays: 14, radius: 0.46, core: 0.08,
               style: "flash", seed: 5 } },
  ] }
```

## Ordering recipes

| goal | order |
| --- | --- |
| plate with shading | `paint` base → details → `bevel` |
| screen with a frame | `bevel` → `paint` screen (with `border`) → content |
| cut-out sprite | all paints → `alpha` |
| gritty surface | `grain` near the end |

Effects are global: a `bevel` after screens also shades their borders.

