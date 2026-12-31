# classic-param-texgen

Parameterised generation of classic, palette-indexed game textures.

Live docs: <https://jorisvddonk.github.io/classic-param-texgen/>

![The texture editor: gallery, live canvas and inspector](docs/src/images/editor-overview.png)

> **Live docs:** the mdBook in `docs/` ships interactive playgrounds,
> syntax-highlighted JSON, maximize buttons and galleries that render with the
> real TypeScript engine in your browser. Run `npm --prefix web run
> docs:playground`, then `mdbook serve docs`, and open the **Texture lab** or
> the **2070 ideas** vault. Edit JSON, scrub frames, hover pixels, click a card.

A manifest (JSON5) describes a palette and a set of textures as ordered ops —
shapes + fills, borders, layered edge trims, generated screen content, and
whole-canvas effects (bevel, guide lines, grain, alpha). The output is palette **indices** with an
explicit transparent index, so the same data can be previewed as RGBA and
loaded by an engine.

No detection, no engine formats: manifests come from wherever you like, and
adapters (PIG/HOG/whatever) live in the consuming project.

```sh
texgen render manifests/example.json5 --out out --png
texgen check manifests/example.json5
texgen schema > schema.json      # feeds the editor UI
```

Or with no Python install, via npm (bundles the TypeScript engine, web editor
and docs; requires Node 18+):

```sh
npx classic-param-texgen render manifests/example.json5 --out out --png
npx classic-param-texgen check manifests/example.json5
npx classic-param-texgen serve manifests/example.json5
npx classic-param-texgen bundle manifests/example.json5 --out dist-web
```

Status: the renderer now runs **in the browser** (TypeScript port), the CLI and
Python library remain the reference implementation, and both are validated
pixel-for-pixel against each other.

## Browser engine (TypeScript)

`web/src/engine/` is a 1:1 port of the Python renderer:

| file | ported from |
| --- | --- |
| `types.ts` | `model.py` |
| `core.ts` | `field.py`, `palette.py`, `shapes.py`, `fills.py`, `borders.py`, `effects.py` |
| `content.ts` | `content/__init__.py` |
| `render.ts` | `render.py` |

The editor renders every preview with this engine — no server round trip, no
PNG downloads. Measured in Chrome: **64 textures / 228 frames in ~155 ms**
(0.7 ms per frame), and a single-texture edit re-renders in a few ms.

Parity details that matter for byte-identical output:

- `pyRound` implements Python's round-half-to-even (JS `Math.round` differs).
- `rnd` reproduces the 32-bit integer pipeline with `Math.imul` and `>>> 0`.
- `seedOf` is CRC-32 over the latin-1 bytes, matching `zlib.crc32`.
- fill profiles interpolate over the canvas height, like the Python painter.

## Validation

```sh
uv run tools/render_hashes.py manifests/misc-slots.json5 manifests/misc-slots.golden.json
cd web && npm run validate          # TypeScript engine vs golden, all frames
npm run validate:shapes             # 20 extended shapes
npm run validate:fills              # 20 extended fills
npm run validate:content            # 40 original content kinds
npm run validate:animations2        # 21 guidance/hazard animations
npm run validate:borders             # 10 new border styles
npm run validate:trims               # 10 new trim styles
npm run validate:ops                 # 10 filter ops
npm run validate:fx                  # explosion fireball/ring and spark effects
npm run validate:maskbits            # mask ellipses/circles/bits and reusable masks
npm run validate:pulsewave           # pulse01–pulse04 directional pulseWave traces
npm run validate:cobbles             # packed cobble-rock fill parity
npm run validate:rockcobbles        # ten cobbled-rock ideas (cobbles/rockFace/masonry)
npm run validate:rockfine           # ten flat-rock ideas (mottle/marble/profile/rockFace)
npm run validate:rockstrata         # ten layered-strata ideas (profile/mottle/rockFace/stripes+warp)
npm run validate:rockjungle         # ten jungle-rock ideas (mottle/rockFace/stripes/warp)
npm run validate:metalpanels        # ten bright-panel ideas (brushed mottle + panel masks)
npm run validate:metalbulkheads     # ten tech-bulkhead ideas (hazards/pipes/ports/circuits)
npm run validate:metalconcrete      # ten concrete-slab ideas (mottle masks + damage)
npm run validate:impact              # wall-damage impact effect + shots/scorch/spall/blast samples
npm run validate:planet              # planet worlds: ocean/land/cloud/ice + no-ice/cloud variants
npm run docs:check                  # every docs chapter has a live visual
```

