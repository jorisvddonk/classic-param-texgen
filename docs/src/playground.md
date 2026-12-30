# Texture lab

<div class="tg-hero">
<div class="tg-kicker">interactive playground</div>
<h2>Break it. Fix it. Watch it render.</h2>
<p>This page is a full live lab. Edit the JSON on the left; the preview updates as you type. Scrub frames, switch textures, hover a pixel to read its index.</p>
<div class="tg-chips"><span class="tg-chip">real TypeScript engine</span><span class="tg-chip">JSON5</span><span class="tg-chip">no server round-trip</span></div>
</div>

## Lab controls

- **⛶ maximize** fills the window; `Esc` restores
- **samples…** loads one of the built-in examples for this page
- syntax highlighting follows JSON5 as you type
- autocomplete suggests keys and values as you type; `Tab`/`Enter` accepts,
  `Esc` dismisses, `Ctrl`/`Cmd`+`Space` forces suggestions
- `Ctrl`/`Cmd`+`Enter` renders immediately
- **render ⌘↵**, reset, copy and download
- scrub frames, play, switch textures, hover a pixel for index + hex

<div class="texgen-playground" data-samples="general" data-texture="panel">
<script type="text/plain" class="texgen-source">
{
  canvas: { width: 64, height: 64 },
  textures: {
    panel: {
      frames: 6,
      seed: "panel",
      ops: [
        { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [5, 6, 8] } } },
        { paint: { shape: { kind: "chamfer", rect: [2, 2, 62, 62], corner: 10 },
                   fill: { kind: "brushed", colour: [30, 34, 40], brushed: 0.06 } } },
        { bevel: { strength: 0.06 } },
        { paint: { shape: { kind: "chamfer", rect: [10, 10, 54, 54], corner: 6 },
                   fill: { kind: "flat", colour: [7, 8, 10] },
                   border: { width: 2, style: "raised" },
                   content: { kind: "chart", ink: [150, 120, 210], ink2: [50, 200, 90] } } },
        { grain: { amount: 0.01 } },
      ],
    },
    polytrim: {
      ops: [
        { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [6, 9, 14] } } },
        { paint: { shape: { kind: "polygon", points: [[8, 4], [56, 8], [52, 56], [6, 50]] },
                   fill: { kind: "flat", colour: [18, 18, 18] },
                   trim: [
                     { side: "in", size: 48, colour: [0, 0, 0] },
                     { side: "in", size: 2, colour: [63, 0, 0] },
                     { side: "out", size: 2, colour: [0, 0, 63], style: "raised",
                       highlight: [30, 30, 63], shadow: [0, 0, 16] },
                   ] } },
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

## Examples for newer ops

Use the **samples…** menu in this lab to load examples for the newer ops and
fills: `bevelTiles`, `gridTiles`, `hexTiles`, `shade`, `rays`, `scanlines`,
`glitch`, `shadow`, `feather`, `starfield`, `bezel`, `blood`, `lens`,
`nebula`, `scanner`, `alpha`, `explosion` and `spark`.

<div class="texgen-playground" data-samples="ops" data-texture="demo">
<script type="text/plain" class="texgen-source">
{
  canvas: { width: 64, height: 64 },
  palette: { file: "misc-palette.256", bits: 6 },
  textures: {
    demo: {
      frames: 1,
      ops: [
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "steel", colour: [72, 84, 96],
                           colour2: [132, 146, 160], colour3: [36, 42, 48],
                           cells: 7 } } },
        { bevelTiles: { period: 16, offset_a: 8, offset_b: 7,
                        base: 64, strength: 1.35 } },
      ],
    },
  },
}
</script>
</div>

## Galleries

Every tile below is rendered on demand by the TypeScript engine. Nothing is a
screenshot.

### Shapes

<div class="texgen-gallery" data-gallery="shapes"></div>

### Fills

<div class="texgen-gallery" data-gallery="fills"></div>

### Borders

<div class="texgen-gallery" data-gallery="borders"></div>

### Trims

<div class="texgen-gallery" data-gallery="trims"></div>

### Screen content

<div class="texgen-gallery" data-gallery="content"></div>

### Animations

<div class="texgen-gallery" data-gallery="animations"></div>

### Screens

<div class="texgen-gallery" data-gallery="screens"></div>

### Ops

<div class="texgen-gallery" data-gallery="ops"></div>

### Palette

<div class="texgen-gallery" data-gallery="palette"></div>
