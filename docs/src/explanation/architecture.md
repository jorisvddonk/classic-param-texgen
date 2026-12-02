# Architecture

The project is a pipeline with one input and one output:

```
manifest (JSON5) ──▶ palette ──▶ ops ──▶ RGB field ──▶ quantise ──▶ indices
                                    │
                                    └─ effects: bevel, lines, grain, alpha
```

Two implementations of that pipeline exist: Python (reference) and TypeScript
(browser). They are kept byte-identical by golden hashes, not by sharing code.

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

Anything that can write JSON5. In practice a measurement pipeline exports
geometry (colours, rectangles, polygons) and a small overrides file supplies the
semantic bits a measurement cannot know (what a screen shows). See
[upstream project](material-offender.md).

