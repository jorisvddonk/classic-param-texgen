// Gallery renderers for the live texture walkthroughs.

import { parseManifest, renderAll } from "../engine/index";
import {
  make, drawFrame, attachHoverPlay, hasSeeds, randomizeSeeds, makeRandomButton,
} from "./dom";
import {
  type Tri, DEFAULT_BITS, DEFAULT_TABLE, tableFor, css, hex,
} from "./palette";

// ------------------------------------------------------------------ gallery ----

const flat = (colour: Tri) => ({ kind: "flat", colour });
const bg = { paint: { shape: { kind: "whole" }, fill: flat([8, 10, 14]) } };

// Small four-tile dictionary used by the patchdict/quilt fill examples.
const patchTile = (size: number, fn: (x: number, y: number) => Tri): Tri[] => {
  const out: Tri[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) out.push(fn(x, y));
  }
  return out;
};
const PATCH_TILES = [
  patchTile(4, (x, y) => ((x + y) % 2 ? [92, 142, 182] : [20, 38, 58])),
  patchTile(4, (x, y) => (y < 2 ? [188, 146, 78] : [42, 72, 98])),
  patchTile(4, (x, y) => (x === y || x + y === 3 ? [220, 226, 232] : [38, 52, 68])),
  patchTile(4, (x, y) => (x === 0 || y === 0 ? [206, 214, 222] : [62, 112, 142])),
];

function one(ops: any[], frames = 1, extra: any = {}) {
  return {
    canvas: { width: 64, height: 64 },
    textures: { demo: { frames, ops, ...extra } },
  };
}

const plate = (shape: any, fill: any, extra: any = {}) =>
  ({ paint: { shape, fill, ...extra } });

const chamfer = (corner = 12) =>
  ({ kind: "chamfer", rect: [10, 10, 54, 54], corner });
const round = (radius = 12) =>
  ({ kind: "round", rect: [10, 10, 54, 54], radius });

const STAR = [[32, 5], [39, 24], [59, 24], [43, 36], [49, 58],
              [32, 45], [15, 58], [21, 36], [5, 24], [25, 24]];

const CROSS_RECTS = [[24, 8, 40, 56], [8, 24, 56, 40]];
const CROSS = { kind: "mask", rects: CROSS_RECTS };

const SHAPE_GALLERY = [
  { label: "whole", note: "every pixel",
    manifest: one([plate({ kind: "whole" }, flat([36, 88, 132]))]) },
  { label: "rect", note: "rect: [12,12,52,52]",
    manifest: one([bg, plate({ kind: "rect", rect: [12, 12, 52, 52] },
                             flat([54, 140, 190]))]) },
  { label: "chamfer", note: "corner: 12",
    manifest: one([bg, plate(chamfer(12), flat([54, 140, 190]))]) },
  { label: "round", note: "radius: 12",
    manifest: one([bg, plate(round(12), flat([54, 140, 190]))]) },
  { label: "polygon", note: "10 points, scanline filled",
    manifest: one([bg, plate({ kind: "polygon", points: STAR },
                             flat([54, 140, 190]))]) },
  { label: "mask", note: "painted rectangle runs",
    manifest: one([bg, plate(CROSS, flat([54, 140, 190]))]) },
];

const EXTRA_SHAPES: [string, any][] = [
  ["ellipse", {}], ["ring", { thickness: 8 }],
  ["regular", { sides: 5, angle: -90 }], ["star", { teeth: 6, depth: 45 }],
  ["gear", { teeth: 10, depth: 65 }], ["cross", { thickness: 34 }],
  ["capsule", { rect: [8, 12, 56, 52] }], ["arch", {}],
  ["diamond", {}], ["triangle", {}], ["hexagon", {}], ["octagon", {}],
  ["frame", { thickness: 20 }], ["grid", { spacing: 10, thickness: 20 }],
  ["stripes", { spacing: 9, thickness: 30, angle: 45 }], ["checker", { spacing: 8 }],
  ["waveplate", { waves: 3, amplitude: 5 }],
  ["arrow", { thickness: 40, direction: "right" }],
  ["blob", { power: 3.5 }], ["chevron", { thickness: 30, direction: "down" }],
  ["tshape", { thickness: 30 }], ["lshape", { thickness: 30 }],
  ["ushape", { thickness: 26 }], ["hshape", { thickness: 26 }],
  ["semicircle", { direction: "up" }], ["quarter", { direction: "up" }],
  ["pentagon", {}], ["heptagon", {}], ["nonagon", {}], ["decagon", {}],
];

for (const [kind, params] of EXTRA_SHAPES) {
  SHAPE_GALLERY.push({
    label: kind,
    note: Object.entries(params).map(([key, value]) => `${key}: ${value}`).join(" · ") || "rect bounds only",
    manifest: one([bg, plate({ kind, rect: [8, 8, 56, 56], ...params },
                             flat([54, 140, 190]))]),
  });
}

