"""Manifest models.

The manifest is the source of truth: a JSON5 document describing a palette and
a set of textures, each an ordered list of *ops*. An op either paints (shape +
fill, optionally a border and generated content) or applies an effect to the
whole canvas (bevel, lines, grain, alpha).

These models double as the JSON Schema the editor builds its forms from, so new
content kinds or fill kinds get UI for free.
"""

from __future__ import annotations

from typing import Annotated, Literal, Union

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

RGB = tuple[int, int, int]
Rect = tuple[int, int, int, int]
Point = tuple[float, float]


def _clamp(value: float) -> int:
    return 0 if value < 0 else 255 if value > 255 else int(round(value))


class Shape(BaseModel):
    """A pixel mask. Coordinates are in texture pixels."""

    kind: Literal[
        "whole", "rect", "chamfer", "round", "polygon", "mask",
        # extended geometry family
        "ellipse", "ring", "regular", "star", "gear", "cross", "capsule",
        "arch", "diamond", "triangle", "hexagon", "octagon", "frame", "grid",
        "stripes", "checker", "waveplate", "arrow", "blob", "chevron",
        "tshape", "lshape", "ushape", "hshape", "semicircle", "quarter",
        "pentagon", "heptagon", "nonagon", "decagon",
    ] = "whole"
    rect: Rect | None = None
    corner: int = 0
    radius: int = 0
    points: list[Point] = Field(default_factory=list)
    rects: list[Rect] = Field(default_factory=list)
    # mask geometry additions: ellipses are bounding rects, circles are
    # [cx, cy, r], bits is base64-encoded 1-bit pixels (LSB first per byte)
    ellipses: list[Rect] = Field(default_factory=list)
    circles: list[tuple[float, float, float]] = Field(default_factory=list)
    bits: str | None = None
    # reference a reusable named mask from the manifest's `masks` section
    ref: str | None = None
    # pixel dimensions of `bits` when different from the target texture
    width: int | None = None
    height: int | None = None
    inset: int = 0
    # parameters for the extended shape family
    sides: int = 0
    teeth: int = 0
    depth: int = 45
    thickness: int = 40
    spacing: int = 8
    waves: int = 3
    amplitude: int = 3
    angle: float = 0.0
    power: float = 2.0
    direction: Literal["up", "down", "left", "right"] = "right"

    @model_validator(mode="after")
    def _needs_geometry(self) -> "Shape":
        rect_kinds = {
            "rect", "chamfer", "round", "ellipse", "ring", "regular", "star",
            "gear", "cross", "capsule", "arch", "diamond", "triangle",
            "hexagon", "octagon", "frame", "grid", "stripes", "checker",
            "waveplate", "arrow", "blob", "chevron", "tshape", "lshape",
            "ushape", "hshape", "semicircle", "quarter", "pentagon",
            "heptagon", "nonagon", "decagon",
        }
        if self.kind in rect_kinds and self.rect is None:
            raise ValueError(f"shape {self.kind!r} needs rect")
        if self.kind == "polygon" and len(self.points) < 3:
            raise ValueError("polygon shape needs at least 3 points")
        if self.kind == "mask" and not (
                self.rects or self.ellipses or self.circles
                or self.bits is not None or self.ref):
            raise ValueError(
                "mask shape needs rects, ellipses, circles, bits or ref")
        return self


class MaskDef(BaseModel):
    """A reusable named mask ("virtual mask") defined at the top level.

    Reference it from a mask shape (`shape: {kind: "mask", ref: "name"}`) or
    use the name directly in `paint.mask` / `glow.mask`. Geometry entries
    union together, exactly like a mask shape.
    """

    width: int | None = None
    height: int | None = None
    rects: list[Rect] = Field(default_factory=list)
    ellipses: list[Rect] = Field(default_factory=list)
    circles: list[tuple[float, float, float]] = Field(default_factory=list)
    bits: str | None = None
    ref: str | None = None
    inset: int = 0

    @model_validator(mode="after")
    def _needs_geometry(self) -> "MaskDef":
        if not (self.rects or self.ellipses or self.circles
                or self.bits is not None or self.ref):
            raise ValueError(
                "mask needs rects, ellipses, circles, bits or ref")
        return self


class FontDef(BaseModel):
    """Bitmap font sheet for custom ``content.text`` rendering.

    Glyphs are laid out left-to-right in one row of columns (``widths`` gives
    each glyph's width); ``bits`` is base64 bit-packed 1bpp pixels, row-major,
    least-significant bit first.  Codes start at ``first_char``.
    """

    height: int = 7
    first_char: int = 32
    widths: list[int] = Field(default_factory=list)
    bits: str = ""
    spacing: int = 1


