# TypeScript engine

`web/src/engine/` is the browser renderer. It has no DOM dependencies and runs
in Node as well (that is how validation works).

```ts
import {
  parseManifest, tableFromBytes, renderAll, frameRgba, sha256,
} from "./engine";
```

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

Renders every texture. Each `Rendered` has `name`, `width`, `height`,
`alphaIndex` and `frames: Uint8Array[]`.

### `renderTexture(texture, table, manifest): Rendered`

One texture; needed when a texture's ops change but the rest of the manifest
does not.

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

