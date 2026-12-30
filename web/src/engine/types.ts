// Manifest types. These mirror src/texgen/model.py exactly; `texgen schema`
// is the source of truth and this file is kept in step with it.

export type RGB = [number, number, number];

/** One entry of a weighted colour list: a colour plus how often it counts. */
export interface WeightedColour {
  colour: RGB;
  weight?: number;
}
export type Rect = [number, number, number, number];
export type Point = [number, number];

export type ShapeKind =
  | "whole" | "rect" | "chamfer" | "round" | "polygon" | "mask"
  | "ellipse" | "ring" | "regular" | "star" | "gear" | "cross" | "capsule"
  | "arch" | "diamond" | "triangle" | "hexagon" | "octagon" | "frame"
  | "grid" | "stripes" | "checker" | "waveplate" | "arrow" | "blob"
  | "chevron" | "tshape" | "lshape" | "ushape" | "hshape" | "semicircle"
  | "quarter" | "pentagon" | "heptagon" | "nonagon" | "decagon";
export type FillKind =
  | "flat" | "profile" | "brushed" | "plasma" | "none"
  | "checker" | "stripes" | "streaks" | "confetti" | "hazard" | "lattice" | "dots" | "grid" | "rings" | "radial" | "swirl"
  | "mottle" | "blobs" | "patchdict" | "quilt"
  | "noise" | "scanlines" | "carbon" | "hex" | "bricks" | "gradient"
  | "diamonds" | "waves" | "voronoi" | "circuit" | "halftone" | "camo"
  | "hologram" | "rock" | "lava" | "magma" | "ice" | "crystal" | "metal"
  | "rust" | "sand" | "marble" | "water" | "damage"
  | "paletteBands" | "colorPulse" | "mosaicShift" | "hatchFlow" | "dotWave"
  | "paletteNoise" | "panels" | "vent" | "pipes" | "grate" | "hexPlate"
  | "concrete" | "steel" | "brushedMetal" | "pulseWave" | "scanner" | "cobbles"
  | "masonry" | "rockFace" | "planet" | "lens" | "nebula";
export type BorderStyle =
  | "raised" | "inset" | "none" | "bevel" | "groove" | "ridge" | "outline"
  | "double" | "dashed" | "dotted" | "glow" | "gradient" | "notch";
export type ContentKind =
  | "none" | "text" | "glyphs" | "wave" | "bars" | "chart" | "keys"
  | "fire" | "static" | "broken" | "crest" | "window" | "camera" | "plasma"
  // animations
  | "rain" | "warp" | "orbit" | "pulse" | "heartbeat" | "equalizer"
  | "matrix" | "tunnel" | "ripple" | "sparkle" | "comet" | "bounce"
  | "spin" | "marquee" | "glitch" | "vortex" | "wavebars" | "waterfall"
  | "radar" | "fireflies"
  // screens
  | "terminal" | "dashboard" | "map" | "menu" | "login" | "barcode"
  | "gauge" | "score" | "compass" | "scope" | "telemetry" | "mail"
  | "chat" | "sheet" | "media" | "settings" | "status" | "countdown"
  | "progress" | "keypad"
  | "chevronWipe" | "groundLights" | "dangerStrobe" | "exitArrow" | "runway"
  | "beacon" | "chaseLights" | "warningTriangles" | "ladderLights"
  | "hazardTape" | "scanGate" | "laneMarkers" | "siren" | "lockOn"
  | "trafficLights" | "edgeChase" | "pulseGrid" | "threshold"
  | "bulletLights" | "landingStrip" | "ticker"
  | "paletteBars" | "paletteChase" | "colorRings" | "shiftGrid"
  | "hueSpiral" | "paletteWipe";

export interface Shape {
  kind: ShapeKind;
  rect?: Rect;
  corner?: number;
  radius?: number;
  points?: Point[];
  rects?: Rect[];
  ellipses?: Rect[];
  circles?: [number, number, number][];
  bits?: string | null;
  ref?: string | null;
  width?: number | null;
  height?: number | null;
  inset?: number;
  sides?: number;
  teeth?: number;
  depth?: number;
  thickness?: number;
  spacing?: number;
  waves?: number;
  amplitude?: number;
  angle?: number;
  power?: number;
  direction?: "up" | "down" | "left" | "right";
}

