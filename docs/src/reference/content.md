# Content

`content` generates what a screen shows. It is clipped to the paint op's mask
and laid out in its box (`clip` when present, otherwise the mask's bounding
box).

```json5
{ kind: "chart", ink: [150, 110, 210], ink2: [40, 190, 70], speed: 1.0 }
```

## Fields

| field | type | default | notes |
| --- | --- | --- | --- |
| `kind` | see below | `none` | `none` paints nothing |
| `ink` | `[r,g,b]` | `[200,200,200]` | primary colour |
| `ink2` | `[r,g,b]` | `[40,190,70]` | secondary (text row) |
| `lines` | string[] | `[]` | `text` only, one entry per line |
| `font` | string or null | `null` | `text`: manifest `fonts` entry for a custom bitmap font |
| `plate` | bool | `true` | `text`: fill the box dark behind the letters |
| `valign` | `"center"` / `"top"` | `"center"` | `text`: vertical text alignment in the box |
| `text_scale` | int | `1` | `text`: custom-font pixel scale |
| `text_gap` | int | `2` | `text`: extra pixels between custom-font lines |
| `shadow` | bool | `true` | `text`: 1px drop shadow for custom fonts |
| `speed` | float | `1.0` | animation multiplier |
| `rows` | int or null | auto | `glyphs` row count |
| `decay` | bool | `false` | `text`: fade into static |
| `scale` | float | `1.0` | `plasma` frequency |
| `terms` | int bitmask | `15` | plasma sine terms: 1 x, 2 y, 4 diagonal, 8 radial |
| `freq_x` | float | `1.0` | plasma x frequency |
| `freq_y` | float | `1.3` | plasma y frequency |
| `phase` | float | `0.0` | plasma phase offset |

## Every kind, live

<div class="texgen-gallery" data-gallery="content"></div>

Tiles with a moving picture are running the animation loop in your browser.

## 47 animations

<div class="texgen-gallery" data-gallery="animations"></div>

`rain`, `warp`, `orbit`, `pulse`, `heartbeat`, `equalizer`, `matrix`, `tunnel`,
`ripple`, `sparkle`, `comet`, `bounce`, `spin`, `marquee`, `glitch`, `vortex`,
`wavebars`, `waterfall`, `radar`, `fireflies`, `chevronWipe`, `groundLights`,
`dangerStrobe`, `exitArrow`, `runway`, `beacon`, `chaseLights`,
`warningTriangles`, `ladderLights`, `hazardTape`, `scanGate`, `laneMarkers`,
`siren`, `lockOn`, `trafficLights`, `edgeChase`, `pulseGrid`, `threshold`,
`bulletLights`, `landingStrip`, `ticker`, `paletteBars`, `paletteChase`,
`colorRings`, `shiftGrid`, `hueSpiral`, `paletteWipe`. The last six are
palette-cycle primitives: bars, border chasers, rings, grids, spirals and
wipes.

## 20 screens

<div class="texgen-gallery" data-gallery="screens"></div>

`terminal`, `dashboard`, `map`, `menu`, `login`, `barcode`, `gauge`, `score`,
`compass`, `scope`, `telemetry`, `mail`, `chat`, `sheet`, `media`, `settings`,
`status`, `countdown`, `progress`, `keypad`.

Frame time is `t = frame / (frames - 1)` for multi-frame textures, else `0.5`.

## Kinds

### `text`

Fills the box dark, then centres `lines` in a 5×7 font with a 1px shadow. Long
lines switch to tighter spacing; text outside the box is clipped.

```json5
{ kind: "text", lines: ["AUTHORISED", "PERSONNEL"], ink: [200, 150, 40] }
```

Set `plate: false` to draw the letters directly over the existing artwork (for
title captions and overlays), and `valign: "top"` to anchor the first line at the
box top.

A custom bitmap font can be named with `font`. Define it under the manifest’s
`fonts` map: `height`, `first_char`, per-glyph `widths`, `spacing`, and `bits`
(base64 bit-packed 1bpp pixels, row-major over the left-to-right glyph sheet).