class WeightedColour(BaseModel):
    """One entry of a weighted colour list.

    A plain ``[r,g,b]`` entry counts once; this object lets a colour carry an
    explicit weight instead of being repeated in the list.
    """

    colour: RGB
    weight: int = 1

    @field_validator("weight")
    @classmethod
    def _weight_positive(cls, value: int) -> int:
        if value < 1:
            raise ValueError("weight must be >= 1")
        return value


class Fill(BaseModel):
    kind: Literal[
        "flat", "profile", "brushed", "plasma", "none",
        # extended fills
        "checker", "stripes", "streaks", "confetti", "hazard", "lattice", "dots", "grid", "rings", "radial", "swirl",
        "mottle", "blobs", "patchdict", "quilt",
        "noise", "scanlines", "carbon", "hex", "bricks", "gradient",
        "diamonds", "waves", "voronoi", "circuit", "halftone", "camo",
        "hologram",
        # natural materials
        "rock", "lava", "magma", "ice", "crystal", "metal", "rust", "sand",
        "marble", "water", "damage", "paletteBands", "colorPulse",
        "mosaicShift", "hatchFlow", "dotWave", "paletteNoise",
        "panels", "vent", "pipes", "grate", "hexPlate", "concrete", "steel",
        "brushedMetal", "pulseWave", "scanner", "cobbles", "masonry",
        "rockFace", "planet", "lens", "nebula",
    ] = "flat"
    colour: RGB = (0, 0, 0)
    colour2: RGB = (0, 0, 0)
    colour3: RGB = (0, 0, 0)
    # profile: [[position 0..1, rgb], ...] interpolated down the shape's box
    stops: list[tuple[float, RGB]] = Field(default_factory=list)
    # brushed: per-pixel brightness jitter on top of the colour/profile
    brushed: float = 0.0
    scale: float = 1.0
    speed: float = 1.0
    cells: int = 8
    angle: float = 0.0
    contrast: float = 1.6
    octaves: int = 3
    roughness: float = 0.5
    warp: float = 0.35
    terms: int = 15
    freq_x: float = 1.0
    freq_y: float = 1.3
    phase: float = 0.0
    offset_x: int = 0
    offset_y: int = 0
    seed: int = 0
    # pulse: breathe bright/hot pixels toward colour2 while dark crust stays
    pulse: float = 0.0
    # palette-leading: map this op's luminance onto one or two palette ramps
    mode: Literal["rgb", "palette"] = "rgb"
    palette: PaletteRamp | None = None
    palette2: PaletteRamp | None = None
    split: float = 0.5
    # hazard: fraction of each period occupied by colour2 (bright band)
    duty: float = 0.5
    # pulseWave: travelling indicator crest along a direction (or quadrant)
    waves: float = 1.0
    peak: float = 0.85
    scan: Literal["linear", "quadrant"] = "linear"
    levels: list[float] = Field(default_factory=list)
    # scanner: travel mode, trailing echo length in pixels, mirror repeat width
    motion: Literal["wrap", "bounce", "mirror"] = "wrap"
    trail: float = 0.0
    tile: int = 0
    # scanner: orb radial profile (flat core fraction, falloff at the rim,
    # curve exponent) and trailing echo copies spaced echo_step pixels behind
    core: float = 0.35
    falloff: float = 0.68
    power: float = 1.4
    echo_step: float = 0.0
    echo_levels: list[float] = Field(default_factory=list)
    # cobbles: site jitter and seam width as fractions of the stone grid;
    # wrap repeats the stone grid seamlessly across the fill box
    jitter: float = 0.9
    seam: float = 0.18
    wrap: bool = False
    # masonry: mortar joint thickness in pixels and block width / course height
    joint: int = 1
    aspect: float = 1.0
    # rockFace: hairline fracture threshold (0 = off), secondary-patch rim,
    # and per-chunk planar facet shading strength (0..1)
    crack: float = 0.0
    accent: RGB = (0, 0, 0)
    facet: float = 0.0
    # confetti: weighted colour list, entries are [r,g,b] or { colour, weight }
    colours: list[RGB | WeightedColour] = Field(default_factory=list)
    # confetti: second weighted palette for the region selected by split
    colours2: list[RGB | WeightedColour] = Field(default_factory=list)
    # confetti: fraction of pixels that take a coarse lump colour instead
    lump: float = 0.0
    # confetti: coarse lump cell size in pixels
    lump_cells: int = 8
    # confetti: second, finer lump layer for smaller blotches
    lump2: float = 0.0
    # confetti: second lump cell size in pixels
    lump2_cells: int = 6
    # confetti: shifts lump cell borders per row/column (0 = regular grid, 1 = full)
    lump_jitter: float = 0.0
    # confetti: warp feature size as a multiple of the lump cell
    lump_warp: float = 2.0
    # confetti: warp feature size for the second lump layer
    lump2_warp: float = 2.0
    # confetti: neighbour-copy probability (Markov persistence)
    markov: float = 0.0
    # confetti: measured colour-transition matrix (rows sum to 1) and its colours
    transition: list[list[float]] = Field(default_factory=list)
    transition_colours: list[RGB] = Field(default_factory=list)
    # confetti: per-pixel pick order, hashed noise or a balanced R2 sequence
    sequence: Literal["hash", "r2"] = "hash"
    # confetti: render at NxN subpixels and box-downsample (single quantisation)
    supersample: int = 1
    # mottle: fraction of pixels replaced by a local weighted dither
    dither: float = 0.0
    # mottle: anisotropy of the fBm field, oriented by angle
    stretch: float = 1.0
    # mottle: palette families selected by the smooth field (0/1 = off)
    families: int = 0
    # blobs: interior speckle rate (dither the disc fill with the fine core)
    blend: float = 0.0
    # planet: cloud coverage (0..1) and polar ice caps; colour=ocean,
    # colour2=land low, colour3=land high, accent=clouds/ice
    cloud: float = 0.0
    ice: bool = True
    # patchdict: dictionary of patch_size x patch_size RGB tiles (row-major)
    patches: list[list[RGB]] = Field(default_factory=list)
    # patchdict: the same tiles as palette indices (compact, 1 byte per pixel)
    patch_indices: list[list[int]] = Field(default_factory=list)
    patch_weights: list[int] = Field(default_factory=list)
    patch_size: int = 8
    # patchdict: overlap with already-placed tiles and match it (quilting)
    patch_overlap: int = 0
    # patchdict: number of best-matching candidates kept for the weighted pick
    patch_topk: int = 4
    # patchdict: if the best seam SSD is this fraction of the runner-up, take it
    patch_greedy: float = 0.0
    # quilt: restrict the pick to tiles that do not increase the palette-coverage error
    patch_quota: float = 0.0
    # quilt: reject the picked tile when it merges more than this many pixels into
    # an existing same-colour component (0 = off)
    patch_merge: int = 0
    # blobs: leave non-disc pixels unpainted (sentinel keyed by transparent)
    coverage: bool = False
    # directional light: multiply the filled colour by
    # ambient + strength * max(0, n . (cos(angle), sin(angle))), n normalized
    # over the shape's bounding box. None disables lighting.
    light_angle: float | None = None
    light_ambient: float = 0.34
    light_strength: float = 0.74
    # rock: directional relief shading from the height gradient (0 = flat),
    # hairline crack threshold and how dark those cracks get
    rock_relief: float = 0.0
    rock_crack: float = 0.035
    rock_crack_amount: float = 0.85
    rock_crack_scale: float = 2.2


