# Fills

A fill paints inside a shape mask. It never changes the shape.

```json5
{ kind: "brushed", colour: [26, 28, 24], brushed: 0.1, seed: 1234 }
```

## Fields

| field | type | default | notes |
| --- | --- | --- | --- |
| `kind` | `flat` \| `profile` \| `brushed` \| `none` | `flat` | `none` paints nothing |
| `colour` | `[r,g,b]` | `[0,0,0]` | 0..255 RGB |
| `stops` | `[[pos, [r,g,b]], …]` | `[]` | `profile` only; `pos` is 0..1 of canvas height |
| `brushed` | float ≥ 0 | `0` | jitter amount (fraction of 255) |
| `seed` | int | `0` | overrides the texture seed for jitter |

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

A flat fill with a non-zero `brushed` value also gets the jitter, but no
directional shading.

