# Fills

A fill paints inside a shape mask. It never changes the shape.

```json5
{ kind: "brushed", colour: [26, 28, 24], brushed: 0.1, seed: 1234 }
```

Every fill is deterministic: the texture seed (or the fill's own `seed`) always
produces the same pixels on both engines.

## Fields

| field | type | default | notes |
| --- | --- | --- | --- |
| `kind` | 66 kinds, see below | `flat` | `none` paints nothing |
| `colour` | `[r,g,b]` | `[0,0,0]` | 0..255 RGB; the base / first colour (`planet`: ocean) |
| `colour2` | `[r,g,b]` | `[0,0,0]` | second colour of the mix or pattern (`planet`: low land) |
| `colour3` | `[r,g,b]` | `[0,0,0]` | third colour: veins, hot spots, mortar, voids (`planet`: high land and shallow-sea tint) |
| `stops` | `[[pos, [r,g,b]], …]` | `[]` | `profile` only; `pos` is 0..1 of canvas height |
| `brushed` | float ≥ 0 | `0` | per-pixel jitter (fraction of 255); also adds shading to `flat` |
| `seed` | int | `0` | overrides the texture seed; `0` uses the texture seed |
| `scale` | float | `1.0` | frequency / intensity for `plasma`, `radial`, `gradient`; grid/chunk multiplier for `cobbles`, `masonry`, `rockFace`; terrain frequency for `planet` |
| `speed` | float | `1.0` | animation speed in frames for animated fills |
| `cells` | int | `8` | pattern cell size, band width, stone grid spacing, facet scale or `planet` terrain grid |
| `angle` | degrees | `0` | `stripes`, `gradient`, `carbon`, `pulseWave` direction |
| `waves` | float | `1.0` | `pulseWave` wave cycles across the canvas span |
| `peak` | float | `0.85` | `pulseWave` hot crest strength |
| `scan` | `linear` \| `quadrant` | `linear` | `pulseWave` directional scan or quadrant strobe |
| `levels` | float[] | `[]` | `pulseWave` per-frame brightness multipliers (empty = 1.0); `scanner` per-frame normalised horizontal positions (empty = speed) |
| `motion` | `wrap` \| `bounce` \| `mirror` | `wrap` | `scanner` travel mode |
| `trail` | float | `0.0` | `scanner` trailing blocky echo length behind the orb in pixels |
| `tile` | int | `0` | `scanner` repeat period in `mirror` mode (`0` = box width) |
| `core` | float | `0.35` | `scanner` flat core radius as a fraction of the orb radius |
| `falloff` | float | `0.68` | `scanner` orb brightness drop at the rim (`1.0` = falls to zero) |
| `power` | float | `1.4` | `scanner` orb radial falloff exponent |
| `echo_step` | float | `0.0` | `scanner` spacing in pixels between trailing echo copies |
| `echo_levels` | float[] | `[]` | `scanner` brightness multipliers for echo copies behind the orb |
| `jitter` | float 0..1 | `0.9` | `cobbles` / `rockFace` site-position jitter across the grid |
| `seam` | float | `0.18` | `cobbles` seam width fraction; `rockFace` fracture width seed factor |
| `joint` | int | `1` | `masonry` mortar joint thickness in pixels |
| `aspect` | float | `1.0` | `masonry` block width divided by course height (e.g. `2.0` for 2:1 bricks) |
| `wrap` | bool | `false` | `cobbles` periodic stone field across the fill box for seamless tiling |
| `crack` | float | `0.0` | `rockFace` hairline-fracture threshold (`0` disables) |
| `accent` | `[r,g,b]` | `[0,0,0]` | `rockFace` accent rim colour around `colours2` patches; `planet` cloud and polar-ice colour (all zeros falls back to icy white `[220,232,238]`) |
| `cloud` | float 0..1 | `0` | `planet` cloud coverage; blends cloud noise toward `accent` |
| `ice` | bool | `true` | `planet` polar ice caps at high latitudes, coloured with `accent` |
| `facet` | float 0..1 | `0.0` | `rockFace` per-chunk planar facet shading strength |
| `duty` | float 0..1 | `0.5` | `hazard` bright-band fraction of each period |
| `colours` | `[[r,g,b]` or `{colour, weight}`, …] | `[]` | `confetti` weighted palette or `cobbles` / `masonry` / `rockFace` stone palette; a `{colour, weight}` entry counts as `weight` copies |
| `colours2` | same as `colours` | `[]` | `confetti` second weighted palette for the region selected by `split`; `cobbles` / `masonry` / `rockFace` secondary patch palette |
| `lump` | float 0..1 | `0` | `confetti` fraction of pixels that take a coarse lump colour instead |
| `lump_cells` | int | `8` | `confetti` coarse lump cell size |
| `lump2` | float 0..1 | `0` | `confetti` fraction of pixels that take a second, finer lump colour |
| `lump2_cells` | int | `6` | `confetti` second lump cell size |
| `lump_jitter` | float 0..1 | `0` | `confetti` shifts lump cell borders per row/column; 0 is a regular grid |
| `lump_warp` | float > 0 | `2` | `confetti` warp feature size as a multiple of the lump cell |
| `lump2_warp` | float > 0 | `2` | `confetti` warp feature size for the second lump layer |
| `markov` | float 0..1 | `0` | `confetti` neighbour-copy probability; grows clusters without changing the palette mix |
| `transition` | `[[float, …], …]` | `[]` | `confetti` measured colour-transition matrix (rows sum to 1) for raster-order Markov generation |
| `transition_colours` | `[[r,g,b], …]` | `[]` | colours indexing the `transition` rows/columns |
| `dither` | float 0..1 | `0` | `mottle` fraction of pixels replaced by a fine weighted dither |
| `stretch` | float > 0 | `1` | `mottle` anisotropy of the fBm field, oriented by `angle` |
| `families` | int | `0` | `mottle` palette families picked by the smooth field; a high-pass field picks the colour inside the family |
| `blend` | float 0..1 | `0` | `blobs` interior speckle rate; dithers the disc fill with the fine core |
| `coverage` | bool | `false` | `blobs` leaves non-disc pixels unpainted (sentinel keyed by `transparent`) |
| `sequence` | `hash` \| `r2` | `hash` | `confetti` pick order: hashed noise or a balanced R2 low-discrepancy sequence (seed phase, 8px block jitter) |
| `supersample` | int | `1` | `confetti` render at NxN subpixels and box-downsample (single quantisation) |
| `contrast` | float | `1.6` | threshold push for `noise`, `rock`, `camo`, `magma`; shading/mottle strength for `cobbles`, `rockFace`; coastline sharpness for `planet` |
| `octaves` | int | `3` | fBm octave count for natural fills |
| `roughness` | float | `0.5` | fBm octave falloff; `masonry` layout irregularity; `rockFace` surface roughness |
| `warp` | float | `0.35` | domain-warp strength for `lava`, `magma`, `rock`; cell-edge wobble for `cobbles`, `rockFace` |
| `terms` | int bitmask | `15` | `plasma` sine terms: 1 x, 2 y, 4 diagonal, 8 radial |
| `freq_x`, `freq_y` | float | `1.0`, `1.3` | `plasma` frequencies |
| `phase` | float | `0.0` | `plasma` / `colorPulse` phase offset |
| `offset_x`, `offset_y` | int | `0` | pattern coordinate offset; tweenable |
| `palette`, `palette2` | `{start, length}` | — | per-op palette-leading: map this fill's luminance onto a palette ramp (or two, chosen by `split`) |
| `split` | 0..1 | `0.5` | noise threshold for switching between `palette` and `palette2`, between the primary and secondary palettes of `cobbles`, `masonry` and `rockFace`, or `planet` sea level |