const FILL_GALLERY = [
  { label: "flat", note: "one colour",
    manifest: one([bg, plate(chamfer(), flat([52, 128, 178]))]) },
  { label: "profile", note: "gradient stops down the box",
    manifest: one([bg, plate(chamfer(), {
      kind: "profile",
      stops: [[0, [10, 14, 36]], [0.45, [72, 158, 214]], [1, [12, 22, 52]]],
    })]) },
  { label: "brushed", note: "metallic jitter",
    manifest: one([bg, plate(chamfer(), {
      kind: "brushed", colour: [70, 132, 168], brushed: 0.12,
    })]) },
  { label: "brushedMetal", note: "classic brushed-metal reference-style streaks · angle: 0",
    manifest: one([bg, plate(chamfer(), {
      kind: "brushedMetal", colour: [178, 178, 178], cells: 8,
      angle: 0, contrast: 1.6,
    })]) },
  { label: "plasma", note: "animated summed sines", animated: true,
    manifest: one([plate({ kind: "whole" }, {
      kind: "plasma", colour: [3, 6, 16], colour2: [44, 12, 56],
      scale: 1.3, speed: 0.9,
    })], 8) },
  { label: "confetti", note: "weighted colour list · cells: 4",
    manifest: one([bg, plate(chamfer(), {
      kind: "confetti", cells: 4,
      colours: [[39, 31, 23], [39, 31, 23], [55, 43, 31], [55, 31, 35],
                [47, 47, 47], [31, 31, 31], [67, 51, 39], [35, 19, 19],
                [63, 63, 63]],
    })]) },
  { label: "streaks", note: "noise-warped sine · cells: 6, angle: 30",
    manifest: one([bg, plate(chamfer(), {
      kind: "streaks", colour: [24, 52, 86], colour2: [220, 150, 60],
      cells: 6, angle: 30,
    })]) },
  { label: "hazard", note: "diagonal bands · cells: 3, duty: 0.45",
    manifest: one([bg, plate(chamfer(), {
      kind: "hazard", colour: [24, 52, 86], colour2: [220, 150, 60],
      cells: 3, duty: 0.45,
    })]) },
  { label: "lattice", note: "diamond lattice · cells: 3",
    manifest: one([bg, plate(chamfer(), {
      kind: "lattice", colour: [24, 52, 86], colour2: [220, 150, 60],
      cells: 3, scale: 1,
    })]) },
  { label: "blobs", note: "stamped discs · cells: 10, scale: 1", 
    manifest: one([bg, plate(chamfer(), {
      kind: "blobs", cells: 10, scale: 1, dither: 0.2,
      colours: [[39, 31, 23], [31, 31, 31], [55, 43, 31], [55, 31, 35],
                [47, 47, 47], [35, 19, 19], [63, 63, 63]],
    })]) },
  { label: "mottle", note: "smooth fBm palette + dither · cells: 8",
    manifest: one([bg, plate(chamfer(), {
      kind: "mottle", cells: 8, octaves: 3, roughness: 0.5, dither: 0.15,
      colours: [[39, 31, 23], [31, 31, 31], [55, 43, 31], [55, 31, 35],
                [47, 47, 47], [35, 19, 19]],
    })]) },
  { label: "cobbles", note: "packed stones, mortar seams · cells: 9",
    manifest: one([bg, plate(chamfer(), {
      kind: "cobbles",
      colours: [[95, 95, 98], [118, 118, 122], [140, 140, 145], [78, 78, 82]],
      colour3: [22, 24, 28], cells: 9, contrast: 1.8, warp: 0.5,
    })]) },
  { label: "rockFace", note: "mined rock face + fractures · cells: 14",
    manifest: one([bg, plate(chamfer(), {
      kind: "rockFace", cells: 14, seam: 0.085, warp: 0.65,
      contrast: 0.95, facet: 0.25, crack: 0.006,
      colours: [[102, 102, 104], [138, 138, 140], [78, 78, 82]],
      colour3: [22, 24, 28],
    })]) },
  { label: "planet", note: "sphere-mapped ocean/land/cloud/ice world · cloud: 0.55",
    manifest: one([bg, plate({ kind: "ellipse", rect: [4, 4, 60, 60] }, {
      kind: "planet", colour: [8, 28, 72], colour2: [28, 78, 38],
      colour3: [176, 168, 128], accent: [230, 238, 246],
      cells: 9, scale: 1, split: 0.55, contrast: 1.7,
      cloud: 0.55, ice: true,
    })]) },
  { label: "masonry", note: "brick courses · cells: 16, joint: 1",
    manifest: one([bg, plate(chamfer(), {
      kind: "masonry", cells: 16, roughness: 0.08, joint: 1,
      colours: [[36, 32, 0], [57, 53, 20]], colour3: [69, 73, 77],
    })]) },
  { label: "none", note: "paints nothing · earlier layers show through",
    manifest: one([bg, plate(chamfer(), { kind: "none" },
      { border: { width: 2, style: "dashed", colour: [170, 190, 210] } })]) },
  { label: "patchdict", note: "4×4 RGB tile dictionary · weighted pick",
    manifest: one([bg, plate(chamfer(), {
      kind: "patchdict", patch_size: 4, patches: PATCH_TILES,
      patch_weights: [3, 1, 2, 1], seed: 4,
    })]) },
  { label: "quilt", note: "4×4 dictionary quilting · overlap 2, quota pick",
    manifest: one([bg, plate(chamfer(), {
      kind: "quilt", patch_size: 4, patches: PATCH_TILES,
      patch_weights: [3, 1, 2, 1], patch_overlap: 2, patch_topk: 2,
      patch_quota: 0.4, seed: 7,
    })]) },
  { label: "lens", note: "optic lens · hot core, ring grooves, specular",
    manifest: one([bg, plate({ kind: "ellipse", rect: [8, 8, 56, 56] }, {
      kind: "lens", colour: [255, 244, 214], colour2: [255, 74, 38],
      colour3: [36, 4, 10], accent: [255, 214, 176], cells: 5,
      contrast: 1.0, angle: -39,
    })]) },
  { label: "nebula", note: "fBm space haze · dark → violet → bright core",
    manifest: one([plate({ kind: "whole" },
      { kind: "nebula", colour: [4, 4, 12], colour2: [42, 20, 68],
        colour3: [128, 64, 148], cells: 4, octaves: 4, roughness: 0.55,
        contrast: 1.3, warp: 0.55, split: 0.62, seed: 7 })]) },
  { label: "scanner", note: "animated orb + trailing echo · motion: wrap", animated: true,
    manifest: one([plate({ kind: "whole" }, {
      kind: "scanner", colour: [24, 140, 36], colour2: [180, 255, 190],
      colour3: [0, 0, 0], motion: "wrap", cells: 14, aspect: 1,
      trail: 22, levels: [0.1, 0.28, 0.46, 0.64, 0.82, 0.0],
    })], 6) }
];

const EXTRA_FILLS: [string, any][] = [
  ["checker", { cells: 9 }], ["stripes", { cells: 7, angle: 35 }],
  ["dots", { cells: 9 }], ["grid", { cells: 10 }], ["rings", { cells: 6 }],
  ["radial", {}], ["swirl", { cells: 5 }],
  ["noise", { cells: 5, contrast: 2.2 }], ["scanlines", { cells: 6 }],
  ["carbon", { cells: 8 }], ["hex", { cells: 10 }], ["bricks", { cells: 8 }],
  ["gradient", { angle: 60 }], ["diamonds", { cells: 10 }],
  ["waves", { cells: 4 }], ["voronoi", { cells: 12 }],
  ["circuit", { cells: 9 }], ["halftone", { cells: 8 }],
  ["camo", { cells: 10 }], ["hologram", { cells: 6 }],
  ["rock", { cells: 7 }], ["lava", { cells: 6 }], ["magma", { cells: 7 }],
  ["ice", { cells: 9 }], ["crystal", { cells: 8 }], ["metal", { cells: 6 }],
  ["rust", { cells: 7 }], ["sand", { cells: 3 }], ["marble", { cells: 6 }],
  ["water", { cells: 7 }], ["damage", { cells: 7 }],
  ["paletteBands", { cells: 5 }], ["colorPulse", {}],
  ["mosaicShift", { cells: 8 }], ["hatchFlow", { cells: 5 }],
  ["dotWave", { cells: 9 }], ["paletteNoise", { cells: 7 }],
  ["panels", { cells: 9 }], ["vent", { cells: 7 }], ["pipes", { cells: 8 }],
  ["grate", { cells: 7 }], ["hexPlate", { cells: 9 }],
  ["concrete", { cells: 6 }], ["steel", { cells: 7 }],
  ["pulseWave", { colour: [169, 22, 22], colour2: [255, 255, 255],
                  waves: 1, peak: 0.85 }],
];

