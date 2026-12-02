# Render from the command line

## Render every texture

```sh
texgen render manifests/example.json5 --out out --png
```

Outputs, per texture and frame:

```
out/raw/<name>.<frame>.idx     palette indices, width*height bytes, no header
out/png/<name>.<frame>.png     preview (only with --png)
```

`--out` defaults to `out`. The raw indices are what a game engine consumes; the
PNG is for reviewing.

## Render one texture

```sh
texgen render manifests/misc-slots.json5 --out out --texture slot_60
```

`--texture` may be repeated.

## Validate without writing

```sh
texgen check manifests/example.json5
```

Parses the manifest, loads the palette, renders every frame in memory and
checks the byte count of each. Use it in pre-commit hooks; it is fast because
nothing is written.

## Dump the JSON Schema

```sh
texgen schema > schema.json
```

The schema comes from the pydantic models, so it is always current. Editors and
the browser UI use it to build forms.

## Frames and sizes

A texture's frame count and size are plain fields:

```json5
{ textures: { panel: { frames: 6, width: 64, height: 64, ops: [ /* ... */ ] } } }
```

`width`/`height` default to the manifest's `canvas`. Every frame is generated
from the same ops with a normalised time value — see
[Animate a texture](animate.md).

## Exit codes

| code | meaning |
| --- | --- |
| 0 | success |
| 2 | manifest or palette could not be parsed |

Errors include the offending path, e.g. `manifests/x.json5: 3 validation
errors for Manifest`.

