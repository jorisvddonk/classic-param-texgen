# Your first texture

This tutorial takes a blank slate to a rendered 64×64 texture you can look at.
It assumes the repository is checked out and `uv` is available (see
[Install](../how-to/install.md) if not).

## 1. Make a workspace

```sh
mkdir texgen-demo && cd texgen-demo
```

You need a 256-entry palette. Any `.256` file works; for the tutorial copy the
demo palette from the repository:

```sh
cp /path/to/classic-param-texgen/manifests/example-palette.256 pal.256
```

## See the target first

<div class="texgen-gallery" data-gallery="shapes"></div>

Six silhouettes to keep in mind. The tutorial builds a chamfered panel with a
recessed screen.

## 2. Write a manifest

Create `panel.json5`:

```json5
{
  version: 1,
  name: "demo",
  canvas: { width: 64, height: 64 },
  palette: { file: "pal.256", bits: 6 },
  textures: {
    panel: {
      frames: 1,
      ops: [
        // base plate
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "flat", colour: [8, 9, 10] } } },
        { paint: { shape: { kind: "chamfer", rect: [2, 2, 62, 62], corner: 10 },
                   fill: { kind: "brushed", colour: [26, 28, 24] } } },
        // give the plate its edge
        { bevel: { strength: 0.06 } },
        // a recessed screen with a generated readout
        { paint: {
            shape: { kind: "chamfer", rect: [10, 10, 54, 54], corner: 6 },
            fill: { kind: "flat", colour: [6, 7, 8] },
            border: { width: 2, style: "raised" },
            content: { kind: "chart", ink: [150, 120, 210], ink2: [50, 200, 90] },
          } },
        { grain: { amount: 0.01 } },
      ],
    },
  },
}
```

JSON5 allows comments and trailing commas, so the file explains itself.

## 3. Render it

From the repository:

```sh
uv run texgen render ../texgen-demo/panel.json5 --out ../texgen-demo/out --png
```

The output directory now holds:

```
out/raw/panel.00.idx   # 4096 palette indices, no header
out/png/panel.00.png   # the same frame, for your eyes
```

Open `panel.00.png`. You should see an octagonal plate, a raised bezel around a
dark screen, a bar chart with a droplet, and a line of alien glyphs.

Or just look at it here — this is the same manifest, rendered by the browser
engine:

<div class="texgen-playground" data-samples="frames" data-texture="panel">
<script type="text/plain" class="texgen-source">
{
  canvas: { width: 64, height: 64 },
  textures: {
    panel: {
      frames: 1,
      ops: [
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "flat", colour: [8, 9, 10] } } },
        { paint: { shape: { kind: "chamfer", rect: [2, 2, 62, 62], corner: 10 },
                   fill: { kind: "brushed", colour: [26, 28, 24] } } },
        { bevel: { strength: 0.06 } },
        { paint: {
            shape: { kind: "chamfer", rect: [10, 10, 54, 54], corner: 6 },
            fill: { kind: "flat", colour: [6, 7, 8] },
            border: { width: 2, style: "raised" },
            content: { kind: "chart", ink: [150, 120, 210], ink2: [50, 200, 90] },
          } },
        { grain: { amount: 0.01 } },
      ],
    },
  },
}
</script>
</div>

## 4. Change something

Edit two numbers and re-render:

```json5
            content: { kind: "bars", ink: [220, 90, 60] },
```

The chart becomes a simple bar readout in a different colour. Nothing else
moves: ops are applied top to bottom, so the plate, bevel and screen stay put.

## 5. Check the bytes

```sh
ls -l out/raw/panel.00.idx
```

You should see exactly 4096 bytes for a 64×64 texture — the file has no header
on purpose. Section [Use the output in an engine](../how-to/use-in-engine.md)
explains how to pair it with the palette.

## What you learned

- A manifest is a canvas, a palette and a list of textures.
- A texture is an ordered list of ops: `paint`, `bevel`, `lines`, `grain`,
  `alpha`.
- `texgen render` writes palette indices and, with `--png`, a preview.

Next: [edit it live in the browser](browser-editor.md), or look up every field
in the [manifest reference](../reference/manifest.md).
