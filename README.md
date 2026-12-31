# classic-param-texgen

**Procedural, palette-indexed game textures from a declarative JSON5 manifest.**

Define a palette and a stack of drawing/processing ops (shapes, fills, borders,
bevels, grain, filters, animated screen content, …) and get back raw palette
indices plus a palette — ready to feed straight into a classic software
renderer or engine texture format.

- **Deterministic:** the same manifest and seed always produce the same bytes.
- **Indexed output:** palette quantisation is part of rendering, not an export
  step; an explicit transparent index is supported.
- **Two engines, byte-identical:** a Python reference implementation and a
  TypeScript port validated per-frame with SHA-256 golden hashes.
- **Browser editor:** live preview, drag shapes, paint masks, edit numbers,
  undo/redo, verify hashes — all rendered client-side with the same engine.
- **Huge built-in example set:** **2070** live, editable manifest examples plus
  a 64-texture reference set used for parity and performance checks.

**Docs & live playgrounds:** <https://jorisvddonk.github.io/classic-param-texgen/>

![The texture editor: gallery, live canvas and inspector](docs/src/images/editor-overview.png)

## Quick start

### With npx (no Python needed)

The npm package bundles the TypeScript engine, the web editor and the docs
(Node 18+):

```sh
npx classic-param-texgen render manifests/example.json5 --out out --png
npx classic-param-texgen check manifests/example.json5
npx classic-param-texgen serve manifests/example.json5     # editor at http://127.0.0.1:8765
npx classic-param-texgen bundle manifests/example.json5 --out dist-web
npx classic-param-texgen schema > schema.json
```

### With Python

```sh
uv pip install -e ".[server,dev]"      # or: python3 -m pip install -e ".[server,dev]"
uv run texgen render manifests/example.json5 --out out --png
uv run texgen check manifests/example.json5
uv run texgen serve manifests/example.json5
```

Requirements: Python 3.11+; base runtime deps are numpy, pydantic and json5.
The `server` extra adds FastAPI + Uvicorn for the editor server.

Rendering `example.json5` writes:

```
out/raw/panel.00.idx … panel.05.idx     raw palette indices (64×64 bytes each)
out/png/panel.00.png …                  preview PNGs (with --png)
out/raw/lamp.00.idx …                   one set per texture and frame
```

## How it works

A texture is a JSON5 manifest: a canvas size, a palette (`.256` file or inline
colours), and an ordered list of ops per texture. Later ops paint or process over
earlier ones. Content kinds and numeric parameters receive a normalised frame
time `t`, so animation is just more frames of the same op list.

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
        // base plate and a brushed chamfer
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "flat", colour: [12, 13, 10] } } },
        { paint: { shape: { kind: "chamfer", rect: [2, 2, 62, 62], corner: 10 },
                   fill: { kind: "brushed", colour: [12, 13, 10] } } },
        { bevel: { strength: 0.06, clamp: 10, gap: 110 } },
        // screen panel with a chart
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

Coordinates are integer pixels in `[x0, y0, x1, y1]` order (`x1`/`y1`
exclusive). `frames` defaults to 1; `seed` makes procedural fills deterministic.

## What you can build

- **Ops:** `paint` (shape + fill + optional border/trim/clip/content), `bevel`,
  `bevelTiles`, `gridTiles`, `hexTiles`, `lines`, `grain`, `alpha`, filters
  (`blur`, `soften`, `sharpen`, `tint`, `duotone`, `contrast`, `emboss`,
  `edges`, `dither`, `vignette`, `shade`, `glow`), screen/lighting ops (`rays`,
  `scanlines`, `glitch`, `shadow`, `feather`, `starfield`, `bezel`, `source`,
  `reference`), natural finishing (`warp`, `relief`, `striate`, `cracks`,
  `veins`, `erode`, `oxide`, `speckle`, `facet`), damage decals (`shots`,
  `impact`, `scratches`, `stains`, `blood`), tiling (`tile`), palette ops
  (`paletteShift`, `paletteRamp`), effects (`explosion`, `spark`) and
  mechanical detail (`rivets`, `greeble`).
- **Shapes (36):** whole, rect, chamfer, round, polygon, mask, ellipse, ring,
  regular, star, gear, cross, capsule, arch, diamond, triangle, pentagon,
  hexagon, heptagon, octagon, nonagon, decagon, frame, grid, stripes, checker,
  waveplate, arrow, blob, chevron, tshape, lshape, ushape, hshape, semicircle,
  quarter — with insets.
- **Fills (66):** flat, profile, brushed, plasma; natural materials (rock,
  cobbles, rockFace, planet, masonry, lava, magma, ice, crystal, metal, rust,
  sand, marble, water, lens, nebula); patterns (checker, stripes, streaks,
  confetti, hazard, lattice, dots, grid, rings, radial, swirl, mottle, noise,
  scanlines, carbon, hex, bricks, gradient, diamonds, waves, voronoi, circuit,
  halftone, camo, hologram, damage, blobs, patchdict, quilt); animated
  `pulseWave` and `scanner`; palette-cycling fills; mech fills (`panels`,
  `vent`, `pipes`, `grate`, `hexPlate`, `concrete`, `steel`, `brushedMetal`).
- **Borders and trims:** borders are drawn by dilating the shape, so they
  follow any silhouette; layered `trim` bands add multi-colour inner/outer
  edges with raised/inset shading.
