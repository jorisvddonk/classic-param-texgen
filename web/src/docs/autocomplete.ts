// Completion pools and lookup helpers for the live JSON5 editor.

// ------------------------------------------------------------- autocomplete ----

const AUTO_KEYS = [
  "version", "name", "canvas", "width", "height", "palette", "file", "bits",
  "colours", "textures", "virtual", "frames", "seed", "alpha_index", "guides", "ops",
  "frame_ops", "frame_patches", "reference", "paint", "shape", "fill", "border", "trim",
  "content", "clip", "kind", "rect", "corner", "radius", "points", "rects",
  "inset", "sides", "teeth", "depth", "thickness", "spacing", "waves",
  "amplitude", "angle", "power", "direction", "colour", "colour2",
  "colour3", "stops",
  "brushed", "scale", "speed", "cells", "contrast", "duty", "period", "period_x", "period_y", "groove", "inner", "outer", "colours", "style", "highlight",
  "shadow", "ink", "ink2", "lines", "rows", "decay", "darken", "amount",
  "clean_above", "shade", "shade_dark", "index", "strength", "clamp", "gap",
  "bevel", "grain", "alpha", "blur", "soften", "sharpen", "tint", "duotone",
  "vignette", "glow", "emboss", "edges", "dither", "opacity", "passes",
  "levels", "threshold", "octaves", "roughness", "warp", "terms", "freq_x",
  "freq_y", "phase", "offset_x", "offset_y", "seed", "cells", "start",
  "jitter", "seam", "joint", "crack", "accent", "facet", "cloud", "ice",
  "split", "trail", "tile", "motion", "core", "falloff", "power",
  "echo_step", "echo_levels",
  "dirt", "scorch", "core", "splat", "pits", "cracks", "chipped", "spread", "wrap",
  "length", "step", "mode", "transparent", "ranges", "luma", "tolerance",
  "as", "sample", "mask", "mask_invert", "grow", "feather",
  "infill", "outfill", "falloff",
  "rects", "animate", "path", "from", "to", "duration", "delay", "ease",
  "loop", "pingpong", "name", "particles", "debris", "cooling", "curve",
  "fade", "rays", "core",
];

const AUTO_SHAPES = [
  "whole", "rect", "chamfer", "round", "polygon", "mask", "ellipse", "ring",
  "regular", "star", "gear", "cross", "capsule", "arch", "diamond",
  "triangle", "hexagon", "octagon", "frame", "grid", "stripes", "checker",
  "waveplate", "arrow", "blob", "chevron", "tshape", "lshape", "ushape",
  "hshape", "semicircle", "quarter", "pentagon", "heptagon", "nonagon",
  "decagon",
];

const AUTO_FILLS = [
  "flat", "profile", "brushed", "plasma", "none", "checker", "stripes",
  "streaks", "confetti", "hazard", "lattice",
  "dots", "grid", "rings", "radial", "swirl", "noise", "scanlines", "carbon",
  "hex", "bricks", "gradient", "diamonds", "waves", "voronoi", "circuit",
  "halftone", "camo", "hologram", "rock", "lava", "magma", "ice", "crystal",
  "metal", "rust", "sand", "marble", "water", "damage", "paletteBands",
  "colorPulse", "mosaicShift", "hatchFlow", "dotWave", "paletteNoise",
  "panels", "vent", "pipes", "grate", "hexPlate", "concrete", "steel",
  "brushedMetal", "pulseWave", "scanner", "cobbles", "masonry", "rockFace", "planet",
];

const AUTO_CONTENT = [
  "none", "text", "glyphs", "wave", "bars", "chart", "keys", "fire", "static",
  "broken", "crest", "window", "camera", "plasma", "rain", "warp", "orbit",
  "pulse", "heartbeat", "equalizer", "matrix", "tunnel", "ripple", "sparkle",
  "comet", "bounce", "spin", "marquee", "glitch", "vortex", "wavebars",
  "waterfall", "radar", "fireflies", "terminal", "dashboard", "map", "menu",
  "login", "barcode", "gauge", "score", "compass", "scope", "telemetry",
  "mail", "chat", "sheet", "media", "settings", "status", "countdown",
  "progress", "keypad", "chevronWipe", "groundLights", "dangerStrobe",
  "exitArrow", "runway", "beacon", "chaseLights", "warningTriangles",
  "ladderLights", "hazardTape", "scanGate", "laneMarkers", "siren", "lockOn",
  "trafficLights", "edgeChase", "pulseGrid", "threshold", "bulletLights",
  "landingStrip", "ticker",
];

