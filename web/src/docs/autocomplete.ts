// Completion pools and lookup helpers for the live JSON5 editor.

// ------------------------------------------------------------- autocomplete ----

const AUTO_KEYS = [
  "accent", "alpha", "alpha_index", "amount", "amplitude", "angle", "animate", "as", "aspect",
  "bands", "base", "bevel", "bevelTiles", "bezel", "bits", "blend", "blood", "blur", "border",
  "branch", "bright", "brushed", "canvas", "cells", "chipped", "circles", "clamp", "clean_above",
  "clip", "cloud", "colour", "colour2", "colour3", "colours", "colours2", "content", "contrast",
  "cooling", "core", "corner", "count", "coverage", "crack", "cracks", "curve", "dark", "darken",
  "debris", "decay", "delay", "depth", "dim", "dim_share", "direction", "dirt", "distance",
  "dither", "droplets", "duotone", "duration", "duty", "ease", "echo_levels", "echo_step",
  "edge", "edges", "ellipses", "emboss", "erode", "explosion", "facet", "fade", "falloff",
  "families", "feather", "file", "fill", "first_char", "flare_share", "font", "fonts", "force",
  "frame_ops", "frame_patches", "frames", "freq_x", "freq_y", "from", "from_value", "gap",
  "glitch", "glow", "glow_amount", "glow_radius", "grain", "greeble", "gridTiles", "groove",
  "groove_x", "groove_y", "grow", "guides", "height", "hexTiles", "highlight", "highlight2",
  "highlight_amount", "ice", "impact", "index", "infill", "ink", "ink2", "inner", "inset",
  "jitter", "joint", "kind", "length", "levels", "light", "light_ambient", "light_angle",
  "light_strength", "lines", "loop", "luma", "lump", "lump2", "lump2_cells", "lump2_warp",
  "lump_cells", "lump_jitter", "lump_warp", "markov", "mask", "mask_invert", "masks", "mid",
  "mid_share", "mode", "motion", "name", "normalize", "octaves", "offset", "offset_a",
  "offset_b", "offset_x", "offset_y", "ops", "origin", "outer", "outfill", "oxide", "paint",
  "palette", "palette2", "paletteRamp", "paletteShift", "particles", "passes", "patch_greedy",
  "patch_indices", "patch_merge", "patch_overlap", "patch_quota", "patch_size", "patch_topk",
  "patch_weights", "patches", "path", "peak", "period", "period_x", "period_y", "phase",
  "pingpong", "pits", "plate", "points", "power", "publish", "pulse", "radius", "ranges", "rays",
  "rect", "rects", "ref", "reference", "relief", "reverse", "rim", "rivets", "rock_crack",
  "rock_crack_amount", "rock_crack_scale", "rock_relief", "roughness", "rows", "sample", "scale",
  "scan", "scanlines", "scorch", "scratches", "seam", "seed", "sequence", "shade", "shade_dark",
  "shadow", "shape", "sharpen", "shift", "shots", "side", "sides", "size", "soften", "source",
  "spacing", "spark", "speckle", "speed", "splat", "split", "spread", "stains", "starfield",
  "start", "step", "stops", "strength", "stretch", "striate", "style", "supersample", "teeth",
  "terms", "text_gap", "text_scale", "textures", "thickness", "threshold", "tile", "tint", "to",
  "to_value", "tolerance", "trail", "transition", "transition_colours", "transparent", "trim",
  "valign", "veins", "version", "vignette", "virtual", "warm", "warm_share", "warp", "waves",
  "weight", "width", "widths", "wrap", "y",
];

const AUTO_SHAPES = [
  "arch", "arrow", "blob", "capsule", "chamfer", "checker", "chevron", "cross", "decagon",
  "diamond", "ellipse", "frame", "gear", "grid", "heptagon", "hexagon", "hshape", "lshape",
  "mask", "nonagon", "octagon", "pentagon", "polygon", "quarter", "rect", "regular", "ring",
  "round", "semicircle", "star", "stripes", "triangle", "tshape", "ushape", "waveplate", "whole",
];