class Border(BaseModel):
    width: int = 2
    style: Literal[
        "raised", "inset", "none", "bevel", "groove", "ridge", "outline",
        "double", "dashed", "dotted", "glow", "gradient", "notch",
    ] = "raised"
    colour: RGB = (26, 26, 24)
    highlight: RGB = (92, 92, 84)
    shadow: RGB = (6, 6, 6)
    clip: Rect | None = None


class Trim(BaseModel):
    """A coloured band measured inward (`in`) or outward (`out`) from a shape."""

    side: Literal["in", "out"] = "in"
    size: int = 2
    colour: RGB = (0, 0, 0)
    style: Literal[
        "raised", "inset", "none", "bevel", "groove", "ridge", "outline",
        "double", "dashed", "dotted", "glow", "gradient", "pulse",
    ] = "none"
    highlight: RGB = (92, 92, 84)
    shadow: RGB = (6, 6, 6)


class Content(BaseModel):
    kind: Literal[
        "none", "text", "glyphs", "wave", "bars", "chart", "keys",
        "fire", "static", "broken", "crest", "window", "camera", "plasma",
        # animations
        "rain", "warp", "orbit", "pulse", "heartbeat", "equalizer", "matrix",
        "tunnel", "ripple", "sparkle", "comet", "bounce", "spin", "marquee",
        "glitch", "vortex", "wavebars", "waterfall", "radar", "fireflies",
        # screens
        "terminal", "dashboard", "map", "menu", "login", "barcode", "gauge",
        "score", "compass", "scope", "telemetry", "mail", "chat", "sheet",
        "media", "settings", "status", "countdown", "progress", "keypad",
        # hazard / guidance animations
        "chevronWipe", "groundLights", "dangerStrobe", "exitArrow", "runway",
        "beacon", "chaseLights", "warningTriangles", "ladderLights",
        "hazardTape", "scanGate", "laneMarkers", "siren", "lockOn",
        "trafficLights", "edgeChase", "pulseGrid", "threshold",
        "bulletLights", "landingStrip", "ticker",
        # palette-shift primitives
        "paletteBars", "paletteChase", "colorRings", "shiftGrid",
        "hueSpiral", "paletteWipe",
    ] = "none"
    ink: RGB = (200, 200, 200)
    ink2: RGB = (40, 190, 70)
    lines: list[str] = Field(default_factory=list)
    # text: optional manifest font name, transparent overlay mode and layout
    font: str | None = None
    plate: bool = True
    valign: Literal["center", "top"] = "center"
    text_scale: int = 1
    text_gap: int = 2
    shadow: bool = True
    speed: float = 1.0
    scale: float = 1.0
    rows: int | None = None
    decay: bool = False
    darken: float = 0.70
    terms: int = 15
    freq_x: float = 1.0
    freq_y: float = 1.3
    phase: float = 0.0


