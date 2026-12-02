# Install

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

```sh
mdbook serve docs      # http://127.0.0.1:3000
mdbook build docs      # writes docs/book
```

## Check the install

```sh
texgen --version
texgen check manifests/example.json5
```

