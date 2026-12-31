# Install

<div class="tg-terminal">
<div class="tg-term-bar"><i></i><i></i><i></i> install</div>
<pre><span class="p">$</span> uv pip install -e <span class="y">".[server,dev]"</span>
<span class="d">resolved 14 packages · installed classic-param-texgen</span>
<span class="p">$</span> uv run texgen --help
<span class="c">render  check  schema  serve  bundle</span></pre>
</div>

## Python library and CLI

The project is a standard `pyproject.toml` package.

```sh
uv pip install -e ".[server,dev]"     # with uv
# or
python3 -m pip install -e ".[server,dev]"
```

Requirements: Python 3.11+. Optional extras:

| extra | brings |
| --- | --- |
| `server` | FastAPI + Uvicorn for `texgen serve` / the editor |
| `dev` | pytest, FastAPI, Uvicorn, httpx for the test suite |

If you only use the CLI, the base package is enough (numpy, pydantic, json5).

## Node CLI via npm

The same CLI is also published as the npm package `classic-param-texgen`
(Node 18+), bundled with the TypeScript engine, web editor and docs:

```sh
npx classic-param-texgen render manifests/example.json5 --out out --png
npx classic-param-texgen check manifests/example.json5
npx classic-param-texgen schema > schema.json
npx classic-param-texgen serve manifests/example.json5
npx classic-param-texgen bundle manifests/example.json5 --out dist-web
```

`texgen` is installed as an alias for the same binary when the package is
installed globally or as a dependency.

## Browser engine and editor

The editor is a Svelte app in `web/`.

```sh
cd web
npm install
npm run build        # writes web/dist, served by `texgen serve`
```

For UI work use `npm run dev` instead; it proxies `/api` to
`http://127.0.0.1:8765`, so run `texgen serve` in another terminal.

## Validation tools

- Python golden hashes: `uv run tools/render_hashes.py MANIFEST OUT.golden.json`
- TypeScript engine check: `cd web && npm run validate`

## Documentation

These docs are an mdBook.

The galleries and live playgrounds are real engine code, bundled separately:

```sh
cd web
npm run docs:playground   # rebuild docs/src/playground.js
npm run docs:check        # every chapter must have a visual
cd ..
mdbook serve docs         # http://127.0.0.1:3000
mdbook build docs         # writes docs/book
```

`playground.js` imports `web/src/engine`, so previews in the book use the same
renderer as the editor and the CLI. If you change an engine file, rebuild the
docs bundle.

## What you can make

<div class="texgen-gallery" data-gallery="shapes"></div>

Everything you see is live: the browser engine draws these tiles from the same
manifests you will write.

## Check the install

```sh
texgen --version
texgen check manifests/example.json5
```