class Transparent(BaseModel):
    """Per-op colour key: matching pixels are not composited.

    A pixel is transparent when it is within `tolerance` of one of
    `colours`, inside one of the inclusive per-channel `ranges`, or its
    luminance is inside `luma`. Use this on a paint op to punch its dark
    rock/crust pixels through to whatever was painted underneath.

    Set `as` to publish the keyed pixels as a named mask. `sample: "first"`
    freezes that mask at its first rendered frame and reuses it for every
    frame; the default `"live"` recomputes it per frame.
    """

    model_config = ConfigDict(populate_by_name=True)

    colours: list[RGB] = Field(default_factory=list)
    ranges: list[tuple[RGB, RGB]] = Field(default_factory=list)
    luma: tuple[float, float] | None = None
    tolerance: int = 0
    as_: str | None = Field(default=None, alias="as")
    sample: Literal["live", "first"] = "live"
    # which pixels a published mask marks: the keyed-out ones (default) or
    # the composited (opaque) pixels
    publish: Literal["keyed", "opaque"] = "keyed"

    @model_validator(mode="after")
    def _needs_a_key(self) -> "Transparent":
        if not self.colours and not self.ranges and self.luma is None:
            raise ValueError("transparent needs colours, ranges or luma")
        return self


class Paint(BaseModel):
    shape: Shape
    fill: Fill = Field(default_factory=Fill)
    border: Border | None = None
    # coloured distance bands applied after the border, in list order
    trim: list[Trim] = Field(default_factory=list)
    content: Content | None = None
    clip: Shape | None = None
    # colour-keyed pixels leave the layers underneath untouched
    transparent: Transparent | None = None
    # intersect this paint op with a named mask
    mask: str | None = None
    mask_invert: bool = False


class Bevel(BaseModel):
    strength: float = 0.06
    clamp: float = 10.0
    gap: float = 110.0


class BevelTiles(BaseModel):
    """Seamless diamond-tile bevel overlay (two diagonal groove profiles)."""
    period: int = 32
    offset_a: int = 16
    offset_b: int = 15
    base: float = 54.0
    strength: float = 1.0
    mask: str | None = None
    infill: float = 1.0
    outfill: float = 0.0
    grow: int = 0
    feather: int = 0


class GridTiles(BaseModel):
    """Seamless rectangular slab overlay with mitred highlights and grooves."""
    period_x: int = 64
    period_y: int = 32
    offset_x: int = 34
    offset_y: int = 19
    groove_x: int = 3
    groove_y: int = 4
    strength: float = 1.0


class HexTiles(BaseModel):
    """Seamless beveled hexagon + diamond lattice overlay."""
    period_x: int = 24
    period_y: int = 16
    offset_x: float = 0.0
    offset_y: float = 0.0
    groove: float = 0.6
    inner: float = 1.8
    outer: float = 2.9
    strength: float = 1.0
    highlight: float = 1.0
    shadow: float = 1.0


class Lines(BaseModel):
    width: int = 1
    shade: float = -22.0
    shade_dark: float = -14.0


class Grain(BaseModel):
    amount: float = 0.0
    clean_above: float = 232.0