`patchdict` tiles a dictionary of `patch_size` x `patch_size` RGB tiles across the
canvas, choosing each tile by `patch_weights`; it is how a measured patch vocabulary
can be carried as manifest data. `patch_indices` carries the same tiles as palette
indices, `patch_overlap` matches each tile's edge against the already-placed
neighbours (seam matching) and `patch_topk` keeps the best N candidates for the
weighted pick; with `patch_greedy` the best candidate is taken outright when its
seam error is that fraction of the runner-up's. `quilt` runs the same dictionary
placement block-sequentially into a cached field, so each tile is chosen against
fully-placed neighbours; `patch_quota` restricts the pick to tiles that do not
increase the palette-coverage error and `patch_merge` rejects a tile that merges
more than that many pixels into an existing same-colour component.

`blobs` stamps discs on a jittered grid: `cells` is the grid spacing, `scale`
multiplies the sampled radius, `dither` roughens the disc edges, and each disc's
colour is drawn from `colours`.

`colour`, `colour2` and `colour3` are interpreted per fill: a mix for the
natural fills, alternating bands for the pattern fills, and ink/void/edge for
the mech fills.

## All 66 fills, live

<div class="texgen-gallery" data-gallery="fills"></div>

Hover any tile for its exact settings.

## RGB-leading vs palette-leading