const AUTO_OPS = [
  "paint", "bevel", "bevelTiles", "gridTiles", "hexTiles", "lines", "grain", "alpha", "blur", "soften", "sharpen", "tint",
  "duotone", "contrast", "emboss", "edges", "dither", "vignette", "glow",
  "warp", "relief", "striate", "source", "reference", "cracks", "veins", "erode", "oxide", "speckle", "facet",
  "shots", "impact", "scratches", "stains", "tile", "paletteShift", "rivets",
  "greeble", "explosion", "spark",
];

const AUTO_STYLES = [
  "none", "raised", "inset", "bevel", "groove", "ridge", "outline", "double",
  "dashed", "dotted", "glow", "gradient", "pulse", "notch",
];

const AUTO_VALUES: Record<string, string[]> = {
  kind: [...new Set([...AUTO_SHAPES, ...AUTO_FILLS, ...AUTO_CONTENT])],
  style: AUTO_STYLES,
  side: ["in", "out"],
  mode: ["cycle", "pingpong"],
  scan: ["linear", "quadrant"],
  sample: ["live", "first"],
  ease: ["linear", "sine", "quad", "cubic", "step"],
  direction: ["up", "down", "left", "right"],
  decay: ["true", "false"],
  brushed: ["0", "0.02", "0.05", "0.1", "0.2"],
};

const KEY_POOLS: Record<string, string[]> = {
  shape: ["kind", "rect", "corner", "radius", "points", "rects", "inset",
          "sides", "teeth", "depth", "thickness", "spacing", "waves",
          "amplitude", "angle", "power", "direction"],
  fill: ["kind", "colour", "colour2", "colour3", "colours", "stops",
         "brushed", "scale", "speed", "cells", "angle", "contrast",
         "roughness", "octaves", "warp", "seed", "waves", "peak", "scan",
         "levels", "jitter", "seam", "joint", "crack", "accent", "facet",
         "cloud", "ice", "split"],
  content: ["kind", "ink", "ink2", "lines", "speed", "scale", "rows", "decay",
            "darken"],
  border: ["width", "style", "colour", "highlight", "shadow", "clip"],
  trim: ["side", "size", "colour", "style", "highlight", "shadow"],
  paint: ["shape", "fill", "border", "trim", "content", "clip",
          "transparent", "mask", "mask_invert"],
  transparent: ["colours", "ranges", "luma", "tolerance", "as", "sample"],
  glow: ["radius", "amount", "colour", "mask", "infill", "outfill",
         "grow", "feather", "threshold", "falloff"],
  blur: ["radius", "passes", "mask", "infill", "outfill", "grow", "feather"],
  alpha: ["index", "rects", "mask", "mask_invert"],
  impact: ["count", "size", "colour", "rim", "dirt", "scorch", "core",
           "splat", "pits", "cracks", "chipped", "spread", "angle", "wrap", "seed"],
  explosion: ["kind", "colours", "radius", "seed", "particles", "debris",
              "cooling", "scale", "thickness", "fade", "curve"],
  spark: ["colours", "rays", "radius", "core", "style", "seed"],
  texture: ["frames", "seed", "width", "height", "alpha_index", "guides", "ops",
            "frame_ops", "frame_patches"],
  manifest: ["version", "name", "canvas", "palette", "masks", "textures"],
};

function poolForContext(context: string): string[] {
  return KEY_POOLS[context] ?? AUTO_KEYS;
}

function kindPool(path: string[]): string[] {
  const near = [...path].reverse().find(key =>
    ["shape", "clip", "fill", "content"].includes(key));
  if (near === "fill") return AUTO_FILLS;
  if (near === "shape" || near === "clip") return AUTO_SHAPES;
  if (near === "content") return AUTO_CONTENT;
  return [...new Set([...AUTO_SHAPES, ...AUTO_FILLS, ...AUTO_CONTENT])];
}

function completionPool(kind: "key" | "value", key: string,
                        path: string[]): string[] {
  if (kind === "key") {
    const near = [...path].reverse().find(entry => entry in KEY_POOLS);
    return poolForContext(near ?? "");
  }
  if (key === "kind") return kindPool(path);
  if (key === "style") {
    if (path.includes("trim")) return TRIM_STYLES;
    if (path.includes("border")) return BORDER_STYLES;
    return AUTO_STYLES;
  }
  return AUTO_VALUES[key] ?? [];
}

export function autoCompleteFor(kind: "key" | "value", prefix: string, key: string,
                         path: string[]): string[] {
  return completionPool(kind, key, path)
    .filter(item => item.startsWith(prefix)).slice(0, 12);
}
