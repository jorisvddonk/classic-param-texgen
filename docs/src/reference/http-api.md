# HTTP API

Started by `texgen serve MANIFEST`. All responses are `no-store` where it
matters; the server is a local development tool, not a public service.

<div class="tg-diagram">
<svg viewBox="0 0 780 230" role="img" aria-label="Read-only HTTP API sequence">
  <g font-family="monospace" font-size="11" text-anchor="middle">
    <rect x="20" y="12" width="170" height="44" rx="7" fill="#0e1a25" stroke="#2f4a68"/>
    <text x="105" y="39" fill="#d7e6f5">browser / script</text>
    <rect x="590" y="12" width="170" height="44" rx="7" fill="#0f1722" stroke="#3c6a48"/>
    <text x="675" y="39" fill="#8dff9b">texgen serve</text>
    <g stroke="#2f4a68" stroke-width="1.4" fill="none">
      <path d="M40 74 H 740"/><path d="M40 122 H 740"/><path d="M40 170 H 740"/>
    </g>
    <g font-size="10">
      <text x="105" y="68" fill="#59d7ff">GET /api/manifest</text>
      <text x="675" y="68" fill="#7f93a8">JSON5 text + hash + parsed value</text>
      <text x="105" y="116" fill="#59d7ff">GET /api/render/panel/0.png</text>
      <text x="675" y="116" fill="#7f93a8">PNG, alpha index honoured</text>
      <text x="105" y="164" fill="#59d7ff">GET /api/render/panel/0.idx</text>
      <text x="675" y="164" fill="#7f93a8">raw bytes + X-* headers</text>
      <text x="105" y="210" fill="#8dff9b">POST /api/save</text>
      <text x="675" y="210" fill="#8dff9b">validate + atomic write to disk</text>
    </g>
    <g stroke="#2f4a68" stroke-width="1.2" fill="none">
      <path d="M260 80 H 520"/><path d="M260 128 H 520"/><path d="M260 176 H 520"/>
    </g>
    <g stroke="#5b2630" stroke-width="1.2" fill="none">
      <path d="M260 216 H 520" stroke-dasharray="4 3"/>
    </g>
  </g>
</svg>
</div>

## Manifest

### `GET /api/manifest`

```json
{
  "path": "/abs/path/manifest.json5",
  "text": "…the file as written…",
  "hash": "85d887212d7acfe0",
  "value": { /* parsed manifest */ }
}
```

`hash` is the first 16 hex characters of the SHA-256 of `text`, so clients can
tell when their copy is stale.

### `POST /api/save`

Body: `{ "text": "<full manifest text>", "texture": "<optional name>", "base_hash": "<optional hash>" }`.
Without `texture` the whole text is validated and written. With `texture`, only
that texture's raw span from `text` is spliced into the file on disk, so other
local edits in the browser do not touch the file. The server validates the
result (JSON5 + pydantic + palette), writes it atomically, and returns
`{ ok, path, hash, text, texture? }`.
If `base_hash` is provided and does not match the current file hash, the
request is rejected with `409` so stale edits cannot overwrite external
changes; invalid manifests return `422`. Comments and layout in `text` are
preserved verbatim.

### `GET /api/schema`

The manifest JSON Schema (same as `texgen schema`).

### `GET /api/palette`

```json
{ "bits": 6, "colours": [[r,g,b], /* 256 */] }
```

Colours are scaled to 0..255 for display.

### `GET /api/palette.bin`

The raw `.256` file (768 bytes). This is what the browser engine loads.

### `GET /api/golden`

The golden hash file sitting next to the manifest
(`<manifest>.golden.json`), or 404.

## Textures and rendering

### `GET /api/textures`

```json
{ "hash": "…", "textures": [
  { "name": "panel", "width": 64, "height": 64, "frames": 6,
    "alpha_index": 255, "virtual": false }
] }
```

The list includes every manifest texture, including `virtual: true`
definition-only textures. Virtual textures are omitted from rendered output and
goldens, but the render endpoints below still produce previews for them.

### `GET /api/render/{name}/{frame}.png`

A PNG. Transparency is written as alpha 0 for the texture's `alpha_index`.
The PNG carries `tEXt` metadata describing its generator and source
(`Generator`, `GeneratorVersion`, `Software`, `Texture`, `Manifest`,
`Palette`, `TextureSource`); pass `?metadata=false` to omit it.

### `GET /api/render/{name}/{frame}.idx`

Raw palette indices (`application/octet-stream`) with headers:

```
X-Manifest-Hash, X-Width, X-Height, X-Frames, X-Alpha-Index (-1 for none)
```

### `GET /api/render/{name}/{frame}.json`

Both forms at once:

```json
{ "name": "panel", "frame": 0, "frames": 6,
  "width": 64, "height": 64, "alpha_index": 255,
  "png": "<base64>", "indices": "<base64>", "manifest_hash": "…" }
```

Rendering endpoints read the in-memory manifest (re-rendered lazily after a
save). The browser editor does not use these endpoints for previews — it
renders client-side — but they are useful for scripts and other clients.

## Saving

`POST /api/save` is the only write endpoint. The editor applies span-preserving
edits in the browser and sends the resulting manifest text to it; `/api/reload`
and older live-edit endpoints do not exist.

If a script needs to change a manifest, use the CLI or the span editor directly:

```sh
texgen render manifest.json5 --out out
texgen check manifest.json5
```

## Static files

`GET /` and the rest of `/` serve `web/dist` when it exists. API routes are
matched first.

