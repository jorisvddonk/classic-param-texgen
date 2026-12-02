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

## Editing

### `POST /api/edit`

```json
{
  "updates": [[["textures","panel","frames"], 6]],
  "inserts": [[["textures","panel","ops"], 2, { "grain": { "amount": 0.01 } }]],
  "deletes": [[["textures","panel","ops"], 0]],
  "moves":   [[["textures","panel","ops"], 0, 2]]
}
```

All keys are optional. The server:

1. splices the edits into the file text with `json5edit` (comments and layout
   survive),
2. parses and validates the result,
3. renders the touched textures (or all, if the edit is not inside `textures`),
4. writes the file only if everything succeeded.

Response: `{ "ok": true, "hash": "…", "text": "…" }`. On error: HTTP 422 with
the validation message, and the file is left alone.

### `POST /api/undo`, `POST /api/redo`

Server-side history (kept alongside the file, cleared when the file changes on
disk). The web editor keeps its own snapshot history and uses
`/api/restore` instead, so these are for scripts and other clients.

### `POST /api/restore`

```json
{ "text": "<entire manifest as text>" }
```

Validates the text, renders it, writes it and returns the usual state. Used by
the editor's undo/redo: the client adopts the snapshot locally first, then
persists with this endpoint.

### `POST /api/reload`

Re-reads the manifest from disk (for editors outside the web UI).

## Static files

`GET /` and the rest of `/` serve `web/dist` when it exists. API routes are
matched first.