By default a fill paints RGB and the renderer quantises at the end. Set
`mode: "palette"` plus a `palette` on a fill to make that op palette-leading
instead: its luminance is
mapped directly onto a real palette segment, and `palette2` + `split` choose a
second segment for another region. Because this is per op, a texture can mix
both styles — for example a palette-leading basalt base with an RGB-leading
lava vein on top, or two crystal ramps in one surface.

```json5
{ kind: "crystal", cells: 12, contrast: 0.6,
  palette:  { start: 99, length: 10 },
  palette2: { start: 85, length: 11 }, split: 0.5 }
```

## Base fills

### `flat`

One colour. Rounded and clamped to 0..255. A non-zero `brushed` adds the same
per-pixel jitter as the `brushed` fill but no directional shading.

### `profile`

Interpolates vertically between stops. Positions are fractions of the **canvas
height**, not of the shape, so a profile stays registered when the shape is a
sub-rect. That is what makes ribbed lamp glass and banded plates come back from
measured profiles:

```json5
{ kind: "profile", stops: [
  [0.05, [250, 240, 240]],
  [0.30, [255, 210, 210]],
  [0.55, [255, 180, 180]],
  [0.85, [250, 220, 220]],
] }
```

Stops must be sorted; values outside the range clamp to the first/last stop.

### `brushed`

Metal-like shading: brighter at the top-left, darker at the bottom-right, plus
deterministic noise from `seed` (or the texture seed when `seed` is `0`).

```json5
{ kind: "brushed", colour: [26, 28, 24], brushed: 0.1 }
```

`brushed: 0.1` jitters by up to ±12.75 levels. `0.02` is a subtle grain.

### `lens`

A camera / optic lens in the paint shape (usually an ellipse): hot core in
`colour`, bright mid ring in `colour2`, deep outer edge in `colour3`, concentric
grooves controlled by `cells` and `contrast`, `accent` for the specular
highlight (default warm white) and `angle` to rotate the highlight.

```json5
{ paint: { shape: { kind: "ellipse", rect: [102, 42, 218, 158] },
           fill: { kind: "lens", colour: [255, 244, 214],
                   colour2: [255, 74, 38], colour3: [36, 4, 10],
                   accent: [255, 214, 176], cells: 5,
                   contrast: 1.0, angle: -39 } } }
```

### Directional lighting (`light_angle`)

Any fill can be lit after it is computed: set `light_angle` (degrees in screen
space, `0` = right, `90` = down, `-124` = upper-left) and the final colour is
multiplied by `light_ambient + light_strength * max(0, n·L)` where `n` is the
pixel position normalised over the shape's bounding box. This gives brushed
metal and other fills a bright lit side and a dark far side.

### `rock` relief and cracks

`rock` takes `rock_relief` (0 = flat, 1 = directional height-gradient shading),
`rock_crack` (hairline threshold), `rock_crack_amount` (how dark the cracks
get) and `rock_crack_scale` (pattern scale relative to `cells`) for mined slate / stone walls.

### `nebula`

Domain-warped fBm cloud field for space haze and galaxy dust. `cells` sets the
number of base clouds across the longer canvas edge, `warp` bends their
contours, `contrast` stretches the field, and `colour` → `colour2` → `colour3`
moves from empty space through haze to the bright core above `split`:

```json5
{ paint: { shape: { kind: "whole" },
           fill: { kind: "nebula", colour: [4, 4, 12],
                   colour2: [42, 20, 68], colour3: [128, 64, 148],
                   cells: 4, octaves: 4, roughness: 0.55,
                   contrast: 1.3, warp: 0.55, split: 0.62, seed: 7 } } }
```

### `plasma`

