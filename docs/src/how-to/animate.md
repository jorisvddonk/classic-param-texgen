# Animate a texture

There are no keyframes: animation is a function of the frame index. A texture
with `frames: n` is rendered `n` times, and content generators receive a
normalised `t`:

```
t = frame / (frames - 1)      // frames > 1
t = 0.5                       // a single frame
```

Everything that moves uses `t` (or `frame` directly for noise/static).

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

