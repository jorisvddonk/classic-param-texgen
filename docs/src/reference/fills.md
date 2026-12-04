# Fills

A fill paints inside a shape mask. It never changes the shape.

```json5
{ kind: "brushed", colour: [26, 28, 24], brushed: 0.1, seed: 1234 }
```

Every fill is deterministic: the texture seed (or the fill's own `seed`) always
produces the same pixels on both engines.

## Fields

| field | type | default | notes |
| --- | --- | --- | --- |
| `kind` | 49 kinds, see below | `flat` | `none` paints nothing |
| `colour` | `[r,g,b]` | `[0,0,0]` | 0..255 RGB; the base / first colour |
| `colour2` | `[r,g,b]` | `[0,0,0]` | second colour of the mix or pattern |
| `colour3` | `[r,g,b]` | `[0,0,0]` | third colour: veins, hot spots, mortar, voids |
| `stops` | `[[pos, [r,g,b]], …]` | `[]` | `profile` only; `pos` is 0..1 of canvas height |
| `brushed` | float ≥ 0 | `0` | per-pixel jitter (fraction of 255); also adds shading to `flat` |
| `seed` | int | `0` | overrides the texture seed; `0` uses the texture seed |
| `scale` | float | `1.0` | frequency / intensity for `plasma`, `radial`, `gradient` |
| `speed` | float | `1.0` | animation speed in frames for animated fills |
| `cells` | int | `8` | pattern cell size, band width or facet scale |
| `angle` | degrees | `0` | `stripes`, `gradient`, `carbon` direction |
| `contrast` | float | `1.6` | threshold push for `noise`, `rock`, `camo`, `magma` |
| `octaves` | int | `3` | fBm octave count for natural fills |
| `roughness` | float | `0.5` | fBm octave falloff |
| `warp` | float | `0.35` | domain-warp strength for `lava`, `magma`, `rock` |
| `terms` | int bitmask | `15` | `plasma` sine terms: 1 x, 2 y, 4 diagonal, 8 radial |
| `freq_x`, `freq_y` | float | `1.0`, `1.3` | `plasma` frequencies |
| `phase` | float | `0.0` | `plasma` / `colorPulse` phase offset |
| `offset_x`, `offset_y` | int | `0` | pattern coordinate offset; tweenable |
| `palette`, `palette2` | `{start, length}` | — | per-op palette-leading: map this fill's luminance onto a palette ramp (or two, chosen by `split`) |
| `split` | 0..1 | `0.5` | noise threshold for switching between `palette` and `palette2` |

`colour`, `colour2` and `colour3` are interpreted per fill: a mix for the
natural fills, alternating bands for the pattern fills, and ink/void/edge for
the mech fills.

## All 49 fills, live

<div class="texgen-gallery" data-gallery="fills"></div>

Hover any tile for its exact settings.

## RGB-leading vs palette-leading

By default a fill paints RGB and the renderer quantises at the end. Set
`mode: "palette"` plus a `palette` on a fill to make that op palette-leading
instead: its luminance is
mapped directly onto a real palette segment, and `palette2` + `split` choose a
second segment for another region. Because this is per op, a texture can mix
both styles — for example a palette-leading basalt base with an RGB-leading
lava vein on top, or two crystal ramps in one surface.

```json5
{ kind: "crystal", cells: 12, contrast: 0.6,
  palette:  { start: 99, length: 10 },
  palette2: { start: 85, length: 11 }, split: 0.5 }
```

## Base fills

### `flat`

One colour. Rounded and clamped to 0..255. A non-zero `brushed` adds the same
per-pixel jitter as the `brushed` fill but no directional shading.

### `profile`

Interpolates vertically between stops. Positions are fractions of the **canvas
height**, not of the shape, so a profile stays registered when the shape is a
sub-rect. That is what makes ribbed lamp glass and banded plates come back from
measured profiles:

```json5
{ kind: "profile", stops: [
  [0.05, [250, 240, 240]],
  [0.30, [255, 210, 210]],
  [0.55, [255, 180, 180]],
  [0.85, [250, 220, 220]],
] }
```

Stops must be sorted; values outside the range clamp to the first/last stop.

### `brushed`

Metal-like shading: brighter at the top-left, darker at the bottom-right, plus
deterministic noise from `seed` (or the texture seed when `seed` is `0`).

```json5
{ kind: "brushed", colour: [26, 28, 24], brushed: 0.1 }
```

`brushed: 0.1` jitters by up to ±12.75 levels. `0.02` is a subtle grain.

### `plasma`

Classic demoscene plasma: four summed sines, normalised to 0..1 and mixed
between `colour` and `colour2`. `scale` controls frequency, `speed` the
animation, and `terms` selects which sine terms are summed (1 x, 2 y, 4
diagonal, 8 radial; `15` uses all four). `freq_x`, `freq_y` and `phase` tune the
field.

```json5
{ kind: "plasma", colour: [3, 6, 16], colour2: [40, 12, 52],
  scale: 1.2, speed: 0.8, terms: 15 }
```

### `none`

Paints nothing. Useful for a shape that only exists to carry a `border`,
`trim` or `content` over the layer below.

## Pattern fills

All of these use `colour` / `colour2` (and sometimes `colour3`) plus `cells`
for scale and `offset_x`/`offset_y` to scroll. `angle` is in degrees.

| kind | draws | key fields |
| --- | --- | --- |
| `checker` | alternating square tiles | `cells`, offsets |
| `stripes` | alternating bands along `angle` | `cells`, `angle` |
| `dots` | regular dot grid, dots largest at the top | `cells` |
| `grid` | grid lines every `cells`, line width `cells / 4` | `cells` |
| `rings` | concentric sine rings from the box centre | `cells`, `speed` |
| `radial` | radial gradient from the centre outward | `scale` |
| `swirl` | spiral / vortex sine bands | `cells`, `speed` |
| `noise` | blocky hashed noise, `cells` pixels per block | `cells`, `contrast` |
| `scanlines` | horizontal scan bands, brighter to the right | `cells` |
| `carbon` | diagonal carbon-fibre weave | `cells`, `angle` |
| `hex` | hexagonal tile outlines | `cells` |
| `bricks` | brick courses with 1px mortar and a half-cell row offset | `cells` |
| `gradient` | linear gradient along `angle` | `angle`, `scale` |
| `diamonds` | diagonal diamond / dot lattice | `cells` |
| `waves` | sine wave bands across the box | `cells`, `speed` |
| `voronoi` | irregular Voronoi cells, flat-shaded per cell | `cells`, `seed` |
| `circuit` | grid traces with occasional 3px pads | `cells`, `seed` |
| `halftone` | dot screen whose dots grow toward the top | `cells` |
| `camo` | hashed camouflage blobs, two or three scales | `cells`, `contrast` |
| `hologram` | scanlines mixed with a moving shimmer | `cells`, `speed` |

```json5
{ kind: "bricks", colour: [96, 90, 74], colour2: [28, 26, 22], cells: 9 }
```

## Natural material fills

These use fBm noise, Voronoi facets and domain warping instead of flat pattern
cells. `colour`, `colour2` and `colour3` are the base / highlight / vein
colours. `octaves` and `roughness` control the noise, `warp` distorts the
coordinates, and `lava`, `magma` and `water` animate with `speed`.

| kind | draws | key fields |
| --- | --- | --- |
| `rock` | mottled stone with dark veins and grit | `cells`, `contrast`, `octaves`, `roughness` |
| `lava` | warped molten flow with hot cracks | `cells`, `warp`, `speed` |
| `magma` | dark crust broken by glowing fissures | `cells`, `contrast`, `speed` |
| `ice` | faceted Voronoi ice with bright/dark edges | `cells`, `seed` |
| `crystal` | prismatic Voronoi cells with banded facets | `cells`, `seed` |
| `metal` | brushed metal: vertical streak plus fBm grain | `cells`, `octaves`, `roughness` |
| `rust` | streaked rust with flaking patches | `cells`, `octaves`, `roughness` |
| `sand` | fine sand with wind ripples | `cells`, `octaves`, `roughness` |
| `marble` | warped marble veins with dark seams | `cells`, `octaves`, `roughness` |
| `water` | summed sine ripples with bright crests | `cells`, `speed` |
| `damage` | worn surface with pits, scorch and chipped patches | `cells`, `contrast`, `octaves` |

```json5
{ kind: "lava", colour: [24, 4, 2], colour2: [210, 60, 10],
  colour3: [255, 210, 90], cells: 6, warp: 0.5, speed: 0.9 }
```

## Palette / animation fills

Three-colour fills that cycle with `speed`. They are designed to be paired with
the [palette shift op](ops.md#palette-shift) and look best with several frames.

| kind | draws | key fields |
| --- | --- | --- |
| `paletteBands` | diagonal three-colour bands that scroll | `cells`, `speed` |
| `colorPulse` | whole surface pulses `colour` ↔ `colour2` | `speed`, `phase` |
| `mosaicShift` | three-colour mosaic of noise-chosen cells, scrolling diagonally | `cells`, `speed` |
| `hatchFlow` | diagonal three-colour hatch that flows | `cells`, `speed` |
| `dotWave` | dot grid whose radius waves with position and time | `cells`, `speed` |
| `paletteNoise` | three-colour fBm noise field that scrolls | `cells`, `speed`, `octaves`, `roughness` |

```json5
{ kind: "paletteBands", colour: [18, 10, 30], colour2: [90, 40, 140],
  colour3: [200, 120, 255], cells: 5, speed: 0.6 }
```

## Mech / deck fills

Structural surfaces that read as an industrial deck rather than a screen.
`colour` is the shadow/void, `colour2` the lit surface and `colour3` the seam or
void colour.

| kind | draws | key fields |
| --- | --- | --- |
| `panels` | staggered plates, dark seams, corner rivet dots, per-plate shade | `cells`, offsets |
| `vent` | horizontal louver slats with a vertical frame every three cells | `cells` |
| `pipes` | vertical pipe runs with a highlight band and periodic couplings | `cells` |
| `grate` | open grating: 2px bars over dark voids | `cells` |
| `hexPlate` | hexagonal plates with seams and centre dots | `cells` |
| `concrete` | grey aggregate, pores and hairline cracks | `cells`, `octaves`, `roughness` |
| `steel` | fine brushed steel with vertical streaks and scuffs | `cells`, `octaves` |

```json5
{ kind: "panels", colour: [30, 32, 36], colour2: [140, 146, 150],
  colour3: [10, 12, 14], cells: 12 }
```

## Composing fills

A fill only paints inside its shape mask. Layer several paint ops to combine
materials: a whole-canvas base, then rect or mask patches of a different fill,
then effects such as `relief`, `cracks` or `oxide`. Effects are listed in
[Ops](ops.md); the gallery above is generated from the same engine the editor
and CLI use.

<div class="texgen-playground" data-samples="fills" data-texture="profile">
<script type="text/plain" class="texgen-source">
{
  canvas: { width: 64, height: 64 },
  textures: {
    profile: {
      ops: [
        { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [8, 10, 14] } } },
        { paint: { shape: { kind: "chamfer", rect: [10, 10, 54, 54], corner: 10 },
                   fill: { kind: "profile", stops: [[0, [10, 14, 36]], [0.45, [72, 158, 214]], [1, [12, 22, 52]]] } } },
      ],
    },
    brushed: {
      ops: [
        { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [8, 10, 14] } } },
        { paint: { shape: { kind: "chamfer", rect: [10, 10, 54, 54], corner: 10 },
                   fill: { kind: "brushed", colour: [70, 132, 168], brushed: 0.12 } } },
      ],
    },
    plasma: {
      frames: 8,
      ops: [
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "plasma", colour: [3, 6, 16], colour2: [44, 12, 56],
                           scale: 1.3, speed: 0.9 } } },
      ],
    },
  },
}
</script>
</div>
