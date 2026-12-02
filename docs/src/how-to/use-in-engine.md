# Use the output in an engine

The renderer produces **palette indices**, not RGBA. That is the point: classic
engines store textures this way, and quantising at author time keeps previews
honest.

<div class="tg-diagram">
<svg viewBox="0 0 780 160" role="img" aria-label="Render output packing">
  <g font-family="monospace" font-size="11" text-anchor="middle">
    <rect x="8" y="42" width="150" height="72" rx="8" fill="#0e1a25" stroke="#2f4a68"/>
    <text x="83" y="68" fill="#d7e6f5">texgen render</text>
    <text x="83" y="86" fill="#7f93a8" font-size="9">one texture at a time</text>
    <rect x="196" y="14" width="160" height="56" rx="8" fill="#0f1722" stroke="#3c6a48"/>
    <text x="276" y="38" fill="#8dff9b">raw/&lt;name&gt;.NN.idx</text>
    <text x="276" y="54" fill="#7f93a8" font-size="9">width×height bytes</text>
    <rect x="196" y="86" width="160" height="56" rx="8" fill="#0f1722" stroke="#3c6a48"/>
    <text x="276" y="110" fill="#8dff9b">palette.256</text>
    <text x="276" y="126" fill="#7f93a8" font-size="9">768 bytes</text>
    <rect x="404" y="42" width="160" height="72" rx="8" fill="#0f1722" stroke="#2f4a68"/>
    <text x="484" y="68" fill="#59d7ff">packer</text>
    <text x="484" y="86" fill="#7f93a8" font-size="9">PCX / PIG / HOG / wasm</text>
    <rect x="612" y="42" width="150" height="72" rx="8" fill="#0e1a25" stroke="#6a4c2c"/>
    <text x="687" y="68" fill="#ffca7a">engine asset</text>
    <text x="687" y="86" fill="#7f93a8" font-size="9">no PNG in sight</text>
    <g stroke="#2f4a68" stroke-width="1.5" fill="none">
      <path d="M158 72 H 176 V 42 H 196"/><path d="M158 86 H 176 V 114 H 196"/>
      <path d="M356 72 H 404"/><path d="M564 78 H 612"/>
    </g>
  </g>
</svg>
</div>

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

## The palette you will pack

<div class="texgen-gallery" data-gallery="palette"></div>

Hover a swatch: index and RGB. The `.idx` files reference these positions, so
ship the palette with the same bit depth the manifest declares.

## Palettes

A manifest can point at a palette file or inline 256 colours:

```json5
{ palette: { file: "pal.256", bits: 6 } }
{ palette: { colours: [[0,0,0], /* ... 256 entries ... */], bits: 8 } }
```

Inline palettes are handy in tests; files are what you want in a project.

