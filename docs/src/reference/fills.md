# Fills

A fill paints inside a shape mask. It never changes the shape.

```json5
{ kind: "brushed", colour: [26, 28, 24], brushed: 0.1, seed: 1234 }
```

## Fields

| field | type | default | notes |
| --- | --- | --- | --- |
| `kind` | 35 kinds, see below | `flat` | `none` paints nothing |
| `colour` | `[r,g,b]` | `[0,0,0]` | 0..255 RGB |
| `stops` | `[[pos, [r,g,b]], …]` | `[]` | `profile` only; `pos` is 0..1 of canvas height |
| `brushed` | float ≥ 0 | `0` | jitter amount (fraction of 255) |
| `seed` | int | `0` | overrides the texture seed for jitter |
| `colour2` | `[r,g,b]` | `[0,0,0]` | `plasma` second colour |
| `scale` | float | `1.0` | `plasma` frequency |
| `speed` | float | `1.0` | `plasma` animation speed |
| `cells` | int | `8` | pattern cell size for the extended fills |
| `angle` | degrees | `0` | stripes / gradient direction |
| `contrast` | float | `1.6` | noise/camo contrast |
| `colour3` | `[r,g,b]` | `[0,0,0]` | third colour for natural fills |
| `octaves` | int | `3` | fBm octave count |
| `terms` | int bitmask | `15` | plasma sine terms: 1 x, 2 y, 4 diagonal, 8 radial |
| `freq_x` | float | `1.0` | plasma x frequency |
| `freq_y` | float | `1.3` | plasma y frequency |
| `phase` | float | `0.0` | plasma phase offset |
| `offset_x`, `offset_y` | int | `0` | pattern coordinate offset; tweenable |
| `roughness` | float | `0.5` | fBm octave falloff |
| `warp` | float | `0.35` | domain warp for natural fills |

## All 49 fills, live

<div class="texgen-gallery" data-gallery="fills"></div>

The gallery includes the ten natural material fills — hover a tile for its settings.

## `flat`

One colour. Rounded and clamped to 0..255.

## `profile`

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

## `brushed`

Metal-like shading: brighter at the top-left, darker at the bottom-right, plus
deterministic noise from `seed` (or the texture seed when `seed` is `0`).

```json5
{ kind: "brushed", colour: [26, 28, 24], brushed: 0.1 }
```

`brushed: 0.1` jitters by up to ±12.75 levels. `0.02` is a subtle grain.

## `plasma`

Classic demoscene plasma: four summed sines, normalised to 0..1 and mixed
between `colour` and `colour2`. `scale` controls frequency, `speed` the
animation. With one frame it renders a still; with several it moves.

```json5
{ kind: "plasma", colour: [3, 6, 16], colour2: [40, 12, 52],
  scale: 1.2, speed: 0.8 }
```

### Natural material fills

`rock`, `lava`, `magma`, `ice`, `crystal`, `metal`, `rust`, `sand`, `marble`,
`water`, `damage`.

### Mech / deck patterns

`panels`, `vent`, `pipes`, `grate`, `hexPlate`, plus grey `concrete` and
`steel`. These build panel seams, rivets, louver slats, pipe runs, grates and
hex plate, so a full surface reads as an industrial deck rather than a screen.

### Palette / primitive animations

`paletteBands`, `colorPulse`, `mosaicShift`, `hatchFlow`, `dotWave`,
`paletteNoise`. These use `colour`, `colour2` and `colour3` in cycling bands or
cells and animate with `speed`; `paletteBands` is designed to work with the
[palette shift op](ops.md#palette-shift).

These use fBm noise, Voronoi facets and domain warping instead of flat pattern
cells. `damage` adds pits, scorch and chipped edges for worn metal/rock. `colour`, `colour2` and `colour3` are the base / highlight / vein colours.
`octaves` and `roughness` control the noise, `warp` distorts the coordinates,
and `lava`, `magma` and `water` animate with `speed`.

```json5
{ kind: "lava", colour: [24, 4, 2], colour2: [210, 60, 10],
  colour3: [255, 210, 90], cells: 6, warp: 0.5, speed: 0.9 }
```

### Extended fills

`checker`, `stripes`, `dots`, `grid`, `rings`, `radial`, `swirl`, `noise`,
`scanlines`, `carbon`, `hex`, `bricks`, `gradient`, `diamonds`, `waves`,
`voronoi`, `circuit`, `halftone`, `camo`, `hologram`.

Most are `colour` → `colour2` with `cells` for scale; `angle` rotates stripes and
gradients, and `contrast` pushes noise/camo thresholds.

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

A flat fill with a non-zero `brushed` value also gets the jitter, but no
directional shading.