for (const [kind, params] of EXTRA_FILLS) {
  const note = Object.entries(params).map(([key, value]) => `${key}: ${value}`).join(" · ") || "colour → colour2";
  FILL_GALLERY.push({
    label: kind,
    note,
    manifest: one([bg, plate(chamfer(), {
      kind, colour: [24, 52, 86], colour2: [220, 150, 60], ...params,
    })]),
  });
}

const BORDER_GALLERY = [
  { label: "none", note: "style: none",
    manifest: one([bg, plate(round(12), flat([34, 38, 42]), {
      border: { width: 3, style: "none", colour: [40, 90, 140] },
    })]) },
  { label: "raised", note: "proud of the plate",
    manifest: one([bg, plate(round(12), flat([34, 38, 42]), {
      border: { width: 3, style: "raised", colour: [40, 90, 140],
                highlight: [150, 210, 255], shadow: [8, 18, 30] },
    })]) },
  { label: "inset", note: "recessed screen",
    manifest: one([bg, plate(round(12), flat([34, 38, 42]), {
      border: { width: 3, style: "inset", colour: [40, 90, 140],
                highlight: [150, 210, 255], shadow: [8, 18, 30] },
    })]) },
  ...["bevel", "groove", "ridge", "outline", "double", "dashed", "dotted",
      "glow", "gradient", "notch"].map(style => ({
        label: style, note: "border style",
        manifest: one([bg, plate(round(12), flat([34, 38, 42]), {
          border: { width: 5, style, colour: [40, 90, 140],
                    highlight: [190, 220, 255], shadow: [4, 8, 16] },
        })]),
      })),
];

const TRIM_SHAPE = { kind: "polygon",
  points: [[12, 8], [52, 8], [52, 56], [12, 56]] };

const TRIM_GALLERY = [
  { label: "fill only", note: "no trim",
    manifest: one([bg, plate(TRIM_SHAPE, flat([26, 28, 30]))]) },
  { label: "in 2px red", note: "side: in, size: 2",
    manifest: one([bg, plate(TRIM_SHAPE, flat([26, 28, 30]), {
      trim: [{ side: "in", size: 2, colour: [70, 4, 6] }],
    })]) },
  { label: "out 2px blue", note: "side: out, size: 2",
    manifest: one([bg, plate(TRIM_SHAPE, flat([26, 28, 30]), {
      trim: [{ side: "out", size: 2, colour: [8, 10, 64] }],
    })]) },
  { label: "black + red + blue", note: "three trims, in list order",
    manifest: one([bg, plate(TRIM_SHAPE, flat([26, 28, 30]), {
      trim: [
        { side: "in", size: 64, colour: [0, 0, 0] },
        { side: "in", size: 2, colour: [70, 4, 6] },
        { side: "out", size: 2, colour: [8, 10, 64], style: "raised",
          highlight: [40, 42, 100], shadow: [2, 2, 20] },
      ],
    })]) },
  { label: "raised inner rim", note: "style: raised",
    manifest: one([bg, plate(round(12), flat([30, 32, 34]), {
      trim: [{ side: "in", size: 4, colour: [60, 64, 68], style: "raised",
               highlight: [190, 210, 230], shadow: [4, 6, 10] }],
    })]) },
  ...["bevel", "groove", "ridge", "outline", "double", "dashed", "dotted",
      "glow", "gradient", "pulse"].map(style => ({
        label: style, note: "trim style",
        manifest: one([bg, plate(round(12), flat([30, 32, 34]), {
          trim: [{ side: "in", size: 5, colour: [60, 64, 68], style,
                   highlight: [190, 210, 230], shadow: [4, 6, 10] }],
        })], style === "pulse" ? 4 : 1),
      })),
];

const CONTENT_GALLERY = (() => {
  const screen = (content: any, frames = 1) => one([
    bg,
    plate({ kind: "rect", rect: [6, 6, 58, 58] }, flat([8, 10, 12]), {
      border: { width: 2, style: "inset", colour: [26, 30, 36],
                highlight: [70, 80, 90], shadow: [4, 5, 8] },
      content,
    }),
  ], frames);
  const lines = ["TEXGEN", "LIVE"];
  return [
    { label: "text", note: "lines, centred",
      manifest: screen({ kind: "text", lines, ink: [190, 232, 255] }) },
    { label: "glyphs", note: "scrolling glyph rain", animated: true,
      manifest: screen({ kind: "glyphs", ink: [110, 220, 150], rows: 7 }, 8) },
    { label: "wave", note: "waveform + glyph strip", animated: true,
      manifest: screen({ kind: "wave", ink: [80, 220, 200],
                         ink2: [190, 230, 255] }, 8) },
    { label: "bars", note: "level bars", animated: true,
      manifest: screen({ kind: "bars", ink: [240, 190, 60] }, 8) },
    { label: "chart", note: "bars + bulb + readout", animated: true,
      manifest: screen({ kind: "chart", ink: [240, 190, 60],
                         ink2: [120, 230, 140] }, 8) },
    { label: "keys", note: "key grid",
      manifest: screen({ kind: "keys" }) },
    { label: "fire", note: "flames and glyphs", animated: true,
      manifest: screen({ kind: "fire" }, 8) },
    { label: "static", note: "noise", animated: true,
      manifest: screen({ kind: "static" }, 6) },
    { label: "broken", note: "glitch + arcs", animated: true,
      manifest: screen({ kind: "broken", ink: [160, 220, 255] }, 8) },
    { label: "crest", note: "roundel + text",
      manifest: screen({ kind: "crest", ink: [120, 230, 160] }) },
    { label: "window", note: "glass reflection", animated: true,
      manifest: screen({ kind: "window" }, 8) },
    { label: "camera", note: "spinning hull", animated: true,
      manifest: screen({ kind: "camera" }, 8) },
    { label: "plasma", note: "summed sines", animated: true,
      manifest: screen({ kind: "plasma", ink: [16, 8, 40],
                         ink2: [110, 30, 120], scale: 1.2 }, 8) },
  ];
})();