Classic demoscene plasma: four summed sines, normalised to 0..1 and mixed
between `colour` and `colour2`. `scale` controls frequency, `speed` the
animation, and `terms` selects which sine terms are summed (1 x, 2 y, 4
diagonal, 8 radial; `15` uses all four). `freq_x`, `freq_y` and `phase` tune the
field.

```json5
{ kind: "plasma", colour: [3, 6, 16], colour2: [40, 12, 52],
  scale: 1.2, speed: 0.8, terms: 15 }
```

### `none`

Paints nothing. Useful for a shape that only exists to carry a `border`,
`trim` or `content` over the layer below.

## Pattern fills

All of these use `colour` / `colour2` (and sometimes `colour3`) plus `cells`
for scale and `offset_x`/`offset_y` to scroll. `angle` is in degrees.

| kind | draws | key fields |
| --- | --- | --- |
| `checker` | alternating square tiles | `cells`, offsets |
| `stripes` | alternating bands along `angle` | `cells`, `angle` |
| `streaks` | soft parallel streaks (noise-warped sine) | `cells`, `angle`, `scale`, `contrast` |
| `confetti` | weighted per-pixel colour noise (a colour list, duplicates weight it) | `colours`, `cells` |
| `hazard` | diagonal hazard bands that tile on every edge (phase-correct at the wrap) | `cells`, `duty` |
| `lattice` | tileable diamond lattice lines (normalised, meets on every edge) | `cells`, `scale` |
| `dots` | regular dot grid, dots largest at the top | `cells` |
| `grid` | grid lines every `cells`, line width `cells / 4` | `cells` |
| `rings` | concentric sine rings from the box centre | `cells`, `speed` |
| `radial` | radial gradient from the centre outward | `scale` |
| `swirl` | spiral / vortex sine bands | `cells`, `speed` |
| `noise` | blocky hashed noise, `cells` pixels per block | `cells`, `contrast` |
| `scanlines` | horizontal scan bands, brighter to the right | `cells` |
| `carbon` | diagonal carbon-fibre weave | `cells`, `angle` |
| `hex` | hexagonal tile outlines | `cells` |
| `bricks` | brick courses with 1px mortar and a half-cell row offset | `cells` |
| `gradient` | linear gradient along `angle` | `angle`, `scale` |
| `diamonds` | diagonal diamond / dot lattice | `cells` |
| `waves` | sine wave bands across the box | `cells`, `speed` |
| `voronoi` | irregular Voronoi cells, flat-shaded per cell | `cells`, `seed` |
| `circuit` | grid traces with occasional 3px pads | `cells`, `seed` |
| `halftone` | dot screen whose dots grow toward the top | `cells` |
| `camo` | hashed camouflage blobs, two or three scales | `cells`, `contrast` |
| `hologram` | scanlines mixed with a moving shimmer | `cells`, `speed` |

```json5
{ kind: "bricks", colour: [96, 90, 74], colour2: [28, 26, 22], cells: 9 }
```

## Natural material fills

These use fBm noise, Voronoi facets and domain warping instead of flat pattern
cells. `colour`, `colour2` and `colour3` are the base / highlight / vein
colours. `octaves` and `roughness` control the noise, `warp` distorts the
coordinates, and `lava`, `magma` and `water` animate with `speed`.