class Blur(BaseModel):
    radius: int = 1
    passes: int = 1
    # named mask focus, same controls as glow: weights inside/outside the
    # mask boundary plus grow/feather shaping
    mask: str | None = None
    infill: float = 1.0
    outfill: float = 0.0
    grow: int = 0
    feather: int = 0


class Sharpen(BaseModel):
    amount: float = 0.6


class Tint(BaseModel):
    colour: RGB = (40, 80, 140)
    amount: float = 0.35


class Duotone(BaseModel):
    colour: RGB = (10, 20, 50)
    colour2: RGB = (220, 200, 120)


class Contrast(BaseModel):
    amount: float = 0.3


class Emboss(BaseModel):
    strength: float = 0.8


class Edges(BaseModel):
    threshold: float = 28.0
    colour: RGB = (220, 240, 255)


class Dither(BaseModel):
    levels: int = 4


class Vignette(BaseModel):
    amount: float = 0.55
    colour: RGB = (0, 0, 0)


class Shade(BaseModel):
    """Directional top/bottom fade toward a colour, over a fraction of height."""
    amount: float = 0.55
    falloff: float = 0.62
    power: float = 1.4
    colour: RGB = (0, 0, 0)
    edge: Literal["top", "bottom"] = "top"


class Glow(BaseModel):
    radius: int = 2
    amount: float = 0.5
    colour: RGB = (120, 180, 255)
    mask: str | None = None
    # weights applied inside / outside the mask (default = infill only)
    infill: float = 1.0
    outfill: float = 0.0
    grow: int = 0
    feather: int = 0
    # source brightness cutoff and falloff for the bloom
    threshold: float = 110.0
    falloff: float = 145.0


class Warp(BaseModel):
    amount: int = 4
    scale: float = 10.0
    seed: int = 0


class Relief(BaseModel):
    strength: float = 1.0
    angle: float = 45.0

class Striate(BaseModel):
    """Additive directional streaks over the existing surface."""
    amount: float = 10.0
    period: int = 8
    angle: float = 0.0
    scale: float = 0.4
    contrast: float = 1.0
    seed: int = 0

class Rays(BaseModel):
    """Straight radial energy veins with a soft glow and optional branches."""
    count: int = 16
    length: float = 110.0
    start: float = 0.0
    width: float = 1.0
    colour: RGB = (244, 44, 24)
    glow: RGB = (178, 22, 12)
    glow_radius: float = 3.5
    glow_amount: float = 0.6
    branch: float = 0.5
    jitter: float = 0.22
    falloff: float = 0.3
    origin: tuple[float, float] | None = None
    seed: int = 0


class Scanlines(BaseModel):
    """Darken periodic CRT scanline rows over the existing screen."""
    period: int = 2
    offset: int = 0
    amount: float = 0.14
    colour: RGB = (0, 0, 0)


class Starfield(BaseModel):
    """Scatter deterministic stars over the existing canvas (with flares)."""
    count: int = 400
    dim: RGB = (78, 88, 110)
    mid: RGB = (165, 180, 215)
    bright: RGB = (255, 255, 255)
    warm: RGB = (255, 225, 185)
    dim_share: float = 0.72
    mid_share: float = 0.25
    warm_share: float = 0.30
    flare_share: float = 0.20
    seed: int = 0


class Bezel(BaseModel):
    """Panel bezel lighting: diagonal falloff plus bright top-left edges."""
    strength: float = 0.14
    edge: int = 2
    highlight: float = 0.16
    highlight2: float = 0.07
    shadow: float = 0.08


class GlitchBand(BaseModel):
    """One horizontal tear band: rows y..y+height shifted by `shift` pixels."""
    y: int = 0
    height: int = 2
    shift: int = 3


class Glitch(BaseModel):
    """CRT/tape glitch: shift horizontal bands and tint their top edges."""
    bands: list[GlitchBand] = Field(default_factory=list)
    origin: tuple[float, float] | None = None
    radius: float = 0.0
    highlight: RGB = (100, 20, 14)
    highlight_amount: float = 0.35


class Shadow(BaseModel):
    """Ambient shadow cast outside a shape, fading over `distance` pixels."""
    shape: Shape = Field(default_factory=Shape)
    distance: int = 7
    amount: float = 0.42
    colour: RGB = (0, 0, 0)


class Feather(BaseModel):
    """Soften a shape's boundary: blend a band around its edge with a box blur."""
    shape: Shape = Field(default_factory=Shape)
    radius: int = 1
    width: int = 3
    amount: float = 0.65


class Soften(BaseModel):
    """Blend each pixel with its 4-neighbours (subtle softness)."""
    amount: float = 0.5
    passes: int = 1


