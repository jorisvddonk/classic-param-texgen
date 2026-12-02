# Validate parity

"Pixel perfect" is checked with hashes, not eyeballs. The repository carries a
golden file per manifest: SHA-256 for every frame and every texture.

## Run the checks

```sh
# Python reference vs its own golden (also keeps the golden honest)
uv run pytest -q

# TypeScript engine vs the same golden, in Node
cd web && npm run validate
npm run validate:example
```

A pass prints:

```
PASS 64 textures, 228 frames in 314 ms (1.38 ms/frame)
```

## What the golden contains

```json
{
  "format": "texgen-golden",
  "version": 1,
  "counts": { "textures": 64, "frames": 228 },
  "textures": {
    "slot_60": {
      "frames": ["<sha256>", "..."],
      "sha256": "<sha256 of all frames concatenated>"
    }
  }
}
```

Per-frame hashes let a failure name the exact `texture.frame`. The texture hash
catches reordering or a changed frame count.

## Regenerate after an intentional change

```sh
uv run tools/render_hashes.py manifests/misc-slots.json5 manifests/misc-slots.golden.json
```

Then re-run both checks. If the TypeScript engine is behind, it will fail with
the frames that differ; port the change before committing the golden.

## Verify in the browser

The editor's **verify** tab renders the manifest with the TypeScript engine and
compares `crypto.subtle` digests against `/api/golden`. It is the same check as
`npm run validate`, run where the user actually is.

```
PASS — 228 frames, 64 textures, 155 ms
```

## In CI

```sh
uv run pytest -q
(cd web && npm ci && node tools/validate.mjs)
```

No retail data, no images in the golden: only the manifest, its palette and
hashes.