const AUTO_FILLS = [
  "blobs", "bricks", "brushed", "brushedMetal", "camo", "carbon", "checker", "circuit",
  "cobbles", "colorPulse", "concrete", "confetti", "crystal", "damage", "diamonds", "dots",
  "dotWave", "flat", "gradient", "grate", "grid", "halftone", "hatchFlow", "hazard", "hex",
  "hexPlate", "hologram", "ice", "lattice", "lava", "lens", "magma", "marble", "masonry",
  "metal", "mosaicShift", "mottle", "nebula", "noise", "none", "paletteBands", "paletteNoise",
  "panels", "patchdict", "pipes", "planet", "plasma", "profile", "pulseWave", "quilt", "radial",
  "rings", "rock", "rockFace", "rust", "sand", "scanlines", "scanner", "steel", "streaks",
  "stripes", "swirl", "vent", "voronoi", "water", "waves",
];

const AUTO_CONTENT = [
  "barcode", "bars", "beacon", "bounce", "broken", "bulletLights", "camera", "chart",
  "chaseLights", "chat", "chevronWipe", "colorRings", "comet", "compass", "countdown", "crest",
  "dangerStrobe", "dashboard", "edgeChase", "equalizer", "exitArrow", "fire", "fireflies",
  "gauge", "glitch", "glyphs", "groundLights", "hazardTape", "heartbeat", "hueSpiral", "keypad",
  "keys", "ladderLights", "landingStrip", "laneMarkers", "lockOn", "login", "mail", "map",
  "marquee", "matrix", "media", "menu", "none", "orbit", "paletteBars", "paletteChase",
  "paletteWipe", "plasma", "progress", "pulse", "pulseGrid", "radar", "rain", "ripple", "runway",
  "scanGate", "scope", "score", "settings", "sheet", "shiftGrid", "siren", "sparkle", "spin",
  "static", "status", "telemetry", "terminal", "text", "threshold", "ticker", "trafficLights",
  "tunnel", "vortex", "warningTriangles", "warp", "waterfall", "wave", "wavebars", "window",
];

const AUTO_OPS = [
  "alpha", "bevel", "bevelTiles", "bezel", "blood", "blur", "contrast", "cracks", "dither",
  "duotone", "edges", "emboss", "erode", "explosion", "facet", "feather", "glitch", "glow",
  "grain", "greeble", "gridTiles", "hexTiles", "impact", "lines", "oxide", "paint",
  "paletteRamp", "paletteShift", "rays", "reference", "relief", "rivets", "scanlines",
  "scratches", "shade", "shadow", "sharpen", "shots", "soften", "source", "spark", "speckle",
  "stains", "starfield", "striate", "tile", "tint", "veins", "vignette", "warp",
];


const AUTO_BORDER_STYLES = [
  "bevel", "dashed", "dotted", "double", "glow", "gradient", "groove",
  "inset", "none", "notch", "outline", "raised", "ridge",
];

const AUTO_TRIM_STYLES = [
  "bevel", "dashed", "dotted", "double", "glow", "gradient", "groove",
  "inset", "none", "outline", "pulse", "raised", "ridge",
];

const AUTO_STYLES = [...new Set([...AUTO_BORDER_STYLES, ...AUTO_TRIM_STYLES])]
  .sort((a, b) => a.localeCompare(b));