export interface Fill {
  kind: FillKind;
  colour?: RGB;
  colour2?: RGB;
  colour3?: RGB;
  stops?: [number, RGB][];
  brushed?: number;
  scale?: number;
  speed?: number;
  cells?: number;
  angle?: number;
  contrast?: number;
  octaves?: number;
  roughness?: number;
  warp?: number;
  terms?: number;
  freq_x?: number;
  freq_y?: number;
  phase?: number;
  offset_x?: number;
  offset_y?: number;
  seed?: number;
  mode?: "rgb" | "palette";
  palette?: { start?: number; length?: number; normalize?: boolean; reverse?: boolean };
  palette2?: { start?: number; length?: number; normalize?: boolean; reverse?: boolean };
  split?: number;
  duty?: number;
  /** pulseWave: source wave cycles across the canvas span */
  waves?: number;
  /** pulseWave: hot crest strength */
  peak?: number;
  /** pulseWave: linear angle wave or quadrant strobe */
  scan?: "linear" | "quadrant";
  /** pulseWave: per-frame brightness multipliers (empty = 1);
   *  scanner: per-frame normalised horizontal positions (empty = speed) */
  levels?: number[];
  /** scanner: wrap, bounce, or mirrored inward-scrolling repeats */
  motion?: "wrap" | "bounce" | "mirror";
  /** scanner: trailing echo length in pixels */
  trail?: number;
  /** scanner: repeat period for mirror mode (0 = box width) */
  tile?: number;
  /** scanner: flat orb core radius as a fraction of the orb radius */
  core?: number;
  /** scanner: orb brightness drop at the rim (1 = falls to zero) */
  falloff?: number;
  /** scanner: orb radial falloff curve exponent */
  power?: number;
  /** scanner: spacing in pixels between trailing echo copies */
  echo_step?: number;
  /** scanner: brightness multipliers for echo copies behind the orb */
  echo_levels?: number[];
  /** cobbles: site jitter as a fraction of the stone grid */
  jitter?: number;
  /** cobbles: repeat the stone grid seamlessly across the fill box */
  wrap?: boolean;
  /** cobbles: seam width as a fraction of the stone grid */
  seam?: number;
  /** masonry: mortar joint thickness in pixels */
  joint?: number;
  /** masonry: block width divided by course height (1 = square bricks) */
  aspect?: number;
  /** rockFace: hairline fracture threshold (0 = off) */
  crack?: number;
  /** rockFace: accent rim colour around secondary palette patches */
  accent?: RGB;
  /** rockFace: per-chunk planar facet shading strength (0..1) */
  facet?: number;
  /** directional light angle in screen degrees (0 = right, -124 = upper-left) */
  light_angle?: number | null;
  /** directional light floor brightness */
  light_ambient?: number;
  /** directional light strength toward the lit side */
  light_strength?: number;
  /** rock: directional relief shading from the height gradient */
  rock_relief?: number;
  /** rock: hairline crack threshold */
  rock_crack?: number;
  /** rock: how dark the hairline cracks get */
  rock_crack_amount?: number;
  /** rock: crack pattern scale relative to cells */
  rock_crack_scale?: number;
  colours?: (RGB | WeightedColour)[];
  /** confetti: second weighted palette for the region selected by split */
  colours2?: (RGB | WeightedColour)[];
  /** confetti: fraction of pixels that take a coarse lump colour instead */
  lump?: number;
  /** confetti: coarse lump cell size */
  lump_cells?: number;
  /** confetti: fraction of pixels that take a second, finer lump colour */
  lump2?: number;
  /** confetti: second lump cell size */
  lump2_cells?: number;
  /** confetti: shifts lump cell borders per row/column (0 = regular grid, 1 = full) */
  lump_jitter?: number;
  /** confetti: warp feature size as a multiple of the lump cell */
  lump_warp?: number;
  /** confetti: warp feature size for the second lump layer */
  lump2_warp?: number;
  /** confetti: neighbour-copy probability (Markov persistence) */
  markov?: number;
  /** confetti: measured colour-transition matrix (rows sum to 1) and its colours */
  transition?: number[][];
  transition_colours?: RGB[];
  /** confetti: per-pixel pick order, hashed noise or a balanced R2 sequence */
  sequence?: "hash" | "r2";
  /** confetti: render at NxN subpixels and box-downsample (single quantisation) */
  supersample?: number;
  /** mottle: fraction of pixels replaced by a local weighted dither */
  dither?: number;
  /** mottle: anisotropy of the fBm field, oriented by angle */
  stretch?: number;
  /** mottle: palette families selected by the smooth field (0/1 = off) */
  families?: number;
  /** blobs: interior speckle rate (dither the disc fill with the fine core) */
  blend?: number;
  /** patchdict: dictionary of patch_size x patch_size RGB tiles (row-major) */
  patches?: RGB[][];
  /** patchdict: the same tiles as palette indices (compact) */
  patch_indices?: number[][];
  patch_weights?: number[];
  patch_size?: number;
  /** patchdict: overlap with already-placed tiles and match it (quilting) */
  patch_overlap?: number;
  /** patchdict: number of best-matching candidates kept for the weighted pick */
  patch_topk?: number;
  /** patchdict: if the best seam SSD is this fraction of the runner-up, take it */
  patch_greedy?: number;
  /** quilt: restrict the pick to tiles that do not increase the palette-coverage error */
  patch_quota?: number;
  /** quilt: reject the picked tile when it merges more than this many pixels */
  patch_merge?: number;
  /** blobs: leave non-disc pixels unpainted (sentinel keyed by transparent) */
  coverage?: boolean;
  /** planet: cloud coverage (0..1) */
  cloud?: number;
  /** planet: polar ice caps */
  ice?: boolean;
  /** Animate this fill's bright areas toward colour2 without moving the
   *  dark/crust detail. 0 = static, 1 = full pulse. */
  pulse?: number;
}

