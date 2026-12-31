# AI / LLM guide

<div class="tg-hero">
<div class="tg-kicker">machine-readable docs</div>
<h2>Everything an agent needs to build textures.</h2>
<p>This page is the short, structured entry point for AI assistants and code
generators. The canonical plain-text version is <a href="/llms.txt">
<code>/llms.txt</code></a>; the full human reference is linked below.</p>
<div class="tg-chips"><span class="tg-chip">manifest-first</span><span class="tg-chip">deterministic</span><span class="tg-chip">palette indices</span><span class="tg-chip">Python + TypeScript</span></div>
</div>

## Read this first

1. A texture is a JSON5 **manifest**. You do not write pixels directly.
2. The manifest is an ordered list of **ops**. Later ops paint or process over
   earlier ones.
3. Output is **palette indices**, not RGBA. Optional `alpha_index` marks one
   index transparent.
4. The same manifest renders byte-for-byte in Python and TypeScript. If you
   change it, validate against the golden hashes.
5. Prefer copying an existing manifest from `manifests/` or the 2070 examples
   and changing fields, rather than inventing a new schema from scratch.

Canonical files:

| what | where |
| --- | --- |
| plain-text summary | `/llms.txt` |
| full markdown docs | `/llms-full.txt` |
| this page as markdown | `/markdown/ai.md` |
| JSON Schema | `GET /api/schema` |
| manifest models | `src/texgen/model.py` |
| TypeScript types | `web/src/engine/types.ts` |
| reference | [Manifest](reference/manifest.md), [Ops](reference/ops.md) |
| worked examples | `manifests/*.json5`, [2070 ideas](examples.md) |
| validation | [Validate parity](how-to/validate.md) |

## Minimal manifest

```json5
{
  version: 1,
  canvas: { width: 64, height: 64 },
  palette: { file: "grey-palette.256", bits: 6 },
  textures: {
    panel: {
      frames: 1,
      seed: "panel",
      ops: [
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "flat", colour: [12, 13, 10] } } },
        { paint: { shape: { kind: "chamfer", rect: [8, 8, 56, 56], corner: 6 },
                   fill: { kind: "metal", colour: [38, 42, 46],
                           colour2: [150, 158, 164], cells: 5 },
                   border: { width: 2, style: "raised" } } },
        { grain: { amount: 0.015 } },
      ],
    },
  },
}
```

Coordinates are integer pixels in `[x0, y0, x1, y1]` order, with `x1`/`y1`
exclusive. `canvas` defaults to 64×64. `frames` defaults to 1. `seed` makes
procedural fills deterministic.

## Render and inspect

```sh
# render all frames + PNG previews
texgen render panel.json5 --out out --png

# serve the editor/API for one manifest
texgen serve panel.json5 --port 8770

# print the JSON Schema
texgen schema
```

The browser editor is the fastest visual check: open `/`, or use the docs
playgrounds. The examples gallery is at `/book/examples.html`.

## Ops

Every op is a single-key object. Common keys:

| key | purpose |
| --- | --- |
| `paint` | shape + fill, optional border/trim/content/clip/transparent/mask |
| `bevel` | raised/inset edge from luminance differences |
| `bevelTiles` | seamless diamond-tile bevel overlay (two groove profiles) |
| `gridTiles` | crisp rectangular slab overlay with mitred highlights and grooves |
| `hexTiles` | seamless beveled hexagon/diamond lattice overlay (top-left light, bottom-right shadow) |
| `lines` | one-pixel guides, using `texture.guides` |
| `grain` | deterministic per-pixel noise |
| `alpha` | force a palette index transparent in rectangles |
| `blur`, `soften`, `sharpen`, `tint`, `duotone`, `contrast`, `emboss`, `edges`, `dither`, `vignette`, `shade`, `glow` | whole-canvas filters |
| `rays`, `scanlines` | radial glowing veins and CRT scanline darkening |
| `glitch`, `shadow`, `feather` | CRT tear bands, ambient shadow outside a shape, soft shape edges |
| `starfield`, `bezel` | star scatter with flares and panel bezel lighting |
| `source` | palette-indexed `.idx` image layer; `blend: "screen"` overlays light art (e.g. wordmarks) |
| `warp`, `relief`, `striate`, `cracks`, `veins`, `erode`, `oxide`, `speckle`, `facet`, `shots`, `impact`, `scratches`, `stains`, `blood`, `rivets`, `greeble`, `tile` | material/relief effects |
| `explosion`, `spark` | animated sprite effects (`fireball`/`ring`, `pulse`/`flash`) |
| `paletteRamp`, `paletteShift` | quantise luminance onto palette ranges / animate indices |
| `reference` | splice another texture's effective ops here for compositional reuse; mark the source `virtual: true` if it is definition-only |

Paint fields:

```json5
{ paint: {
    shape: { kind: "rect", rect: [8, 8, 56, 56] },
    fill: { kind: "rock", colour: [18, 16, 14],
            colour2: [96, 88, 76], cells: 8 },
    border: { width: 2, style: "raised" },
    trim: [{ side: "in", size: 2, colour: [70, 4, 6] }],
    content: { kind: "chart", ink: [150, 110, 210] },
    clip: { kind: "rect", rect: [0, 0, 64, 64] },
    mask: "holes",
  } }
```