| kind | draws | key fields |
| --- | --- | --- |
| `rock` | mottled stone with dark veins and grit | `cells`, `contrast`, `octaves`, `roughness` |
| `cobbles` | packed rounded cobblestones with dark mortar seams and top-left directional shading | `colours` (or `colour`/`colour2`), `colours2`, `colour3`, `cells`, `scale`, `jitter`, `seam`, `contrast`, `warp`, `roughness`, `split`, `wrap`, offsets |
| `rockFace` | mined/cracked rock face: mottled stone, crevices, fractures, optional per-chunk facets and secondary marble/vein patches | `colours`/`colours2`, `colour3`, `accent`, `cells`, `scale`, `seam`, `warp`, `contrast`, `roughness`, `jitter`, `crack`, `facet`, `split` |
| `planet` | sphere-mapped ocean/land/cloud/ice world painted inside an inscribed ellipse | `colour` ocean, `colour2` low land, `colour3` high land/shallow-sea tint, `accent` clouds/ice, `cells`, `scale`, `split` sea level, `contrast`, `cloud`, `ice` |
| `masonry` | brick courses or irregular flagstones with mortar joints, per-block tones and optional secondary mineral staining | `colours`/`colours2`, `colour3`, `cells`, `scale`, `roughness`, `joint`, `split`, offsets |
| `lava` | warped molten flow with hot cracks | `cells`, `warp`, `speed` |
| `magma` | dark crust broken by glowing fissures | `cells`, `contrast`, `speed` |
| `ice` | faceted Voronoi ice with bright/dark edges | `cells`, `seed` |
| `crystal` | prismatic Voronoi cells with banded facets | `cells`, `seed` |
| `metal` | brushed metal: vertical streak plus fBm grain | `cells`, `octaves`, `roughness` |
| `brushedMetal` | classic brushed metal `brushed-metal reference`-style brushed metal: vertical streaks, cloudy bands and fine dither, tinted around `colour`; `angle` rotates the brush direction | `cells`, `angle`, `contrast`, offsets |
| `rust` | streaked rust with flaking patches | `cells`, `octaves`, `roughness` |
| `sand` | fine sand with wind ripples | `cells`, `octaves`, `roughness` |
| `marble` | warped marble veins with dark seams | `cells`, `octaves`, `roughness` |
| `water` | summed sine ripples with bright crests | `cells`, `speed` |
| `damage` | worn surface with pits, scorch and chipped patches | `cells`, `contrast`, `octaves` |

```json5
{ kind: "lava", colour: [24, 4, 2], colour2: [210, 60, 10],
  colour3: [255, 210, 90], cells: 6, warp: 0.5, speed: 0.9 }
```

`cobbles` stamps rounded, irregular stones on a jittered Voronoi grid: `cells`
(optionally multiplied by `scale`) is the grid spacing, `jitter` moves the stone
centres, `seam` sets the mortar width, `warp` bends the stone edges, `contrast`
controls shading, and `colour3` is the dark mortar/seam colour. The stone
palette is drawn per stone from the weighted `colours` list (falling back to
`colour` and `colour2`); when `colours2` is set, a coarse fBm region chosen by
`split` replaces it with that secondary stone palette. `roughness`, offsets and
`seed` vary the layout. See `manifests/cobbles.json5` and the ten procedural
recipes in `manifests/rock-cobbles.json5`.

```json5
{ kind: "cobbles",
  colours: [[105, 105, 105], [121, 121, 121], [137, 137, 137], [89, 89, 89]],
  colour3: [32, 32, 34], cells: 9, contrast: 1.8, warp: 0.5 }
```

`rockFace` is the rough mined-rock counterpart: a noisy, warped Voronoi network
provides sparsely gated crevices and optional hairline fractures (`crack`),
while multi-octave fBm mottles the stone palette and finite differences of a
height field shade the rock from the top-left. `facet` blends per-chunk planar
shading for chiselled blocks (`0` is organic, `1` is strongly faceted).
`colours2`, `split` and `accent` add large marble/mineral inclusions with an
accent rim. Use it when a surface should read as fractured bedrock or a cut
rock face rather than individual cobbles.

```json5
{ kind: "rockFace", cells: 14, seam: 0.085, warp: 0.65, contrast: 0.95,
  facet: 0.25, crack: 0.006,
  colours: [[117, 109, 113], [162, 154, 158], [93, 85, 89]],
  colour3: [32, 32, 40] }
```

`planet` projects its paint box orthographically onto a sphere and paints
only the inscribed ellipse (pixels outside it are left untouched, so a
background or an `ellipse` shape can frame the world). Longitude/latitude fBm
picks the surface: `colour` is the ocean, `colour2` low land and `colour3`
high land and a slight shallow-sea tint; `split` is the sea level (higher
leaves more ocean, lower leaves more land), `contrast` sharpens the
coastline, `cells` is the longitude feature grid scaled by `scale`, and
`octaves` / `roughness` control terrain detail. Polar caps appear above
roughly 0.72 latitude when `ice` is true (the default). `cloud` (0..1, default
`0`) blends a second sphere-mapped noise layer over the surface, and both
clouds and ice use `accent`, falling back to icy white `[220,232,238]` when
`accent` is all zeros. A fixed top-left light shades the sphere with limb
darkening, plus a cool atmospheric rim on cloudier worlds.