const ANIMATION_NAMES = [
  "rain", "warp", "orbit", "pulse", "heartbeat", "equalizer", "matrix",
  "tunnel", "ripple", "sparkle", "comet", "bounce", "spin", "marquee",
  "glitch", "vortex", "wavebars", "waterfall", "radar", "fireflies",
  "chevronWipe", "groundLights", "dangerStrobe", "exitArrow", "runway",
  "beacon", "chaseLights", "warningTriangles", "ladderLights", "hazardTape",
  "scanGate", "laneMarkers", "siren", "lockOn", "trafficLights", "edgeChase",
  "pulseGrid", "threshold", "bulletLights", "landingStrip", "ticker",
  "paletteBars", "paletteChase", "colorRings", "shiftGrid", "hueSpiral",
  "paletteWipe",
];

const SCREEN_NAMES = [
  "terminal", "dashboard", "map", "menu", "login", "barcode", "gauge",
  "score", "compass", "scope", "telemetry", "mail", "chat", "sheet",
  "media", "settings", "status", "countdown", "progress", "keypad",
];

const screenManifest = (kind: string, frames: number) => one([
  bg,
  plate({ kind: "rect", rect: [4, 4, 60, 60] },
        flat([8, 10, 12]), {
          content: { kind, ink: [80, 220, 160], ink2: [220, 180, 60],
                     lines: kind === "terminal" ? ["> BOOT", "> LINK OK", "READY"]
                       : kind === "menu" ? ["START", "LOAD", "OPTIONS", "QUIT"]
                       : kind === "marquee" ? ["TEXGEN  LIVE  FEED"]
                       : kind === "score" ? ["1337"]
                       : kind === "countdown" ? ["07"]
                       : kind === "mail" ? ["INBOX 3"] : [] },
        }),
], frames);

const ANIMATION_GALLERY = ANIMATION_NAMES.map(kind => ({
  label: kind, note: "animated", manifest: screenManifest(kind, 6),
}));

const SCREEN_GALLERY = SCREEN_NAMES.map(kind => ({
  label: kind, note: "screen", manifest: screenManifest(kind, 2),
}));

const concreteWall = (colour = [158, 156, 148], colour2 = [194, 192, 184]) =>
  ({ kind: "concrete", colour, colour2, colour3: [126, 124, 118],
     cells: 10, contrast: 0.45, octaves: 3, roughness: 0.35 });
const steelPlate = (colour = [118, 126, 136], colour2 = [186, 194, 202]) =>
  ({ kind: "steel", colour, colour2, colour3: [48, 54, 62], cells: 7 });
const checkerPlate = (cells = 5, colour = [52, 106, 146],
                      colour2 = [224, 202, 132]) =>
  ({ kind: "checker", colour, colour2, cells });
const plasmaPlate = (colour = [30, 52, 78], colour2 = [210, 170, 120]) =>
  ({ kind: "plasma", colour, colour2, scale: 1.4, speed: 0.8 });
const whole = (fill: any) => plate({ kind: "whole" }, fill);

// Ops gallery manifests use the natural metal misc palette (with its grey ramps)
// so material and lighting examples read like real surfaces. Palette-specific
// ops keep explicit palettes where that makes their effect clearer.
const opOne = (ops: any[], frames = 1, extra: any = {}) => {
  const manifest: any = one(ops, frames, extra);
  manifest.palette = { file: "misc-palette.256", bits: 6 };
  return manifest;
};