The golden file holds SHA-256 per frame and per texture. Current state:

```
PASS 64 textures, 228 frames in 314 ms (1.38 ms/frame)
PASS 2 textures, 8 frames in 25 ms
```

The editor has a **verify** tab that renders everything in the browser and
compares the same hashes with `crypto.subtle`:

```
PASS — 228 frames, 64 textures, 155 ms
```

So "pixel perfect" is checked, not asserted: Python ↔ TypeScript ↔ browser all
agree on every byte.

## Server-free bundle

```sh
texgen bundle manifests/misc-slots.json5 --out dist-web
python3 -m http.server 8011 -d dist-web   # or any static host
```

The bundle contains the built editor plus `data/manifest.json5`,
`data/palette.256` and `data/golden.json`. Open it from any static server and
everything — gallery, preview, playback, the verify tab — runs in the browser,
with editing disabled ("static" badge). Verified: 64 textures, 228 frames,
PASS in 142 ms.

## Documentation

The manual is an mdBook organised along Diátaxis (tutorials, how-to guides,
reference, explanation):

```sh
mdbook serve docs        # http://127.0.0.1:3000
mdbook build docs        # writes docs/book (gitignored)
```

`texgen serve` also mounts the built book at `/book/`, and the editor links to
it.

## Editor

```sh
texgen serve manifests/example.json5        # http://127.0.0.1:8765
```

- Gallery of every texture with live thumbnails; 1×–12× preview on a
  checkerboard, 3×3 tiled-preview toggle for checking seams, frame strip and
  playback.
- Inspector walks the manifest itself: numbers, colours, enums, booleans and
  JSON for structured values. Colours show the nearest palette entry and how
  far off it is.
- Direct manipulation: the selected paint op's shape is overlaid on the
  canvas; drag it to move, drag the eight handles to resize (pixel-snapped and
  clamped). Ops can be dragged to reorder.
- **No typing required**: every number has a slider and a drag-scrubbable
  label (shift = fine, alt = coarse); rectangles show four scrubbable fields.
- **Span-preserving edits**: every edit is applied to the manifest text in the
  browser (comments and layout intact). **save texture** writes just the
  selected modified texture back to disk through the server (validated, atomic,
  comment-preserving), so other local edits remain unsaved; **download** saves
  a copy, and **revert** discards local changes. Modified textures are
  highlighted in the gallery, and unsaved changes trigger the unload prompt.
- **Undo/redo** (⌘Z / ⇧⌘Z) with local snapshots; destructive actions show an
  undo toast.
- **Per-op visibility** (●/○, or `H`): hide an op from the preview to see what
  it contributes, without changing the file.
- **+ new** creates a texture from a parameterised template; **+ mask** adds a
  paintable mask layer: brush size slider, left-drag paint, right-drag erase,
  clear. Painted pixels are stored as compact base64 `bits`, and masks can be
  reused as top-level named masks. An `alpha` op can likewise be drawn directly
  on the canvas; its strokes are saved as compressed `alpha.rects`. **alpha from
  colour** picks a pixel and turns every pixel of that colour transparent in a
  new `alpha` op. Ops with an `origin` (`impact`, `blood`, `rays`, `glitch`) get
  a position row in the inspector: type x/y or click **pick** and click the
  texture, with a crosshair marker on the canvas.
- Multi-select ops (⌘/Ctrl-click), copy/paste across textures, duplicate a
  texture, rename it in place, resize polygons and masks, wheel zoom.
- Rendering happens in the browser; edits are persisted through the server.
- Edits are **spliced into the file**, so comments, ordering and formatting in
  a hand-written manifest survive (`texgen.json5edit`).

Render API serves both forms:

```
GET /api/render/{name}/{frame}.png     display
GET /api/render/{name}/{frame}.idx     raw palette indices + X-Width/Height/Frames/Alpha-Index
GET /api/render/{name}/{frame}.json    both, base64, with metadata
```

## What works

