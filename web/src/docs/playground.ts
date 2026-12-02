// Live documentation components for the texgen book.
//
// Everything is rendered by the real TypeScript engine in the browser:
//  - .texgen-playground  editable JSON5 + side-by-side preview
//  - .texgen-gallery     built-in galleries (shapes, fills, borders, ...)
//
// Bundled to docs/src/playground.js by web/tools/build_docs_playground.mjs.

import {
  parseManifest, renderAll, tableFromBytes, tableFromColours, frameRgba,
} from "../engine/index";

declare const __PALETTE_B64__: string;

type Tri = [number, number, number];

// ---------------------------------------------------------------- palette ----

function bytesFromBase64(text: string): Uint8Array {
  const raw = atob(text);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const DEFAULT_BITS = 6;
const DEFAULT_TABLE = tableFromBytes(bytesFromBase64(__PALETTE_B64__), DEFAULT_BITS);

function tableFor(manifest: any) {
  const colours = manifest?.palette?.colours;
  if (Array.isArray(colours) && colours.length === 256) {
    return tableFromColours(colours as Tri[], manifest.palette.bits ?? DEFAULT_BITS);
  }
  return DEFAULT_TABLE;
}

function css(rgb: ArrayLike<number>): string {
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}

function hex(rgb: ArrayLike<number>): string {
  return "#" + [0, 1, 2]
    .map(i => Math.max(0, Math.min(255, rgb[i] | 0)).toString(16).padStart(2, "0"))
    .join("");
}

// ------------------------------------------------------------------ shared ----

function make<T extends HTMLElement>(tag: string, cls?: string, text?: string): T {
  const node = document.createElement(tag) as T;
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function drawFrame(canvas: HTMLCanvasElement, rendered: any, table: any, frame: number) {
  const f = Math.max(0, Math.min(frame, rendered.frames.length - 1));
  canvas.width = rendered.width;
  canvas.height = rendered.height;
  const ctx = canvas.getContext("2d")!;
  ctx.putImageData(new ImageData(frameRgba(rendered, table, f),
                                 rendered.width, rendered.height), 0, 0);
}

function drawStrip(canvas: HTMLCanvasElement, table: any) {
  canvas.width = 256;
  canvas.height = 10;
  const ctx = canvas.getContext("2d")!;
  for (let i = 0; i < 256; i++) {
    ctx.fillStyle = css(table.toRgb(i));
    ctx.fillRect(i, 0, 1, 10);
  }
}

function fmtMs(value: number): string {
  return value < 10 ? value.toFixed(1) : value.toFixed(0);
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" } as any)[ch]);
}

const TOKEN = new RegExp(
  "(//[^\\n]*|/\\*[\\s\\S]*?\\*/)" +          // comments
  "|(\"(?:\\\\.|[^\"\\\\])*\"|'(?:\\\\.|[^'\\\\])*')" + // strings
  "|\\b(true|false|null)\\b" +                     // literals
  "|(-?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?)" + // numbers
  "|([A-Za-z_$][\\w$]*)(?=\\s*:)" +                // bare keys
  "|([{}\\[\\],:])",                               // punctuation
  "g",
);

/** Minimal JSON5 highlighter shared by the editor and static code blocks. */
function highlightJson(text: string): string {
  let out = "";
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const index = match.index ?? 0;
    out += escapeHtml(text.slice(last, index));
    const whole = match[0];
    const cls = match[1] ? "com" : match[2] ? "str" : match[3] ? "lit"
      : match[4] ? "num" : match[5] ? "key" : "punc";
    out += `<span class="tg-tok-${cls}">${escapeHtml(whole)}</span>`;
    last = index + whole.length;
  }
  out += escapeHtml(text.slice(last));
  return out;
}

function highlightCodeBlocks() {
  const selector = "pre > code.language-json, pre > code.language-json5, " +
                   "pre > code.language-jsonc";
  for (const code of document.querySelectorAll<HTMLElement>(selector)) {
    if (code.dataset.tgHighlighted) continue;
    code.dataset.tgHighlighted = "1";
    code.innerHTML = highlightJson(code.textContent ?? "");
  }
}

// ----------------------------------------------------------------- samples ----
type Sample = { label: string; manifest: any };
const sample = (label: string, ops: any[], frames = 1): Sample => ({
  label,
  manifest: {
    canvas: { width: 64, height: 64 },
    textures: { demo: { frames, ops } },
  },
});
const sBg = { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [8, 10, 14] } } };
const sPlate = (shape: any, fill: any, extra: any = {}) =>
  ({ paint: { shape, fill, ...extra } });
const sChamfer = { kind: "chamfer", rect: [10, 10, 54, 54], corner: 12 };
const sRound = { kind: "round", rect: [10, 10, 54, 54], radius: 12 };
const sStar = { kind: "polygon",
  points: [[32, 5], [39, 24], [59, 24], [43, 36], [49, 58],
           [32, 45], [15, 58], [21, 36], [5, 24], [25, 24]] };

