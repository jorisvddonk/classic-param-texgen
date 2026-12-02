# Architecture

The project is a pipeline with one input and one output:

```
manifest (JSON5) ──▶ palette ──▶ ops ──▶ RGB field ──▶ quantise ──▶ indices
                                    │
                                    └─ effects: bevel, lines, grain, alpha
```

Two implementations of that pipeline exist: Python (reference) and TypeScript
(browser). They are kept byte-identical by golden hashes, not by sharing code.

<div class="tg-diagram">
<svg viewBox="0 0 820 270" role="img" aria-label="Two engines, one contract">
  <g font-family="monospace" font-size="11" text-anchor="middle">
    <rect x="10" y="106" width="140" height="70" rx="8" fill="#0e1a25" stroke="#2f4a68"/>
    <text x="80" y="132" fill="#d7e6f5">manifest</text>
    <text x="80" y="150" fill="#7f93a8" font-size="9">JSON5 + palette</text>
    <rect x="196" y="20" width="170" height="100" rx="8" fill="#0f1722" stroke="#3c6a48"/>
    <text x="281" y="46" fill="#8dff9b">Python</text>
    <text x="281" y="64" fill="#7f93a8" font-size="9">model.py · render.py</text>
    <text x="281" y="80" fill="#7f93a8" font-size="9">fills · borders · trims</text>
    <text x="281" y="96" fill="#7f93a8" font-size="9">content · effects</text>
    <rect x="196" y="162" width="170" height="100" rx="8" fill="#0f1722" stroke="#2f4a68"/>
    <text x="281" y="188" fill="#59d7ff">TypeScript</text>
    <text x="281" y="206" fill="#7f93a8" font-size="9">engine/core.ts</text>
    <text x="281" y="222" fill="#7f93a8" font-size="9">engine/render.ts</text>
    <text x="281" y="238" fill="#7f93a8" font-size="9">same ops, same order</text>
    <rect x="402" y="106" width="150" height="70" rx="8" fill="#0e1a25" stroke="#2f4a68"/>
    <text x="477" y="132" fill="#d7e6f5">indices</text>
    <text x="477" y="150" fill="#7f93a8" font-size="9">Uint8Array / .idx</text>
    <rect x="586" y="106" width="150" height="70" rx="8" fill="#0e1a25" stroke="#6a4c2c"/>
    <text x="661" y="132" fill="#ffca7a">PNG / engine</text>
    <text x="661" y="150" fill="#7f93a8" font-size="9">preview or asset</text>
    <rect x="402" y="14" width="334" height="52" rx="8" fill="#102018" stroke="#3c6a48"/>
    <text x="569" y="36" fill="#8dff9b" font-size="10">golden.json · per-frame SHA-256</text>
    <text x="569" y="51" fill="#7f93a8" font-size="9">both engines must match the same bytes</text>
    <g stroke="#2f4a68" stroke-width="1.5" fill="none">
      <path d="M150 126 H 172 V 70 H 196"/><path d="M150 156 H 172 V 212 H 196"/>
      <path d="M366 70 H 384 V 126 H 402"/><path d="M366 212 H 384 V 156 H 402"/>
      <path d="M552 141 H 586"/>
      <path d="M281 120 V 162" stroke-dasharray="4 3"/>
      <path d="M477 106 V 66 H 402" stroke-dasharray="3 3"/>
    </g>
  </g>
</svg>
</div>

## Layers

| layer | responsibility | knows about |
| --- | --- | --- |
| `model` | manifest shape, defaults, validation | nothing else |
| `json5edit` | parse with source spans, splice edits | text only |
| `palette` | 256 colours, nearest lookup, scaling | bit depth |
| `field` | RGB canvas, clipping mask, drawing primitives | pixels |
| `shapes` | shape → byte mask | pixels |
| `fills` | mask + fill → colour | pixels |
| `borders` | mask + width → ring, edge lighting | pixels |
| `content` | mask + frame → screen imagery | pixels |
| `effects` | whole-canvas passes | pixels |
| `render` | op list → frames → indices | everything above |
| `server` | HTTP + file persistence | manifests on disk |
| `web/` | editor UI + TS engine | the browser |

No layer knows about a game. There is no PIG, HOG, PCX or "slot" here.

## Why masks everywhere

A shape is rasterised once into a `Uint8Array` mask. Fills, borders and content
all consume that mask through one clipping rule, so:

- there is one definition of "inside the shape",
- a border follows any silhouette without special cases,
- content can be clipped to a polygon but laid out in a rectangle (`clip`).

The alternative — each painter re-implementing coverage — is where the first
version of this code went wrong.

## Effects are ops, not flags

`bevel`, `grain` and friends are entries in the ordered op list. That makes the
order explicit and lets a manifest put a bevel before or after a screen without
new options. It also means the editor can present them as draggable rows.

## Determinism

The RNG is a pure function of `(seed, index)`, with integer arithmetic masked to
32 bits. Nothing depends on time, iteration order of hash maps, or floating-point
environment flags. Two runs, two languages, two platforms: same bytes.

## Where the data comes from

Anything that can write JSON5. A measurement pipeline can export geometry
(colours, rectangles, polygons) and a small overrides file can supply the
semantic bits a measurement cannot know (what a screen shows). The editor and
the examples page are equally valid sources.

