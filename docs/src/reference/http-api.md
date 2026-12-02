# HTTP API

Started by `texgen serve MANIFEST`. All responses are `no-store` where it
matters; the server is a local development tool, not a public service.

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
  { "name": "panel", "width": 64, "height": 64, "frames": 6, "alpha_index": 255 }
] }
```

### `GET /api/render/{name}/{frame}.png`

A PNG. Transparency is written as alpha 0 for the texture's `alpha_index`.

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

Rendering endpoints read the in-memory manifest; edits go through `/api/edit`.
The browser editor does not use these endpoints for previews — it renders
client-side — but they are useful for scripts and other clients.

## Read-only by design

There are no write endpoints. The editor is stateless: it loads the manifest
text, applies edits in the browser (span-preserving, so comments survive), and
offers the result as a download. This server never writes to the file and
`/api/reload` does not exist.

If a script needs to change a manifest, use the CLI or the span editor directly:

```sh
texgen render manifest.json5 --out out
texgen check manifest.json5
```

## Static files

`GET /` and the rest of `/` serve `web/dist` when it exists. API routes are
matched first.

