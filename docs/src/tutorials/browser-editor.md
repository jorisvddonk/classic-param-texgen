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

## 5. Hide an op to see what it does

Every op row has a **●/○** toggle on its left. Clicking it hides that op from
the preview without touching the file — a view-only filter, like layer
visibility. Toggle it back to restore. With an op row selected, press **H**.

This is the fastest way to answer "what is this bevel doing?" or "which layer
draws that panel?".

## 6. Nothing needs typing

Numbers are **drag-scrubbable** and have sliders:

- drag a field's label left/right to change it (shift = fine, alt = coarse)
- the slider covers the useful range for that field
- rectangles (`rect`, `clip`) show four scrubbable numbers, and on the canvas
  the shape itself can be dragged and resized

Colours open a picker; palette distance is shown next to it.

## 7. Edit screen text directly

Select an op whose row says `· text`. The `content` block is shown first and
expanded, with one input per line:

- type in a line; the preview settles after a short pause
- **Enter** adds a line, **×** removes one
- ink colours are colour pickers with the nearest palette entry shown

No JSON, no escaping.

## 8. Find things

- the box above the gallery filters textures by name
- op rows carry a colour chip and the content kind, so `paint · polygon · text`
  is distinguishable from eight `paint · mask` rows
- selecting an op outlines its shape on the canvas (dashed when the shape is
  not a rectangle), and the HUD names its box
- rectangles drag and resize by their handles; polygons and masks drag by
  their dashed outline (the geometry is translated, not resampled)
- field labels are human ("transparent index", "screen colour"), with the raw
  manifest key in the tooltip

## 9. Undo everything, save nothing

The editor is **stateless**. Every edit happens in the browser; nothing is
written to disk. The toolbar shows **unsaved changes** as soon as the manifest
text differs from what was loaded.

- **↶ / ↷** or ⌘Z / ⇧⌘Z undo and redo in memory
- **save…** downloads the edited `manifest.json5` (comments and formatting
  intact) — that is how you keep work
- **revert** discards everything and returns to the loaded text
- closing or reloading with unsaved changes triggers the browser's unload
  prompt; if you confirm, the page reloads from the original file

The browser controls the wording of that prompt ("Changes you made may not be
saved") — pages cannot customise it — but the behaviour is what you expect:
reload means the old file.

## 10. Paint a mask

Masks are not numbers any more. Select a texture and press **+ mask**: the
**MASK TOOLS** panel appears in the inspector (and the same controls in the
toolbar): paint/stop, erase, clear, brush size. `B` toggles painting.

- drag on the canvas to paint; the brush size is a slider, **erase** removes,
  **clear** empties the layer
- the painted pixels are decomposed into the rectangle runs the manifest
  format uses, so a mask stays a normal `shape: {kind: "mask"}` value
- each stroke is one undoable edit; **+ new** in the gallery header creates a
  texture from a parameterised template (plate, chamfer, bevel) with no typing

## 11. Work with several ops at once

- **⌘/Ctrl-click** op rows to select several (they get an amber edge)
- **copy** / **paste** moves ops within a texture *or between textures*
- **hide** hides the selection from the preview; **remove** deletes it (undo
  covers it)
- **duplicate** in the texture header copies the whole texture under a new name
- the texture name in the header is editable: renaming changes the manifest key
  (values and comments untouched), refuses duplicates, and is undoable

## 12. Control how the selection is drawn

The translucent blue shape overlay changes how the texture looks while you are
judging it. The toolbar has a three-way switch:

- **show** — tinted shape plus border and handles
- **border** — outline and handles only, no fill
- **hide** — nothing on the canvas (click an op row to bring it back)

The choice is remembered between sessions. **clear selection** (bottom right of
the canvas) deselects the current op entirely, so the inspector shows the
texture without any op editor.

## 13. Move around the image

- mouse wheel over the canvas zooms (1×–16×), the +/- buttons do the same
- gallery thumbnails play their animation while hovered, so you can spot the
  animated slots without selecting each one
- polygons and masks drag by their dashed outline and resize by the eight
  handles, like rectangles

## 14. Give one frame its own ops

Frames normally share a single op list; animation comes from the frame number.
That means painting a mask edits what every frame renders. To make a frame
independent, select it and press **make frame local** next to the frame slider:

- the toolbar shows a green **frame N · local** badge
- the op list and every edit now operate on that frame's copy
- other frames keep using the shared list and are unchanged
- **revert to shared** deletes the copy (if it was the last local frame the
  whole `frame_ops` object goes away, leaving the file byte-identical)

The manifest records this as `frame_ops: { "N": [ ...ops ] }`. Make several
frames local independently; each keeps its own list.

## 15. Verify every frame

The **verify** tab renders every texture and compares SHA-256 per frame with
the golden file. Edits change the output, so an edited manifest fails until you
download it and regenerate goldens — that is the check doing its job, not a
bug.

## What you learned

- The editor never writes: edits live in the tab until you download them.
- Undo, redo and per-op visibility are local.
- Reload is a guaranteed reset; the unload prompt protects you from doing it
  by accident.