const SAMPLES: Record<string, Sample[]> = {
  general: [
    sample("chamfer plate", [sBg, sPlate(sChamfer, { kind: "brushed", colour: [30, 46, 60], brushed: 0.06 })]),
    sample("star sigil", [sBg, sPlate(sStar, { kind: "flat", colour: [60, 150, 200] })]),
    sample("plasma", [sPlate({ kind: "whole" }, { kind: "plasma", colour: [3, 6, 16], colour2: [44, 12, 56], scale: 1.3 })], 8),
    sample("screen", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] },
      { kind: "flat", colour: [8, 10, 12] },
      { border: { width: 2, style: "inset" }, content: { kind: "wave", ink: [80, 230, 200] } })], 6),
    sample("trim stack", [sBg, sPlate({ kind: "polygon", points: [[12, 8], [52, 8], [52, 56], [12, 56]] },
      { kind: "flat", colour: [26, 28, 30] },
      { trim: [{ side: "in", size: 64, colour: [0, 0, 0] },
               { side: "in", size: 3, colour: [70, 4, 6] },
               { side: "out", size: 3, colour: [8, 10, 64], style: "raised" }] })]),
    sample("raised bezel", [sBg, sPlate(sRound, { kind: "flat", colour: [34, 38, 42] },
      { border: { width: 3, style: "raised", colour: [40, 90, 140], highlight: [150, 210, 255], shadow: [8, 18, 30] } })]),
    sample("profile", [sBg, sPlate(sChamfer, { kind: "profile", stops: [[0, [10, 14, 36]], [0.5, [72, 158, 214]], [1, [12, 22, 52]]] })]),
    sample("grain", [sBg, sPlate(sRound, { kind: "flat", colour: [52, 90, 120] }), { grain: { amount: 0.06 } }]),
  ],
  shapes: [
    sample("round", [sBg, sPlate(sRound, { kind: "flat", colour: [60, 150, 200] })]),
    sample("chamfer", [sBg, sPlate(sChamfer, { kind: "flat", colour: [60, 150, 200] })]),
    sample("star", [sBg, sPlate(sStar, { kind: "flat", colour: [60, 150, 200] })]),
    sample("mask cross", [sBg, sPlate({ kind: "mask", rects: [[24, 8, 40, 56], [8, 24, 56, 40]] }, { kind: "flat", colour: [60, 150, 200] })]),
    sample("inset", [sBg, sPlate({ kind: "chamfer", rect: [6, 6, 58, 58], corner: 10, inset: 4 }, { kind: "flat", colour: [60, 150, 200] })]),
    sample("whole", [sPlate({ kind: "whole" }, { kind: "flat", colour: [40, 90, 130] })]),
  ],
  fills: [
    sample("flat", [sBg, sPlate(sChamfer, { kind: "flat", colour: [52, 128, 178] })]),
    sample("profile", [sBg, sPlate(sChamfer, { kind: "profile", stops: [[0, [10, 14, 36]], [0.45, [72, 158, 214]], [1, [12, 22, 52]]] })]),
    sample("brushed", [sBg, sPlate(sChamfer, { kind: "brushed", colour: [70, 132, 168], brushed: 0.12 })]),
    sample("plasma", [sPlate({ kind: "whole" }, { kind: "plasma", colour: [3, 6, 16], colour2: [44, 12, 56], scale: 1.3, speed: 0.9 })], 8),
    sample("combine", [sBg, sPlate(sChamfer, { kind: "brushed", colour: [60, 90, 120], brushed: 0.04 }), { grain: { amount: 0.02 } }]),
  ],
  borders: [
    sample("raised", [sBg, sPlate(sRound, { kind: "flat", colour: [34, 38, 42] }, { border: { width: 3, style: "raised", colour: [40, 90, 140], highlight: [150, 210, 255], shadow: [8, 18, 30] } })]),
    sample("inset", [sBg, sPlate(sRound, { kind: "flat", colour: [34, 38, 42] }, { border: { width: 3, style: "inset", colour: [40, 90, 140], highlight: [150, 210, 255], shadow: [8, 18, 30] } })]),
    sample("flat ring", [sBg, sPlate(sRound, { kind: "flat", colour: [34, 38, 42] }, { border: { width: 3, style: "none", colour: [40, 90, 140] } })]),
    sample("thick chamfer", [sBg, sPlate(sChamfer, { kind: "flat", colour: [30, 34, 38] }, { border: { width: 6, style: "raised", colour: [60, 100, 150] } })]),
    sample("double edge", [sBg, sPlate(sStar, { kind: "flat", colour: [30, 34, 38] }, { border: { width: 2, style: "inset", colour: [70, 30, 30] } })]),
  ],
  trims: [
    sample("red in", [sBg, sPlate(sChamfer, { kind: "flat", colour: [26, 28, 30] }, { trim: [{ side: "in", size: 2, colour: [70, 4, 6] }] })]),
    sample("blue out", [sBg, sPlate(sChamfer, { kind: "flat", colour: [26, 28, 30] }, { trim: [{ side: "out", size: 2, colour: [8, 10, 64] }] })]),
    sample("black fill + red", [sBg, sPlate(sChamfer, { kind: "flat", colour: [26, 28, 30] }, { trim: [{ side: "in", size: 64, colour: [0, 0, 0] }, { side: "in", size: 3, colour: [70, 4, 6] }] })]),
    sample("stacked", [sBg, sPlate({ kind: "polygon", points: [[12, 8], [52, 8], [52, 56], [12, 56]] }, { kind: "flat", colour: [26, 28, 30] }, { trim: [{ side: "in", size: 64, colour: [0, 0, 0] }, { side: "in", size: 3, colour: [70, 4, 6] }, { side: "out", size: 3, colour: [8, 10, 64], style: "raised" }] })]),
    sample("raised rim", [sBg, sPlate(sRound, { kind: "flat", colour: [30, 32, 34] }, { trim: [{ side: "in", size: 4, colour: [60, 64, 68], style: "raised", highlight: [190, 210, 230], shadow: [4, 6, 10] }] })]),
  ],
  content: [
    sample("wave", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "wave", ink: [80, 230, 200] } })], 8),
    sample("text", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "text", lines: ["TEXGEN", "LIVE"] } })]),
    sample("fire", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "fire" } })], 8),
    sample("chart", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "chart" } })], 8),
    sample("plasma", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "plasma", ink: [16, 8, 40], ink2: [110, 30, 120] } })], 8),
  ],
  animations: [
    sample("wave", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "wave", ink: [80, 230, 200] } })], 8),
    sample("fire", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "fire" } })], 8),
    sample("static", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "static" } })], 8),
    sample("camera", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "camera" } })], 8),
    sample("plasma", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "plasma" } })], 8),
    sample("rain", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "rain", ink: [80, 220, 160] } })], 8),
    sample("radar", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "radar", ink: [80, 220, 160] } })], 8),
    sample("comet", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "comet", ink2: [220, 180, 60] } })], 8),
  ],
  screens: [
    sample("text", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "text", lines: ["SYSTEM", "READY"] } })]),
    sample("chart", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "chart" } })]),
    sample("keys", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "keys" } })]),
    sample("crest", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "crest" } })]),
    sample("window", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "window" } })], 8),
    sample("terminal", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "terminal", lines: ["> BOOT", "> LINK OK", "READY"] } })]),
    sample("dashboard", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "dashboard" } })]),
    sample("keypad", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "keypad" } })]),
  ],
  frames: [
    sample("blue plate", [sBg, sPlate(sChamfer, { kind: "flat", colour: [40, 80, 120] })]),
    sample("red plate", [sBg, sPlate(sChamfer, { kind: "flat", colour: [130, 36, 36] })]),
    sample("green plate", [sBg, sPlate(sChamfer, { kind: "flat", colour: [36, 130, 60] })]),
    sample("star", [sBg, sPlate(sStar, { kind: "flat", colour: [60, 150, 200] })]),
    sample("screen", [sBg, sPlate({ kind: "rect", rect: [8, 8, 56, 56] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "bars" } })]),
  ]
};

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
  { label: "plasma", note: "animated summed sines", animated: true,
    manifest: one([plate({ kind: "whole" }, {
      kind: "plasma", colour: [3, 6, 16], colour2: [44, 12, 56],
      scale: 1.3, speed: 0.9,
    })], 8) },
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

