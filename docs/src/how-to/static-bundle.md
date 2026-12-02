# Publish a static bundle

The editor does not need a backend to render. `texgen bundle` writes a folder
that runs from any static host.

<div class="tg-diagram">
<svg viewBox="0 0 780 170" role="img" aria-label="Bundle pipeline">
  <g font-family="monospace" font-size="11" text-anchor="middle">
    <rect x="8" y="48" width="150" height="70" rx="8" fill="#0e1a25" stroke="#2f4a68"/>
    <text x="83" y="74" fill="#d7e6f5">manifest.json5</text>
    <text x="83" y="92" fill="#7f93a8" font-size="9">palette + textures</text>
    <rect x="196" y="48" width="150" height="70" rx="8" fill="#0f1722" stroke="#2f4a68"/>
    <text x="271" y="74" fill="#59d7ff">texgen bundle</text>
    <text x="271" y="92" fill="#7f93a8" font-size="9">web/dist + manifest</text>
    <rect x="384" y="48" width="150" height="70" rx="8" fill="#0f1722" stroke="#3c6a48"/>
    <text x="459" y="74" fill="#8dff9b">dist-web/</text>
    <text x="459" y="92" fill="#7f93a8" font-size="9">index.html · assets</text>
    <rect x="572" y="48" width="190" height="70" rx="8" fill="#0e1a25" stroke="#6a4c2c"/>
    <text x="667" y="74" fill="#ffca7a">any static host</text>
    <text x="667" y="92" fill="#7f93a8" font-size="9">S3 · GitHub Pages · nginx</text>
    <g stroke="#2f4a68" stroke-width="1.5" fill="none">
      <path d="M158 83 H 196"/><path d="M346 83 H 384"/><path d="M534 83 H 572"/>
    </g>
  </g>
</svg>
</div>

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

