# Content

`content` generates what a screen shows. It is clipped to the paint op's mask
and laid out in its box (`clip` when present, otherwise the mask's bounding
box).

```json5
{ kind: "chart", ink: [150, 110, 210], ink2: [40, 190, 70], speed: 1.0 }
```

## Fields

| field | type | default | notes |
| --- | --- | --- | --- |
| `kind` | see below | `none` | `none` paints nothing |
| `ink` | `[r,g,b]` | `[200,200,200]` | primary colour |
| `ink2` | `[r,g,b]` | `[40,190,70]` | secondary (text row) |
| `lines` | string[] | `[]` | `text` only, one entry per line |
| `speed` | float | `1.0` | animation multiplier |
| `rows` | int or null | auto | `glyphs` row count |
| `decay` | bool | `false` | `text`: fade into static |

Frame time is `t = frame / (frames - 1)` for multi-frame textures, else `0.5`.

## Kinds

### `text`

Fills the box dark, then centres `lines` in a 5×7 font with a 1px shadow. Long
lines switch to tighter spacing; text outside the box is clipped.

```json5
{ kind: "text", lines: ["AUTHORISED", "PERSONNEL"], ink: [200, 150, 40] }
```

`decay: true` mixes noise in over the second half of the frames.

### `glyphs`

Rows of pseudo-script. Scrolls horizontally; the scroll offset grows with
`t × width / 3 × speed`. `rows` defaults from the box height.

### `wave`

An oscilloscope trace across the box, phase `t × speed`, plus a one-line glyph
readout in `ink2` at the bottom.

### `bars`

A bar readout: `max(4, width/4)` bars, heights from a phase-shifted sine, each
with a lighter cap.

### `chart`

Bars in the upper area, a small droplet to their right, and a glyph row below.
This is the shape of the classic terminal readout: `ink` for the bars/droplet,
`ink2` for the text row.

### `keys`

Two rows of red keys on a dark strip, for consoles.

### `fire`

A dark red screen, faint glyphs, and flames rising from the bottom half.

### `static`

Full-box deterministic noise, reseeded by the frame index.

### `broken`

A dead screen with ghost glyphs, three jagged cracks, a spark cluster and a
hot core. `ink` colours the ghosts.

### `crest`

A round badge with a metal ring and the letters "--" in `ink`.

### `window`

A coolant window: a vertical gradient with a band moving with `t`.

### `camera`

A feed of a drone turning on the spot: a red-lit hull that narrows and widens
with `t`, running lights and sensor eyes.

## Choosing a kind

| want | use |
| --- | --- |
| readable words | `text` |
| alien/computer chatter | `glyphs` |
| instrument | `wave`, `bars`, `chart` |
| console | `keys` + `glyphs` |
| damaged terminal | `broken`, `static`, `fire` |
| logo | `crest` |
| non-screen machinery | `window` |
| surveillance | `camera` |