- Manifest (JSON5) with a pydantic model that also generates the JSON Schema.
- Ops: `paint` (shape + fill + optional border/trim/content/clip), `bevel`,
  `bevelTiles`, `gridTiles`, `hexTiles`, `lines`, `grain`, `alpha`, plus filters
  `blur`, `soften`, `sharpen`, `tint`, `duotone`, `contrast`, `emboss`, `edges`,
  `dither`, `vignette`, `shade`, `glow`, plus screen/lighting ops `rays`,
  `scanlines`, `glitch`, `shadow`, `feather`, `starfield`, `bezel`, `source`,
  `reference`, plus natural finishing ops `warp`, `relief`, `striate`, `cracks`,
  `veins`, `erode`, `oxide`, `speckle`, `facet`, damage decals `shots`, `impact`,
  `scratches`, `stains`, `blood`, the seamless `tile` op, palette ops
  `paletteShift` and `paletteRamp`, effects `explosion` and `spark`, and
  mechanical detail ops `rivets` and `greeble`.
- Shapes: 36 kinds — whole / rect / chamfer / round / polygon / mask plus
  ellipse, ring, regular, star, gear, cross, capsule, arch, diamond, triangle,
  pentagon, hexagon, heptagon, octagon, nonagon, decagon, frame, grid,
  stripes, checker, waveplate, arrow, blob, chevron, tshape, lshape, ushape,
  hshape, semicircle, quarter — with insets.
- Fills: 66 kinds — none, flat, sampled profile, brushed, plasma, natural
  material fills (rock, cobbles, rockFace, planet, masonry, lava, magma, ice,
  crystal, metal, rust, sand, marble, water, lens, nebula), plus checker,
  stripes, streaks, confetti, hazard, lattice, dots, grid, rings, radial,
  swirl, mottle, blobs, patchdict, quilt, noise, scanlines, carbon, hex,
  bricks, gradient, diamonds, waves, voronoi, circuit, halftone, camo,
  hologram, damage, moving reactor-indicator `pulseWave`, animated trail-orb
  `scanner`, plus palette-cycling fills `paletteBands`, `colorPulse`,
  `mosaicShift`, `hatchFlow`, `dotWave`, `paletteNoise`, plus mech fills
  `panels`, `vent`, `pipes`, `grate`, `hexPlate`, `concrete`, `steel`,
  `brushedMetal`.
- Border: drawn by dilating the shape, so it follows any silhouette. Layered
  `trim` bands add multi-colour inner/outer edges.
- Content: 80 kinds — text, glyphs, wave, bars, chart, keys, fire, static,
  broken, window, camera, plasma, animations, screens, guidance/hazard
  animations and palette-shift primitives.
- Indexed output with an explicit transparent index; palette quantisation is
  part of rendering, not an export step.
- Deterministic: same manifest and seed, same bytes.
- `manifests/misc-slots.json5` is a 64-texture reference set (228 frames) used
  for parity, performance and editor stress tests.
- `manifests/shapes.json5`, `fills.json5` and `content.json5` exercise every
  extended kind against committed golden hashes.

## Manifest at a glance

```json5
{
  version: 1,
  canvas: { width: 64, height: 64 },
  palette: { file: "pal.256", bits: 6 },
  textures: {
    panel: {
      frames: 1,
      seed: "panel",
      alpha_index: 255,
      ops: [
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "flat", colour: [12, 13, 10] } } },
        { paint: { shape: { kind: "chamfer", rect: [2, 2, 62, 62], corner: 10 },
                   fill: { kind: "brushed", colour: [12, 13, 10] } } },
        { bevel: { strength: 0.06, clamp: 10, gap: 110 } },
        { paint: { shape: { kind: "rect", rect: [10, 10, 54, 40] },
                   fill: { kind: "flat", colour: [7, 8, 9] },
                   border: { width: 2, style: "raised" },
                   content: { kind: "chart", ink: [150, 110, 210] } } },
        { grain: { amount: 0.01 } },
        { alpha: { index: 255, rects: [[0, 0, 64, 6]] } },
      ],
    },
  },
}
```

## License

MIT No Attribution (MIT-0) — see [`LICENSE`](LICENSE). This repository
contains no third-party assets (see [`ATTRIBUTION.MD`](ATTRIBUTION.MD)).
A separate multi-licensed example set lives in
[`classic-param-texgen-examples`](https://github.com/jorisvddonk/classic-param-texgen-examples).
