# CLI

```
texgen [--version] <command> …
```

## `render`

```
texgen render MANIFEST [--out DIR] [--png] [--texture NAME]...
```

Renders every texture (or the named ones) and writes:

- `DIR/raw/<name>.<frame>.idx` — palette indices, `width*height` bytes
- `DIR/png/<name>.<frame>.png` — preview, only with `--png`

Defaults: `--out out`.

## `check`

```
texgen check MANIFEST
```

Parses, loads the palette, renders every frame in memory and verifies each
frame's byte count. Prints a one-line summary. Exit code 2 on parse/validation
errors.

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