class Source(BaseModel):
    """Exact palette-index bitmap from a bundled source file."""
    file: str
    width: int
    height: int
    offset_x: int = 0
    offset_y: int = 0
    wrap: bool = False
    # screen keeps black pixels transparent, for light overlays over a backdrop
    blend: Literal["replace", "screen"] = "replace"


class Cracks(BaseModel):
    amount: float = 0.8
    colour: RGB = (4, 4, 4)
    cells: int = 8
    seed: int = 0


class Veins(BaseModel):
    amount: float = 0.8
    colour: RGB = (240, 220, 140)
    cells: int = 8
    seed: int = 0


class Erode(BaseModel):
    amount: float = 0.35
    scale: float = 7.0
    seed: int = 0


class Oxide(BaseModel):
    amount: float = 0.5
    colour: RGB = (150, 70, 30)
    scale: float = 8.0
    seed: int = 0


class Speckle(BaseModel):
    amount: float = 0.12
    scale: float = 3.0
    light: RGB = (220, 220, 210)
    dark: RGB = (8, 8, 8)
    seed: int = 0


class Facet(BaseModel):
    cells: int = 9
    strength: float = 0.6
    seed: int = 0


class Rivets(BaseModel):
    spacing: int = 12
    size: int = 2
    colour: RGB = (150, 150, 145)
    shadow: RGB = (20, 20, 22)
    seed: int = 0


class Greeble(BaseModel):
    count: int = 18
    size: int = 5
    colour: RGB = (90, 90, 88)
    highlight: RGB = (190, 190, 180)
    seed: int = 0


class Explosion(BaseModel):
    """Animated sprite explosion / expanding shockwave ring.

    Writes RGB pixels and a transparent-pixel mask into the canvas; set the
    texture's ``alpha_index`` to key the empty pixels. ``colours`` is the
    palette ramp ordered from outer/coolest to inner/hottest.
    """

    kind: Literal["fireball", "ring"] = "fireball"
    colours: list[RGB] = Field(default_factory=lambda: [
        (40, 4, 8), (150, 20, 8), (230, 100, 20), (255, 200, 60),
        (255, 245, 205),
    ])
    radius: float = 0.50
    seed: int = 0
    particles: int = 36
    debris: int = 24
    cooling: float = 1.0
    scale: float = 1.0
    thickness: float = 0.30
    fade: float = 0.30
    curve: float = 1.30

    @field_validator("colours")
    @classmethod
    def _ramp_size(cls, value: list[RGB]) -> list[RGB]:
        if len(value) < 2:
            raise ValueError("explosion needs at least two colour stops")
        return value


class Spark(BaseModel):
    """Animated starburst muzzle flash / sparkle sprite.

    Writes RGB pixels and a transparent-pixel mask into the canvas; set the
    texture's ``alpha_index`` to key the empty pixels. ``colours`` runs from
    outer/coolest to inner/hottest.
    """

    colours: list[RGB] = Field(default_factory=lambda: [
        (255, 97, 4), (255, 200, 60), (255, 255, 240),
    ])
    rays: int = 10
    radius: float = 0.40
    core: float = 0.072
    style: Literal["pulse", "flash"] = "pulse"
    seed: int = 0

    @field_validator("colours")
    @classmethod
    def _ramp_size(cls, value: list[RGB]) -> list[RGB]:
        if len(value) < 2:
            raise ValueError("spark needs at least two colour stops")
        return value


class Shots(BaseModel):
    count: int = 6
    size: int = 5
    colour: RGB = (6, 4, 3)
    rim: RGB = (220, 210, 190)
    seed: int = 0


class Impact(BaseModel):
    """Wall damage: scorch/grime halo, crater core, chipped rim, splatter/pits."""
    count: int = 3
    size: float = 8.0
    colour: RGB = (10, 8, 7)
    rim: RGB = (205, 195, 175)
    dirt: RGB = (42, 34, 28)
    scorch: float = 0.55
    core: float = 0.85
    splat: float = 0.5
    pits: float = 0.35
    cracks: float = 0.3
    chipped: float = 0.55
    spread: float = 2.2
    angle: float = 0.0
    wrap: bool = True
    # anchor the first stamp at [x, y] in pixels; later stamps keep their
    # seed-derived offsets relative to it
    origin: tuple[float, float] | None = None
    seed: int = 0


class Scratches(BaseModel):
    count: int = 12
    length: int = 16
    colour: RGB = (220, 220, 210)
    seed: int = 0


class Stains(BaseModel):
    count: int = 4
    size: int = 12
    colour: RGB = (80, 10, 12)
    amount: float = 0.6
    seed: int = 0


