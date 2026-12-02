# Publish a static bundle

The editor does not need a backend to render. `texgen bundle` writes a folder
that runs from any static host.

## Build it

```sh
cd web && npm run build && cd ..
uv run texgen bundle manifests/misc-slots.json5 --out dist-web
```

The output contains:

```
dist-web/index.html, assets/       the editor
dist-web/data/manifest.json5       your manifest, palette path rewritten
dist-web/data/palette.256          the palette it references
dist-web/data/golden.json          hashes, if a golden exists next to the manifest
```

## Serve it

```sh
python3 -m http.server 8011 -d dist-web
# or: npx serve dist-web, caddy, GitHub Pages, S3 …
```

Open <http://127.0.0.1:8011>. The app probes `/api`; when there is no API it
loads `data/` and shows a **static** badge. Gallery, preview, playback and the
verify tab all work; editing is disabled because there is nothing to save to
(the status line says so when you try).

## Why this works

Rendering is the TypeScript engine in the browser. The server exists for two
things only: serving the manifest text/palette, and persisting edits with
comment preservation. Remove it and you lose editing, not generation.

## Refreshing a bundle

Re-run `texgen bundle` after changing the manifest or palette, and rebuild the
web app after changing the engine:

```sh
(cd web && npm run build) && uv run texgen bundle manifests/misc-slots.json5 --out dist-web
```

## Notes

- The bundle contains no retail data; it is manifest + palette + hashes.
- `data/manifest.json5` is a copy, with `palette.file` rewritten to
  `palette.256`. Comments are preserved by the span editor.
- Old bundles do not auto-update: ship a new folder.