export const OPS_GALLERY = [
  { label: "paint", note: "shape + fill · gradient chamfer",
    manifest: opOne([bg, plate(chamfer(), {
      kind: "gradient", colour: [36, 78, 116], colour2: [228, 164, 84],
      angle: 60,
    })]) },
  { label: "bevel", note: "strength: 0.25 · lifted checker edges",
    manifest: opOne([whole(checkerPlate(4, [84, 104, 124], [154, 170, 186])),
                     { bevel: { strength: 0.25, clamp: 28, gap: 110 } }]) },
  { label: "bevelTiles", note: "period: 32 · diamond groove bevel overlay",
    manifest: opOne([whole(flat([90, 140, 180])),
                     { bevelTiles: { period: 32, offset_a: 16, offset_b: 15 } }]) },
  { label: "gridTiles", note: "period_x: 64, period_y: 32 · slab bevel overlay",
    manifest: opOne([whole(flat([54, 54, 54])),
                     { gridTiles: { period_x: 64, period_y: 32,
                                    offset_x: 34, offset_y: 19,
                                    groove_x: 3, groove_y: 4 } }]) },
  { label: "hexTiles", note: "period_x: 24, period_y: 16 · hex/diamond bevel overlay",
    manifest: opOne([whole(flat([70, 74, 72])),
                     { hexTiles: { period_x: 24, period_y: 16,
                                    offset_x: 0, offset_y: 0,
                                    groove: 0.6, inner: 1.8, outer: 2.9 } }]) },
  { label: "lines", note: "guides → grooves · shade: -34",
    manifest: opOne([bg, plate(chamfer(), {
      kind: "brushed", colour: [104, 122, 140], brushed: 0.1,
    }), { lines: { width: 1, shade: -34, shade_dark: -18 } }],
    1, { guides: [[10, 14, 54, 14], [10, 32, 54, 32], [10, 50, 54, 50],
                  [18, 8, 18, 56], [32, 8, 32, 56], [46, 8, 46, 56],
                  [12, 52, 52, 12]] }) },
  { label: "grain", note: "amount: 0.12 · deterministic noise",
    manifest: opOne([whole(flat([118, 124, 130])),
                     { grain: { amount: 0.12, clean_above: 235 } }]) },
  { label: "alpha", note: "cut-out slots · alpha_index: 255",
    manifest: opOne([plate({ kind: "rect", rect: [10, 10, 54, 54] }, {
      kind: "gradient", colour: [36, 86, 132], colour2: [224, 174, 82],
      angle: 0,
    }), { alpha: { index: 255, rects: [[22, 10, 28, 54], [38, 10, 42, 54]] } }],
    1, { alpha_index: 255 }) },
  { label: "blur", note: "radius: 3 · passes: 2",
    manifest: opOne([whole(checkerPlate(5)), { blur: { radius: 3, passes: 2 } }]) },
  { label: "soften", note: "amount: 1 · passes: 2",
    manifest: opOne([whole(checkerPlate(4)), { soften: { amount: 1, passes: 2 } }]) },
  { label: "sharpen", note: "amount: 2 · crisp checker edges",
    manifest: opOne([whole(checkerPlate(6, [74, 88, 104], [158, 174, 190])),
                     { sharpen: { amount: 2 } }]) },
  { label: "tint", note: "warm wash · amount: 0.6",
    manifest: opOne([whole(plasmaPlate([24, 32, 44], [190, 200, 210])),
                     { tint: { colour: [220, 120, 40], amount: 0.6 } }]) },
  { label: "duotone", note: "luma → navy/amber",
    manifest: opOne([whole(plasmaPlate([22, 22, 24], [232, 232, 232])),
                     { duotone: { colour: [8, 12, 40], colour2: [240, 220, 120] } }]) },
  { label: "contrast", note: "amount: 0.9 · mid-grey checker",
    manifest: opOne([whole(checkerPlate(5, [88, 88, 88], [150, 150, 150])),
                     { contrast: { amount: 0.9 } }]) },
  { label: "emboss", note: "strength: 1.6 · diagonal relief",
    manifest: opOne([whole(checkerPlate(6, [70, 84, 100], [160, 180, 200])),
                     { emboss: { strength: 1.6 } }]) },
  { label: "edges", note: "threshold: 22 · bright outlines",
    manifest: opOne([whole(checkerPlate(6)),
                     { edges: { threshold: 22, colour: [235, 245, 255] } }]) },
  { label: "dither", note: "levels: 4 · ordered Bayer",
    manifest: opOne([whole({
      kind: "gradient", colour: [18, 18, 22], colour2: [235, 235, 235], angle: 60,
    }), { dither: { levels: 4 } }]) },
  { label: "vignette", note: "amount: 0.9 · dark corners",
    manifest: opOne([whole(flat([158, 166, 176])),
                     { vignette: { amount: 0.9, colour: [10, 12, 22] } }]) },
  { label: "shade", note: "amount: 0.8 · top title-band fade",
    manifest: opOne([whole(flat([170, 160, 150])),
                     { shade: { amount: 0.8, falloff: 0.7, power: 1.4,
                                colour: [0, 0, 0], edge: "top" } }]) },
  { label: "glow", note: "radius: 4 · warm bloom on dark steel",
    manifest: opOne([whole(steelPlate([46, 52, 62], [88, 96, 110])),
      plate({ kind: "round", rect: [24, 24, 40, 40], radius: 6 },
            flat([255, 224, 130])),
      { glow: { radius: 4, amount: 0.95, colour: [255, 170, 60],
                threshold: 110, falloff: 80 } }]) },
  { label: "warp", note: "amount: 6, scale: 8 · bent checker",
    manifest: opOne([whole(checkerPlate(6)),
                     { warp: { amount: 6, scale: 8, seed: 3 } }]) },
  { label: "relief", note: "strength: 1.5, angle: 45",
    manifest: opOne([whole(checkerPlate(6)),
                     { relief: { strength: 1.5, angle: 45 } }]) },
  { label: "striate", note: "amount: 24, period: 10, angle: 45 · raking light streaks",
    manifest: opOne([whole(concreteWall()),
      { striate: { amount: 24, period: 10, angle: 45, scale: 0.5,
                   contrast: 2.6, seed: 0 } }]) },
  { label: "source", note: "exact indices · lq_metal/reference_slat.idx",
    manifest: { canvas: { width: 64, height: 64 },
      palette: { file: "example-palette.256", bits: 8 },
      textures: { demo: { frames: 1, ops: [
        { source: { file: "example-source/lq_metal/reference_slat.idx",
                    width: 64, height: 64 } },
      ] } } } },
  { label: "rays", note: "radial red veins · count 12, glow",
    manifest: opOne([whole(flat([12, 14, 18])),
      { rays: { count: 12, length: 34, origin: [32, 32], width: 1,
                colour: [244, 44, 24], glow: [178, 22, 12],
                glow_radius: 3, glow_amount: 0.5, branch: 0.4, seed: 3 } },
      { paint: { shape: { kind: "ellipse", rect: [24, 24, 40, 40] },
                 fill: { kind: "lens", colour: [255, 244, 214],
                         colour2: [255, 74, 38], colour3: [36, 4, 10],
                         cells: 5, contrast: 1.0, angle: -39 } } }]) },
  { label: "scanlines", note: "period: 2 · darken alternate CRT rows",
    manifest: opOne([whole({ kind: "gradient", colour: [20, 24, 32],
                             colour2: [120, 140, 160], angle: 90 }),
                     { scanlines: { period: 2, amount: 0.3,
                                    colour: [8, 8, 12] } }]) },
  { label: "glitch", note: "tear bands · row shifts + red edge",
    manifest: opOne([whole({ kind: "gradient", colour: [22, 26, 34],
                             colour2: [112, 62, 48], angle: 90 }),
                     { glitch: { bands: [{ y: 16, height: 3, shift: 5 },
                                         { y: 38, height: 2, shift: -4 },
                                         { y: 52, height: 3, shift: 3 }],
                                 highlight: [140, 30, 20],
                                 highlight_amount: 0.4 } }]) },
  { label: "shadow", note: "ambient shade outside shape · 8px falloff",
    manifest: opOne([whole({ kind: "rock", colour: [30, 27, 25],
                             colour2: [82, 70, 58], colour3: [10, 8, 8],
                             cells: 34, contrast: 1.45, rock_relief: 1 }),
                     { shadow: { shape: { kind: "round", rect: [14, 14, 50, 50],
                                          radius: 10 },
                                 distance: 8, amount: 0.6 } },
                     plate({ kind: "round", rect: [14, 14, 50, 50], radius: 10 },
                           { kind: "brushedMetal", colour: [84, 90, 100],
                             cells: 12, contrast: 1.4,
                             light_angle: -124 })]) },
  { label: "feather", note: "soften shape boundary · radius 1, width 3",
    manifest: opOne([whole(concreteWall()),
                     plate({ kind: "round", rect: [14, 14, 50, 50], radius: 10 },
                           { kind: "brushedMetal", colour: [84, 90, 100],
                             cells: 12, contrast: 1.4 }),
                     { feather: { shape: { kind: "round", rect: [14, 14, 50, 50],
                                           radius: 10 },
                                  radius: 1, width: 3, amount: 0.65 } }]) },
  { label: "starfield", note: "count 90 · dim/mid/bright + flares",
    manifest: opOne([whole(flat([3, 4, 10])),
                     { starfield: { count: 90, seed: 11 } }]) },
  { label: "bezel", note: "diagonal light + top/left chamfer + dark opposite",
    manifest: opOne([whole({ kind: "gradient", colour: [80, 84, 92],
                             colour2: [44, 46, 52], angle: 90 }),
                     { bezel: { strength: 0.35, edge: 2,
                                highlight: 0.35, highlight2: 0.15,
                                shadow: 0.25 } }]) },
  { label: "reference", note: "splices base ops · base is virtual",
    manifest: { canvas: { width: 64, height: 64 },
      palette: { file: "misc-palette.256", bits: 6 },
      textures: {
        demo: { frames: 1, ops: [{ reference: "base" }] },
        base: { virtual: true, frames: 1, ops: [
          whole(concreteWall()),
          plate({ kind: "round", rect: [22, 22, 42, 42], radius: 8 },
                flat([80, 132, 172])),
          { bevel: { strength: 0.1, clamp: 16 } },
        ] },
      } } },
  { label: "cracks", note: "amount: 0.9 · fracture network",
    manifest: opOne([whole(concreteWall()),
                     { cracks: { amount: 0.9, colour: [22, 20, 18], cells: 7, seed: 2 } }]) },
  { label: "veins", note: "amount: 1.0 · bright seams",
    manifest: opOne([whole(flat([28, 30, 36])),
                     { veins: { amount: 1.0, colour: [240, 200, 90], cells: 7, seed: 3 } }]) },
  { label: "erode", note: "amount: 0.45, scale: 6 · weathered",
    manifest: opOne([whole(flat([86, 112, 136])),
                     { erode: { amount: 0.45, scale: 6, seed: 4 } }]) },
  { label: "oxide", note: "amount: 0.75 · rust on steel",
    manifest: opOne([whole(steelPlate([118, 124, 130], [162, 168, 174])),
                     { oxide: { amount: 0.75, colour: [170, 84, 34], scale: 6, seed: 5 } }]) },
  { label: "speckle", note: "amount: 0.22 · pits and flecks",
    manifest: opOne([whole(concreteWall()),
                     { speckle: { amount: 0.22, scale: 2, light: [235, 225, 205],
                                  dark: [20, 18, 16], seed: 6 } }]) },
  { label: "facet", note: "cells: 7, strength: 1.2 · crystal facets",
    manifest: opOne([whole(plasmaPlate([30, 44, 68], [170, 190, 220])),
                     { facet: { cells: 7, strength: 1.2, seed: 7 } }]) },
  { label: "shots", note: "count: 5, size: 5 · simple craters",
    manifest: opOne([whole(concreteWall()),
                     { shots: { count: 5, size: 5, colour: [12, 9, 7],
                                rim: [230, 222, 205], seed: 8 } }]) },
  { label: "impact burst", note: "shot burst · splat: 0.95, core: 0.85",
    manifest: opOne([whole(concreteWall()),
      { impact: { count: 1, size: 9, colour: [14, 9, 8], rim: [226, 218, 204],
                  dirt: [70, 36, 30], scorch: 0.22, core: 0.85, splat: 0.95,
                  pits: 0.35, cracks: 0.5, chipped: 0.15, spread: 2.0, seed: 3 } }]) },
  { label: "impact scorch", note: "soot/grime smear · scorch: 0.95",
    manifest: opOne([whole(steelPlate()),
      { impact: { count: 3, size: 10, colour: [12, 10, 8], rim: [150, 148, 140],
                  dirt: [38, 32, 27], scorch: 0.95, core: 0.28, splat: 0.1,
                  pits: 0.35, cracks: 0.08, chipped: 0.1, spread: 2.5,
                  angle: 15, seed: 63 } }]) },
  { label: "impact spall", note: "pitted chipped concrete · pits/chipped: 0.95",
    manifest: opOne([whole(concreteWall()),
      { impact: { count: 3, size: 9, colour: [24, 22, 19], rim: [228, 222, 210],
                  dirt: [104, 96, 84], scorch: 0.35, core: 0.55, splat: 0.12,
                  pits: 0.95, cracks: 0.55, chipped: 0.95, spread: 2.4, seed: 25 } }]) },
  { label: "impact blast", note: "large crater · size: 15, chipped: 0.85",
    manifest: opOne([whole(concreteWall()),
      { impact: { count: 1, size: 15, colour: [16, 14, 12], rim: [218, 212, 198],
                  dirt: [58, 52, 44], scorch: 0.85, core: 0.98, splat: 0.6,
                  pits: 0.65, cracks: 0.75, chipped: 0.85, spread: 2.0, seed: 0 } }]) },
  { label: "scratches", note: "count: 14, length: 20 · bright metal scratches",
    manifest: opOne([whole(steelPlate()),
                     { scratches: { count: 14, length: 20, colour: [225, 225, 215], seed: 9 } }]) },
  { label: "stains", note: "count: 4, size: 10 · spills",
    manifest: opOne([whole(concreteWall()),
                     { stains: { count: 4, size: 10, colour: [90, 28, 22],
                                 amount: 0.75, seed: 10 } }]) },
  { label: "blood", note: "size: 8 · red splatter with streaks and droplets",
    manifest: opOne([whole(steelPlate()),
                     { blood: { count: 1, size: 8, angle: -20, seed: 7 } }]) },
  { label: "tile", note: "seam blend · checker cells: 10 (not a divisor of 64)",
    manifest: opOne([whole(checkerPlate(10)), { tile: { blend: 8 } }]) },
  { label: "rivets", note: "spacing: 12, size: 3 · riveted steel sheet",
    manifest: opOne([whole(steelPlate()),
                     { rivets: { spacing: 12, size: 3, colour: [214, 218, 222],
                                 shadow: [24, 28, 32], seed: 11 } }]) },
  { label: "greeble", note: "count: 18, size: 8 · mechanical blocks",
    manifest: opOne([whole(steelPlate([50, 56, 64], [86, 94, 104])),
                     { greeble: { count: 18, size: 8, colour: [132, 138, 142],
                                  highlight: [230, 232, 224], seed: 12 } }]) },
  { label: "paletteShift", note: "hover: cycle palette indices · frames: 8",
    animated: true,
    manifest: one([bg, plate(round(), plasmaPlate([24, 52, 86], [220, 150, 60])),
                   { paletteShift: { start: 0, length: 256, step: 1, speed: 1,
                                     direction: 1, mode: "cycle" } }], 8) },
  { label: "paletteRamp", note: "luma → palette ramp [32, 32) · false colour",
    manifest: one([bg, plate(round(), plasmaPlate([10, 14, 24], [240, 230, 210])),
                   { paletteRamp: { start: 32, length: 32, normalize: true } }]) },
  { label: "explosion", note: "animated fireball sprite · hover to play", animated: true,
    manifest: opOne([{ explosion: { radius: 0.8, particles: 18, debris: 8,
                                     scale: 1.5, cooling: 0.9 } }],
                    7, { alpha_index: 255 }) },
  { label: "spark", note: "animated starburst flash", animated: true,
    manifest: opOne([{ spark: { rays: 10, radius: 0.4, style: "pulse" } }],
                    5, { alpha_index: 255 }) },
  // Extra examples for the recently added ops and fills, shown alongside
  // the primary tile in each reference section.
  { label: "alpha corners", note: "four cut-out corners · alpha_index: 255",
    manifest: opOne([bg, plate({ kind: "rect", rect: [8, 8, 56, 56] }, {
      kind: "gradient", colour: [40, 90, 140], colour2: [230, 170, 80],
      angle: 45,
    }), { alpha: { index: 255,
                   rects: [[8, 8, 18, 18], [46, 8, 56, 18],
                           [8, 46, 18, 56], [46, 46, 56, 56]] } }],
    1, { alpha_index: 255 }) },
  { label: "soften soft", note: "amount: 0.85, passes: 3 · doubled softness",
    manifest: opOne([whole(checkerPlate(8)),
                     { soften: { amount: 0.85, passes: 3 } }]) },
  { label: "striate steel", note: "amount: 18, period: 6, angle: 20",
    manifest: opOne([whole(steelPlate([76, 84, 94], [146, 156, 168])),
                     { striate: { amount: 18, period: 6, angle: 20,
                                  scale: 0.35, contrast: 1.8, seed: 7 } }]) },
  { label: "bevelTiles steel", note: "period: 16, strength: 1.35 · embossed diamond plate",
    manifest: opOne([whole(steelPlate([72, 84, 96], [132, 146, 160])),
                     { bevelTiles: { period: 16, offset_a: 8, offset_b: 7,
                                     base: 64, strength: 1.35 } }]) },
  { label: "gridTiles slab", note: "period_x: 32, period_y: 32, strength: 1.3",
    manifest: opOne([whole(steelPlate([46, 54, 62], [130, 140, 150])),
                     { gridTiles: { period_x: 32, period_y: 32,
                                    offset_x: 8, offset_y: 12,
                                    groove_x: 2, groove_y: 3, strength: 1.3 } }]) },
  { label: "hexTiles fine", note: "period_x: 16, period_y: 12 · tighter lattice",
    manifest: opOne([whole(flat([56, 64, 72])),
                     { hexTiles: { period_x: 16, period_y: 12,
                                   offset_x: 4, offset_y: 2,
                                   groove: 0.5, inner: 1.4, outer: 2.2,
                                   strength: 1.25 } }]) },
  { label: "shade bottom", note: "edge: bottom, falloff: 0.45 · footer band",
    manifest: opOne([whole({ kind: "gradient", colour: [40, 88, 132],
                             colour2: [235, 190, 110], angle: 90 }),
                     { shade: { amount: 0.85, falloff: 0.45, power: 2.0,
                                colour: [4, 6, 12], edge: "bottom" } }]) },
  { label: "rays amber", note: "count: 24, branch: 0.75 · branching glow rays",
    manifest: opOne([whole(flat([10, 12, 16])),
                     { rays: { count: 24, length: 40, width: 0.9,
                               colour: [255, 170, 40], glow: [255, 80, 20],
                               glow_radius: 5, glow_amount: 0.4,
                               branch: 0.75, jitter: 0.5, seed: 9 } }]) },
  { label: "scanlines CRT", note: "period: 3, offset: 1 · terminal display",
    manifest: opOne([whole({ kind: "gradient", colour: [18, 40, 36],
                             colour2: [80, 200, 170], angle: 0 }),
                     plate({ kind: "rect", rect: [8, 8, 56, 56] },
                           flat([10, 14, 18]),
                           { content: { kind: "terminal", ink: [90, 240, 180],
                                        lines: ["> LINK", "READY"] } }),
                     { scanlines: { period: 3, offset: 1, amount: 0.35,
                                    colour: [0, 8, 12] } }]) },
  { label: "glitch lens", note: "circular radius: 22 · localized tear",
    manifest: opOne([whole(checkerPlate(6, [44, 86, 140], [214, 178, 96])),
                     { glitch: { bands: [{ y: 12, height: 5, shift: 6 },
                                         { y: 32, height: 4, shift: -7 },
                                         { y: 48, height: 6, shift: 5 }],
                                 origin: [32, 32], radius: 22,
                                 highlight: [130, 28, 18],
                                 highlight_amount: 0.55 } }]) },
  { label: "shadow long", note: "distance: 12, amount: 0.7 · deep drop shadow",
    manifest: opOne([whole(plasmaPlate([210, 190, 150], [245, 235, 210])),
                     { shadow: { shape: { kind: "round", rect: [18, 18, 46, 46],
                                          radius: 8 },
                                 distance: 12, amount: 0.7,
                                 colour: [10, 8, 24] } },
                     plate({ kind: "round", rect: [18, 18, 46, 46], radius: 8 },
                           flat([74, 128, 176]))]) },
  { label: "feather wide", note: "radius: 2, width: 5, amount: 0.95",
    manifest: opOne([whole(checkerPlate(4, [30, 60, 100], [180, 210, 230])),
                     plate({ kind: "round", rect: [12, 12, 52, 52], radius: 12 },
                           flat([230, 190, 90])),
                     { feather: { shape: { kind: "round", rect: [12, 12, 52, 52],
                                           radius: 12 },
                                  radius: 2, width: 5, amount: 0.95 } }]) },
  { label: "starfield nebula", note: "count: 220 over a nebula backdrop",
    manifest: opOne([whole({ kind: "nebula", colour: [4, 4, 12],
                             colour2: [40, 20, 70], colour3: [120, 70, 150],
                             cells: 4, seed: 5 }),
                     { starfield: { count: 220, seed: 23, dim_share: 0.55,
                                    mid_share: 0.3, warm_share: 0.45,
                                    flare_share: 0.35 } }]) },
  { label: "bezel heavy", note: "strength: 0.5, edge: 3 · strong panel lighting",
    manifest: opOne([whole(concreteWall([86, 92, 100], [132, 140, 148])),
                     { bezel: { strength: 0.5, edge: 3, highlight: 0.4,
                                highlight2: 0.2, shadow: 0.3 } }]) },
  { label: "blood cluster", note: "count: 3, droplets: 0.95 · multiple splatters",
    manifest: opOne([whole(concreteWall()),
                     { blood: { count: 3, size: 7, spread: 2.8, splat: 0.9,
                                droplets: 0.95, angle: 35, seed: 13 } }]) },
  { label: "paletteShift pingpong", note: "mode: pingpong · 8 frames", animated: true,
    manifest: one([bg, plate(round(), plasmaPlate([30, 50, 80], [210, 160, 70])),
                   { paletteShift: { start: 0, length: 256, step: 1, speed: 1,
                                     direction: 1, mode: "pingpong" } }], 8) },
  { label: "paletteRamp reverse", note: "reverse: true · flipped grey ramp",
    manifest: one([bg, plate(round(), plasmaPlate([18, 24, 40], [235, 225, 190])),
                   { paletteRamp: { start: 32, length: 32, normalize: true,
                                    reverse: true } }]) },
  { label: "explosion ring", note: "kind: ring · expanding shockwave", animated: true,
    manifest: opOne([{ explosion: { kind: "ring", radius: 0.72,
                                     thickness: 0.34, fade: 0.35, debris: 10,
                                     seed: 4 } }], 7, { alpha_index: 255 }) },
  { label: "spark flash", note: "style: flash · 4 frames", animated: true,
    manifest: opOne([{ spark: { rays: 14, radius: 0.46, core: 0.08,
                                 style: "flash", seed: 5 } }], 4,
                    { alpha_index: 255 }) },
];