function mountGallery(root: HTMLElement) {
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
    tile.append(frame, caption);

    try {
      const manifest = parseManifest(item.text ? item.manifest : JSON.stringify(item.manifest));
      const table = tableFor(manifest);
      const rendered = renderAll(manifest, table);
      const texture = rendered[Object.keys(rendered)[0]];
      drawFrame(canvas, texture, table, 0);
      if (texture.frames.length > 1) {
        tile.dataset.animated = "1";
        let visible = true;
        let current = 0;
        if ("IntersectionObserver" in window) {
          new IntersectionObserver(entries => {
            visible = entries[0].isIntersecting;
          }, { threshold: 0.05 }).observe(tile);
        }
        setInterval(() => {
          if (!visible || document.hidden) return;
          current = (current + 1) % texture.frames.length;
          drawFrame(canvas, texture, table, current);
        }, 110);
      }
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
          api(JSON.stringify(item.manifest, null, 2));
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

// --------------------------------------------------------------- playground ----

function mountPlayground(root: HTMLElement) {
  const sourceNode = root.querySelector<HTMLScriptElement>(".texgen-source");
  const initial = (sourceNode?.textContent ?? "{ textures: {} }").trim();
  sourceNode?.remove();
  root.classList.add("tg-playground");

  const state = {
    source: initial,
    texture: root.dataset.texture ?? null as string | null,
    frame: 0,
    playing: false,
    timer: 0 as any,
    rendered: null as any,
    table: null as any,
    manifest: null as any,
    lastGood: initial,
  };

  // ---- chrome -----------------------------------------------------------
  const header = make("div", "tg-head");
  const title = make("div", "tg-title");
  const dot = make("span", "tg-dot");
  title.append(dot, make("span", "", "LIVE TEXTURE LAB"));
  const stats = make("span", "tg-stats", "booting…");
  const maxBtn = make<HTMLButtonElement>("button", "tg-btn tg-max-btn", "⛶ maximize");
  header.append(title, stats, maxBtn);

  const body = make("div", "tg-body");
  const editorPane = make("div", "tg-editor-pane");
  const editorBar = make("div", "tg-bar");
  const file = make("span", "tg-file", "manifest.json5");
  const lineCount = make("span", "tg-lines-count", "");
  const samples = SAMPLES[root.dataset.samples ?? "general"] ?? SAMPLES.general;
  const sampleSelect = make<HTMLSelectElement>("select", "tg-select tg-sample");
  const none = make<HTMLOptionElement>("option", "", "samples…");
  none.value = "";
  sampleSelect.append(none);
  samples.forEach((entry, index) => {
    const option = make<HTMLOptionElement>("option", "", entry.label);
    option.value = String(index);
    sampleSelect.append(option);
  });
  editorBar.append(file, sampleSelect, lineCount);
  const editorWrap = make("div", "tg-editor-wrap");
  const gutter = make("div", "tg-gutter", "1");
  const stack = make("div", "tg-editor-stack");
  const highlight = make<HTMLPreElement>("pre", "tg-highlight");
  const highlightCode = make("code");
  highlight.append(highlightCode);
  const editor = make<HTMLTextAreaElement>("textarea", "tg-editor");
  editor.value = initial;
  editor.spellcheck = false;
  editor.setAttribute("aria-label", "manifest JSON5 editor");
  stack.append(highlight, editor);
  editorWrap.append(gutter, stack);

  const previewPane = make("div", "tg-preview-pane");
  const controls = make("div", "tg-controls");
  const textureSelect = make<HTMLSelectElement>("select", "tg-select");
  const frameRange = make<HTMLInputElement>("input", "tg-range");
  frameRange.type = "range";
  frameRange.min = "0";
  frameRange.max = "0";
  frameRange.value = "0";
  const frameLabel = make("span", "tg-frame", "1/1");
  const play = make<HTMLButtonElement>("button", "tg-btn tg-play", "▶ play");
  controls.append(textureSelect, frameRange, frameLabel, play);

  const stage = make("div", "tg-stage");
  const checker = make("div", "tg-checker");
  const canvas = make<HTMLCanvasElement>("canvas", "tg-canvas tg-main-canvas");
  const hint = make("div", "tg-pixel-hint", "hover a pixel");
  checker.append(canvas, hint);
  const error = make("div", "tg-error");
  error.hidden = true;
  const strip = make<HTMLCanvasElement>("canvas", "tg-strip");
  previewPane.append(controls, stage, error, strip);
  stage.append(checker);

  const toolbar = make("div", "tg-toolbar");
  const renderBtn = make<HTMLButtonElement>("button", "tg-btn", "render ⌘↵");
  const resetBtn = make<HTMLButtonElement>("button", "tg-btn", "reset");
  const copyBtn = make<HTMLButtonElement>("button", "tg-btn", "copy");
  const downloadBtn = make<HTMLButtonElement>("button", "tg-btn", "download");
  const status = make("span", "tg-status", "live");
  toolbar.append(renderBtn, resetBtn, copyBtn, downloadBtn, status);

  editorPane.append(editorBar, editorWrap, toolbar);
  body.append(editorPane, previewPane);
  root.append(header, body);

  // ---- rendering --------------------------------------------------------
  let debounce = 0 as any;
  const schedule = () => {
    clearTimeout(debounce);
    debounce = setTimeout(renderNow, 180);
  };

  function paintHighlight() {
    highlightCode.innerHTML = highlightJson(editor.value) + "\n";
  }

  function syncScroll() {
    highlight.scrollTop = editor.scrollTop;
    highlight.scrollLeft = editor.scrollLeft;
    gutter.scrollTop = editor.scrollTop;
  }

  function updateGutter() {
    const count = editor.value.split("\n").length;
    gutter.textContent = Array.from({ length: count }, (_, i) => i + 1).join("\n");
    lineCount.textContent = `${count} lines`;
    paintHighlight();
    syncScroll();
  }

  function setSource(text: string) {
    state.source = text;
    editor.value = text;
    updateGutter();
    renderNow();
  }

  function updateFrame() {
    if (!state.rendered) return;
    const texture = state.rendered[state.texture!];
    if (!texture) return;
    const total = texture.frames.length;
    state.frame = Math.max(0, Math.min(state.frame, total - 1));
    frameRange.max = String(total - 1);
    frameRange.value = String(state.frame);
    frameLabel.textContent = `${state.frame + 1}/${total}`;
    drawFrame(canvas, texture, state.table, state.frame);
  }

  function stop() {
    state.playing = false;
    play.textContent = "▶ play";
    clearInterval(state.timer);
    state.timer = 0;
  }

  function start() {
    if (!state.rendered) return;
    const texture = state.rendered[state.texture!];
    if (!texture || texture.frames.length < 2) return;
    state.playing = true;
    play.textContent = "⏸ pause";
    state.timer = setInterval(() => {
      state.frame = (state.frame + 1) % texture.frames.length;
      updateFrame();
    }, 110);
  }

  function renderNow() {
    const started = performance.now();
    try {
      const manifest = parseManifest(state.source);
      const table = tableFor(manifest);
      const rendered = renderAll(manifest, table);
      const names = Object.keys(rendered);
      if (!names.length) throw new Error("manifest has no textures");
      if (!state.texture || !rendered[state.texture]) state.texture = names[0];

      state.manifest = manifest;
      state.table = table;
      state.rendered = rendered;
      state.lastGood = state.source;
      error.hidden = true;
      root.classList.remove("tg-err");
      status.textContent = "live";
      status.classList.remove("tg-status-bad");

      textureSelect.innerHTML = "";
      for (const name of names) {
        const option = make<HTMLOptionElement>("option", "", name);
        option.value = name;
        textureSelect.append(option);
      }
      textureSelect.value = state.texture;

      const texture = rendered[state.texture];
      stats.textContent =
        `${texture.width}×${texture.height} · ${texture.frames.length} frame` +
        `${texture.frames.length === 1 ? "" : "s"} · ` +
        `${fmtMs(performance.now() - started)} ms`;

      state.frame = 0;
      updateFrame();
      drawStrip(strip, table);
      stop();
    } catch (failure) {
      const message = (failure as Error).message;
      error.textContent = message;
      error.hidden = false;
      root.classList.add("tg-err");
      status.textContent = "parse error";
      status.classList.add("tg-status-bad");
    }
  }

  // ---- events -----------------------------------------------------------
  editor.addEventListener("input", () => {
    state.source = editor.value;
    updateGutter();
    schedule();
  });
  editor.addEventListener("scroll", syncScroll);
  editor.addEventListener("keydown", event => {
    if (event.key === "Tab") {
      event.preventDefault();
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      editor.setRangeText("  ", start, end, "end");
      state.source = editor.value;
      updateGutter();
      schedule();
    }
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      clearTimeout(debounce);
      renderNow();
    }
  });

  sampleSelect.addEventListener("change", () => {
    const index = Number(sampleSelect.value);
    if (!Number.isInteger(index) || !samples[index]) return;
    const entry = samples[index];
    setSource(typeof entry.manifest === "string"
      ? entry.manifest
      : JSON.stringify(entry.manifest, null, 2));
    status.textContent = entry.label;
    sampleSelect.value = String(index);
  });

  maxBtn.addEventListener("click", () => {
    const on = !root.classList.contains("tg-max");
    for (const other of document.querySelectorAll(".texgen-playground.tg-max")) {
      other.classList.remove("tg-max");
      const button = other.querySelector(".tg-max-btn");
      if (button) button.textContent = "⛶ maximize";
    }
    root.classList.toggle("tg-max", on);
    document.body.classList.toggle("tg-max-open", on);
    maxBtn.textContent = on ? "⛶ restore" : "⛶ maximize";
    if (on) root.scrollIntoView({ block: "start" });
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && root.classList.contains("tg-max")) {
      root.classList.remove("tg-max");
      document.body.classList.remove("tg-max-open");
      maxBtn.textContent = "⛶ maximize";
    }
  });

  textureSelect.addEventListener("change", () => {
    state.texture = textureSelect.value;
    state.frame = 0;
    updateFrame();
    if (state.playing) stop();
  });
  frameRange.addEventListener("input", () => {
    state.frame = Number(frameRange.value);
    updateFrame();
  });
  play.addEventListener("click", () => {
    if (state.playing) stop(); else start();
  });
  renderBtn.addEventListener("click", renderNow);

  resetBtn.addEventListener("click", () => {
    setSource(initial);
    sampleSelect.value = "";
  });
  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(state.source);
      status.textContent = "copied";
      setTimeout(() => (status.textContent = "live"), 900);
    } catch {
      status.textContent = "copy failed";
    }
  });
  downloadBtn.addEventListener("click", () => {
    const blob = new Blob([state.source], { type: "text/plain" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "manifest.json5";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });

  canvas.addEventListener("mousemove", event => {
    if (!state.rendered) return;
    const texture = state.rendered[state.texture!];
    const box = canvas.getBoundingClientRect();
    const x = Math.floor((event.clientX - box.left) / box.width * texture.width);
    const y = Math.floor((event.clientY - box.top) / box.height * texture.height);
    if (x < 0 || y < 0 || x >= texture.width || y >= texture.height) return;
    const index = texture.frames[state.frame][y * texture.width + x];
    hint.textContent = `x ${x} y ${y} · index ${index} · ${hex(state.table.toRgb(index))}`;
  });
  canvas.addEventListener("mouseleave", () => {
    hint.textContent = "hover a pixel";
  });

  (root as any).__tgSetSource = (text: string) => setSource(text);

  updateGutter();
  renderNow();
  highlightCodeBlocks();
}

// ---------------------------------------------------------------- 500 ideas ----

type Theme = {
  name: string;
  adjectives: string[];
  nouns: string[];
  palette: [number, number, number][];
  shapes: string[];
  fills: string[];
  contents: string[];
  effect: "bevel" | "grain" | "lines";
};

const THEMES: Theme[] = [
  { name: "Deep Space", adjectives: ["Void", "Nebula", "Quasar", "Comet", "Orbit"],
    nouns: ["Drift", "Bloom", "Beacon", "Tide"],
    palette: [[3, 6, 16], [44, 12, 56], [90, 170, 255], [8, 12, 18]],
    shapes: ["star", "ring", "hexagon"], fills: ["plasma", "radial", "noise"],
    contents: ["warp", "radar", "comet", "orbit"], effect: "grain" },
  { name: "Haunted Lab", adjectives: ["Ghost", "Static", "Broken", "Cold", "Neon"],
    nouns: ["Experiment", "Console", "Sample", "Signal"],
    palette: [[6, 10, 10], [60, 220, 160], [180, 40, 120], [10, 14, 14]],
    shapes: ["blob", "arch", "frame"], fills: ["hologram", "scanlines", "swirl"],
    contents: ["static", "broken", "terminal", "scope"], effect: "bevel" },
  { name: "Candy Shop", adjectives: ["Sugar", "Bubble", "Mint", "Cherry", "Lemon"],
    nouns: ["Swirl", "Drop", "Tile", "Pop"],
    palette: [[80, 16, 40], [255, 190, 210], [120, 255, 210], [250, 220, 120]],
    shapes: ["capsule", "blob", "round", "star"], fills: ["stripes", "dots", "checker"],
    contents: ["sparkle", "menu", "score", "keypad"], effect: "grain" },
  { name: "Brutalist", adjectives: ["Concrete", "Iron", "Slab", "Grey", "Monolith"],
    nouns: ["Block", "Frame", "Grid", "Wall"],
    palette: [[8, 8, 8], [80, 80, 74], [150, 150, 140], [20, 20, 20]],
    shapes: ["frame", "grid", "cross"], fills: ["carbon", "bricks", "halftone"],
    contents: ["menu", "settings", "status", "telemetry"], effect: "bevel" },
  { name: "Bioluminescence", adjectives: ["Glow", "Reef", "Jelly", "Plankton", "Deep"],
    nouns: ["Pulse", "Drift", "Bloom", "Tide"],
    palette: [[2, 10, 18], [20, 180, 200], [80, 255, 170], [4, 20, 30]],
    shapes: ["blob", "ellipse", "waveplate"], fills: ["radial", "voronoi", "waves"],
    contents: ["pulse", "ripple", "fireflies", "orbit"], effect: "grain" },
  { name: "Retro Arcade", adjectives: ["Pixel", "Coin", "High", "Turbo", "Bonus"],
    nouns: ["Score", "Run", "Stage", "Combo"],
    palette: [[10, 6, 20], [255, 80, 120], [80, 220, 255], [250, 220, 80]],
    shapes: ["arrow", "star", "chevron"], fills: ["stripes", "checker", "grid"],
    contents: ["score", "countdown", "media", "keypad"], effect: "grain" },
  { name: "Weather Station", adjectives: ["Storm", "Frost", "Solar", "Rain", "Wind"],
    nouns: ["Gauge", "Front", "Cell", "Pattern"],
    palette: [[6, 12, 20], [90, 160, 220], [230, 240, 255], [20, 40, 60]],
    shapes: ["capsule", "hexagon", "waveplate"], fills: ["waves", "scanlines", "gradient"],
    contents: ["dashboard", "map", "gauge", "telemetry"], effect: "bevel" },
  { name: "Dungeon", adjectives: ["Rust", "Torch", "Iron", "Crypt", "Gloom"],
    nouns: ["Door", "Key", "Map", "Rune"],
    palette: [[10, 8, 6], [120, 70, 30], [200, 160, 80], [30, 26, 20]],
    shapes: ["arch", "cross", "gear"], fills: ["bricks", "noise", "carbon"],
    contents: ["map", "menu", "login", "terminal"], effect: "bevel" },
  { name: "Solar Punk", adjectives: ["Sun", "Leaf", "Glass", "Hive", "Bloom"],
    nouns: ["Panel", "Garden", "Grid", "Cell"],
    palette: [[20, 30, 10], [220, 190, 60], [80, 180, 90], [250, 240, 190]],
    shapes: ["hexagon", "blob", "ellipse"], fills: ["hex", "gradient", "dots"],
    contents: ["dashboard", "progress", "status", "chart"], effect: "bevel" },
  { name: "Vaporwave", adjectives: ["Miami", "Chrome", "Palm", "VHS", "Sunset"],
    nouns: ["Grid", "Wave", "Drive", "Dream"],
    palette: [[20, 8, 30], [255, 90, 180], [80, 230, 255], [250, 210, 120]],
    shapes: ["triangle", "frame", "star"], fills: ["gradient", "stripes", "plasma"],
    contents: ["wave", "marquee", "media", "window"], effect: "grain" },
  { name: "Nanotech", adjectives: ["Micro", "Atom", "Quantum", "Nano", "Cell"],
    nouns: ["Probe", "Lattice", "Swarm", "Core"],
    palette: [[4, 10, 12], [40, 220, 200], [200, 255, 120], [10, 30, 34]],
    shapes: ["gear", "grid", "hexagon"], fills: ["circuit", "voronoi", "dots"],
    contents: ["telemetry", "scope", "radar", "progress"], effect: "bevel" },
  { name: "Jungle Ruins", adjectives: ["Moss", "Vine", "Stone", "Sun", "Rain"],
    nouns: ["Temple", "Mask", "Idol", "Path"],
    palette: [[6, 14, 8], [60, 130, 50], [180, 200, 110], [20, 30, 16]],
    shapes: ["blob", "diamond", "arch"], fills: ["noise", "camo", "bricks"],
    contents: ["map", "menu", "crest", "countdown"], effect: "grain" },
  { name: "Arctic", adjectives: ["Ice", "Frost", "Polar", "Glacier", "Snow"],
    nouns: ["Field", "Shard", "Wind", "Light"],
    palette: [[6, 12, 24], [120, 200, 255], [240, 250, 255], [20, 40, 60]],
    shapes: ["diamond", "octagon", "star"], fills: ["gradient", "scanlines", "noise"],
    contents: ["scope", "compass", "window", "sparkle"], effect: "bevel" },
  { name: "Desert Radio", adjectives: ["Dust", "AM", "Short", "Sun", "Static"],
    nouns: ["Wave", "Tower", "Signal", "Band"],
    palette: [[14, 10, 6], [200, 140, 60], [250, 220, 160], [40, 30, 18]],
    shapes: ["waveplate", "arrow", "capsule"], fills: ["waves", "halftone", "gradient"],
    contents: ["wave", "telemetry", "chart", "equalizer"], effect: "grain" },
  { name: "Underwater", adjectives: ["Coral", "Abyss", "Tide", "Pearl", "Kelp"],
    nouns: ["Reef", "Current", "Dive", "Shell"],
    palette: [[3, 12, 22], [20, 150, 180], [255, 160, 120], [10, 40, 50]],
    shapes: ["blob", "ellipse", "waveplate"], fills: ["swirl", "waves", "noise"],
    contents: ["ripple", "orbit", "wave", "map"], effect: "grain" },
  { name: "Circuit Board", adjectives: ["Copper", "Trace", "Logic", "Bus", "Clock"],
    nouns: ["Board", "Chip", "Line", "Array"],
    palette: [[4, 12, 8], [30, 180, 90], [220, 200, 80], [10, 24, 18]],
    shapes: ["grid", "frame", "cross"], fills: ["circuit", "checker", "stripes"],
    contents: ["telemetry", "dashboard", "scope", "progress"], effect: "bevel" },
  { name: "Ritual", adjectives: ["Blood", "Moon", "Ash", "Bone", "Flame"],
    nouns: ["Sigil", "Circle", "Mark", "Chant"],
    palette: [[10, 4, 4], [180, 30, 30], [240, 210, 160], [30, 10, 10]],
    shapes: ["star", "ring", "diamond"], fills: ["radial", "swirl", "noise"],
    contents: ["crest", "menu", "countdown", "sparkle"], effect: "grain" },
  { name: "Orbital Factory", adjectives: ["Foundry", "Dock", "Steel", "Cargo", "Zero"],
    nouns: ["Bay", "Arm", "Crate", "Line"],
    palette: [[8, 10, 14], [150, 160, 170], [240, 170, 60], [30, 36, 44]],
    shapes: ["gear", "frame", "arrow"], fills: ["carbon", "grid", "stripes"],
    contents: ["progress", "status", "map", "menu"], effect: "bevel" },
  { name: "Dreamscape", adjectives: ["Lucid", "Soft", "Fever", "Cloud", "Echo"],
    nouns: ["Wave", "Field", "Bloom", "Haze"],
    palette: [[20, 10, 30], [160, 120, 255], [255, 200, 220], [30, 20, 50]],
    shapes: ["blob", "ellipse", "star"], fills: ["swirl", "plasma", "gradient"],
    contents: ["warp", "vortex", "pulse", "sparkle"], effect: "grain" },
  { name: "Junk Market", adjectives: ["Scrap", "Street", "Lucky", "Cheap", "Neon"],
    nouns: ["Stall", "Sign", "Box", "Deal"],
    palette: [[12, 8, 4], [240, 160, 40], [80, 220, 200], [180, 40, 40]],
    shapes: ["arrow", "capsule", "frame"], fills: ["checker", "halftone", "dots"],
    contents: ["menu", "barcode", "score", "media"], effect: "grain" },
  { name: "Ice Cavern", adjectives: ["Blue", "Crystal", "Frozen", "Silent", "Deep"],
    nouns: ["Hall", "Shard", "Pool", "Gate"],
    palette: [[4, 10, 20], [80, 170, 230], [220, 245, 255], [12, 30, 44]],
    shapes: ["hexagon", "diamond", "ring"], fills: ["voronoi", "gradient", "waves"],
    contents: ["ripple", "scope", "compass", "window"], effect: "bevel" },
  { name: "Forest Signal", adjectives: ["Pine", "Fern", "Moss", "Dawn", "Hollow"],
    nouns: ["Tower", "Beacon", "Trail", "Canopy"],
    palette: [[6, 12, 8], [60, 150, 80], [230, 200, 80], [18, 30, 18]],
    shapes: ["triangle", "blob", "waveplate"], fills: ["noise", "camo", "dots"],
    contents: ["radar", "map", "progress", "sparkle"], effect: "grain" },
  { name: "Chrome City", adjectives: ["Glass", "Neon", "Sky", "Night", "Metro"],
    nouns: ["Tower", "Grid", "Sign", "Loop"],
    palette: [[6, 8, 14], [100, 180, 255], [255, 90, 180], [20, 24, 34]],
    shapes: ["frame", "grid", "hexagon"], fills: ["scanlines", "stripes", "gradient"],
    contents: ["dashboard", "map", "media", "settings"], effect: "bevel" },
  { name: "Toybox", adjectives: ["Wooden", "Wind-up", "Crayon", "Bouncy", "Tiny"],
    nouns: ["Robot", "Block", "Car", "Ball"],
    palette: [[20, 14, 8], [230, 80, 60], [80, 190, 240], [250, 210, 90]],
    shapes: ["capsule", "cross", "gear"], fills: ["checker", "dots", "stripes"],
    contents: ["bounce", "sparkle", "keypad", "score"], effect: "grain" },
  { name: "Data Garden", adjectives: ["Logic", "Bloom", "Vector", "Binary", "Prism"],
    nouns: ["Tree", "Leaf", "Branch", "Root"],
    palette: [[4, 10, 10], [40, 200, 140], [200, 240, 120], [12, 30, 28]],
    shapes: ["blob", "grid", "triangle"], fills: ["voronoi", "circuit", "hex"],
    contents: ["progress", "telemetry", "chart", "equalizer"], effect: "bevel" },
];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildIdeas() {
  const ideas: any[] = [];
  THEMES.forEach((theme, themeIndex) => {
    for (let n = 0; n < 20; n++) {
      const index = themeIndex * 20 + n;
      const random = mulberry32(0x9E3779B9 ^ (index * 2654435761));
      const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)];
      const int = (lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1));
      const name = `${theme.adjectives[n % 5]} ${theme.nouns[Math.floor(n / 5) % 4]}`;
      const palette = theme.palette;
      const base = palette[0], accent = palette[1], bright = palette[2], dark = palette[3];
      const inset = int(5, 10);
      const rect: [number, number, number, number] = [inset, inset, 64 - inset, 64 - inset];
      const shapeKind = pick(theme.shapes);
      const shape: any = { kind: shapeKind, rect };
      if (["star", "gear"].includes(shapeKind)) {
        shape.teeth = int(5, 12); shape.depth = int(35, 75);
      }
      if (shapeKind === "regular") { shape.sides = int(3, 9); shape.angle = -90; }
      if (shapeKind === "grid") { shape.spacing = int(6, 12); shape.thickness = int(10, 40); }
      if (shapeKind === "stripes") { shape.spacing = int(6, 12); shape.thickness = int(10, 40); shape.angle = int(0, 90); }
      if (shapeKind === "checker") shape.spacing = int(6, 12);
      if (shapeKind === "waveplate") { shape.waves = int(2, 6); shape.amplitude = int(2, 7); }
      if (shapeKind === "arrow") { shape.thickness = int(25, 60); shape.direction = pick(["left", "right", "up", "down"]); }
      if (shapeKind === "chevron") { shape.thickness = int(20, 60); shape.direction = pick(["up", "down"]); }
      if (shapeKind === "ring") shape.thickness = int(4, 14);
      if (shapeKind === "cross") shape.thickness = int(20, 50);
      if (shapeKind === "blob") shape.power = 0.6 + random() * 4;
      if (shapeKind === "frame") shape.thickness = int(8, 30);

      const fillKind = pick(theme.fills);
      const fill: any = {
        kind: fillKind, colour: accent, colour2: bright,
        cells: int(4, 12), angle: int(0, 90), contrast: 1.2 + random() * 2,
        scale: 0.8 + random() * 1.4, speed: 0.4 + random() * 1.8,
      };

      const ops: any[] = [];
      const backgroundFill = random() < 0.28
        ? { kind: pick(["checker", "dots", "scanlines", "carbon"]), colour: base,
            colour2: dark, cells: int(4, 10) }
        : { kind: "flat", colour: base };
      ops.push({ paint: { shape: { kind: "whole" }, fill: backgroundFill } });
      const main: any = { shape, fill };
      const trimMode = int(0, 4);
      if (trimMode === 1) {
        main.border = { width: int(2, 6), style: pick(["raised", "inset", "none"]),
                        colour: dark, highlight: bright, shadow: base };
      } else if (trimMode === 2) {
        main.trim = [
          { side: "in", size: 64, colour: dark },
          { side: "in", size: int(2, 4), colour: accent },
          { side: "out", size: int(2, 4), colour: bright, style: "raised" },
        ];
      } else if (trimMode === 3) {
        main.trim = [
          { side: "in", size: int(2, 5), colour: accent },
          { side: "in", size: int(1, 2), colour: bright },
        ];
      }
      ops.push({ paint: main });

      let frames = 1;
      if (random() < 0.58) {
        const contentKind = pick(theme.contents);
        const content: any = {
          kind: contentKind, ink: bright, ink2: accent,
          speed: 0.6 + random() * 1.8, scale: 0.8 + random() * 0.8,
          rows: int(3, 8),
          lines: contentKind === "menu" ? ["START", "LOAD", "OPTIONS", "QUIT"]
            : contentKind === "terminal" ? ["> BOOT", "> LINK OK", "READY"]
            : contentKind === "marquee" ? [`${name.toUpperCase()}  LIVE`]
            : contentKind === "score" ? [String(int(100, 9999))]
            : contentKind === "mail" ? ["INBOX " + int(1, 9)]
            : contentKind === "countdown" ? [String(int(0, 99)).padStart(2, "0")]
            : [],
        };
        const screenInset = int(10, 16);
        const screen: any = {
          shape: { kind: random() < 0.4 ? "round" : "rect", rect: [screenInset, screenInset, 64 - screenInset, 64 - screenInset], radius: 5 },
          fill: { kind: "flat", colour: dark },
          border: { width: 2, style: "inset", colour: base },
          content,
        };
        ops.push({ paint: screen });
        frames = ["terminal", "dashboard", "menu", "login", "barcode", "gauge",
                  "score", "compass", "scope", "telemetry", "mail", "chat",
                  "sheet", "media", "settings", "status", "keypad"].includes(contentKind) ? 2 : int(3, 8);
      }

      if (random() < 0.5) ops.push({ [theme.effect]: theme.effect === "bevel"
        ? { strength: 0.04 + random() * 0.06 }
        : theme.effect === "grain" ? { amount: 0.01 + random() * 0.06 }
        : { shade: -int(10, 40) } });

      if (random() < 0.22) {
        ops.push({ paint: {
          shape: { kind: pick(["arrow", "star", "cross", "diamond"]),
                   rect: [int(2, 10), int(2, 10), int(50, 62), int(50, 62)],
                   thickness: int(20, 50) },
          fill: { kind: "flat", colour: bright },
          trim: [{ side: "in", size: 2, colour: base }],
        } });
      }

      const manifest = {
        canvas: { width: 64, height: 64 },
        name: `${theme.name} — ${name}`,
        textures: {
          idea: { frames, seed: `${theme.name}-${name}-${index}`, ops },
        },
      };
      ideas.push({
        id: index,
        name,
        theme: theme.name,
        description: `${shapeKind} · ${fillKind}${frames > 1 ? ` · ${frames}f` : ""}`,
        manifest,
        source: JSON.stringify(manifest, null, 2),
      });
    }
  });
  return ideas;
}

