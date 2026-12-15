# CLI

```
texgen [--version] <command> …
```

<div class="tg-terminal">
<div class="tg-term-bar"><i></i><i></i><i></i> texgen</div>
<pre><span class="p">$</span> texgen --version
classic-param-texgen 0.1.0
<span class="p">$</span> texgen render manifests/example.json5 --out out --png
<span class="c">panel</span>     6 frames
<span class="c">lamp</span>      2 frames
<span class="c">plasma</span>    6 frames
<span class="c">polytrim</span>  1 frame
<span class="d">wrote 15 frames to out/raw and out/png</span></pre>
</div>

<div class="tg-diagram">
<svg viewBox="0 0 760 130" role="img" aria-label="CLI command pipeline">
  <g font-family="monospace" font-size="11" text-anchor="middle">
    <rect x="8" y="32" width="130" height="64" rx="8" fill="#0e1a25" stroke="#2f4a68"/>
    <text x="73" y="58" fill="#d7e6f5">manifest</text>
    <text x="73" y="75" fill="#7f93a8" font-size="9">+ palette</text>
    <rect x="176" y="32" width="150" height="64" rx="8" fill="#0f1722" stroke="#3c6a48"/>
    <text x="251" y="58" fill="#8dff9b">texgen render</text>
    <text x="251" y="75" fill="#7f93a8" font-size="9">--texture · --out · --png</text>
    <rect x="364" y="10" width="160" height="48" rx="8" fill="#0e1a25" stroke="#6a4c2c"/>
    <text x="444" y="32" fill="#ffca7a">raw/&lt;name&gt;.NN.idx</text>
    <text x="444" y="48" fill="#7f93a8" font-size="9">palette indices</text>
    <rect x="364" y="70" width="160" height="48" rx="8" fill="#0e1a25" stroke="#6a4c2c"/>
    <text x="444" y="92" fill="#ffca7a">png/&lt;name&gt;.NN.png</text>
    <text x="444" y="108" fill="#7f93a8" font-size="9">preview only</text>
    <rect x="562" y="32" width="190" height="64" rx="8" fill="#0f1722" stroke="#2f4a68"/>
    <text x="657" y="58" fill="#59d7ff">texgen check</text>
    <text x="657" y="75" fill="#7f93a8" font-size="9">renders in memory, no writes</text>
    <g stroke="#2f4a68" stroke-width="1.5" fill="none">
      <path d="M138 64 H 176"/><path d="M326 64 H 344 V 34 H 364"/>
      <path d="M326 64 H 344 V 94 H 364"/><path d="M524 64 H 562"/>
    </g>
  </g>
</svg>
</div>

## `render`

```
texgen render MANIFEST [--out DIR] [--png] [--no-metadata] [--texture NAME]...
```

Renders every non-virtual texture (or the named ones) and writes:

- `DIR/raw/<name>.<frame>.idx` — palette indices, `width*height` bytes
- `DIR/png/<name>.<frame>.png` — preview, only with `--png`; by default the PNG
  carries `tEXt` metadata: `Generator`, `GeneratorVersion`, `Software`,
  `Texture`, `Manifest`, `Palette` and `TextureSource` (the texture's source as
  JSON). `--no-metadata` omits it.

Defaults: `--out out`.

## `check`

```
texgen check MANIFEST
```

Parses, loads the palette, renders every non-virtual texture/frame in memory
and verifies each frame's byte count. Prints a one-line summary, including how
many `virtual` definition-only textures were skipped. Exit code 2 on
parse/validation errors.

## `schema`

```
texgen schema
```

Prints the manifest JSON Schema (generated from the pydantic models) to stdout.
Use it for editor tooling or validation in another language.

## `serve`

```
texgen serve MANIFEST [--host 127.0.0.1] [--port 8765]
```

Runs the editor API and serves `web/dist`. The project root is inferred from the
package location, so it works from any directory. See
[HTTP API](http-api.md).

## `bundle`

```
texgen bundle MANIFEST [--out dist-web] [--golden PATH]
```

Writes a static folder: the built editor plus `data/manifest.json5`,
`data/palette.256` and `data/golden.json`. The manifest's palette path is
rewritten in place, comments preserved.

## Scripts in the repository

```sh
uv run tools/render_hashes.py MANIFEST OUT.golden.json   # golden hashes
cd web && npm run validate                               # TS vs golden
cd web && npm run validate:example
cd web && npm run build                                  # editor bundle
```

## Errors

Both `ManifestError` (parse/validation) and `PaletteError` print to stderr and
exit 2. Render errors include the texture name and frame.