const AUTO_VALUES: Record<string, string[]> = {
  kind: [...new Set([...AUTO_SHAPES, ...AUTO_FILLS, ...AUTO_CONTENT,
                     "fireball", "ring"])],
  style: AUTO_STYLES,
  side: ["in", "out"],
  mode: ["cycle", "pingpong", "reflect"],
  motion: ["bounce", "mirror", "wrap"],
  scan: ["linear", "quadrant"],
  sequence: ["hash", "r2"],
  sample: ["first", "live"],
  publish: ["keyed", "opaque"],
  valign: ["center", "top"],
  edge: ["bottom", "top"],
  blend: ["replace", "screen"],
  ease: ["cubic", "linear", "quad", "sine", "step"],
  direction: ["down", "left", "right", "up"],
  decay: ["true", "false"],
  brushed: ["0", "0.02", "0.05", "0.1", "0.2"],
};

const KEY_POOLS: Record<string, string[]> = {
  ops: AUTO_OPS,
  shape: ["kind", "rect", "corner", "radius", "points", "rects", "ellipses",
          "circles", "bits", "ref", "width", "height", "inset", "sides",
          "teeth", "depth", "thickness", "spacing", "waves", "amplitude",
          "angle", "power", "direction"],
  fill: ["kind", "colour", "colour2", "colour3", "stops", "brushed", "scale",
         "speed", "cells", "angle", "contrast", "octaves", "roughness",
         "warp", "terms", "freq_x", "freq_y", "phase", "offset_x", "offset_y",
         "seed", "pulse", "mode", "palette", "palette2", "split", "duty",
         "waves", "peak", "scan", "levels", "motion", "trail", "tile", "core",
         "falloff", "power", "echo_step", "echo_levels", "jitter", "seam",
         "wrap", "joint", "aspect", "crack", "accent", "facet", "colours",
         "colours2", "lump", "lump_cells", "lump2", "lump2_cells",
         "lump_jitter", "lump_warp", "lump2_warp", "markov", "transition",
         "transition_colours", "sequence", "supersample", "dither", "stretch",
         "families", "blend", "coverage", "cloud", "ice", "patches",
         "patch_indices", "patch_weights", "patch_size", "patch_overlap",
         "patch_topk", "patch_greedy", "patch_quota", "patch_merge",
         "light_angle", "light_ambient", "light_strength", "rock_relief",
         "rock_crack", "rock_crack_amount", "rock_crack_scale"],
  content: ["kind", "ink", "ink2", "lines", "font", "plate", "valign",
            "text_scale", "text_gap", "shadow", "speed", "scale", "rows",
            "decay", "darken", "terms", "freq_x", "freq_y", "phase"],
  border: ["width", "style", "colour", "highlight", "shadow", "clip"],
  trim: ["side", "size", "colour", "style", "highlight", "shadow"],
  paint: ["shape", "fill", "border", "trim", "content", "clip", "transparent",
          "mask", "mask_invert"],
  transparent: ["colours", "ranges", "luma", "tolerance", "as", "sample",
                "publish"],
  glow: ["radius", "amount", "colour", "mask", "infill", "outfill", "grow",
         "feather", "threshold", "falloff"],
  blur: ["radius", "passes", "mask", "infill", "outfill", "grow", "feather"],
  alpha: ["index", "rects", "mask", "mask_invert"],
  bevel: ["strength", "clamp", "gap"],
  bevelTiles: ["period", "offset_a", "offset_b", "base", "strength", "mask",
               "infill", "outfill", "grow", "feather"],
  gridTiles: ["period_x", "period_y", "offset_x", "offset_y", "groove_x",
              "groove_y", "strength"],
  hexTiles: ["period_x", "period_y", "offset_x", "offset_y", "groove",
             "inner", "outer", "strength", "highlight", "shadow"],
  shade: ["amount", "falloff", "power", "colour", "edge"],
  rays: ["count", "length", "start", "width", "colour", "glow", "glow_radius",
         "glow_amount", "branch", "jitter", "falloff", "origin", "seed"],
  scanlines: ["period", "offset", "amount", "colour"],
  glitch: ["bands", "origin", "radius", "highlight", "highlight_amount"],
  shadow: ["shape", "distance", "amount", "colour"],
  feather: ["shape", "radius", "width", "amount"],
  starfield: ["count", "dim", "mid", "bright", "warm", "dim_share",
              "mid_share", "warm_share", "flare_share", "seed"],
  bezel: ["strength", "edge", "highlight", "highlight2", "shadow"],
  soften: ["amount", "passes"],
  striate: ["amount", "period", "angle", "scale", "contrast", "seed"],
  source: ["file", "width", "height", "offset_x", "offset_y", "wrap", "blend"],
  cracks: ["amount", "colour", "cells", "seed"],
  veins: ["amount", "colour", "cells", "seed"],
  erode: ["amount", "scale", "seed"],
  oxide: ["amount", "colour", "scale", "seed"],
  speckle: ["amount", "scale", "light", "dark", "seed"],
  facet: ["cells", "strength", "seed"],
  shots: ["count", "size", "colour", "rim", "seed"],
  impact: ["count", "size", "colour", "rim", "dirt", "scorch", "core",
           "splat", "pits", "cracks", "chipped", "spread", "angle", "wrap",
           "origin", "seed"],
  scratches: ["count", "length", "colour", "seed"],
  stains: ["count", "size", "colour", "amount", "seed"],
  blood: ["count", "size", "colour", "bright", "dark", "edge", "spread",
          "splat", "droplets", "angle", "wrap", "origin", "seed"],
  tile: ["blend", "force"],
  paletteRamp: ["start", "length", "normalize", "reverse"],
  paletteShift: ["start", "length", "step", "speed", "direction", "mode",
                 "rects"],
  rivets: ["spacing", "size", "colour", "shadow", "seed"],
  greeble: ["count", "size", "colour", "highlight", "seed"],
  explosion: ["kind", "colours", "radius", "seed", "particles", "debris",
              "cooling", "scale", "thickness", "fade", "curve"],
  spark: ["colours", "rays", "radius", "core", "style", "seed"],
  paletteRampDef: ["start", "length", "normalize", "reverse"],
  texture: ["frames", "virtual", "seed", "width", "height", "alpha_index",
            "guides", "ops", "frame_ops", "frame_patches", "animate"],
  manifest: ["version", "name", "canvas", "palette", "masks", "fonts",
             "textures"],
};