```json5
{ fonts: { demo: { height: 5, first_char: 65, widths: [3, 3], spacing: 1,
                   bits: "…" } },
  content: { kind: "text", font: "demo", lines: ["AB"], plate: false } }
```

`decay: true` mixes noise in over the second half of the frames.

### `glyphs`

Rows of pseudo-script. Scrolls horizontally; the scroll offset grows with
`t × width / 3 × speed`. `rows` defaults from the box height.

### `wave`

An oscilloscope trace across the box, phase `t × speed`, plus a one-line glyph
readout in `ink2` at the bottom.

### `bars`

A bar readout: `max(4, width/4)` bars, heights from a phase-shifted sine, each
with a lighter cap.

### `chart`

Bars in the upper area, a small droplet to their right, and a glyph row below.
This is the shape of the classic terminal readout: `ink` for the bars/droplet,
`ink2` for the text row.

### `keys`

Two rows of red keys on a dark strip, for consoles.

### `fire`

A dark red screen, faint glyphs, and flames rising from the bottom half.

### `static`

Full-box deterministic noise, reseeded by the frame index.

### `broken`

A dead screen with ghost glyphs, three jagged cracks, a spark cluster and a
hot core. `ink` colours the ghosts.

### `crest`

A round badge with a metal ring and the letters "--" in `ink`.

### `window`

A coolant window: a vertical gradient with a band moving with `t`.

### `camera`

A feed of a drone turning on the spot: a red-lit hull that narrows and widens
with `t`, running lights and sensor eyes.

### `plasma`

A full-screen plasma: summed sines mixed between `ink` and `ink2`, with `scale`
for frequency. `terms` selects the sine set (1 = x, 2 = y, 4 = diagonal,
8 = radial; combine with OR), `freq_x`/`freq_y` change the x/y frequencies, and
`phase` offsets the wave. Unlike the other kinds it does not draw a dark
background first; it replaces the whole box.

```json5
{ kind: "plasma", ink: [16, 8, 40], ink2: [110, 30, 120], scale: 1.2 }
```

<div class="texgen-playground" data-samples="content" data-texture="text">
<script type="text/plain" class="texgen-source">
{
  canvas: { width: 64, height: 64 },
  textures: {
    text: {
      ops: [
        { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [8, 10, 14] } } },
        { paint: { shape: { kind: "rect", rect: [6, 6, 58, 58] },
                   fill: { kind: "flat", colour: [8, 10, 12] },
                   border: { width: 2, style: "inset", colour: [26, 30, 36] },
                   content: { kind: "text", lines: ["TEXGEN", "LIVE"], ink: [190, 232, 255] } } },
      ],
    },
    wave: {
      frames: 8,
      ops: [
        { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [8, 10, 14] } } },
        { paint: { shape: { kind: "rect", rect: [6, 6, 58, 58] },
                   fill: { kind: "flat", colour: [8, 10, 12] },
                   border: { width: 2, style: "inset", colour: [26, 30, 36] },
                   content: { kind: "wave", ink: [80, 230, 200], ink2: [190, 230, 255] } } },
      ],
    },
  },
}
</script>
</div>

### Scrolling text

`marquee` and `ticker` scroll their `lines`; `speed` is the scroll multiplier — `0.5` is slow, `2` races. Both wrap seamlessly because they draw the message twice.

## Choosing a kind

| want | use |
| --- | --- |
| readable words | `text` |
| alien/computer chatter | `glyphs` |
| instrument | `wave`, `bars`, `chart` |
| console | `keys` + `glyphs` |
| damaged terminal | `broken`, `static`, `fire` |
| logo | `crest` |
| non-screen machinery | `window` |
| surveillance | `camera` |
| a full-screen plasma | `plasma` |
| motion graphics | the 20 `animations` above |
| dashboards / interfaces | the 20 `screens` above |

