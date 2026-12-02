# Edit in the browser

The editor renders with the TypeScript engine: previews are computed in your
browser, not fetched as images. This tutorial walks through the main loop:
look, change, see, verify.

## 1. Start the server

```sh
uv run texgen serve manifests/example.json5
```

Open <http://127.0.0.1:8765>. You should see three panes:

- **left** — the gallery, one live thumbnail per texture
- **middle** — the selected texture at 1×–12× on a checkerboard, with a frame
  strip and playback
- **right** — the inspector

The header shows the manifest hash and how long the initial render took.

## 2. Pick a texture and a frame

Click `panel` in the gallery, then press **play**. The frame strip under the
canvas steps through every frame; the plate does not move, the readout does.

The badge **client-rendered** means the pixels came from the browser engine.
Nothing about the preview requires the server.

## 3. Move a shape by hand

In the op list, select `paint · chamfer · chart`. A blue rectangle appears on
the canvas with eight handles.

- drag inside the rectangle to move it
- drag a handle to resize it
- the HUD under the canvas shows `x0,y0 → x1,y1 (w×h)`

Coordinates snap to texture pixels and clamp to the canvas. When you release,
the edit is sent to the server, the file is rewritten, and the preview
re-renders — instantly, because the engine is local.

## 4. Change a number or a colour

Expand `fill` in the inspector and open the colour picker. Alongside the swatch
you will see the **nearest palette entry** and how far the chosen colour is from
it. The renderer can only output palette entries, so a colour that is "22 off"
will snap when it is quantised; the hint tells you before you wonder why the
result looks different.

Change `content.speed` to `2` and play again: the readout moves twice as fast.

## 5. Reorder ops

Drag an op by its row in the op list and drop it elsewhere. Order matters:
a `bevel` before a `paint` will be covered by it; after, it shades it.

## 6. Verify every frame

Open the **verify** tab and press **verify all**. The browser renders every
texture and compares a SHA-256 hash per frame with the golden file committed
next to the manifest. A pass looks like:

```
PASS — 228 frames, 64 textures, 155 ms
```

If a frame differs, the panel lists `<texture>.<frame>` so you can find it.

## 7. Where your edits went

The server rewrites the manifest with a span-preserving editor: comments,
ordering and formatting survive. Check with:

```sh
git diff manifests/example.json5
```

## What you learned

- The editor previews come from the same engine as the CLI's bytes.
- Direct manipulation and the inspector both go through `/api/edit`.
- The verify tab is the quickest way to prove a change is still pixel-exact.

Next: [add screen content](../how-to/screen-content.md) or read the
[HTTP API reference](../reference/http-api.md).