```json5
{ paint: {
    shape: { kind: "ellipse", rect: [4, 4, 60, 60] },
    fill: {
      kind: "planet",
      colour: [8, 28, 72], colour2: [28, 78, 38],
      colour3: [176, 168, 128], accent: [230, 238, 246],
      cells: 9, scale: 1, split: 0.55, contrast: 1.7,
      cloud: 0.55, ice: true,
    },
  } }
```

`masonry` lays out rectangular blocks in courses: at low `roughness` it is a
regular running-bond brick grid, and higher `roughness` varies course heights,
block widths and row offsets into irregular flagstones/ashlar. `cells` is the
nominal block size, `joint` the mortar thickness, `colour3` the mortar colour,
and `colours` (or `colour`/`colour2`) the per-block stone palette. `colours2`
with `split` overlays mottled secondary-colour staining across block faces
without touching the mortar.

```json5
{ kind: "masonry", cells: 16, roughness: 0.08, joint: 1,
  colours: [[36, 32, 0], [57, 53, 20]], colour3: [69, 73, 77] }
```

`brushedMetal` targets the look of a classic 64×64 brushed-metal tile like
classic brushed metal's `brushed-metal reference`: strong parallel streaks, broad cloudy bands and a fine
alternating-grain dither. `angle: 0` runs the streaks vertically (the original
orientation), `angle: 90` horizontally. `colour` is the mid-tone metal tint —
shading swings brighter and darker around it, so a single colour gives brass,
copper or blue steel; `cells` scales the brush, and `contrast` the shading
range.

```json5
{ kind: "brushedMetal", colour: [178, 178, 178], cells: 8,
  angle: 0, contrast: 1.6 }
```

## Palette / animation fills