const IDEAS = buildIdeas();
// a handful of adjective/noun pairs repeat across themes; disambiguate them
const usedNames = new Set<string>();
for (const idea of IDEAS) {
  if (usedNames.has(idea.name)) idea.name = `${idea.name} (${idea.theme})`;
  usedNames.add(idea.name);
}
// show all 25 themes before the second variant of any theme
IDEAS.sort((a, b) => ((a.id % 20) * 25 + Math.floor(a.id / 20))
  - ((b.id % 20) * 25 + Math.floor(b.id / 20)));
const IDEA_BY_ID = new Map(IDEAS.map(idea => [idea.id, idea]));
(window as any).__tgIdeas = IDEAS;

function mountExamples(root: HTMLElement) {
  root.classList.add("tg-examples");
  root.innerHTML = "";

  const header = make("div", "tg-exhead");
  const count = make("b", "", "500 ideas");
  const search = make<HTMLInputElement>("input", "tg-search");
  search.placeholder = "search 500 ideas…";
  search.spellcheck = false;
  const themeSelect = make<HTMLSelectElement>("select", "tg-select");
  themeSelect.append(make("option", "", "all themes"));
  for (const theme of THEMES) {
    const option = make<HTMLOptionElement>("option", "", theme.name);
    option.value = theme.name;
    themeSelect.append(option);
  }
  header.append(count, search, themeSelect);

  const grid = make("div", "tg-ideas");
  root.append(header, grid);

  let query = "";
  let theme = "";
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const card = entry.target as HTMLElement;
      observer.unobserve(card);
      const idea = IDEA_BY_ID.get(Number(card.dataset.idea));
      const canvas = card.querySelector("canvas") as HTMLCanvasElement;
      if (!idea || !canvas) continue;
      try {
        const manifest = parseManifest(idea.source);
        const table = tableFor(manifest);
        const rendered = renderAll(manifest, table);
        const texture = rendered[Object.keys(rendered)[0]];
        let best = 0, bestLuma = -1;
        for (let f = 0; f < texture.frames.length; f++) {
          const data = texture.frames[f];
          let luma = 0;
          for (let i = 0; i < data.length; i += 4) {
            const rgb = table.toRgb(data[i]);
            luma += 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
          }
          if (luma > bestLuma) { bestLuma = luma; best = f; }
        }
        drawFrame(canvas, texture, table, best);
      } catch (error) {
        card.classList.add("tg-idea-bad");
      }
    }
  }, { rootMargin: "300px" });

  function refresh() {
    const shown = IDEAS.filter(idea =>
      (!theme || idea.theme === theme)
      && (!query || `${idea.name} ${idea.theme} ${idea.description}`
        .toLowerCase().includes(query)));
    count.textContent = `${shown.length} ideas`;
    grid.innerHTML = "";
    for (const idea of shown) {
      const card = make<HTMLButtonElement>("button", "tg-idea");
      card.dataset.idea = String(idea.id);
      const canvas = make<HTMLCanvasElement>("canvas", "tg-idea-canvas");
      const meta = make("span", "tg-idea-meta");
      meta.append(make("b", "", idea.name), make("small", "", idea.theme),
                  make("em", "", idea.description));
      card.append(canvas, meta);
      card.addEventListener("click", () => openIdea(idea));
      grid.append(card);
      observer.observe(card);
    }
  }

  search.addEventListener("input", () => {
    query = search.value.trim().toLowerCase();
    refresh();
  });
  themeSelect.addEventListener("change", () => {
    theme = themeSelect.value === "all themes" ? "" : themeSelect.value;
    refresh();
  });

  refresh();

  function openIdea(idea: any) {
    const modal = make("div", "tg-modal");
    const panel = make("div", "tg-modal-panel");
    const bar = make("div", "tg-modal-bar");
    bar.append(make("b", "", idea.name),
               make("span", "", idea.theme + " · " + idea.description));
    const close = make("button", "tg-btn", "✕ close");
    bar.append(close);
    const holder = make("div", "texgen-playground tg-modal-playground");
    const source = make<HTMLScriptElement>("script");
    source.type = "text/plain";
    source.className = "texgen-source";
    source.textContent = idea.source;
    holder.append(source);
    panel.append(bar, holder);
    modal.append(panel);
    document.body.append(modal);
    document.body.classList.add("tg-modal-open");
    mountPlayground(holder);

    const dismiss = () => {
      modal.remove();
      document.body.classList.remove("tg-modal-open");
      document.removeEventListener("keydown", onKey);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector(".texgen-playground.tg-max")) dismiss();
    };
    close.addEventListener("click", dismiss);
    modal.addEventListener("click", event => {
      if (event.target === modal) dismiss();
    });
    document.addEventListener("keydown", onKey);
  }
}

// -------------------------------------------------------------------- boot ----

function boot() {
  highlightCodeBlocks();
  for (const node of document.querySelectorAll<HTMLElement>(".texgen-playground")) {
    if (node.dataset.mounted) continue;
    node.dataset.mounted = "1";
    try {
      mountPlayground(node);
    } catch (error) {
      node.append(make("pre", "tg-error", `playground failed: ${(error as Error).message}`));
    }
  }
  for (const node of document.querySelectorAll<HTMLElement>(".texgen-examples")) {
    if (node.dataset.mounted) continue;
    node.dataset.mounted = "1";
    try {
      mountExamples(node);
    } catch (error) {
      node.append(make("pre", "tg-error", `examples failed: ${(error as Error).message}`));
    }
  }
  for (const node of document.querySelectorAll<HTMLElement>(".texgen-gallery")) {
    if (node.dataset.mounted) continue;
    node.dataset.mounted = "1";
    try {
      mountGallery(node);
    } catch (error) {
      node.append(make("pre", "tg-error", `gallery failed: ${(error as Error).message}`));
    }
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
window.addEventListener("load", highlightCodeBlocks);
setTimeout(highlightCodeBlocks, 50);