export interface Border {
  width?: number;
  style?: BorderStyle;
  colour?: RGB;
  highlight?: RGB;
  shadow?: RGB;
  clip?: Rect;
}

/** A coloured distance band inside (`in`) or outside (`out`) a shape. */
export interface Trim {
  side?: "in" | "out";
  size?: number;
  colour?: RGB;
  style?: BorderStyle;
  highlight?: RGB;
  shadow?: RGB;
}

export interface FontDef {
  height?: number;
  first_char?: number;
  widths?: number[];
  bits?: string;
  spacing?: number;
}

export interface Content {
  kind: ContentKind;
  ink?: RGB;
  ink2?: RGB;
  lines?: string[];
  font?: string | null;
  plate?: boolean;
  valign?: "center" | "top";
  text_scale?: number;
  text_gap?: number;
  shadow?: boolean;
  speed?: number;
  scale?: number;
  rows?: number | null;
  decay?: boolean;
  darken?: number;
  terms?: number;
  freq_x?: number;
  freq_y?: number;
  phase?: number;
}

export interface Transparent {
  colours?: RGB[];
  ranges?: [RGB, RGB][];
  luma?: [number, number] | null;
  tolerance?: number;
  /** publish the keyed pixels as a named mask */
  as?: string | null;
  /** "first" freezes the mask at frame 0; "live" recomputes per frame */
  sample?: "live" | "first";
  /** which pixels a published mask marks: keyed-out or composited */
  publish?: "keyed" | "opaque";
}

export interface Glow {
  radius?: number;
  amount?: number;
  colour?: RGB;
  mask?: string | null;
  /** weights applied inside / outside the mask (default = infill only) */
  infill?: number;
  outfill?: number;
  grow?: number;
  feather?: number;
  threshold?: number;
  falloff?: number;
}

