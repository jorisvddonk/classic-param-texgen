# TypeScript engine

`web/src/engine/` is the browser renderer. It has no DOM dependencies and runs
in Node as well (that is how validation works).

```ts
import {
  parseManifest, tableFromBytes, renderAll, frameRgba, sha256,
} from "./engine";
```

<div class="tg-diagram">
<svg viewBox="0 0 820 150" role="img" aria-label="TypeScript engine pipeline">
  <g font-family="monospace" font-size="11" text-anchor="middle">
    <rect x="6" y="42" width="120" height="64" rx="8" fill="#0e1a25" stroke="#2f4a68"/>
    <text x="66" y="66" fill="#d7e6f5">JSON5 text</text>
    <text x="66" y="84" fill="#7f93a8" font-size="9">manifest</text>
    <rect x="152" y="42" width="120" height="64" rx="8" fill="#0f1722" stroke="#2f4a68"/>
    <text x="212" y="66" fill="#59d7ff">parseManifest</text>
    <text x="212" y="84" fill="#7f93a8" font-size="9">normalise + palette</text>
    <rect x="298" y="42" width="120" height="64" rx="8" fill="#0f1722" stroke="#2f4a68"/>
    <text x="358" y="66" fill="#59d7ff">renderAll</text>
    <text x="358" y="84" fill="#7f93a8" font-size="9">ops → Field</text>
    <rect x="444" y="42" width="120" height="64" rx="8" fill="#0f1722" stroke="#2f4a68"/>
    <text x="504" y="66" fill="#8dff9b">quantise</text>
    <text x="504" y="84" fill="#7f93a8" font-size="9">nearest index</text>
    <rect x="590" y="20" width="104" height="46" rx="8" fill="#0e1a25" stroke="#6a4c2c"/>
    <text x="642" y="48" fill="#ffca7a">Uint8Array</text>
    <rect x="590" y="82" width="104" height="46" rx="8" fill="#0e1a25" stroke="#6a4c2c"/>
    <text x="642" y="110" fill="#ffca7a">canvas / PNG</text>
    <g stroke="#2f4a68" stroke-width="1.5" fill="none">
      <path d="M126 74 H 152"/><path d="M272 74 H 298"/>
      <path d="M418 74 H 444"/><path d="M564 74 H 578 V 43 H 590"/>
      <path d="M578 74 V 105 H 590"/>
    </g>
  </g>
</svg>
</div>

## Try it

<div class="texgen-playground" data-samples="general" data-texture="lab">
<script type="text/plain" class="texgen-source">
{
  canvas: { width: 64, height: 64 },
  textures: {
    lab: {
      frames: 4,
      ops: [
        { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [8, 10, 14] } } },
        { paint: { shape: { kind: "chamfer", rect: [8, 8, 56, 56], corner: 8 },
                   fill: { kind: "brushed", colour: [50, 80, 110], brushed: 0.08 } } },
      ],
    },
  },
}
</script>
</div>

## Parsing

### `parseManifest(text: string): Manifest`

Parses JSON5 and fills defaults: texture `name`, `frames ≥ 1`, `width`/`height`
from the canvas. Equivalent to `json5edit` + pydantic in Python.

### `normalise(data: any): Manifest`

Applies those defaults to an already-parsed object.

## Palettes

### `tableFromColours(colours: Tri[], bits = 6): ColourTable`

Exactly 256 entries required.

### `tableFromBytes(bytes: Uint8Array, bits = 6): ColourTable`

Reads a `.256` file (768 bytes).

### `ColourTable`

| member | meaning |
| --- | --- |
| `nearest(rgb, exclude = -1)` | palette index for 0..255 RGB, skipping `exclude` |
| `toRgb(index)` | 0..255 RGB for display, scaled by the bit depth |
| `colours`, `bits`, `scale` | raw table data |

## Rendering

### `renderAll(manifest, table): Record<string, Rendered>`

Renders every non-virtual texture. Each `Rendered` has `name`, `width`,
`height`, `alphaIndex` and `frames: Uint8Array[]`. Textures marked
`virtual: true` are skipped as outputs but remain available to `reference` ops.

### `renderTexture(texture, table, manifest): Rendered`

One texture, with `manifest` supplied so `reference` ops and animation resolve.
Useful for previewing a virtual definition on its own or re-rendering one
texture after an edit.

### Shared, local and patched ops

For each frame the renderer picks ops in this order:

1. `frame_ops[frame]` if present (a full local list)
2. `ops` with every entry from `frame_patches[frame]` swapped in at its index
3. `ops`

`paintTrim` measures 4-neighbour distance bands from the shape mask, matching
the Python `trims.paint` byte for byte (both are covered by the golden
validation).

### `frameRgba(rendered, table, frame): Uint8ClampedArray`

RGBA pixels ready for `ImageData`; pixels equal to `alphaIndex` get alpha 0.

### `sha256(bytes): Promise<string>`

Hex digest using `crypto.subtle`. Used by the verify tab.

## Helpers

### `seedOf(text): number`

CRC-32 over latin-1 bytes, matching `zlib.crc32`. Use it only if you implement
another content kind and need identical seeds.

### `pyRound(value): number`

Python's round-half-to-even. The Python renderer rounds with it; JS
`Math.round` does not.

## Parity contract

The engine must produce the same bytes as the Python renderer for the same
manifest and palette. Do not "clean up" the arithmetic: the odd bits
(banker's rounding, 32-bit `rnd`, canvas-height profiles) are what keep the
hashes equal.