class Blood(BaseModel):
    """Blood splatter: irregular splashes, radial streaks and droplets."""
    count: int = 1
    size: float = 7.0
    colour: RGB = (160, 8, 0)
    bright: RGB = (200, 8, 0)
    dark: RGB = (92, 0, 0)
    edge: RGB = (86, 32, 26)
    spread: float = 2.4
    splat: float = 0.8
    droplets: float = 0.8
    angle: float = 0.0
    wrap: bool = True
    # anchor the first stamp at [x, y] in pixels; later stamps keep their
    # seed-derived offsets relative to it
    origin: tuple[float, float] | None = None
    seed: int = 0


class Tile(BaseModel):
    blend: int = 8
    force: bool = False


class PaletteRamp(BaseModel):
    """Map the field's luminance onto a contiguous palette segment."""

    start: int = 0
    length: int = 16
    normalize: bool = True
    reverse: bool = False


class Tween(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    path: str
    from_value: float = Field(alias="from")
    to_value: float = Field(alias="to")
    duration: int = 0
    delay: int = 0
    ease: Literal["linear", "sine", "quad", "cubic", "step"] = "sine"
    loop: bool = True
    pingpong: bool = False


class PaletteShift(BaseModel):
    start: int = 0
    length: int = 256
    step: int = 1
    speed: float = 1.0
    direction: int = 1
    mode: Literal["cycle", "pingpong", "reflect"] = "cycle"
    rects: list[Rect] = Field(default_factory=list)


class Alpha(BaseModel):
    index: int = 255
    rects: list[Rect] = Field(default_factory=list)
    # punch alpha from a named mask (paint op name, transparent.as,
    # top-level masks, or @previous)
    mask: str | None = None
    mask_invert: bool = False


class OpBase(BaseModel):
    # optional stable name, used by tween paths and the editor
    name: str = ""


class PaintOp(OpBase):
    paint: Paint


class BevelOp(OpBase):
    bevel: Bevel


class BevelTilesOp(OpBase):
    bevelTiles: BevelTiles


class GridTilesOp(OpBase):
    gridTiles: GridTiles


class HexTilesOp(OpBase):
    hexTiles: HexTiles


class LinesOp(OpBase):
    lines: Lines


class GrainOp(OpBase):
    grain: Grain


class AlphaOp(OpBase):
    alpha: Alpha


class BlurOp(OpBase):
    blur: Blur


class SharpenOp(OpBase):
    sharpen: Sharpen


class TintOp(OpBase):
    tint: Tint


class DuotoneOp(OpBase):
    duotone: Duotone


class ContrastOp(OpBase):
    contrast: Contrast


class EmbossOp(OpBase):
    emboss: Emboss


class EdgesOp(OpBase):
    edges: Edges


class DitherOp(OpBase):
    dither: Dither


class VignetteOp(OpBase):
    vignette: Vignette


class ShadeOp(OpBase):
    shade: Shade


class GlowOp(OpBase):
    glow: Glow


class WarpOp(OpBase):
    warp: Warp


class ReliefOp(OpBase):
    relief: Relief

class StriateOp(OpBase):
    striate: Striate


class RaysOp(OpBase):
    rays: Rays


class ScanlinesOp(OpBase):
    scanlines: Scanlines


class GlitchOp(OpBase):
    glitch: Glitch


class StarfieldOp(OpBase):
    starfield: Starfield


class BezelOp(OpBase):
    bezel: Bezel


class ShadowOp(OpBase):
    shadow: Shadow


class FeatherOp(OpBase):
    feather: Feather

class SoftenOp(OpBase):
    soften: Soften


class SourceOp(OpBase):
    source: Source


class ReferenceOp(OpBase):
    """Splice another texture's effective op definitions at this position."""

    reference: str


class CracksOp(OpBase):
    cracks: Cracks


class VeinsOp(OpBase):
    veins: Veins


class ErodeOp(OpBase):
    erode: Erode


class OxideOp(OpBase):
    oxide: Oxide


class SpeckleOp(OpBase):
    speckle: Speckle


class FacetOp(OpBase):
    facet: Facet


class ShotsOp(OpBase):
    shots: Shots


class ImpactOp(OpBase):
    impact: Impact


class ScratchesOp(OpBase):
    scratches: Scratches


class StainsOp(OpBase):
    stains: Stains


class BloodOp(OpBase):
    blood: Blood


class TileOp(OpBase):
    tile: Tile


class PaletteRampOp(OpBase):
    paletteRamp: PaletteRamp


class PaletteShiftOp(OpBase):
    paletteShift: PaletteShift


class RivetsOp(OpBase):
    rivets: Rivets


class GreebleOp(OpBase):
    greeble: Greeble


class ExplosionOp(OpBase):
    explosion: Explosion


class SparkOp(OpBase):
    spark: Spark


Op = Annotated[
    Union[PaintOp, BevelOp, BevelTilesOp, GridTilesOp, HexTilesOp, LinesOp, GrainOp, AlphaOp, BlurOp, SharpenOp,
          TintOp, DuotoneOp, ContrastOp, EmbossOp, EdgesOp, DitherOp,
          VignetteOp, ShadeOp, GlowOp, WarpOp, ReliefOp, StriateOp, RaysOp,
          ScanlinesOp, SoftenOp, SourceOp, ReferenceOp,
          CracksOp, VeinsOp, ErodeOp,
          OxideOp, SpeckleOp, FacetOp, ShotsOp, ImpactOp, ScratchesOp, StainsOp,
          BloodOp, TileOp, PaletteShiftOp, PaletteRampOp, RivetsOp, GreebleOp,
          ExplosionOp, SparkOp],
    Field(discriminator=None),
]

# pydantic needs a discriminator key or a smart union; the keys are unique, so
# a left-to-right union is fine but we make it explicit for error messages.
OpUnion = Union[PaintOp, BevelOp, BevelTilesOp, GridTilesOp, HexTilesOp, LinesOp, GrainOp, AlphaOp, BlurOp,
                SharpenOp, TintOp, DuotoneOp, ContrastOp, EmbossOp, EdgesOp,
                DitherOp, VignetteOp, ShadeOp, GlowOp, WarpOp, ReliefOp, StriateOp,
                RaysOp, ScanlinesOp, GlitchOp, ShadowOp, FeatherOp,
                StarfieldOp, BezelOp, SoftenOp,
                SourceOp, ReferenceOp, CracksOp,
                VeinsOp, ErodeOp, OxideOp, SpeckleOp, FacetOp, ShotsOp, ImpactOp,
                ScratchesOp, StainsOp, BloodOp, TileOp, PaletteShiftOp, PaletteRampOp,
                RivetsOp, GreebleOp, ExplosionOp, SparkOp]


class DetectedLine(BaseModel):
    points: tuple[float, float, float, float]
    shade: float = -22.0


class Texture(BaseModel):
    """One named texture: frames sharing the same op list and seed."""

    name: str = ""
    # definition-only texture: skipped by render(), usable via reference ops
    virtual: bool = False
    frames: int = 1
    seed: str | None = None
    width: int | None = None
    height: int | None = None
    alpha_index: int | None = None
    # guide segments for the `lines` effect: [[x0,y0,x1,y1], ...]
    guides: list[tuple[float, float, float, float]] = Field(default_factory=list)
    ops: list[OpUnion] = Field(default_factory=list)
    # per-frame override op lists: a frame present here renders from its own
    # list instead of `ops` (copy-on-write; empty dict = fully procedural)
    frame_ops: dict[int, list[OpUnion]] = Field(default_factory=dict)
    # per-frame single-op overrides: frame -> {op index: replacement op};
    # applied on top of `ops` when the frame has no full `frame_ops` entry
    frame_patches: dict[int, dict[int, OpUnion]] = Field(default_factory=dict)
    # generic numeric tweens: path is relative to the texture object
    animate: list[Tween] = Field(default_factory=list)

    @field_validator("frames")
    @classmethod
    def _frames(cls, value: int) -> int:
        return max(1, value)


class Palette(BaseModel):
    file: str | None = None
    bits: int = 6
    colours: list[RGB] = Field(default_factory=list)

    @model_validator(mode="after")
    def _source(self) -> "Palette":
        if not self.file and not self.colours:
            raise ValueError("palette needs a file or inline colours")
        return self


class Canvas(BaseModel):
    width: int = 64
    height: int = 64


class Manifest(BaseModel):
    version: int = 1
    name: str = "untitled"
    canvas: Canvas = Field(default_factory=Canvas)
    palette: Palette
    # reusable named masks, shared by any texture
    masks: dict[str, MaskDef] = Field(default_factory=dict)
    # reusable bitmap fonts for content.text
    fonts: dict[str, FontDef] = Field(default_factory=dict)
    textures: dict[str, Texture] = Field(default_factory=dict)

    @model_validator(mode="after")
    def _names(self) -> "Manifest":
        for key, texture in self.textures.items():
            if not texture.name:
                texture.name = key
            if texture.width is None:
                texture.width = self.canvas.width
            if texture.height is None:
                texture.height = self.canvas.height
        return self
