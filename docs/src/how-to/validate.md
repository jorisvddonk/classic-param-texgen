# Validate parity

"Pixel perfect" is checked with hashes, not eyeballs. The repository carries a
golden file per manifest: SHA-256 for every frame and every texture.

<div class="tg-diagram">
<svg viewBox="0 0 780 190" role="img" aria-label="Parity is checked with hashes">
  <g font-family="monospace" font-size="11" text-anchor="middle">
    <rect x="10" y="60" width="140" height="64" rx="8" fill="#0e1a25" stroke="#2f4a68"/>
    <text x="80" y="86" fill="#d7e6f5">manifest</text>
    <text x="80" y="103" fill="#7f93a8" font-size="9">+ palette</text>
    <rect x="196" y="14" width="150" height="64" rx="8" fill="#0f1722" stroke="#3c6a48"/>
    <text x="271" y="40" fill="#8dff9b">Python render</text>
    <text x="271" y="57" fill="#7f93a8" font-size="9">reference</text>
    <rect x="196" y="108" width="150" height="64" rx="8" fill="#0f1722" stroke="#2f4a68"/>
    <text x="271" y="134" fill="#59d7ff">TypeScript render</text>
    <text x="271" y="151" fill="#7f93a8" font-size="9">browser + Node</text>
    <rect x="392" y="14" width="130" height="64" rx="8" fill="#0e1a25" stroke="#2f4a68"/>
    <text x="457" y="40" fill="#d7e6f5">SHA-256</text>
    <text x="457" y="57" fill="#7f93a8" font-size="9">per frame</text>
    <rect x="392" y="108" width="130" height="64" rx="8" fill="#0e1a25" stroke="#2f4a68"/>
    <text x="457" y="134" fill="#d7e6f5">SHA-256</text>
    <text x="457" y="151" fill="#7f93a8" font-size="9">per frame</text>
    <circle cx="596" cy="92" r="34" fill="#102018" stroke="#3c6a48"/>
    <text x="596" y="88" fill="#8dff9b" font-size="12">PASS</text>
    <text x="596" y="104" fill="#7f93a8" font-size="9">or FAIL</text>
    <rect x="664" y="60" width="104" height="64" rx="8" fill="#0e1a25" stroke="#6a4c2c"/>
    <text x="716" y="86" fill="#ffca7a">golden</text>
    <text x="716" y="103" fill="#7f93a8" font-size="9">committed</text>
    <g stroke="#2f4a68" stroke-width="1.5" fill="none">
      <path d="M150 78 H 172 V 46 H 196"/><path d="M150 106 H 172 V 140 H 196"/>
      <path d="M346 46 H 392"/><path d="M346 140 H 392"/>
      <path d="M522 46 H 562 V 74"/><path d="M522 140 H 562 V 110"/>
      <path d="M630 92 H 664"/>
    </g>
  </g>
</svg>
</div>

## Run the checks

```sh
# Python reference vs its own golden (also keeps the golden honest)
uv run pytest -q

# TypeScript engine vs the same golden, in Node
cd web && npm run validate
npm run validate:example
npm run validate:shapes    # 20 extended shapes
npm run validate:fills     # 20 extended fills
npm run validate:content   # 40 original content kinds
npm run validate:animations2 # 21 guidance/hazard animations
npm run validate:borders   # 10 border styles
npm run validate:trims     # 10 trim styles
npm run validate:ops       # 10 filter ops
npm run validate:fx        # explosion fireball/ring + spark effects
npm run validate:naturalfills # 10 natural material fills
npm run validate:naturalops   # 8 natural finishing ops
npm run validate:damageops    # shots/scratches/stains/tile
npm run validate:impact       # layered impact wall-damage effect samples
npm run validate:plasmaterms  # plasma sine term/frequency variants
npm run validate:paletteanim  # palette shift + primitive animations
npm run validate:tweens       # generic numeric tween paths
npm run validate:mech         # mech plating, vents, concrete and steel
npm run validate:rock           # rock rock/metal textures on the generated palette
npm run validate:jungle           # legacy metal jungle rock on the generated metal default palette
npm run validate:rockjungle     # ten classic metal rock ideas on the generated metal groupa palette
npm run validate:metalpanels      # ten classic metal bright-panel ideas
npm run validate:metalbulkheads   # ten classic metal tech-bulkhead ideas
npm run validate:metalconcrete   # ten classic metal concrete-slab ideas
npm run validate:planet       # planet worlds: ocean/land/cloud/ice + no-ice/cloud variants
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
(cd web && npm run validate:shapes && npm run validate:fills && npm run validate:content && npm run validate:planet)
(cd web && npm run docs:playground && npm run docs:check)
mdbook build docs
```

`docs:check` enforces that every chapter has a live visual and that every
playground has embedded manifest source.

No retail data, no images in the golden: only the manifest, its palette and
hashes.

