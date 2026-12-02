# Use the output in an engine

The renderer produces **palette indices**, not RGBA. That is the point: classic
engines store textures this way, and quantising at author time keeps previews
honest.

## What you get

```
out/raw/<name>.<frame>.idx      width*height bytes, one index per pixel
<manifest palette>              .256, 768 bytes: 256 × RGB at the palette's bit depth
```

Dimensions come from the manifest (`texture.width/height`). `alpha_index` (if
set) names the index that means transparent; those pixels are still present in
the buffer.

## Packing into a container

Every engine's container differs, but the shape is always the same:

1. write the directory entry: name, width, height, flags, offset
2. write the palette as 768 bytes
3. append each frame's indices

Two rules that bite:

- **The palette's bit depth matters.** A `bits: 6` palette stores 0..63 per
  channel. If your engine expects 8-bit values, scale by 255/63 when loading.
- **Transparency is an index, not alpha.** Set your container's "transparent"
  flag and point it at the same index as `alpha_index`. Do not drop the byte.

## Example: a minimal packing script

```python
from pathlib import Path
import json5

manifest = json5.loads(Path("manifests/example.json5").read_text())
palette = Path("manifests/example-palette.256").read_bytes()
for name, texture in manifest["textures"].items():
    frames = [Path(f"out/raw/{name}.{f:02d}.idx").read_bytes()
              for f in range(texture.get("frames", 1))]
    blob = palette + b"".join(frames)
    Path(f"out/{name}.bin").write_bytes(blob)
```

Real containers add offsets and flags; the payload above is the part this
project owns.

## Previewing without an engine

`--png` writes one PNG per frame, with the transparent index rendered as actual
transparency. If a preview looks different from the engine, compare indices:
the PNG path and the `.idx` path come from the same frame buffer.

## Palettes

A manifest can point at a palette file or inline 256 colours:

```json5
{ palette: { file: "pal.256", bits: 6 } }
{ palette: { colours: [[0,0,0], /* ... 256 entries ... */], bits: 8 } }
```

Inline palettes are handy in tests; files are what you want in a project.

