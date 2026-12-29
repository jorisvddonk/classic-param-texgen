# Manifest

A manifest is one JSON5 file. Comments, trailing commas and unquoted keys are
allowed. The pydantic models in `src/texgen/model.py` are authoritative, and
`texgen schema` prints the JSON Schema generated from them.

## Shape of the document

<div class="tg-diagram">
<svg viewBox="0 0 780 190" role="img" aria-label="Manifest hierarchy">
  <rect x="8" y="60" width="130" height="64" rx="8" fill="#0e1a25" stroke="#2f4a68"/>
  <text x="73" y="86" fill="#d7e6f5" font-family="monospace" font-size="13" text-anchor="middle">Manifest</text>
  <text x="73" y="104" fill="#7f93a8" font-family="monospace" font-size="10" text-anchor="middle">version · name</text>
  <rect x="188" y="8" width="130" height="52" rx="7" fill="#0f1722" stroke="#2f4a68"/>
  <text x="253" y="30" fill="#59d7ff" font-family="monospace" font-size="12" text-anchor="middle">canvas</text>
  <text x="253" y="47" fill="#7f93a8" font-family="monospace" font-size="10" text-anchor="middle">width · height</text>
  <rect x="188" y="70" width="130" height="52" rx="7" fill="#0f1722" stroke="#2f4a68"/>
  <text x="253" y="92" fill="#59d7ff" font-family="monospace" font-size="12" text-anchor="middle">palette</text>
  <text x="253" y="109" fill="#7f93a8" font-family="monospace" font-size="10" text-anchor="middle">256 colours · bits</text>
  <rect x="188" y="132" width="130" height="52" rx="7" fill="#0f1722" stroke="#2f4a68"/>
  <text x="253" y="154" fill="#59d7ff" font-family="monospace" font-size="12" text-anchor="middle">textures</text>
  <text x="253" y="171" fill="#7f93a8" font-family="monospace" font-size="10" text-anchor="middle">name → Texture</text>
  <rect x="368" y="40" width="160" height="112" rx="8" fill="#0d1822" stroke="#3c6a48"/>
  <text x="448" y="64" fill="#8dff9b" font-family="monospace" font-size="12" text-anchor="middle">Texture</text>
  <text x="448" y="82" fill="#7f93a8" font-family="monospace" font-size="10" text-anchor="middle">frames · seed</text>
  <text x="448" y="98" fill="#7f93a8" font-family="monospace" font-size="10" text-anchor="middle">ops · guides</text>
  <text x="448" y="114" fill="#7f93a8" font-family="monospace" font-size="10" text-anchor="middle">frame_ops</text>
  <text x="448" y="130" fill="#7f93a8" font-family="monospace" font-size="10" text-anchor="middle">frame_patches</text>
  <rect x="578" y="18" width="190" height="66" rx="8" fill="#0e1a25" stroke="#6a4c2c"/>
  <text x="673" y="42" fill="#ffca7a" font-family="monospace" font-size="12" text-anchor="middle">Op[]</text>
  <text x="673" y="60" fill="#7f93a8" font-family="monospace" font-size="10" text-anchor="middle">paint · bevel · lines</text>
  <text x="673" y="74" fill="#7f93a8" font-family="monospace" font-size="10" text-anchor="middle">grain · alpha</text>
  <rect x="578" y="106" width="190" height="66" rx="8" fill="#0e1a25" stroke="#6a4c2c"/>
  <text x="673" y="130" fill="#ffca7a" font-family="monospace" font-size="12" text-anchor="middle">Paint</text>
  <text x="673" y="148" fill="#7f93a8" font-family="monospace" font-size="10" text-anchor="middle">shape · fill · border</text>
  <text x="673" y="162" fill="#7f93a8" font-family="monospace" font-size="10" text-anchor="middle">trim · content · clip</text>
  <g stroke="#2f4a68" stroke-width="1.5" fill="none">
    <path d="M138 92 H 176 V 34 H 188"/>
    <path d="M176 92 H 188"/>
    <path d="M176 92 V 158 H 188"/>
    <path d="M318 92 H 356 V 96 H 368"/>
    <path d="M528 96 H 566 V 51 H 578"/>
    <path d="M528 96 H 566 V 139 H 578"/>
  </g>
