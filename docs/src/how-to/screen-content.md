# Author screen content

`content` is a small generator attached to a screen shape. It paints inside the
shape mask, in the shape's box, and animates with the frame index.

## Every screen kind, live

<div class="texgen-gallery" data-gallery="screens"></div>

And the original content kinds:

<div class="texgen-gallery" data-gallery="content"></div>

Animated kinds are running: watch `wave`, `fire`, `camera` and `plasma` change
as the frame index advances.

## A minimal screen

```json5
{ paint: {
    shape: { kind: "rect", rect: [12, 14, 52, 50] },
    fill: { kind: "flat", colour: [7, 8, 9] },
    content: { kind: "glyphs", ink: [60, 200, 90] },
  } }
```

The `fill` is the dark glass; the content draws on top. Without `fill` the
measured plate shows through.

## Choose a kind

| kind | shows | useful parameters |
| --- | --- | --- |
| `text` | centred block text | `lines`, `ink` |
| `glyphs` | rows of alien script, scrolling | `ink`, `rows`, `speed` |
| `wave` | oscilloscope trace + glyph line | `ink`, `ink2`, `speed` |
| `bars` | bar readout | `ink` |
| `chart` | bars + droplet + glyph line | `ink`, `ink2` |
| `keys` | two rows of keys | — |
| `fire` | red screen with flames | — |
| `static` | full-frame noise | — |
| `broken` | dark screen, cracks, sparks | `ink` |
| `crest` | round badge with "--" | `ink` |
| `window` | coolant gradient with a moving band | — |
| `camera` | a drone turning on the spot | — |
| 47 animations | rain, warp, orbit, pulse, heartbeat, equalizer, matrix, tunnel, ripple, sparkle, comet, bounce, spin, marquee, glitch, vortex, wavebars, waterfall, radar, fireflies, chevronWipe, groundLights, dangerStrobe, exitArrow, runway, beacon, chaseLights, warningTriangles, ladderLights, hazardTape, scanGate, laneMarkers, siren, lockOn, trafficLights, edgeChase, pulseGrid, threshold, bulletLights, landingStrip, ticker, paletteBars, paletteChase, colorRings, shiftGrid, hueSpiral, paletteWipe | `ink`, `ink2`, `speed`, `rows` |
| 20 screens | terminal, dashboard, map, menu, login, barcode, gauge, score, compass, scope, telemetry, mail, chat, sheet, media, settings, status, countdown, progress, keypad | `lines`, `ink`, `ink2` |

Full parameter list: [Content reference](../reference/content.md).

## Text that decays

```json5
{ content: { kind: "text", ink: [230, 40, 30],
             lines: ["THE END", "IS NEAR"], decay: true } }
```

With `decay`, static is mixed in over the second half of the frames — the screen
falls apart instead of just sitting there.

## Speeding up animation

`speed` multiplies the internal phase; it defaults to `1.0`. `2.0` doubles the
scroll rate, `0.5` halves it. It does not change the frame count.

## Keep the screen inside its frame

If the shape is a polygon that includes the plate, add a `clip` rectangle. The
content's layout box becomes that rectangle, so text and glyph rows centre
correctly:

```json5
{ paint: {
    shape: { kind: "polygon", points: [/* ... */] },
    clip: { kind: "rect", rect: [13, 9, 53, 53] },
    fill: { kind: "flat", colour: [7, 8, 9] },
    content: { kind: "wave", ink: [170, 120, 220] },
  } }
```

## Variants that share geometry

Two textures can reuse one shape by copying the ops list, or by referencing the
first texture's definitions:

```json5
{ textures: {
    "glyph-screen": {
      ops: [ /* plate + screen + content.kind: "glyphs" */ ],
    },
    "broken-screen": {
      ops: [
        { reference: "glyph-screen" },
        { paint: { /* a different content kind on top */ } },
      ],
    },
  } }
```

`reference` expands the named texture's effective ops for the current frame at
that position, so later ops build on the shared definition instead of copying
it. Add `virtual: true` to a shared definition texture when it should not be
rendered as a standalone output. The editor's duplicate workflow still works for one-off variants: select the
texture, copy the file section, then change `content.kind`
(`glyphs` → `broken` → `fire`).