Three-colour fills that cycle with `speed`. They are designed to be paired with
the [palette shift op](ops.md#palette-shift) and look best with several frames.

| kind | draws | key fields |
| --- | --- | --- |
| `paletteBands` | diagonal three-colour bands that scroll | `cells`, `speed` |
| `colorPulse` | whole surface pulses `colour` ↔ `colour2` | `speed`, `phase` |
| `pulseWave` | travelling directional reactor-indicator crest: dark `colour` trace with a moving `colour2` hot pulse; `scan: "quadrant"` does the 4-way pulse03 strobe | `angle`, `waves`, `speed`, `peak`, `scan`, `levels`, `phase` |
| `scanner` | animated glowing orb with a blocky trailing echo on `colour3`; `wrap` travels right and wraps, `bounce` reflects back and forth with the tail flipping behind it, `mirror` repeats a periodic sprite mirrored inward from both box edges | `motion`, `cells`, `aspect`, `trail`, `tile`, `levels`, `speed`, offsets |
| `mosaicShift` | three-colour mosaic of noise-chosen cells, scrolling diagonally | `cells`, `speed` |
| `hatchFlow` | diagonal three-colour hatch that flows | `cells`, `speed` |
| `dotWave` | dot grid whose radius waves with position and time | `cells`, `speed` |
| `paletteNoise` | three-colour fBm noise field that scrolls | `cells`, `speed`, `octaves`, `roughness` |

```json5
{ kind: "paletteBands", colour: [18, 10, 30], colour2: [90, 40, 140],
  colour3: [200, 120, 255], cells: 5, speed: 0.6 }
```

`scanner` paints a glowing scanner/orb display: `colour2` is the bright core,
`colour` the trail/edge colour and `colour3` the off background. `cells` is the
orb diameter in pixels and `aspect` stretches it horizontally. The trailing
echo uses deterministic 2px blocks and fades toward its rounded far end; in
`wrap` mode it wraps around the box with the orb, while `bounce` flips the tail
behind the current travel direction. `levels` optionally lists one normalised
horizontal position per frame (`0` = left edge, `1` = right edge; in `mirror`
mode it is the inward scroll phase as a fraction of `tile`). Without `levels`
the orb advances with `offset_x` and `speed` pixels per frame. `core`,
`falloff` and `power` shape the orb's radial gradient; `echo_step` and
`echo_levels` add dimmed copies of the orb behind it (each level scales the orb
intensity), giving a crisp repeated after-image trail instead of the blocky
`trail` smear.

```json5
{ paint: {
    shape: { kind: "rect", rect: [4, 22, 60, 46] },
    fill: { kind: "scanner", colour: [0, 150, 0], colour2: [0, 255, 0],
            colour3: [0, 0, 0], motion: "bounce", cells: 12, trail: 18,
            levels: [0.62, 0.36, 0.1, 0.33, 0.61, 0.87] },
  } }
```

`pulseWave` is the animated control-panel trace from the classic reactor
direction indicators (`pulse01`–`pulse04`; see `manifests/pulsewave.json5` for all
four variants): paint it on the trace shape mask and
the crest travels along `angle` (`0` = right, `180` = left, `270` = up);
`scan: "quadrant"` runs the four-quadrant strobe. `colour` is the dark trace
tint, `colour2` the white-hot crest, `peak` its peak strength, `waves` the
number of crests across the canvas, `levels` optional per-frame brightness
multipliers, and `speed` the cycles across the animation.

```json5
{ paint: {
    shape: { kind: "mask", ref: "trace" },
    fill: { kind: "pulseWave", colour: [169, 22, 22],
            colour2: [255, 255, 255], angle: 180, waves: 1,
            speed: 1, peak: 0.85,
            levels: [0.887, 0.859, 0.884, 0.944, 0.971, 1, 0.994, 0.936] },
  } }
```

## Mech / deck fills

Structural surfaces that read as an industrial deck rather than a screen.
`colour` is the shadow/void, `colour2` the lit surface and `colour3` the seam or
void colour.

| kind | draws | key fields |
| --- | --- | --- |
| `panels` | staggered plates, dark seams, corner rivet dots, per-plate shade | `cells`, offsets |
| `vent` | horizontal louver slats with a vertical frame every three cells | `cells` |
| `pipes` | vertical pipe runs with a highlight band and periodic couplings | `cells` |
| `grate` | open grating: 2px bars over dark voids | `cells` |
| `hexPlate` | hexagonal plates with seams and centre dots | `cells` |
| `concrete` | grey aggregate, pores and hairline cracks | `cells`, `octaves`, `roughness` |
| `steel` | fine brushed steel with vertical streaks and scuffs | `cells`, `octaves` |

```json5
{ kind: "panels", colour: [30, 32, 36], colour2: [140, 146, 150],
  colour3: [10, 12, 14], cells: 12 }
```

## Composing fills

A fill only paints inside its shape mask. Layer several paint ops to combine
materials: a whole-canvas base, then rect or mask patches of a different fill,
then effects such as `relief`, `cracks` or `oxide`. Effects are listed in
[Ops](ops.md); the gallery above is generated from the same engine the editor
and CLI use.

<div class="texgen-playground" data-samples="fills" data-texture="profile">
<script type="text/plain" class="texgen-source">
{
  canvas: { width: 64, height: 64 },
  textures: {
    profile: {
      ops: [
        { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [8, 10, 14] } } },
        { paint: { shape: { kind: "chamfer", rect: [10, 10, 54, 54], corner: 10 },
                   fill: { kind: "profile", stops: [[0, [10, 14, 36]], [0.45, [72, 158, 214]], [1, [12, 22, 52]]] } } },
      ],
    },
    brushed: {
      ops: [
        { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [8, 10, 14] } } },
        { paint: { shape: { kind: "chamfer", rect: [10, 10, 54, 54], corner: 10 },
                   fill: { kind: "brushed", colour: [70, 132, 168], brushed: 0.12 } } },
      ],
    },
    plasma: {
      frames: 8,
      ops: [
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "plasma", colour: [3, 6, 16], colour2: [44, 12, 56],
                           scale: 1.3, speed: 0.9 } } },
      ],
    },
  },
}
</script>
</div>

## Style oracle and Pareto frontier

`tools/style_oracle.py` measures how close a texture is to a reference in
*style* rather than in pixels:

- **Patch distance** - every 3x3, 5x5 and 7x7 luminance patch is normalised to
  zero mean and unit norm (brightness and contrast drop out), and the two-sided
  nearest-neighbour distance between the candidate's patch distribution and the
  reference's is measured. The reference set is augmented with all rotations and
  one reflection, so the score is orientation invariant.
- **Palette coverage** - the 16-level colour histogram intersection, which
  penalises collapsing onto a subset of the palette.
- **Per-colour shape** - mean and max connected-component size for the five
  dominant colours, which catches "one giant blob plus speckle" fields.