</svg>
</div>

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
| `masks` | object | `{}` | reusable named ("virtual") masks, see below |
| `fonts` | object | `{}` | reusable bitmap fonts for custom `content.text`, see [Content](content.md) |
| `textures` | object | `{}` | key is the texture name |

## Reusable masks

`masks` defines masks once and shares them across textures. Each entry uses
the same geometry as a `mask` shape: `rects`, `ellipses` (bounding rects),
`circles` (`[cx, cy, radius]`), `bits` (base64 bit-packed pixels), optional
`width`/`height` (default canvas size), optional `ref` to compose another named
mask, and `inset`.

```json5
{ masks: {
    dot: { ellipses: [[4, 4, 28, 28]] },
    badge: { ref: "dot", circles: [[26, 6, 5]], inset: 1 },
  },
  textures: {
    panel: { ops: [
      // as the paint shape
      { paint: { shape: { kind: "mask", ref: "badge" },
                 fill: { kind: "flat", colour: [180, 60, 60] } } },
      // or as a named mask for clip/glow consumers
      { paint: { shape: { kind: "whole" }, mask: "badge",
                 fill: { kind: "flat", colour: [20, 40, 60] } } },
    ] },
  } }
```

A mask shape may combine primitives (union) or reference a named mask with
`ref`; any local geometry is unioned on top. `bits` stores one pixel per bit,
row-major, least-significant bit first within each byte, standard base64;
trailing zero bytes may be omitted. Inline `bits` use the target texture size
unless `width`/`height` are set. Old `rects`-only masks remain fully supported.

Named masks can also be used directly by `paint.mask` and `glow.mask`; a
mask produced by a `transparent` key with the same name in the same texture
takes precedence.

## Texture

```json5
{ textures: { panel: {
    virtual: false,
    frames: 6,
    seed: "panel",
    width: 64,
    height: 64,
    alpha_index: 255,
    guides: [[3, 56, 61, 56]],
    ops: [ /* Op[]; each may have name: "hatch" */ ],
    frame_ops: { 2: [ /* Op[] for frame 2 only */ ] },
    frame_patches: { 3: { 2: { /* replacement Op for op 2 */ } } },
} } }
```

| field | type | default | notes |
| --- | --- | --- | --- |
| `virtual` | bool | `false` | definition-only: not rendered, but usable by `reference` ops |
| `frames` | int ≥ 1 | `1` | number of frames to render |
| `seed` | string | texture name | feeds the deterministic RNG |
| `width`, `height` | int | canvas size | per-texture override |
| `alpha_index` | int | none | index treated as transparent; excluded from quantisation |
| `guides` | `[x0,y0,x1,y1][]` | `[]` | segments for the `lines` op |
| `ops` | Op[] | `[]` | applied top to bottom |
| `frame_ops` | `{ frame: Op[] }` | `{}` | full per-frame override lists |
| `frame_patches` | `{ frame: { op: Op } }` | `{}` | per-frame single-op overrides |
| `animate` | `Tween[]` | `[]` | animate any numeric path, see [Tweens](tweens.md) |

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

## Live manifest

Three frames from one texture: frame 0 uses `ops`, frame 1 patches op 1 through
`frame_patches`, frame 2 replaces the whole list with `frame_ops`. Scrub the
frame slider.

<div class="texgen-playground" data-samples="frames" data-texture="local">
<script type="text/plain" class="texgen-source">
{
  canvas: { width: 64, height: 64 },
  textures: {
    local: {
      frames: 3,
      seed: "local",
      ops: [
        { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [8, 10, 14] } } },
        { paint: { shape: { kind: "chamfer", rect: [8, 8, 56, 56], corner: 10 },
                   fill: { kind: "flat", colour: [40, 80, 120] } } },
      ],
      frame_patches: {
        "1": {
          "1": { paint: { shape: { kind: "chamfer", rect: [8, 8, 56, 56], corner: 10 },
                          fill: { kind: "flat", colour: [130, 36, 36] } } },
        },
      },
      frame_ops: {
        "2": [
          { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [8, 10, 14] } } },
          { paint: { shape: { kind: "chamfer", rect: [8, 8, 56, 56], corner: 10 },
                     fill: { kind: "flat", colour: [36, 130, 60] } } },
        ],
      },
    },
  },
}
</script>
</div>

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