export interface Explosion {
  kind?: "fireball" | "ring";
  /** palette ramp from outer/coolest to inner/hottest */
  colours?: RGB[];
  radius?: number;
  seed?: number;
  particles?: number;
  debris?: number;
  cooling?: number;
  scale?: number;
  thickness?: number;
  fade?: number;
  curve?: number;
}

export interface Spark {
  /** palette ramp from outer/coolest to inner/hottest */
  colours?: RGB[];
  rays?: number;
  radius?: number;
  core?: number;
  style?: "pulse" | "flash";
  seed?: number;
}

export interface Paint {
  shape: Shape;
  fill?: Fill;
  border?: Border | null;
  // distance bands applied after the border, in list order
  trim?: Trim[];
  content?: Content | null;
  clip?: Shape | null;
  // colour-keyed pixels leave the layers underneath untouched
  transparent?: Transparent | null;
  // intersect this paint op with a named mask
  mask?: string | null;
  mask_invert?: boolean;
}

export type Op = (
  | { paint: Paint }
  | { bevel: { strength?: number; clamp?: number; gap?: number } }
  | { bevelTiles: { period?: number; offset_a?: number; offset_b?: number;
                    base?: number; strength?: number; mask?: string | null;
                    infill?: number; outfill?: number; grow?: number;
                    feather?: number } }
  | { gridTiles: { period_x?: number; period_y?: number; offset_x?: number;
                   offset_y?: number; groove_x?: number; groove_y?: number;
                   strength?: number } }
  | { hexTiles: { period_x?: number; period_y?: number; offset_x?: number;
                  offset_y?: number; groove?: number; inner?: number;
                  outer?: number; strength?: number; highlight?: number;
                  shadow?: number } }
  | { lines: { width?: number; shade?: number; shade_dark?: number } }
  | { grain: { amount?: number; clean_above?: number } }
  | { alpha: { index?: number; rects?: Rect[]; mask?: string | null;
               mask_invert?: boolean } }
  | { blur: { radius?: number; passes?: number; mask?: string | null;
              infill?: number; outfill?: number; grow?: number; feather?: number } }
  | { sharpen: { amount?: number } }
  | { tint: { colour?: RGB; amount?: number } }
  | { duotone: { colour?: RGB; colour2?: RGB } }
  | { contrast: { amount?: number } }
  | { emboss: { strength?: number } }
  | { edges: { threshold?: number; colour?: RGB } }
  | { dither: { levels?: number } }
  | { vignette: { amount?: number; colour?: RGB } }
  | { shade: { amount?: number; falloff?: number; power?: number;
               colour?: RGB; edge?: "top" | "bottom" } }
  | { glow: Glow }
  | { warp: { amount?: number; scale?: number; seed?: number } }
  | { relief: { strength?: number; angle?: number } }
  | { striate: { amount?: number; period?: number; angle?: number;
               scale?: number; contrast?: number; seed?: number } }
  | { rays: { count?: number; length?: number; start?: number; width?: number;
              colour?: RGB; glow?: RGB; glow_radius?: number;
              glow_amount?: number; branch?: number; jitter?: number;
              falloff?: number; origin?: [number, number] | null; seed?: number } }
  | { scanlines: { period?: number; offset?: number; amount?: number;
                   colour?: RGB } }
  | { glitch: { bands?: { y: number; height?: number; shift?: number }[];
                origin?: [number, number] | null; radius?: number;
                highlight?: RGB; highlight_amount?: number } }
  | { shadow: { shape: Shape; distance?: number; amount?: number;
                colour?: RGB } }
  | { feather: { shape: Shape; radius?: number; width?: number;
                 amount?: number } }
  | { starfield: { count?: number; dim?: RGB; mid?: RGB; bright?: RGB;
                   warm?: RGB; dim_share?: number; mid_share?: number;
                   warm_share?: number; flare_share?: number; seed?: number } }
  | { bezel: { strength?: number; edge?: number; highlight?: number;
               highlight2?: number; shadow?: number } }
  | { source: { file: string; width: number; height: number;
               offset_x?: number; offset_y?: number; wrap?: boolean;
               blend?: "replace" | "screen" } }
  | { reference: string }
  | { soften: { amount?: number; passes?: number } }
  | { cracks: { amount?: number; colour?: RGB; cells?: number; seed?: number } }
  | { veins: { amount?: number; colour?: RGB; cells?: number; seed?: number } }
  | { erode: { amount?: number; scale?: number; seed?: number } }
  | { oxide: { amount?: number; colour?: RGB; scale?: number; seed?: number } }
  | { speckle: { amount?: number; scale?: number; light?: RGB; dark?: RGB; seed?: number } }
  | { facet: { cells?: number; strength?: number; seed?: number } }
  | { shots: { count?: number; size?: number; colour?: RGB; rim?: RGB; seed?: number } }
  | { impact: { count?: number; size?: number; colour?: RGB; rim?: RGB;
                dirt?: RGB; scorch?: number; core?: number; splat?: number;
                pits?: number; cracks?: number; chipped?: number;
                spread?: number; angle?: number; wrap?: boolean;
                origin?: [number, number] | null; seed?: number } }
  | { scratches: { count?: number; length?: number; colour?: RGB; seed?: number } }
  | { stains: { count?: number; size?: number; colour?: RGB; amount?: number; seed?: number } }
  | { blood: { count?: number; size?: number; colour?: RGB; bright?: RGB;
               dark?: RGB; edge?: RGB; spread?: number; splat?: number;
               droplets?: number; angle?: number; wrap?: boolean;
               origin?: [number, number] | null; seed?: number } }
  | { tile: { blend?: number; force?: boolean } }
  | { paletteShift: { start?: number; length?: number; step?: number;
                      speed?: number; direction?: number;
                      mode?: "cycle" | "pingpong" | "reflect"; rects?: Rect[] } }
  | { paletteRamp: { start?: number; length?: number;
                     normalize?: boolean; reverse?: boolean } }
  | { rivets: { spacing?: number; size?: number; colour?: RGB;
                shadow?: RGB; seed?: number } }
  | { greeble: { count?: number; size?: number; colour?: RGB;
                 highlight?: RGB; seed?: number } }
  | { explosion: Explosion }
  | { spark: Spark }
) & { name?: string };