Each scale is normalised against a random-palette field, so `0` is
reference-like and `1` is random-like. Validation on the LibreQuake
`reference block` reference: the classic scores `0`, a rotated copy `0.12`, shuffled
pixels `0.76`.

### Frontier

Measured on `reference block` (64x64). Lower is better.

| model | patch | hist | shape | total | look |
| --- | --- | --- | --- | --- | --- |
| classic | 0 | 100% | 0 | 0 | 0 |
| parametric composite | 0.812 | 95.3% | 1.902 | 2.762 | 0.227 |
| patch dictionary (jittered, k=256) | 0.684 | 97.0% | 0.056 | 0.771 | 0.307 |
| seam patchdict (top-k 4) | 0.566 | 95.0% | 0.087 | 0.704 | 0.130 |
| seam patchdict (top-k 2, greedy 0.02) | 0.526 | 96.2% | 0.077 | 0.640 | 0.252 |
| quilt (1681 tiles, overlap 4, merge cap 5, top-k 2) | 0.564 | 96.6% | 0.071 | 0.669 | - |
| annealed arrangement | 0.568 | 95.0% | 0.068 | 0.687 | 0.111 |

The three metrics disagree by construction: the parametric composite has the
best look distance among parametric manifests but the worst shape term, the
seam dictionary is best on patch distance, and the annealed arrangement is best
on look and shape but is a per-pixel field rather than a manifest.

### What the frontier says

No parameterized manifest reaches the reference. Matching global statistics
(histogram, spectrum, pair rates, transition matrix) still scores 0.7-0.8 on
the patch metric: global statistics do not determine the local patch
vocabulary.

Families that carry patches (dictionaries, seam matching) reach 0.5-0.6. The
closest arrangement found (look 0.111) is only reachable by coordinated
pixel-level moves and cannot be expressed as a fill.

The residual is the reference's phase structure: the oracle is matched exactly
only by a field assembled from the reference's own patches. Carrying patch data
in the manifest closes the gap - that is what `patchdict` and `quilt` do with
palette indices - but it is the same trade-off as the `source` op, and it has
been ruled out for this project.

Within parameterized manifests the conclusion is that exact style capture is
unattainable. The best parameterized model is the seam dictionary (0.526
patch-only, 0.130 look); the best coverage-compliant alternative is the quilt
(0.564 patch, 96.6% coverage). The transferable deliverable is the oracle and
its benchmark: they turn "does it look like the reference" into a reproducible,
orientation-invariant score.

## Darkness oracle

The style oracle constrains the local patch vocabulary but not the *grande
features*: a missing groove, a divider on the wrong row or an invented band can
leave it almost unchanged. `tools/darkness_oracle.py` targets those directly by
comparing darkness structure at coarse scales:

- **Block statistics** at 2, 4, 8, 16 and 32 px - mean luminance, 10th
  percentile (thin dark lines survive pooling) and the fraction of pixels below
  the reference's dark threshold.
- **Column/row marginals** of the same statistics, with +/-1 px alignment
  tolerance, plus a whole-image alignment search, so a line one pixel off is not
  scored as a missing line.
- Coarse scales carry more weight than fine ones (32 px counts 2.5x a 4 px
  block), because that is where grande features live.

Every channel is normalised by the distance a shuffled copy of the reference
scores on that channel: `0` is an exact structural match, `1` is
structureless. Procedural candidates are rendered with several seeds and their
profiles are averaged before comparison, so seed noise does not mask systematic
structure error.

`tools/darkness_bench.py` runs the oracle over the Example Metal set, rendering each
texture with five seeds against the LibreQuake original, and fails when a
texture regresses past its recorded budget:

| texture | darkness | texture | darkness |
| --- | --- | --- | --- |
| reference block | 0.45 | reference_slat | 1.22 |
| reference_rect | 0.76 | reference_lit2b | 1.25 |
| reference_flat | 0.81 | blu_a | 1.49 |
| reference_sqr | 1.11 | blk_a | 1.84 |
| reference_sqrd | 2.16 | blk_b | 4.87 |

Scores above `1` flag textures whose large-scale darkness structure is still
further from the original than random noise - currently `blk_b`
(missing the row-13 band and half the original's dark mass), `reference_sqrd`,
`blk_a` and `blu_a`. The benchmark runs in the test suite, and
the per-channel breakdown (`--details`) points at which scale or profile is
responsible, which is what a targeted fix should target.
