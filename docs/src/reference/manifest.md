# Manifest

A manifest is one JSON5 file. Comments, trailing commas and unquoted keys are
allowed. The pydantic models in `src/texgen/model.py` are authoritative, and
`texgen schema` prints the JSON Schema generated from them.

## Top level

```json5
{
  version: 1,
  name: "demo",
  canvas: { width: 64, height: 64 },
  palette: { file: "pal.256", bits: 6 },
  textures: { /* name -> Texture */ },
}
```

| field | type | default | notes |
| --- | --- | --- | --- |
| `version` | int | `1` | format version |
| `name` | string | `"untitled"` | shown in the editor |
| `canvas` | object | `64×64` | default texture size |
| `palette` | object | required | see [Palette](palette.md) |
| `textures` | object | `{}` | key is the texture name |

## Texture

```json5
{ textures: { panel: {
    frames: 6,
    seed: "panel",
    width: 64,
    height: 64,
    alpha_index: 255,
    guides: [[3, 56, 61, 56]],
    ops: [ /* Op[] */ ],
    frame_ops: { 2: [ /* Op[] for frame 2 only */ ] },
    frame_patches: { 3: { 2: { /* replacement Op for op 2 */ } } },
} } }
```

| field | type | default | notes |
| --- | --- | --- | --- |
| `frames` | int ≥ 1 | `1` | number of frames to render |
| `seed` | string | texture name | feeds the deterministic RNG |
| `width`, `height` | int | canvas size | per-texture override |
| `alpha_index` | int | none | index treated as transparent; excluded from quantisation |
| `guides` | `[x0,y0,x1,y1][]` | `[]` | segments for the `lines` op |
| `ops` | Op[] | `[]` | applied top to bottom |
| `frame_ops` | `{ frame: Op[] }` | `{}` | full per-frame override lists |
| `frame_patches` | `{ frame: { op: Op } }` | `{}` | per-frame single-op overrides |

The texture's `name` is its key; you cannot set it inside the object.

### Shared ops vs frame-local ops

By default every frame renders the same `ops` list and animation comes from the
frame number (content, plasma, waves, …). A frame can instead own a full copy
of the list under `frame_ops`: frames absent from the object keep using `ops`,
while the listed frame renders only its own list.

```json5
{ textures: { panel: {
    frames: 6,
    ops: [ /* shared by frames 0,1,3,4,5 */ ],
    frame_ops: {
      2: [ /* frame 2 only */ ],
    },
} } }
```

Keys are frame numbers written as strings, values are ordinary op lists. The
editor calls this **make frame local** (and **revert to shared** to delete the
copy), because painting a mask on a shared op list would otherwise change every
frame at once.

For a single op, `frame_patches` is the lighter form:

```json5
{ textures: { panel: {
    frames: 6,
    ops: [ /* shared */ ],
    frame_patches: {
      3: { 2: { paint: { /* this frame's version of op 2 */ } } },
    },
} } }
```

A frame with a `frame_ops` entry ignores `frame_patches`; otherwise the patches
replace the matching indices of `ops` for that frame. The index is the position
in the shared `ops` list, so structural edits to that list can shift it. The editor creates these
automatically when you edit one op on a shared frame, and **revert op** removes
the patch.

## Minimal valid manifest

```json5
{
  version: 1,
  palette: { colours: [ /* exactly 256 [r,g,b] */ ], bits: 8 },
  textures: { blank: { ops: [] } },
}
```

This renders a 64×64 black frame at index 0.

## Validation rules

- `palette` must resolve to exactly 256 colours.
- shapes of kind `polygon` need at least 3 points; `mask` needs rects;
  `rect`/`chamfer`/`round` need a `rect`.
- `frames` is clamped to at least 1.
- Unknown keys are rejected by pydantic (helps catch typos).