Shapes: `whole`, `rect`, `chamfer`, `round`, `ellipse`, `ring`, `polygon`,
`mask`, `regular`, `star`, `gear`, `cross`, `capsule`, `arch`, `diamond`,
`triangle`, `hexagon`, `octagon`, `frame`, `grid`, `stripes`, `checker`,
`waveplate`, `arrow`, `blob`, `chevron`, `tshape`, `lshape`, `ushape`,
`hshape`, `semicircle`, `quarter`, `pentagon`, `heptagon`, `nonagon`,
`decagon`.

Fills: `none`, `flat`, `plasma`, `checker`, `stripes`, `streaks`, `confetti`, `hazard`,
`lattice`, `dots`, `grid`, `rings`, `radial`, `swirl`, `mottle`, `blobs`,
`patchdict`, `quilt`, `noise`, `scanlines`, `carbon`, `hex`, `bricks`,
`gradient`, `diamonds`, `waves`, `voronoi`, `circuit`, `halftone`, `camo`,
`hologram`, `rock`, `cobbles`, `rockFace`, `planet`, `masonry`, `lava`,
`magma`, `ice`, `crystal`, `metal`, `rust`, `sand`, `marble`, `water`,
`damage`, `lens`, `nebula`, `paletteBands`, `colorPulse`, `pulseWave`,
`scanner`, `mosaicShift`, `hatchFlow`, `dotWave`, `paletteNoise`, `panels`,
`vent`, `pipes`, `grate`, `hexPlate`, `concrete`, `steel`, `brushedMetal`,
`brushed`, `profile`.

## Transparency and masks

A paint op can key out colours while compositing:

```json5
{ paint: {
    shape: { kind: "whole" },
    fill: { kind: "damage", colour: [18, 5, 2],
            colour2: [255, 150, 30], colour3: [0, 0, 0] },
    transparent: { luma: [0, 55], as: "holes", sample: "first" },
  } }
```

- `as` publishes the keyed-out pixels as a named mask.
- `sample: "first"` freezes the mask from its first rendered frame;
  `sample: "live"` recomputes each frame.
- `content.kind: "text"` supports manifest `fonts` (inline 1bpp bitmap font sheets) with `plate: false`, `valign`, `text_scale`, `text_gap` and `shadow` for screen captions.
- `fill.kind: "nebula"` paints domain-warped space haze (`colour`/`colour2`/`colour3`, `cells`, `warp`, `split`); `starfield` scatters stars over it.
- `fill.kind: "lens"` renders an optic lens (hot core, ring grooves, iris ticks and specular highlight) inside an ellipse shape; `rays` supplies radial veins, `glitch` tears bands, `scanlines` finishes a CRT display.
- any fill accepts `light_angle` / `light_ambient` / `light_strength` directional lighting; `rock` adds `rock_relief`, `rock_crack` and `rock_crack_amount`; `shadow` casts ambient shade outside a shape.
- Masks must be produced **before** the ops that consume them.
- `paint.mask: "holes"` clips a later paint op to the mask.
- `glow.mask: "holes"` focuses a glow. `infill` / `outfill` are weights for
  inside / outside: `1/0` inside only, `0/1` outside only, `1/1` both.
- `glow.threshold` (default 110) is the source-luma cutoff; `glow.falloff`
  (default 145) is the range for full strength. Dark source pixels contribute
  no bloom, even with a huge `amount`.
- `grow` expands the mask, `feather` softens the falloff; both are gated to
  their own side.

## Animation and determinism

- `frames: N` renders N frames. Fills/effects that read frame progress animate.
- `animate: [{ path, from, to, duration, ease, loop, pingpong }]` tweens any
  numeric field; `frame_ops` / `frame_patches` override ops per frame.
- `seed` is a string; the same seed and manifest produce the same bytes.
- PNG previews are convenience only. Engine data is the index buffer.
- To add a new reference texture, add a manifest and a `.golden.json` generated
  by `tools/render_hashes.py`, then run `npm run validate:<name>` and
  `pytest`.

## HTTP API

| method | path | result |
| --- | --- | --- |
| GET | `/api/manifest` | source text, parsed value, hash |
| GET | `/api/schema` | JSON Schema |
| GET | `/api/textures` | names, sizes, frames, alpha index, virtual flag |
| POST | `/api/save` | validate and atomically write manifest text (`{text, base_hash?}`) |
| GET | `/api/render/{name}/{frame}.png` | PNG preview |
| GET | `/api/render/{name}/{frame}.idx` | raw palette indices |
| GET | `/api/render/{name}/{frame}.json` | base64 PNG + indices + metadata |

## Gotchas

- Do not invent field names; check `src/texgen/model.py` or the schema.
- Shapes and fills are discriminated by `kind`; changing `kind` changes which
  other fields are legal.
- Content is for screens/UI. Material surfaces should stay screen-free.
- A mask name that is not produced earlier in the same texture is an error.
- `infill`/`outfill` are independent; on an outfill texture, set `outfill: 0`
  when you want inside-only.
- A glow is not a fill: it needs bright source pixels above `threshold` in its
  sample radius. Use a masked paint if the mask must be visible unconditionally.

## More

- [Manifest](reference/manifest.md)
- [Ops](reference/ops.md)
- [Shapes](reference/shapes.md) · [Fills](reference/fills.md)
- [Borders](reference/borders.md) · [Trims](reference/trims.md)
- [Tweens](reference/tweens.md) · [Content](reference/content.md)
- [Palette and alpha](reference/palette.md)
- [CLI](reference/cli.md) · [HTTP API](reference/http-api.md)
- [Architecture](explanation/architecture.md) · [Parity](explanation/parity.md)