function poolForContext(context: string): string[] {
  return KEY_POOLS[context] ?? AUTO_KEYS;
}

function kindPool(path: string[]): string[] {
  const near = [...path].reverse().find(key =>
    ["shape", "clip", "fill", "content", "explosion"].includes(key));
  if (near === "fill") return AUTO_FILLS;
  if (near === "shape" || near === "clip") return AUTO_SHAPES;
  if (near === "content") return AUTO_CONTENT;
  if (near === "explosion") return ["fireball", "ring"];
  return [...new Set([...AUTO_SHAPES, ...AUTO_FILLS, ...AUTO_CONTENT,
                      "fireball", "ring"])];
}

function completionPool(kind: "key" | "value", key: string,
                        path: string[]): string[] {
  if (kind === "key") {
    const near = [...path].reverse().find(entry => entry in KEY_POOLS);
    return poolForContext(near ?? "");
  }
  if (key === "kind") return kindPool(path);
  if (key === "style") {
    if (path.includes("spark")) return ["flash", "pulse"];
    if (path.includes("trim")) return AUTO_TRIM_STYLES;
    if (path.includes("border")) return AUTO_BORDER_STYLES;
    return AUTO_STYLES;
  }
  if (key === "mode") {
    if (path.includes("paletteShift"))
      return ["cycle", "pingpong", "reflect"];
    if (path.includes("fill")) return ["palette", "rgb"];
    return AUTO_VALUES.mode;
  }
  return AUTO_VALUES[key] ?? [];
}

export function autoCompleteFor(kind: "key" | "value", prefix: string, key: string,
                         path: string[]): string[] {
  return completionPool(kind, key, path)
    .filter(item => item.startsWith(prefix)).slice(0, 12);
}
