.PHONY: all build python web docs serve test clean

WEB_SOURCES := $(shell find web/src -type f) web/index.html web/vite.config.js

all: build

build: python web docs

# Python venv + editable install of `texgen` (and dev extras)
python: .venv/.synced

.venv/.synced: pyproject.toml uv.lock
	uv sync --extra dev
	@touch $@

# Browser editor bundle -> web/dist (served by `texgen serve`)
web: web/dist

web/dist: web/node_modules $(WEB_SOURCES)
	npm --prefix web run build
	@touch $@

web/node_modules: web/package.json web/package-lock.json
	npm --prefix web ci
	@touch $@

docs: web/node_modules
	npm --prefix web run docs:playground
	mdbook build docs

serve: build
	uv run texgen serve manifests/example.json5

test: python
	uv run pytest

clean:
	rm -rf web/dist docs/book