const GALLERIES: Record<string, any[]> = {
  shapes: SHAPE_GALLERY,
  fills: FILL_GALLERY,
  borders: BORDER_GALLERY,
  trims: TRIM_GALLERY,
  content: CONTENT_GALLERY,
  animations: ANIMATION_GALLERY,
  screens: SCREEN_GALLERY,
  ops: OPS_GALLERY,
};

export function mountGallery(root: HTMLElement) {
  const name = root.dataset.gallery ?? "shapes";
  const custom = [...root.querySelectorAll<HTMLScriptElement>(".texgen-gallery-item")];
  let items = custom.length
    ? custom.map((node, index) => ({
        label: node.dataset.label ?? `item ${index + 1}`,
        note: node.dataset.note ?? "",
        manifest: node.textContent ?? "{}",
        text: true,
      }))
    : GALLERIES[name] ?? [];
  const opFilter = root.dataset.op;
  if (opFilter) {
    items = items.filter(item =>
      item.label === opFilter || item.label.startsWith(`${opFilter} `));
  }

  root.innerHTML = "";
  root.classList.add("tg-gallery");
  if (name === "palette" && !custom.length) {
    mountPalette(root);
    return;
  }

  for (const item of items) {
    const tile = make("figure", "tg-tile");
    const frame = make("div", "tg-tile-frame");
    const canvas = make<HTMLCanvasElement>("canvas", "tg-canvas");
    canvas.title = item.note ?? "";
    frame.append(canvas);
    const caption = make("figcaption", "tg-caption");
    caption.append(make("b", "", item.label));
    if (item.note) caption.append(make("span", "", item.note));
    let currentSource = item.text ? item.manifest
      : JSON.stringify(item.manifest, null, 2);
    const renderTile = () => {
      const manifest = parseManifest(currentSource);
      const table = tableFor(manifest);
      const rendered = renderAll(manifest, table);
      const texture = rendered[Object.keys(rendered)[0]];
      (tile as any).__tgStopHover?.();
      drawFrame(canvas, texture, table, 0);
      if (texture.frames.length > 1) {
        tile.dataset.animated = "1";
        tile.title = `${tile.title ? `${tile.title} · ` : ""}hover to play`;
        attachHoverPlay(tile, canvas, texture, table, 0);
      }
    };
    let initialManifest: any = null;
    try { initialManifest = parseManifest(currentSource); } catch { /* no button */ }
    if (initialManifest && hasSeeds(initialManifest)) {
      caption.append(makeRandomButton(() => {
        try {
          const manifest = parseManifest(currentSource);
          currentSource = JSON.stringify(randomizeSeeds(manifest), null, 2);
          renderTile();
        } catch { /* keep the old tile */ }
      }));
    }
    tile.append(frame, caption);

    try {
      renderTile();
    } catch (error) {
      canvas.remove();
      frame.append(make("div", "tg-tile-error",
        `render failed: ${(error as Error).message}`));
    }
    if (!item.text) {
      const playgrounds = [...document.querySelectorAll<HTMLElement>(".texgen-playground")];
      const target = playgrounds.find(pg =>
        root.compareDocumentPosition(pg) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (target) {
        tile.classList.add("tg-clickable");
        tile.title = "click to load this example into the playground below";
        tile.addEventListener("click", () => {
          const api = (target as any).__tgSetSource;
          if (!api) return;
          api(currentSource);
          target.scrollIntoView({ behavior: "smooth", block: "center" });
          target.classList.remove("tg-flash");
          void target.offsetWidth;
          target.classList.add("tg-flash");
        });
      }
    }
    root.append(tile);
  }
}

function mountPalette(root: HTMLElement) {
  const table = DEFAULT_TABLE;
  const grid = make("div", "tg-swatches");
  for (let i = 0; i < 256; i++) {
    const swatch = make("span", "tg-swatch");
    const rgb = table.toRgb(i);
    swatch.style.background = css(rgb);
    swatch.title = `${i} · ${hex(rgb)}`;
    grid.append(swatch);
  }
  root.append(grid, make("p", "tg-note",
    `256 entries · ${DEFAULT_BITS} bits · hover a swatch for its index and RGB`));
}
