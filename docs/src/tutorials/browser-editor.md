# Edit in the browser

The editor renders with the TypeScript engine: previews are computed in your
browser, not fetched as images. This tutorial walks through the main loop:
look, change, see, verify.

<figure class="tg-shot">
<img src="../images/editor-overview.png" alt="The texture editor: gallery on the left, canvas in the middle, inspector on the right" />
<figcaption>The editor: texture gallery, live canvas, and the inspector you will be using for everything below.</figcaption>
</figure>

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

## 9. Undo, save and revert

Every edit happens in the browser first, on the manifest text (comments and
formatting survive). The toolbar shows **unsaved changes** as soon as the
text differs from what was loaded, and modified textures are shown in italic
amber in the gallery.

- **↶ / ↷** or ⌘Z / ⇧⌘Z undo and redo in memory
- **save texture** saves just the selected modified texture back into the
  manifest file on disk via `/api/save`; other textures with local unsaved
  changes stay modified in the tab
- **download** keeps a separate copy of `manifest.json5`
- **revert** discards local changes and returns to the last loaded/saved text
- closing or reloading with unsaved changes triggers the browser's unload
  prompt

The browser controls the wording of that prompt ("Changes you made may not be
saved") — pages cannot customise it — but the behaviour is what you expect:
reload means the saved file.

## 10. Paint a mask

Masks are not numbers any more. Select a texture and press **+ mask**: the
**MASK TOOLS** panel appears in the inspector (and the same controls in the
toolbar): paint/stop, erase, clear, brush size. `B` toggles painting.

<figure class="tg-shot">
<img src="../images/editor-mask-tools.png" alt="MASK TOOLS panel with paint mask, erase, clear and brush size" />
<figcaption>Select a mask-shaped op and the mask tools appear in the inspector.</figcaption>
</figure>

- drag on the canvas to paint; the brush size is a slider, **erase** removes,
  **clear** empties the layer
- the painted pixels are stored as compact base64 bit-packed data in the
  manifest (`bits`), so a mask stays a normal `shape: {kind: "mask"}` value
  (old `rects` masks load and paint fine too)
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

## 14. Local edits without making the whole frame local

Frames normally share one op list; animation comes from the frame number.
Editing an op on a frame now copies **just that op** for that frame, so the
other ops stay shared:

- the edited op row turns green
- the frame button turns green (a full local frame) or gets a green outline
  (some local ops)
- the **frame tools** panel in the inspector shows `N local ops`
- **revert op** drops the selected op's copy and shares it again
- tick **edit shared op** to make parameter edits change the shared op for
  every frame directly (instead of creating a local copy); if the selected op
  is already local, ticking it merges that copy back into the shared op
- **apply to shared** writes the selected local op's current values into the
  shared op and removes the local copy

### View and edit masks

The sidebar has **textures** and **masks** tabs. The masks tab lists every
top-level reusable mask with a black/white thumbnail and its use count (how
many textures reference it, including indirect/composite references); a
**sort** selector switches between name, most used and least used. Select one
to open it on the canvas as a black/white pixel view and edit it directly:

- use **paint mask** / **clear** in the mask tools (left-drag draws,
  right-drag erases, one undo per stroke); painting updates
  `masks.<name>.bits` and re-renders every texture using that mask
- edit its geometry fields (`rects`, `ellipses`, `circles`, `bits`, `ref`,
  `inset`, `width`, `height`) directly in the inspector
- the **used by** tab next to *advanced* shows every texture that references
  the mask (including indirect references via composite masks and reference
  ops) as live-animated cards; clicking a card opens that texture
- the selection is kept in the URL hash (`#mask%3Aname`), like textures

When the selected texture has named masks (from a named paint op, a
`transparent.as` key, or a top-level `masks` definition), the toolbar also
shows a **view** dropdown to see them in place: pick a mask name to switch the
big canvas to black/white (frame slider still scrubs animated masks); pick
**texture** to return. Mask painting shortcuts switch back to texture view
automatically.

The manifest records this as `frame_patches: { "N": { "op": { ...op } } }`.

<figure class="tg-shot">
<img src="../images/editor-frame-tools.png" alt="Frame tools panel with shared/local badge, make frame local and revert op" />
<figcaption>Frame tools: one button promotes the frame, the other drops the selected op's local copy.</figcaption>
</figure>

If you change the op list itself (add, remove, reorder, `+ mask`, mask from
colour), the frame gets a full copy instead: `frame_ops: { "N": [ ...ops ] }`.
The inspector badge reads `local`, and **revert to shared** deletes the copy.
If it was the last local piece of frame data, the editor removes the empty
object and the file goes back to its original bytes.

## 15. Make a mask from a colour

Press **mask from colour** in the op buttons, then click any pixel on the
canvas. The editor collects every pixel of that palette index in the current
frame, encodes them as compact `bits`, and inserts a new mask layer with that
colour as its fill. Escape cancels.

The new layer is local to the frame if the frame was shared, so it does not
touch other frames. From there it behaves like any mask: paint it, use it as a
`clip`, or add `in`/`out` [trims](../reference/trims.md) to outline the shape.

Press **alpha from colour** for the same flow with transparency: click a pixel
and the editor inserts an `alpha` op covering every pixel of that palette
index, setting `alpha_index` if the texture did not have one yet. Escape
cancels.

Ops with an `origin` field (`impact`, `blood`, `rays`, `glitch`) show a
**position** row in the inspector. Click **pick**, then click the texture to
set `origin: [x, y]` at that pixel; the crosshair marker shows the anchor.
You can also type x/y directly, clear it back to auto, or cancel the pick with
Escape. You can also select any `alpha` op and click **draw alpha** (or press
`B`) to paint transparent runs directly with the brush; right-drag restores
them.

## 16. Stack coloured edges on one shape

Select any `paint` op and press **+ edge trim** in its inspector. Each trim is a
band that follows the shape:

- `in` bands eat inward from the silhouette; a large size fills the whole
  interior
- `out` bands paint outside the silhouette
- add as many bands as you like; later bands paint over earlier ones
- `style: raised` or `inset` adds a lit edge using the highlight/shadow colours

Try `in 48` black, `in 2` red, `out 2` blue on one polygon: a black polygon
with a red inner outline and a blue outer outline from a single op. The
[Trims reference](../reference/trims.md) has the manifest form.

<figure class="tg-shot">
<img src="../images/editor-trims.png" alt="Inspector showing a paint op with two edge trim bands" />
<figcaption>Two trim bands on one mask op. Add as many as you like; the list paints in order.</figcaption>
</figure>

## 17. Verify every frame

<figure class="tg-shot">
<img src="../images/editor-verify.png" alt="Verify tab after a passing run" />
<figcaption>Verify renders every texture in the browser and checks the committed hashes.</figcaption>
</figure>

The **verify** tab renders every texture and compares SHA-256 per frame with
the golden file. Edits change the output, so an edited manifest fails until you
download it and regenerate goldens — that is the check doing its job, not a
bug.

## 18. Reuse definitions and virtual textures

The editor understands `reference` ops and `virtual` textures:

- add a `reference` op from the **+ op** menu; the inspector lists the
  manifest's textures so you can pick the definition to splice in
- virtual textures appear in the gallery with an amber **virtual** badge and
  can be selected, previewed and edited like any other texture; they are just
  skipped when the manifest is rendered for output or verified against goldens
- toggle **definition only** in the inspector to mark a texture virtual or make
  it a normal rendered output again
- editing a referenced or virtual texture re-renders dependent previews, so
  changes to a shared base show up in the variants built on it

When a virtual texture is selected, the canvas shows its preview; the verify
tab still checks only the textures emitted by `render()`.

## What you learned

- Edits live in the tab until **save** writes the manifest file on disk (or
  **download** exports a copy).
- Undo, redo and per-op visibility are local.
- Editing one op on a shared frame only copies that op; whole-list changes
  make the frame local.
- A mask can be built from a clicked colour without retyping any geometry.
- `reference` ops and `virtual` textures share op definitions across textures;
  virtual definitions preview and edit normally but are not rendered as output.
- Reload is a guaranteed reset; the unload prompt protects you from doing it
  by accident.
