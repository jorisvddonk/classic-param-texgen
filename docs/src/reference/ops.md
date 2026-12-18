# Ops

A texture is an ordered list. Each op either paints or applies an effect to the
whole canvas. Order is significant: later ops cover earlier ones. Any op can
carry an optional `name`, which can be used in [tweens](tweens.md) instead of
its list index: `{ name: "hatch", paint: { … } }` → `ops.hatch.fill.cells`.

## Effects, live

<div class="texgen-gallery" data-gallery="ops"></div>

Hover a tile to see which op changed it. The gallery shows the original effects
plus all ten filters on the same base plate.

## `paint`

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

## `lines`

```json5
{ lines: { width: 1, shade: -22, shade_dark: -14 } }
```

Draws the texture's `guides` as one-pixel grooves. `shade` applies on light
pixels, `shade_dark` on dark ones; `width` is reserved.

## `grain`

```json5
{ grain: { amount: 0.01, clean_above: 232 } }
```

Adds deterministic per-pixel noise. Pixels brighter than `clean_above` are left
untouched so white surrounds stay clean. `amount` is a fraction of full scale
(`0.01` ≈ ±1.3 levels).

## Filter ops

Ten whole-canvas filters, applied in list order:

| op | example | effect |
| --- | --- | --- |
| `blur` | `{ blur: { radius: 2, passes: 1 } }` | box blur |
| `soften` | `{ soften: { amount: 0.4, passes: 1 } }` | blend each pixel with its 4-neighbours |
| `sharpen` | `{ sharpen: { amount: 0.8 } }` | unsharp edges |
| `tint` | `{ tint: { colour: [220,120,40], amount: .45 } }` | colour wash |
| `duotone` | `{ duotone: { colour: [8,12,40], colour2: [240,220,120] } }` | luma → two colours |
| `contrast` | `{ contrast: { amount: 0.6 } }` | push away from mid-grey |
| `emboss` | `{ emboss: { strength: 1.2 } }` | diagonal relief |
| `edges` | `{ edges: { threshold: 22, colour: [220,240,255] } }` | edge detect |
| `dither` | `{ dither: { levels: 3 } }` | ordered Bayer quantise |
| `vignette` | `{ vignette: { amount: 0.7, colour: [0,0,0] } }` | darken corners |
| `glow` | `{ glow: { radius: 2, amount: .8, colour: [120,180,255] } }` | bright bloom |

All are deterministic and available to both engines; the **Ops** gallery above
shows them on the same base plate.

## Natural finishing ops

Eight more ops for material work:

| op | example | effect |
| --- | --- | --- |
| `warp` | `{ warp: { amount: 4, scale: 10 } }` | domain distortion |
| `relief` | `{ relief: { strength: 1.2, angle: 45 } }` | directional height light |
| `striate` | `{ striate: { amount: 8, period: 6, angle: 0 } }` | additive directional streaks over the existing surface |
| `source` | `{ source: { file: "example-source/x.idx", width: 64, height: 64 } }` | exact palette-index bitmap from a bundled source |
| `cracks` | `{ cracks: { amount: .8, colour: [8,4,2], cells: 8 } }` | Voronoi fracture network |
| `veins` | `{ veins: { amount: .8, colour: [240,220,140], cells: 8 } }` | bright cell edges |
| `erode` | `{ erode: { amount: .35, scale: 7 } }` | noise erosion |
| `oxide` | `{ oxide: { amount: .5, colour: [150,70,30], scale: 8 } }` | rust/corrosion patches |
| `speckle` | `{ speckle: { amount: .12, light: [220,220,210], dark: [8,8,8] } }` | pits and flecks |
| `facet` | `{ facet: { cells: 9, strength: .6 } }` | faceted crystal shading |
| `shots` | `{ shots: { count: 6, size: 5, colour: [6,4,3], rim: [220,210,190] } }` | bullet holes with bright rims and cracks |
| `scratches` | `{ scratches: { count: 12, length: 16, colour: [220,220,210] } }` | random surface scratches |
| `stains` | `{ stains: { count: 4, size: 12, colour: [80,10,12], amount: .6 } }` | organic spills/blood/acid decals |
| `rivets` | `{ rivets: { spacing: 12, size: 2 } }` | rows of rivet heads |
| `greeble` | `{ greeble: { count: 18, size: 5 } }` | small mechanical blocks/details |
| `tile` | `{ tile: { blend: 8 } }` | wrap-blend onto the quietest cut for a seamless tile |
| `paletteRamp` | `{ paletteRamp: { start: 48, length: 32 } }` | map luminance onto a real palette segment |

## `reference`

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

## Palette shift

```json5
{ paletteShift: { start: 0, length: 256, step: 1, speed: 1,
                  direction: 1, mode: "cycle" } }
```

Applied **after quantisation**, cycling palette indices in `[start, start+length)`
by `frame × speed × step × direction`. `mode: "pingpong"` reverses the shift at the end; `mode: "reflect"` bounces each index at the ramp ends instead of wrapping, which avoids bright/dark speckles in animated ramps.
Optional `rects` restrict the shift to regions. This is true palette cycling:
arrange a palette segment as a colour loop and the texture animates without
repainting any pixels.

## Palette ramp

`paletteRamp` replaces each pixel with a colour sampled from a contiguous
palette segment `[start, start + length)`, chosen by that pixel's luminance.
With `normalize` (the default) the field's darkest pixel maps to one end of the
ramp and the brightest to the other, so a whole texture uses the ramp rather
than a handful of flat colours. `reverse` flips the direction.

```json5
{ paletteRamp: { start: 48, length: 32 } }  // the rock grey ramp
```

This is how the rock batch gets 16–32 real palette tones per surface without
ordered dithering; pair it with `paletteShift` over the same range for animated
lava.

## Tiling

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
controls the feather width.

```json5
{ tile: { blend: 8 } }
```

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
| `seed` | warp, cracks, veins, erode, oxide, speckle, facet, shots, scratches, stains | `0` |
| `count`, `size`, `length` | shots, scratches, stains | op-specific |
| `rim` | shots | crater rim colour |
| `blend` | tile | `8` |

## `explosion`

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

## `spark`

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

## `alpha`

```json5
{ alpha: { index: 255, rects: [[0, 0, 3, 64], [61, 0, 64, 64]] } }
```

After quantisation, forces every pixel in `rects` to `index`. The same index is
excluded during quantisation, so no opaque pixel can accidentally become
transparent. Set `texture.alpha_index` too; the editor and exporters use it.

## Ordering recipes

| goal | order |
| --- | --- |
| plate with shading | `paint` base → details → `bevel` |
| screen with a frame | `bevel` → `paint` screen (with `border`) → content |
| cut-out sprite | all paints → `alpha` |
| gritty surface | `grain` near the end |

Effects are global: a `bevel` after screens also shades their borders.

