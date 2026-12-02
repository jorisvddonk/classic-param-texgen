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

The texture's `name` is its key; you cannot set it inside the object.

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