- **Content (80):** text, glyphs, wave, bars, chart, keys, fire, static,
  broken, window, camera, plasma, 47 animations, 20 screen kinds and
  palette-shift primitives.
- **Reuse:** `reference` ops and `virtual` textures share definitions across
  textures; reusable named masks can be painted and clipped.

## Browser editor

Start it with `texgen serve manifests/example.json5` (or the `npx` equivalent)
and open <http://127.0.0.1:8765>.

- Gallery of every texture with live thumbnails, 1×–16× preview on a
  checkerboard, 3×3 tiling toggle, frame strip and playback.
- Inspector walks the manifest itself: numbers have sliders and
  drag-scrubbable labels; colours show the nearest palette entry and distance.
- Direct manipulation: drag shapes/polygons/masks, resize by handles, reorder
  ops, multi-select, copy/paste across textures, duplicate and rename textures.
- **Span-preserving edits:** changes are spliced into the JSON5 text in the
  browser, keeping comments and formatting. **save texture** writes just the
  selected texture back to disk (validated, atomic); **download** saves a copy;
  **revert** discards local changes. Undo/redo and per-op visibility are built
  in.
- **Masks and alpha:** paint masks with a brush (stored as compact `bits`),
  reuse them as named masks, paint alpha runs, or pick a colour to make
  transparent/alpha ops from it.
- **Frames and tweens:** edit one op locally on a frame, promote/revert it, or
  animate any numeric path with `animate` tracks (easing, loops, ping-pong).
- **Verify:** renders every texture in the browser and compares SHA-256 per
  frame against the golden file.

Render API (served by `texgen serve`):

```
GET /api/manifest                      {path, text, hash, value}
GET /api/schema                        manifest JSON Schema
GET /api/palette                       {bits, colours}
GET /api/palette.bin                   raw palette bytes
GET /api/textures                      texture metadata + manifest hash
POST /api/save                         validated, comment-preserving save
GET /api/render/{name}/{frame}.png     display preview
GET /api/render/{name}/{frame}.idx     raw indices + X-Width/Height/Frames/Alpha-Index headers
GET /api/render/{name}/{frame}.json    PNG + indices (base64) with metadata
```

## Server-free bundle

```sh
texgen bundle manifests/example.json5 --out dist-web
python3 -m http.server 8011 -d dist-web   # or any static host
```

The bundle contains the built editor plus `data/manifest.json5`,
`data/palette.256` and (if present) `data/golden.json`. Everything — gallery,
preview, playback, verify — runs in the browser with editing disabled.

## Examples and docs

- **Examples repo:** [`classic-param-texgen-examples`](https://github.com/jorisvddonk/classic-param-texgen-examples)
  contains multi-licensed example sets (LibreQuake-derived, MIT-0 + BSD-3).
- **Live docs:** <https://jorisvddonk.github.io/classic-param-texgen/> —
  an mdBook manual with interactive playgrounds, galleries and the **2070
  ideas** vault (edit JSON, scrub frames, hover pixels, click a card). The
  canonical plain-text guides are `/llms.txt` and `/llms-full.txt` on the docs
  site.
- **In-repo references:** `manifests/misc-slots.json5` is a 64-texture
  reference set (228 frames) used for parity, performance and stress tests;
  `manifests/shapes.json5`, `fills.json5`, `content.json5`, `ops.json5` and
  others exercise each feature against committed golden hashes.

### Build the docs locally

```sh
npm --prefix web ci
npm --prefix web run docs:playground   # bundles the live docs playground
mdbook serve docs                      # http://127.0.0.1:3000
mdbook build docs                      # writes docs/book
```

`texgen serve` also mounts the built book at `/book/`. The docs are published
to GitHub Pages by `.github/workflows/docs.yml` on every push to `main`.

## Validation and development

The Python engine, the TypeScript engine and the browser all render the same
bytes; committed golden files store SHA-256 per frame and per texture.

```sh
# Python tests (models, rendering, golden hashes, server, docs, CLI schema)
uv run pytest

# Regenerate a golden file after an intentional change
uv run tools/render_hashes.py manifests/misc-slots.json5 manifests/misc-slots.golden.json

# TypeScript engine vs golden hashes (all scripts: validate, validate:shapes, …)
cd web && npm run validate

# Every docs chapter must have a live visual
npm --prefix web run docs:check
```

Project layout:

| path | contents |
| --- | --- |
| `src/texgen/` | Python reference engine, pydantic models, CLI, FastAPI editor server |
| `web/src/engine/` | TypeScript port (`types`, `core`, `content`, `render`) |
| `web/src/` | Svelte editor and docs playground components |
| `cli/` | Node CLI source (bundled to `dist/cli.js` for npm) |
| `manifests/` | example/reference manifests, palettes and golden hashes |
| `docs/` | mdBook manual source |
| `tools/`, `tests/` | helper scripts and test suites |

## License

MIT No Attribution (MIT-0) — see [`LICENSE`](LICENSE). This repository
contains no third-party assets (see [`ATTRIBUTION.MD`](ATTRIBUTION.MD)).
A separate multi-licensed example set lives in
[`classic-param-texgen-examples`](https://github.com/jorisvddonk/classic-param-texgen-examples).
