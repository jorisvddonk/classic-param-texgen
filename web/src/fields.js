// Small helpers shared by the inspector components.

export function nearest(colours, rgb, bits = 6) {
  // palette entries are stored at the declared bit depth; compare like with
  // like and return an 8-bit colour for CSS
  const max = (1 << bits) - 1;
  const scale = max / 255;
  const target = [rgb[0] * scale, rgb[1] * scale, rgb[2] * scale];
  let best = 0, bestD = Infinity;
  for (let i = 0; i < colours.length; i++) {
    const c = colours[i];
    const d = (c[0] - target[0]) ** 2 + (c[1] - target[1]) ** 2
            + (c[2] - target[2]) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  const display = colours[best].map(v => Math.min(255, Math.round(v / scale)));
  return { index: best, colour: display, distance: Math.sqrt(bestD) / scale };
}

export function css(rgb) {
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}

const alpha = list => [...list].sort((a, b) =>
  a.toLowerCase().localeCompare(b.toLowerCase()));

export const SHAPES = alpha([
  "whole", "rect", "chamfer", "round", "polygon", "mask",
  "ellipse", "ring", "regular", "star", "gear", "cross", "capsule", "arch",
  "diamond", "triangle", "hexagon", "octagon", "frame", "grid", "stripes",
  "checker", "waveplate", "arrow", "blob", "chevron", "tshape", "lshape",
  "ushape", "hshape", "semicircle", "quarter", "pentagon", "heptagon",
  "nonagon", "decagon",
]);
export const FILLS = alpha([
  "flat", "profile", "brushed", "plasma", "none",
  "checker", "stripes", "streaks", "confetti", "hazard", "lattice", "dots",
  "grid", "rings", "radial", "swirl", "mottle", "blobs", "patchdict", "quilt",
  "noise", "scanlines", "carbon", "hex", "bricks", "gradient", "diamonds",
  "waves", "voronoi", "circuit", "halftone", "camo", "hologram", "rock",
  "lava", "magma", "ice", "crystal", "metal", "rust", "sand", "marble",
  "water", "damage", "paletteBands", "colorPulse", "mosaicShift", "hatchFlow",
  "dotWave", "paletteNoise", "panels", "vent", "pipes", "grate", "hexPlate",
  "concrete", "steel", "brushedMetal", "pulseWave", "scanner", "cobbles",
  "masonry", "rockFace", "planet", "lens", "nebula",
]);
export const CONTENT = alpha([
  "none", "text", "glyphs", "wave", "bars", "chart", "keys", "fire",
  "static", "broken", "crest", "window", "camera", "plasma",
  "rain", "warp", "orbit", "pulse", "heartbeat", "equalizer", "matrix",
  "tunnel", "ripple", "sparkle", "comet", "bounce", "spin", "marquee",
  "glitch", "vortex", "wavebars", "waterfall", "radar", "fireflies",
  "terminal", "dashboard", "map", "menu", "login", "barcode", "gauge",
  "score", "compass", "scope", "telemetry", "mail", "chat", "sheet",
  "media", "settings", "status", "countdown", "progress", "keypad",
  "chevronWipe", "groundLights", "dangerStrobe", "exitArrow", "runway",
  "beacon", "chaseLights", "warningTriangles", "ladderLights", "hazardTape",
  "scanGate", "laneMarkers", "siren", "lockOn", "trafficLights", "edgeChase",
  "pulseGrid", "threshold", "bulletLights", "landingStrip", "ticker",
  "paletteBars", "paletteChase", "colorRings", "shiftGrid", "hueSpiral",
  "paletteWipe",
]);
export const STYLES = alpha(["raised", "inset", "none"]);
export const BORDER_STYLES = alpha(["raised", "inset", "none", "bevel", "groove",
  "ridge", "outline", "double", "dashed", "dotted", "glow", "gradient",
  "notch"]);
export const TRIM_STYLES = alpha(["raised", "inset", "none", "bevel", "groove",
  "ridge", "outline", "double", "dashed", "dotted", "glow", "gradient",
  "pulse"]);
export const DIRECTIONS = alpha(["right", "left", "up", "down"]);

export const OPS = alpha([
  "paint", "bevel", "bevelTiles", "gridTiles", "hexTiles", "lines", "grain",
  "alpha", "blur", "soften", "sharpen", "tint", "duotone", "contrast",
  "emboss", "edges", "dither", "vignette", "shade", "glow", "warp", "relief",
  "striate", "rays", "scanlines", "glitch", "shadow", "feather", "starfield",
  "bezel", "source", "reference", "cracks", "veins", "erode", "oxide",
  "speckle", "facet", "shots", "impact", "scratches", "stains", "blood",
  "tile", "paletteShift", "paletteRamp", "rivets", "greeble", "explosion",
  "spark",
]);

// Human labels for manifest keys. The raw key stays in the tooltip so the
// mapping to documentation is obvious.
export const LABELS = {
  frames: "frames",
  virtual: "definition only",
  reference: "texture",
  seed: "seed",
  width: "width",
  height: "height",
  alpha_index: "transparent index",
  guides: "guide lines",
  kind: "type",
  colour: "colour",
  colour2: "colour 2",
  colour3: "colour 3",
  accent: "accent colour",
  stops: "gradient",
  brushed: "grain",
  ink: "screen colour",
  ink2: "text colour",
  lines: "lines",
  speed: "speed",
  rows: "line count",
  decay: "decay to static",
  strength: "strength",
  clamp: "max shift",
  gap: "ignore jumps over",
  amount: "amount",
  clean_above: "keep bright above",
  shade: "shade",
  shade_dark: "shade on dark",
  index: "index",
  rects: "rectangles",
  points: "points",
  rect: "rectangle",
  corner: "corner cut",
  radius: "radius",
  inset: "inset",
  style: "style",
  trim: "edge trims",
  side: "side",
  size: "size",
  highlight: "highlight",
  highlight2: "second highlight",
  shadow: "shadow",
  clip: "clip",
  cloud: "cloud cover",
  ice: "polar ice",
  mode: "mode",
  motion: "travel",
  scan: "scan mode",
  sequence: "pick order",
  sample: "sample",
  publish: "publish",
  valign: "vertical align",
  edge: "edge",
  blend: "blend",
  tile: "repeat tile",
  trail: "trail",
  core: "core size",
  falloff: "falloff",
  power: "power",
  echo_step: "echo spacing",
  echo_levels: "echo levels",
  bands: "tear bands",
  origin: "origin",
  distance: "distance",
  feather: "feather",
  count: "count",
  dim: "dim stars",
  mid: "mid stars",
  bright: "bright stars",
  warm: "warm stars",
  dim_share: "dim share",
  mid_share: "mid share",
  warm_share: "warm share",
  flare_share: "flare share",
  glow: "glow colour",
  glow_radius: "glow radius",
  glow_amount: "glow amount",
  highlight_amount: "highlight amount",
  branch: "branching",
  jitter: "jitter",
  spread: "spread",
  splat: "splat",
  droplets: "droplets",
  dark: "dark colour",
  light: "light colour",
  rim: "rim colour",
  dirt: "dirt colour",
  scorch: "scorch",
  chipped: "chipped",
  pits: "pits",
  cracks: "cracks",
  base: "base brightness",
  offset: "row offset",
  offset_a: "offset A",
  offset_b: "offset B",
  offset_x: "X offset",
  offset_y: "Y offset",
  period: "period",
  period_x: "X period",
  period_y: "Y period",
  groove: "groove width",
  groove_x: "X groove",
  groove_y: "Y groove",
  inner: "inner band",
  outer: "outer band",
  force: "force",
  normalize: "normalize",
  reverse: "reverse",
  start: "start",
  length: "length",
  step: "step",
  direction: "direction",
  ref: "mask reference",
  mask: "mask",
  mask_invert: "invert mask",
  wrap: "wrap",
  normal: "normal",
  scale: "scale",
  cells: "cells",
  angle: "angle",
  contrast: "contrast",
  octaves: "octaves",
  roughness: "roughness",
  warp: "warp",
  terms: "terms",
  freq_x: "X frequency",
  freq_y: "Y frequency",
  phase: "phase",
  waves: "waves",
  peak: "peak",
  levels: "levels",
  depth: "depth",
  thickness: "thickness",
  spacing: "spacing",
  amplitude: "amplitude",
  sides: "sides",
  teeth: "teeth",
};

export function pretty(label) {
  return LABELS[label] ?? label;
}
