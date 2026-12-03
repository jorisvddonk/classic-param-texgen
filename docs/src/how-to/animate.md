# Animate a texture

There are no keyframes: animation is a function of the frame index. A texture
with `frames: n` is rendered `n` times, and content generators receive a
normalised `t`:

```
t = frame / (frames - 1)      // frames > 1
t = 0.5                       // a single frame
```

Everything that moves uses `t` (or `frame` directly for noise/static).

Forty-seven ready-made animations ship in the engine: the 20 abstract ones
(`rain`, `warp`, `orbit`, `pulse`, `heartbeat`, `equalizer`, `matrix`, `tunnel`,
`ripple`, `sparkle`, `comet`, `bounce`, `spin`, `marquee`, `glitch`, `vortex`,
`wavebars`, `waterfall`, `radar`, `fireflies`) plus 21 guidance/hazard ones
(`chevronWipe`, `groundLights`, `dangerStrobe`, `exitArrow`, `runway`, `beacon`,
`chaseLights`, `warningTriangles`, `ladderLights`, `hazardTape`, `scanGate`,
`laneMarkers`, `siren`, `lockOn`, `trafficLights`, `edgeChase`, `pulseGrid`,
`threshold`, `bulletLights`, `landingStrip`, `ticker`, `paletteBars`, `paletteChase`, `colorRings`, `shiftGrid`, `hueSpiral`, `paletteWipe`). They are all in the gallery below and in the
[screen content reference](../reference/content.md).

## Animation, live

<div class="texgen-gallery" data-gallery="animations"></div>

Then the older content gallery:

<div class="texgen-gallery" data-gallery="content"></div>

Tiles with several frames are playing in your browser right now. Nothing is a
video: each tile is a fresh render of the same manifest at the next frame index.

## Make a six-frame screen

```json5
{ textures: { terminal: {
    frames: 6,
    ops: [ /* ... */ { paint: { /* ... */, content: { kind: "glyphs" } } } ],
} } }
```

Render and inspect:

```sh
texgen render manifests/example.json5 --out out --png
ls out/png/panel.*.png
```

## Tween any number

Numeric parameters can be animated without adding new content kinds. Use a
texture-level `animate` track:

```json5
{ frames: 12,
  animate: [
    { path: "ops.0.fill.offset_x", from: 0, to: 36,
      duration: 11, ease: "linear" },
    { path: "ops.0.fill.cells", from: 4, to: 12,
      duration: 11, ease: "sine", pingpong: true },
  ] }
```

`path` addresses any numeric field in the texture; list indices are numeric.
See [Tweens](../reference/tweens.md) for easing, loops and the inspector panel.

## Scrub the frames yourself

<div class="texgen-playground" data-samples="animations" data-texture="wave">
<script type="text/plain" class="texgen-source">
{
  canvas: { width: 64, height: 64 },
  textures: {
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

## Slow it down or speed it up

`content.speed` multiplies the phase; `rows` changes how many glyph lines are
drawn. Neither changes the frame count.

## Use different effects per kind

- `glyphs`: the scroll offset is `t × width / 3 × speed`.
- `wave`: the trace's phase is `t × speed`.
- `fire`: flames use `t × 2` as their phase.
- `window`: the bright band moves with `t`.
- `static`: noise is seeded by `frame`, so every frame is different.
- `camera`: the drone rotates `t × 2π`.

## Frame counts must match the consumer

The number of frames is declared in the manifest and is not inferred from
anything else. If your engine expects six frames for a slot, set `frames: 6`;
the RGBA/PNG outputs and the `.idx` files will all be six.

## Blinking

There is no dedicated blink op. Use `static` for a dead channel, or a content
kind whose phase produces the on/off you want. For a simple lamp blink, animate
the whole texture by putting the colour change in `content` (e.g. two frames of
`window` with different `ink`), not by expecting an implicit sine.

## Determinism

Given the same manifest and palette, every frame is byte-identical on every run
and on every platform. That is what the golden hashes check — see
[Validate parity](validate.md).