export interface Tween {
  path: string;
  from: number;
  to: number;
  duration?: number;
  delay?: number;
  ease?: "linear" | "sine" | "quad" | "cubic" | "step";
  loop?: boolean;
  pingpong?: boolean;
}

export interface Texture {
  name: string;
  /** definition-only texture: skipped by renderManifest(), usable via reference ops */
  virtual?: boolean;
  frames?: number;
  seed?: string | null;
  width?: number | null;
  height?: number | null;
  alpha_index?: number | null;
  guides?: [number, number, number, number][];
  ops?: Op[];
  // per-frame override op lists: a frame present here renders from its own
  // list instead of `ops` (copy-on-write; absent = fully procedural)
  frame_ops?: Record<string, Op[]>;
  // per-frame single-op overrides: frame -> { op index: replacement op };
  // applied on top of `ops` when the frame has no full frame_ops entry
  frame_patches?: Record<string, Record<string, Op>>;
  // generic numeric tweens; paths are relative to this texture
  animate?: Tween[];
}

export interface MaskDef {
  width?: number | null;
  height?: number | null;
  rects?: Rect[];
  ellipses?: Rect[];
  circles?: [number, number, number][];
  bits?: string | null;
  ref?: string | null;
  inset?: number;
}

export interface Manifest {
  version: number;
  name: string;
  canvas: { width: number; height: number };
  palette: { file?: string; bits?: number; colours?: RGB[] };
  masks?: Record<string, MaskDef>;
  fonts?: Record<string, FontDef>;
  textures: Record<string, Texture>;
}

export interface Rendered {
  name: string;
  width: number;
  height: number;
  alphaIndex: number | null;
  frames: Uint8Array[];
  /** named masks, one 0/255 bitmap per frame */
  masks?: Record<string, Uint8Array[]>;
}
