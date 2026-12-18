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

const OPS_GALLERY = [
  { label: "flat plate", note: "no bevel",
    manifest: one([bg, plate(chamfer(), flat([34, 38, 42]))]) },
  { label: "bevel", note: "edge light from luma difference",
    manifest: one([bg, plate(chamfer(), flat([34, 38, 42])),
                   { bevel: { strength: 0.08, clamp: 12, gap: 110 } }]) },
  { label: "clean", note: "no grain",
    manifest: one([bg, plate(round(), flat([52, 90, 120]))]) },
  { label: "grain", note: "deterministic noise",
    manifest: one([bg, plate(round(), flat([52, 90, 120])),
                   { grain: { amount: 0.06, clean_above: 235 } }]) },
  { label: "blur", note: "soft focus", manifest: one([bg, plate(round(), flat([52, 130, 180])), { blur: { radius: 2 } }]) },
  { label: "sharpen", note: "crisp edges", manifest: one([bg, plate(round(), flat([52, 130, 180])), { sharpen: { amount: 0.8 } }]) },
  { label: "tint", note: "colour wash", manifest: one([bg, plate(round(), flat([52, 90, 120])), { tint: { colour: [220, 120, 40], amount: 0.45 } }]) },
  { label: "duotone", note: "two-colour map", manifest: one([bg, plate(round(), flat([52, 90, 120])), { duotone: { colour: [8, 12, 40], colour2: [240, 220, 120] } }]) },
  { label: "contrast", note: "punchy", manifest: one([bg, plate(round(), flat([52, 90, 120])), { contrast: { amount: 0.6 } }]) },
  { label: "emboss", note: "raised relief", manifest: one([bg, plate(round(), flat([52, 90, 120])), { emboss: { strength: 1.2 } }]) },
  { label: "edges", note: "outline only", manifest: one([bg, plate(round(), flat([52, 90, 120])), { edges: { threshold: 20 } }]) },
  { label: "dither", note: "ordered palette", manifest: one([bg, plate(round(), flat([52, 90, 120])), { dither: { levels: 3 } }]) },
  { label: "vignette", note: "dark corners", manifest: one([bg, plate(round(), flat([52, 90, 120])), { vignette: { amount: 0.7 } }]) },
  { label: "glow", note: "bloom", manifest: one([bg, plate(round(), flat([52, 90, 120])), { glow: { radius: 2, amount: 0.7 } }]) },
  { label: "warp", note: "domain distortion", manifest: one([bg, plate(round(), flat([52, 90, 120])), { warp: { amount: 4, scale: 9 } }]) },
  { label: "relief", note: "directional light", manifest: one([bg, plate(round(), flat([52, 90, 120])), { relief: { strength: 1.2, angle: 45 } }]) },
  { label: "cracks", note: "fracture network", manifest: one([bg, plate(round(), flat([52, 90, 120])), { cracks: { amount: 0.9, cells: 8 } }]) },
  { label: "veins", note: "bright seams", manifest: one([bg, plate(round(), flat([52, 90, 120])), { veins: { amount: 0.8, cells: 7 } }]) },
  { label: "erode", note: "weathering", manifest: one([bg, plate(round(), flat([52, 90, 120])), { erode: { amount: 0.4, scale: 6 } }]) },
  { label: "oxide", note: "rust patches", manifest: one([bg, plate(round(), flat([52, 90, 120])), { oxide: { amount: 0.55, scale: 7 } }]) },
  { label: "speckle", note: "pits and flecks", manifest: one([bg, plate(round(), flat([52, 90, 120])), { speckle: { amount: 0.15 } }]) },
  { label: "facet", note: "crystal facets", manifest: one([bg, plate(round(), flat([52, 90, 120])), { facet: { cells: 10, strength: 0.8 } }]) },
  { label: "shots", note: "bullet craters", manifest: one([bg, plate(round(), flat([52, 90, 120])), { shots: { count: 5, size: 4 } }]) },
  { label: "scratches", note: "surface damage", manifest: one([bg, plate(round(), flat([52, 90, 120])), { scratches: { count: 12 } }]) },
  { label: "stains", note: "spills and blood", manifest: one([bg, plate(round(), flat([52, 90, 120])), { stains: { count: 3, size: 10 } }]) },
  { label: "tile", note: "seamless edges", manifest: one([bg, plate(round(), flat([52, 90, 120])), { tile: { blend: 8 } }]) },
  { label: "rivets", note: "riveted plate", manifest: one([bg, plate(round(), flat([52, 90, 120])), { rivets: { spacing: 10, size: 2 } }]) },
  { label: "greeble", note: "small mechanical details", manifest: one([bg, plate(round(), flat([52, 90, 120])), { greeble: { count: 20, size: 5 } }]) },
  { label: "explosion", note: "animated fireball sprite", animated: true,
    manifest: one([{ explosion: { radius: 0.5, particles: 22, debris: 10 } }], 7, { alpha_index: 255 }) },
  { label: "spark", note: "animated starburst flash", animated: true,
    manifest: one([{ spark: { rays: 10, radius: 0.4, style: "pulse" } }], 5, { alpha_index: 255 }) },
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
  const items = custom.length
    ? custom.map((node, index) => ({
        label: node.dataset.label ?? `item ${index + 1}`,
        note: node.dataset.note ?? "",
        manifest: node.textContent ?? "{}",
        text: true,
      }))
    : GALLERIES[name] ?? [];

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
