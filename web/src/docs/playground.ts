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
declare const __GREY_PALETTE_B64__: string;
declare const __SLATE_PALETTE_B64__: string;
declare const __LQ_PALETTE_B64__: string;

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
const GREY_TABLE = tableFromBytes(bytesFromBase64(__GREY_PALETTE_B64__), 6);
const SLATE_TABLE = tableFromBytes(bytesFromBase64(__SLATE_PALETTE_B64__), 6);
const LQ_TABLE = tableFromBytes(bytesFromBase64(__LQ_PALETTE_B64__), 8);

function tableFor(manifest: any) {
  const file = String(manifest?.palette?.file ?? "");
  if (file.includes("d2-palette")) return SLATE_TABLE;
  if (file.includes("d1-palette")) return GREY_TABLE;
  if (file.includes("example-palette")) return LQ_TABLE;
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
  if (canvas.width !== rendered.width) canvas.width = rendered.width;
  if (canvas.height !== rendered.height) canvas.height = rendered.height;
  const ctx = canvas.getContext("2d")!;
  ctx.putImageData(new ImageData(frameRgba(rendered, table, f),
                                 rendered.width, rendered.height), 0, 0);
}

function drawPreview(canvas: HTMLCanvasElement, rendered: any, table: any,
                     frame: number, tiled: boolean) {
  const f = Math.max(0, Math.min(frame, rendered.frames.length - 1));
  const reps = tiled ? 3 : 1;
  const width = rendered.width, height = rendered.height;
  // Reassigning width/height resets the bitmap and can reflow a live
  // preview; only touch them when the texture dimensions really change.
  if (canvas.width !== width * reps) canvas.width = width * reps;
  if (canvas.height !== height * reps) canvas.height = height * reps;
  const ctx = canvas.getContext("2d")!;
  const image = new ImageData(frameRgba(rendered, table, f), width, height);
  for (let ty = 0; ty < reps; ty++) {
    for (let tx = 0; tx < reps; tx++) {
      ctx.putImageData(image, tx * width, ty * height);
    }
  }
}

function drawMask(canvas: HTMLCanvasElement, bitmap: Uint8Array,
                   width: number, height: number) {
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < bitmap.length; i++) {
    const value = bitmap[i];
    data[i * 4] = value;
    data[i * 4 + 1] = value;
    data[i * 4 + 2] = value;
    data[i * 4 + 3] = 255;
  }
  ctx.putImageData(new ImageData(data, width, height), 0, 0);
}

const hoverTimers = new WeakMap<HTMLElement, number>();

function stopHoverPlay(node: HTMLElement) {
  const timer = hoverTimers.get(node);
  if (timer !== undefined) {
    clearInterval(timer);
    hoverTimers.delete(node);
  }
}

function attachHoverPlay(node: HTMLElement, canvas: HTMLCanvasElement,
                         rendered: any, table: any, restFrame: number) {
  if (!rendered.frames || rendered.frames.length < 2) return;
  (node as any).__tgDetachHover?.();
  const count = rendered.frames.length;
  let frame = Math.max(0, Math.min(restFrame, count - 1));
  const play = () => {
    stopHoverPlay(node);
    frame = (frame + 1) % count;
    drawFrame(canvas, rendered, table, frame);
    const timer = window.setInterval(() => {
      frame = (frame + 1) % count;
      drawFrame(canvas, rendered, table, frame);
    }, 110);
    hoverTimers.set(node, timer);
  };
  const stop = () => {
    stopHoverPlay(node);
    frame = Math.max(0, Math.min(restFrame, count - 1));
    drawFrame(canvas, rendered, table, frame);
  };
  const detach = () => {
    stopHoverPlay(node);
    node.removeEventListener("pointerenter", play);
    node.removeEventListener("pointerleave", stop);
    node.removeEventListener("focus", play);
    node.removeEventListener("blur", stop);
  };
  (node as any).__tgStopHover = stop;
  (node as any).__tgDetachHover = detach;
  node.addEventListener("pointerenter", play);
  node.addEventListener("pointerleave", stop);
  node.addEventListener("focus", play);
  node.addEventListener("blur", stop);
  // Re-rendering while the cursor is already over the card must resume
  // playback immediately; pointerenter will not fire again.
  if (node.matches(":hover") || node.contains(document.activeElement)) play();
}

function randomSeed(): number {
  return (Math.random() * 0xFFFFFFFF) >>> 0;
}

function hasSeeds(node: any): boolean {
  if (!node || typeof node !== "object") return false;
  for (const [key, value] of Object.entries(node)) {
    if (key === "seed") return true;
    if (hasSeeds(value)) return true;
  }
  return false;
}

function randomizeSeeds(manifest: any): any {
  const copy = JSON.parse(JSON.stringify(manifest));
  const walk = (node: any) => {
    if (!node || typeof node !== "object") return;
    for (const key of Object.keys(node)) {
      if (key === "seed") {
        node[key] = typeof node[key] === "string"
          ? `rnd-${randomSeed()}` : randomSeed();
      } else {
        walk(node[key]);
      }
    }
  };
  walk(copy);
  return copy;
}

function makeRandomButton(onClick: () => void): HTMLElement {
  const button = make("span", "tg-random", "🎲 randomize");
  button.setAttribute("role", "button");
  button.tabIndex = 0;
  button.title = "randomize seeds";
  const fire = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
    onClick();
  };
  button.addEventListener("click", fire);
  button.addEventListener("keydown", (event) => {
    if ((event as KeyboardEvent).key === "Enter"
        || (event as KeyboardEvent).key === " ") fire(event);
  });
  return button;
}

function paintIdeaCard(idea: any, card: HTMLElement, canvas: HTMLCanvasElement) {
  const manifest = parseManifest(idea.source);
  const table = tableFor(manifest);
  const rendered = renderAll(manifest, table);
  const texture = rendered[Object.keys(rendered)[0]];
  if (!texture) throw new Error("manifest has no texture");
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
  (card as any).__tgStopHover?.();
  drawFrame(canvas, texture, table, best);
  attachHoverPlay(card, canvas, texture, table, best);
  card.title = "hover to play · click to edit";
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
  type Frame = { parent: string | null; key: string | null };
  const stack: Frame[] = [{ parent: null, key: null }];
  const top = () => stack[stack.length - 1];
  const unquote = (token: string) =>
    token.length >= 2 && (token[0] === '"' || token[0] === "'")
      ? token.slice(1, -1) : token;

  for (const match of text.matchAll(TOKEN)) {
    const index = match.index ?? 0;
    out += escapeHtml(text.slice(last, index));
    const whole = match[0];
    const rest = text.slice(index + whole.length);
    const isKey = !!(match[2] || match[5]) && /^\s*:/.test(rest);
    let cls = "punc";
    let extra = "";

    if (match[1]) {
      cls = "com";
    } else if (match[2]) {
      cls = "str";
      if (isKey) {
        top().key = unquote(whole);
      } else {
        const frame = top();
        if (frame.key === "kind") {
          extra += " tg-tok-kind";
          if (frame.parent === "shape" || frame.parent === "clip") {
            extra += " tg-tok-shape-kind";
          }
        } else if (frame.key === "as" || frame.key === "mask") {
          extra += " tg-tok-mask";
        }
        frame.key = null;
      }
    } else if (match[3]) {
      cls = "lit";
      top().key = null;
    } else if (match[4]) {
      cls = "num";
      top().key = null;
    } else if (match[5]) {
      cls = "key";
      if (isKey) top().key = whole;
      else top().key = null;
    } else if (whole === "{" || whole === "[") {
      const parent = top().key;
      top().key = null;
      stack.push({ parent, key: null });
    } else if (whole === "}" || whole === "]") {
      if (stack.length > 1) stack.pop();
    } else if (whole === ",") {
      top().key = null;
    }
    out += `<span class="tg-tok-${cls}${extra}">${escapeHtml(whole)}</span>`;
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

// ------------------------------------------------------------- autocomplete ----

const AUTO_KEYS = [
  "version", "name", "canvas", "width", "height", "palette", "file", "bits",
  "colours", "textures", "frames", "seed", "alpha_index", "guides", "ops",
  "frame_ops", "frame_patches", "paint", "shape", "fill", "border", "trim",
  "content", "clip", "kind", "rect", "corner", "radius", "points", "rects",
  "inset", "sides", "teeth", "depth", "thickness", "spacing", "waves",
  "amplitude", "angle", "power", "direction", "colour", "colour2",
  "colour3", "stops",
  "brushed", "scale", "speed", "cells", "contrast", "duty", "period", "colours", "style", "highlight",
  "shadow", "ink", "ink2", "lines", "rows", "decay", "darken", "amount",
  "clean_above", "shade", "shade_dark", "index", "strength", "clamp", "gap",
  "bevel", "grain", "alpha", "blur", "soften", "sharpen", "tint", "duotone",
  "vignette", "glow", "emboss", "edges", "dither", "opacity", "passes",
  "levels", "threshold", "octaves", "roughness", "warp", "terms", "freq_x",
  "freq_y", "phase", "offset_x", "offset_y", "seed", "cells", "start",
  "length", "step", "mode", "transparent", "ranges", "luma", "tolerance",
  "as", "sample", "mask", "mask_invert", "grow", "feather",
  "infill", "outfill", "falloff",
  "rects", "animate", "path", "from", "to", "duration", "delay", "ease",
  "loop", "pingpong", "name",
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
  "paint", "bevel", "lines", "grain", "alpha", "blur", "soften", "sharpen", "tint",
  "duotone", "contrast", "emboss", "edges", "dither", "vignette", "glow",
  "warp", "relief", "striate", "source", "cracks", "veins", "erode", "oxide", "speckle", "facet",
  "shots", "scratches", "stains", "tile", "paletteShift", "rivets",
  "greeble",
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
  fill: ["kind", "colour", "colour2", "stops", "brushed", "scale", "speed",
         "cells", "angle", "contrast", "seed"],
  content: ["kind", "ink", "ink2", "lines", "speed", "scale", "rows", "decay",
            "darken"],
  border: ["width", "style", "colour", "highlight", "shadow", "clip"],
  trim: ["side", "size", "colour", "style", "highlight", "shadow"],
  paint: ["shape", "fill", "border", "trim", "content", "clip",
          "transparent", "mask", "mask_invert"],
  transparent: ["colours", "ranges", "luma", "tolerance", "as", "sample"],
  glow: ["radius", "amount", "colour", "mask", "infill", "outfill",
         "grow", "feather", "threshold", "falloff"],
  texture: ["frames", "seed", "width", "height", "alpha_index", "guides", "ops",
            "frame_ops", "frame_patches"],
  manifest: ["version", "name", "canvas", "palette", "textures"],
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

function autoCompleteFor(kind: "key" | "value", prefix: string, key: string,
                         path: string[]): string[] {
  return completionPool(kind, key, path)
    .filter(item => item.startsWith(prefix)).slice(0, 12);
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
    sample("transparent key", [
      sPlate({ kind: "whole" }, { kind: "checker", colour: [40, 120, 220],
                                  colour2: [10, 30, 20], cells: 8 }),
      sPlate({ kind: "whole" }, { kind: "damage", colour: [10, 8, 6],
                                  colour2: [220, 120, 40], cells: 8,
                                  contrast: 1.6 },
             { transparent: { luma: [0, 45] } }),
    ]),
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
    sample("tshape", [sBg, sPlate({ kind: "tshape", rect: [8, 8, 56, 56], thickness: 30 },
                                  { kind: "flat", colour: [60, 150, 200] })]),
    sample("semicircle", [sBg, sPlate({ kind: "semicircle", rect: [8, 8, 56, 56], direction: "up" },
                                      { kind: "flat", colour: [60, 150, 200] })]),
    sample("decagon", [sBg, sPlate({ kind: "decagon", rect: [8, 8, 56, 56] },
                                   { kind: "flat", colour: [60, 150, 200] })]),
  ],
  fills: [
    sample("flat", [sBg, sPlate(sChamfer, { kind: "flat", colour: [52, 128, 178] })]),
    sample("profile", [sBg, sPlate(sChamfer, { kind: "profile", stops: [[0, [10, 14, 36]], [0.45, [72, 158, 214]], [1, [12, 22, 52]]] })]),
    sample("brushed", [sBg, sPlate(sChamfer, { kind: "brushed", colour: [70, 132, 168], brushed: 0.12 })]),
    sample("plasma", [sPlate({ kind: "whole" }, { kind: "plasma", colour: [3, 6, 16], colour2: [44, 12, 56], scale: 1.3, speed: 0.9 })], 8),
    sample("combine", [sBg, sPlate(sChamfer, { kind: "brushed", colour: [60, 90, 120], brushed: 0.04 }), { grain: { amount: 0.02 } }]),
    sample("checker", [sBg, sPlate(sChamfer, { kind: "checker", colour: [50, 120, 180], colour2: [220, 180, 60], cells: 9 })]),
    sample("hologram", [sBg, sPlate(sChamfer, { kind: "hologram", colour: [30, 60, 120], colour2: [180, 240, 255], cells: 6 })]),
    sample("voronoi", [sBg, sPlate(sChamfer, { kind: "voronoi", colour: [40, 60, 90], colour2: [200, 120, 60], cells: 12 })]),
    sample("paletteBands", [sBg, sPlate(sChamfer, { kind: "paletteBands", colour: [20, 20, 30], colour2: [200, 40, 40], colour3: [40, 180, 80], cells: 5 })], 8),
    sample("colorPulse", [sBg, sPlate(sChamfer, { kind: "colorPulse", colour: [30, 40, 80], colour2: [220, 180, 40] })], 8),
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
    sample("chevronWipe", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "chevronWipe", ink: [220, 180, 60], ink2: [80, 220, 160] } })], 8),
    sample("groundLights", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "groundLights", ink: [240, 180, 40] } })], 8),
    sample("ticker", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "ticker", lines: ["TEXGEN  LIVE  FEED"], speed: 1.4 } })], 8),
    sample("paletteBars", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "paletteBars", ink: [220, 170, 40], ink2: [50, 200, 160] } })], 8),
    sample("paletteChase", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "paletteChase", ink: [220, 170, 40], ink2: [50, 200, 160] } })], 8),
    { label: "tween", manifest: {
        canvas: { width: 64, height: 64 },
        textures: { demo: { frames: 12, ops: [
          { paint: { shape: { kind: "whole" },
                     fill: { kind: "paletteBands", colour: [10,10,20],
                             colour2: [220,60,40], colour3: [40,200,90],
                             cells: 5, offset_x: 0 } } },
          { paint: { shape: { kind: "round", rect: [14,14,50,50], radius: 8 },
                     fill: { kind: "flat", colour: [8,10,12] },
                     content: { kind: "paletteBars", ink: [220,170,40],
                                ink2: [50,200,160] } } },
        ], animate: [
          { path: "ops.0.fill.offset_x", from: 0, to: 36, duration: 11, ease: "linear" },
          { path: "ops.0.fill.cells", from: 4, to: 12, duration: 11, ease: "sine", pingpong: true },
          { path: "ops.1.shape.rect.0", from: 10, to: 18, duration: 11, ease: "quad" },
        ] } },
      } },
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
    tiled: false,
    playing: false,
    timer: 0 as any,
    rendered: null as any,
    table: null as any,
    manifest: null as any,
    lastGood: initial,
    mask: null as string | null,
  };
  let hiddenOps = new Set<number>();
  const isModalPreview = root.classList.contains("tg-modal-playground");
  let previewFit = "";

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
  const autoBox = make("div", "tg-autocomplete");
  autoBox.hidden = true;
  stack.append(highlight, autoBox, editor);
  editorWrap.append(gutter, stack);
  let autoItems: string[] = [];
  let autoIndex = 0;
  let autoStart = 0;
  let autoKind: "key" | "value" = "key";
  let autoKey = "";
  let history = [initial];
  let historyIndex = 0;
  let historyTimer = 0 as any;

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
  const tiledLabel = make("label", "tg-check");
  const tiledBox = make<HTMLInputElement>("input");
  tiledBox.type = "checkbox";
  tiledLabel.append(tiledBox, document.createTextNode("view tiled"));
  const randomBtn = make<HTMLButtonElement>("button", "tg-btn tg-random-editor",
                                            "🎲 randomize");
  randomBtn.title = "randomize every seed";
  controls.append(textureSelect, frameRange, frameLabel, play, tiledLabel, randomBtn);

  const stage = make("div", "tg-stage");
  const checker = make("div", "tg-checker");
  const canvas = make<HTMLCanvasElement>("canvas", "tg-canvas tg-main-canvas");
  const hint = make("div", "tg-pixel-hint", "hover a pixel");
  checker.append(canvas, hint);
  const maskBar = make("div", "tg-mask-bar");
  maskBar.hidden = true;
  const maskChecker = make("div", "tg-checker tg-mask-checker");
  maskChecker.hidden = true;
  const maskCanvas = make<HTMLCanvasElement>("canvas", "tg-canvas tg-mask-canvas");
  const maskLabel = make("div", "tg-mask-label", "mask");
  maskChecker.append(maskCanvas, maskLabel);
  const error = make("div", "tg-error");
  error.hidden = true;
  const strip = make<HTMLCanvasElement>("canvas", "tg-strip");
  previewPane.append(controls, maskBar, stage, error, strip);
  stage.append(checker, maskChecker);

  const toolbar = make("div", "tg-toolbar");
  const renderBtn = make<HTMLButtonElement>("button", "tg-btn", "render ⌘↵");
  const undoBtn = make<HTMLButtonElement>("button", "tg-btn", "undo");
  const redoBtn = make<HTMLButtonElement>("button", "tg-btn", "redo");
  const resetBtn = make<HTMLButtonElement>("button", "tg-btn", "reset");
  const copyBtn = make<HTMLButtonElement>("button", "tg-btn", "copy");
  const downloadBtn = make<HTMLButtonElement>("button", "tg-btn", "download");
  const status = make("span", "tg-status", "live");
  toolbar.append(undoBtn, redoBtn, renderBtn, resetBtn, copyBtn, downloadBtn, status);

  const layersPane = make("div", "tg-layers");
  const layersHead = make("div", "tg-layers-head");
  const layersCount = make("span", "tg-layers-count", "");
  layersHead.append(make("span", "", "layers"), layersCount);
  const layersList = make("div", "tg-layers-list");
  layersPane.append(layersHead, layersList);

  editorPane.append(editorBar, layersPane, editorWrap, toolbar);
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

  function updateHistoryButtons() {
    undoBtn.disabled = historyIndex <= 0;
    redoBtn.disabled = historyIndex >= history.length - 1;
  }

  function commitHistory() {
    clearTimeout(historyTimer);
    const current = editor.value;
    if (current === history[historyIndex]) return;
    history = history.slice(0, historyIndex + 1);
    history.push(current);
    historyIndex = history.length - 1;
    updateHistoryButtons();
  }

  function scheduleHistory() {
    clearTimeout(historyTimer);
    historyTimer = setTimeout(commitHistory, 450);
  }

  function applySource(text: string, record = true) {
    if (record) {
      commitHistory();
      if (text !== history[historyIndex]) {
        history = history.slice(0, historyIndex + 1);
        history.push(text);
        historyIndex = history.length - 1;
      }
    }
    state.source = text;
    editor.value = text;
    updateGutter();
    renderNow();
    updateHistoryButtons();
  }

  function setSource(text: string) {
    applySource(text, true);
  }

  function undo() {
    commitHistory();
    if (historyIndex <= 0) return;
    historyIndex--;
    applySource(history[historyIndex], false);
  }

  function redo() {
    commitHistory();
    if (historyIndex >= history.length - 1) return;
    historyIndex++;
    applySource(history[historyIndex], false);
  }

  // ---- layers -----------------------------------------------------------
  function opSummary(op: any): string {
    const key = Object.keys(op)[0];
    const spec = (op as any)[key];
    if (key === "paint") {
      return `paint · ${spec?.shape?.kind ?? "?"} · ${spec?.fill?.kind ?? "?"}`;
    }
    const fields = spec && typeof spec === "object" ? Object.keys(spec).slice(0, 2) : [];
    return fields.length ? `${key} · ${fields.join(", ")}` : key;
  }

  function rebuildLayers() {
    const ops = state.manifest?.textures?.[state.texture]?.ops ?? [];
    layersCount.textContent = `${ops.length} op${ops.length === 1 ? "" : "s"}`;
    layersList.innerHTML = "";
    ops.forEach((op: any, index: number) => {
      const row = make("div", "tg-layer");
      row.classList.toggle("tg-layer-hidden", hiddenOps.has(index));
      const eye = make<HTMLButtonElement>("button", "tg-eye",
        hiddenOps.has(index) ? "◌" : "◉");
      eye.title = hiddenOps.has(index) ? "show op" : "hide op (view only)";
      eye.addEventListener("click", (event) => {
        event.stopPropagation();
        if (hiddenOps.has(index)) hiddenOps.delete(index); else hiddenOps.add(index);
        renderNow();
      });
      const name = make("span", "tg-layer-name", `${index} · ${opSummary(op)}`);
      const up = make<HTMLButtonElement>("button", "tg-layer-btn", "↑");
      up.title = "move op up";
      up.disabled = index === 0;
      up.addEventListener("click", (event) => { event.stopPropagation(); moveOp(index, -1); });
      const down = make<HTMLButtonElement>("button", "tg-layer-btn", "↓");
      down.title = "move op down";
      down.disabled = index === ops.length - 1;
      down.addEventListener("click", (event) => { event.stopPropagation(); moveOp(index, 1); });
      const del = make<HTMLButtonElement>("button", "tg-layer-btn tg-layer-del", "✕");
      del.title = "delete op";
      del.addEventListener("click", (event) => { event.stopPropagation(); deleteOp(index); });
      row.addEventListener("click", () => {
        for (const other of layersList.querySelectorAll(".tg-layer")) {
          other.classList.toggle("tg-layer-selected", other === row);
        }
        scrollToOp(index);
      });
      row.append(eye, name, up, down, del);
      layersList.append(row);
    });
  }

  function opOffset(text: string, textureName: string, opIndex: number): number {
    const stack: { type: "object" | "array"; key?: string | null; index?: number; nextIndex?: number }[] = [];
    let i = 0;
    let lastKey: string | null = null;
    while (i < text.length) {
      const ch = text[i];
      if (ch === "/" && text[i + 1] === "/") {
        while (i < text.length && text[i] !== "\n") i++;
        continue;
      }
      if (ch === "/" && text[i + 1] === "*") {
        i += 2;
        while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++;
        i += 2;
        continue;
      }
      if (ch === '"' || ch === "'") {
        let j = i + 1;
        let value = "";
        while (j < text.length && text[j] !== ch) {
          if (text[j] === "\\") { value += text[j + 1] ?? ""; j += 2; }
          else { value += text[j]; j++; }
        }
        if (stack[stack.length - 1]?.type === "object") lastKey = value;
        i = j + 1;
        continue;
      }
      if (ch === "{" || ch === "[") {
        const parent = stack[stack.length - 1];
        const entry = {
          type: (ch === "{" ? "object" : "array") as "object" | "array",
          key: parent?.type === "array" ? null : lastKey,
          index: parent?.type === "array" ? (parent.nextIndex ?? 0) : undefined,
          nextIndex: 0,
        };
        stack.push(entry);
        if (ch === "{" && stack.length === 5
            && stack[1].key === "textures" && stack[2].key === textureName
            && stack[3].key === "ops" && stack[4].index === opIndex) {
          return i;
        }
        lastKey = null;
        i++;
        continue;
      }
      if (ch === "}" || ch === "]") { stack.pop(); i++; continue; }
      if (ch === ",") {
        const top = stack[stack.length - 1];
        if (top?.type === "array") top.nextIndex = (top.nextIndex ?? 0) + 1;
        i++;
        continue;
      }
      i++;
    }
    return -1;
  }

  function scrollToOp(index: number) {
    const at = opOffset(editor.value, state.texture, index);
    if (at < 0) return;
    const line = editor.value.slice(0, at).split("\n").length;
    const style = getComputedStyle(editor);
    let lineHeight = parseFloat(style.lineHeight);
    if (!Number.isFinite(lineHeight)) lineHeight = parseFloat(style.fontSize) * 1.5;
    const max = Math.max(0, editor.scrollHeight - editor.clientHeight);
    editor.scrollTop = Math.max(0, Math.min(max, (line - 1) * lineHeight - editor.clientHeight / 3));
    syncScroll();
  }

  function mutateOps(fn: (ops: any[]) => void) {
    try {
      const manifest = parseManifest(editor.value);
      const texture = manifest.textures?.[state.texture];
      if (!texture?.ops) return;
      fn(texture.ops);
      hiddenOps = new Set();
      setSource(JSON.stringify(manifest, null, 2));
    } catch { /* invalid source: leave it alone */ }
  }

  function moveOp(index: number, delta: number) {
    mutateOps((ops) => {
      const target = index + delta;
      if (target < 0 || target >= ops.length) return;
      [ops[index], ops[target]] = [ops[target], ops[index]];
    });
  }

  function deleteOp(index: number) {
    mutateOps((ops) => { ops.splice(index, 1); });
  }

  function hideAuto() {
    autoBox.hidden = true;
    autoItems = [];
  }

  function contextPath(before: string): string[] {
    const stack: { parent: string; last: string }[] = [{ parent: "", last: "" }];
    let i = 0;
    while (i < before.length) {
      const ch = before[i];
      if (ch === "/" && before[i + 1] === "/") {
        while (i < before.length && before[i] !== "\n") i++;
        continue;
      }
      if (ch === "/" && before[i + 1] === "*") {
        i += 2;
        while (i < before.length && !(before[i] === "*" && before[i + 1] === "/")) i++;
        i += 2;
        continue;
      }
      if (ch === '"' || ch === "'") {
        const quote = ch;
        let j = i + 1;
        let value = "";
        while (j < before.length && before[j] !== quote) {
          if (before[j] === "\\" && j + 1 < before.length) {
            value += before[j + 1];
            j += 2;
          } else {
            value += before[j++];
          }
        }
        const after = before.slice(j + 1).match(/^\s*:/);
        if (after) stack[stack.length - 1].last = value;
        i = j + 1;
        continue;
      }
      if (ch === "{" || ch === "[") {
        stack.push({ parent: stack[stack.length - 1].last, last: "" });
        i++;
        continue;
      }
      if (ch === "}" || ch === "]") {
        if (stack.length > 1) stack.pop();
        i++;
        continue;
      }
      if (ch === ":") {
        i++;
        continue;
      }
      if (/[A-Za-z_$]/.test(ch)) {
        let j = i;
        while (j < before.length && /[\w$]/.test(before[j])) j++;
        const word = before.slice(i, j);
        if (/^\s*:/.test(before.slice(j))) {
          stack[stack.length - 1].last = word;
        }
        i = j;
        continue;
      }
      i++;
    }
    return stack.map(frame => frame.parent).filter(Boolean);
  }

  function autoContext() {
    const caret = editor.selectionStart;
    const before = editor.value.slice(0, caret);
    const line = before.slice(before.lastIndexOf("\n") + 1);
    const path = contextPath(before);
    const value = line.match(/(?:^|[,{])\s*(?:"([^"]+)"|([A-Za-z_$][\w$]*))\s*:\s*"?([A-Za-z0-9_-]*)$/);
    if (value) {
      const key = value[1] ?? value[2];
      return { kind: "value" as const, key, prefix: value[3] ?? "",
               start: caret - (value[3] ?? "").length, path };
    }
    const quotes = (before.match(/"/g) ?? []).length;
    if (quotes % 2 === 1) return null;
    const key = line.match(/(?:^|[,{])\s*(?:"([^"]*)"|([A-Za-z_$][\w$]*))$/);
    if (key) {
      const prefix = key[1] ?? key[2] ?? "";
      return { kind: "key" as const, key: "", prefix,
               start: caret - prefix.length, path };
    }
    if (/^\s*$/.test(line) || /[{,]\s*$/.test(line)) {
      return { kind: "key" as const, key: "", prefix: "", start: caret, path };
    }
    return null;
  }

  function positionAuto() {
    const caret = editor.selectionStart;
    const before = editor.value.slice(0, caret);
    const lines = before.split("\n");
    const lineNo = lines.length - 1;
    const col = lines[lines.length - 1].length;
    const style = getComputedStyle(editor);
    const size = parseFloat(style.fontSize) || 12;
    const lineHeight = parseFloat(style.lineHeight) || size * 1.55;
    const charWidth = size * 0.62;
    const padX = parseFloat(style.paddingLeft) || 12;
    const padY = parseFloat(style.paddingTop) || 10;
    const stackBox = stack.getBoundingClientRect();
    let left = padX + col * charWidth - editor.scrollLeft;
    let top = padY + (lineNo + 1) * lineHeight - editor.scrollTop;
    left = Math.max(4, Math.min(left, stackBox.width - 190));
    if (top > stackBox.height - 120) top -= lineHeight * 7;
    autoBox.style.left = `${left}px`;
    autoBox.style.top = `${top}px`;
  }

  function showAuto(force = false): boolean {
    const context = autoContext();
    if (!context) { hideAuto(); return false; }
    if (!force && context.prefix.length === 0) { hideAuto(); return false; }
    autoKey = context.key;
    autoKind = context.kind;
    autoStart = context.start;
    const items = autoCompleteFor(context.kind, context.prefix,
                                  context.key, context.path);
    if (!items.length) { hideAuto(); return false; }
    autoItems = items;
    autoIndex = 0;
    autoBox.innerHTML = "";
    items.forEach((item, index) => {
      const row = make("button", "tg-auto-item", item);
      row.type = "button";
      if (index === 0) row.classList.add("active");
      row.addEventListener("mousedown", event => {
        event.preventDefault();
        acceptAuto(index);
      });
      autoBox.append(row);
    });
    autoBox.hidden = false;
    positionAuto();
    return true;
  }

  function acceptAuto(index = autoIndex) {
    const item = autoItems[index];
    if (!item) return;
    const caret = editor.selectionStart;
    const after = editor.value.slice(caret);
    const quoted = editor.value.slice(0, autoStart).endsWith('"');
    const value = autoKind === "key"
      ? `${item}: `
      : (/^[0-9]/.test(item) ? item
        : quoted ? item + (after.startsWith('"') ? "" : '"')
        : `"${item}"`);
    editor.value = editor.value.slice(0, autoStart) + value
      + after;
    const next = autoStart + value.length;
    editor.setSelectionRange(next, next);
    state.source = editor.value;
    updateGutter();
    hideAuto();
    renderNow();
    scheduleHistory();
    editor.focus();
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
    drawPreview(canvas, texture, state.table, state.frame, state.tiled);
    if (state.mask) {
      const bitmaps = texture.masks?.[state.mask];
      const bitmap = bitmaps?.length
        ? bitmaps[Math.min(state.frame, bitmaps.length - 1)]
        : new Uint8Array(texture.width * texture.height);
      drawMask(maskCanvas, bitmap, texture.width, texture.height);
    }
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
    if (!texture || texture.frames.length < 2) {
      stop();
      return;
    }
    clearInterval(state.timer);
    state.playing = true;
    play.textContent = "⏸ pause";
    state.timer = setInterval(() => {
      state.frame = (state.frame + 1) % texture.frames.length;
      updateFrame();
    }, 110);
  }

  function rebuildMaskBar() {
    const texture = state.rendered?.[state.texture!];
    const names = Object.keys(texture?.masks ?? {});
    if (state.mask && !names.includes(state.mask)) state.mask = null;
    maskBar.innerHTML = "";
    maskBar.hidden = names.length === 0;
    if (names.length) {
      const addTab = (label: string, value: string | null) => {
        const tab = make<HTMLButtonElement>("button", "tg-btn tg-mask-tab", label);
        tab.dataset.mask = value ?? "";
        tab.addEventListener("click", () => {
          state.mask = value;
          updateMaskUI();
        });
        maskBar.append(tab);
      };
      addTab("texture", null);
      for (const name of names) addTab(name, name);
    } else {
      state.mask = null;
    }
    updateMaskUI();
  }

  function updateMaskUI() {
    const split = state.mask !== null;
    maskChecker.hidden = !split;
    stage.classList.toggle("tg-split", split);
    maskLabel.textContent = state.mask ? `mask: ${state.mask}` : "mask";
    for (const tab of maskBar.querySelectorAll<HTMLElement>(".tg-mask-tab")) {
      tab.classList.toggle("on", tab.dataset.mask === (state.mask ?? ""));
    }
    fitPreview();
    updateFrame();
  }

  // Pin the modal preview to a whole-number scale of the texture. Letting
  // CSS size the square from the stage on every layout pass made the image
  // subtly grow/shrink as controls and labels reflowed.
  function fitPreview() {
    if (!state.rendered) return;
    const texture = state.rendered[state.texture!];
    if (!texture) return;
    const split = state.mask !== null;
    if (!isModalPreview && !split) {
      checker.style.width = "";
      checker.style.height = "";
      maskChecker.style.width = "";
      maskChecker.style.height = "";
      previewFit = "";
      return;
    }
    const style = getComputedStyle(stage);
    const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    const gap = split ? 4 : 0;
    const columns = split ? 2 : 1;
    const availW = Math.max(16,
      (stage.clientWidth - padX - gap * (columns - 1)) / columns);
    const availH = Math.max(16, stage.clientHeight - padY);
    const scale = Math.max(1, Math.floor(Math.min(availW / texture.width,
                                                  availH / texture.height)));
    const width = Math.round(texture.width * scale);
    const height = Math.round(texture.height * scale);
    const key = `${split}:${texture.width}x${texture.height}:${width}x${height}`;
    if (key === previewFit) return;
    previewFit = key;
    checker.style.width = `${width}px`;
    checker.style.height = `${height}px`;
    if (split) {
      maskChecker.style.width = `${width}px`;
      maskChecker.style.height = `${height}px`;
    } else {
      maskChecker.style.width = "";
      maskChecker.style.height = "";
    }
  }
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => fitPreview()).observe(stage);
  }

  function renderNow() {
    const started = performance.now();
    const wasPlaying = state.playing;
    const previousFrame = state.frame;
    try {
      const parsed = parseManifest(state.source);
      let manifest = parsed;
      if (hiddenOps.size && parsed.textures?.[state.texture]) {
        const texture = parsed.textures[state.texture];
        manifest = { ...parsed, textures: { ...parsed.textures,
          [state.texture]: { ...texture,
            ops: texture.ops.filter((_: any, index: number) => !hiddenOps.has(index)) } } };
      }
      const table = tableFor(manifest);
      const rendered = renderAll(manifest, table);
      const names = Object.keys(rendered);
      if (!names.length) throw new Error("manifest has no textures");
      if (!state.texture || !rendered[state.texture]) state.texture = names[0];

      state.manifest = parsed;
      randomBtn.style.display = hasSeeds(manifest) ? "" : "none";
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

      state.frame = Math.min(previousFrame, texture.frames.length - 1);
      rebuildMaskBar();
      fitPreview();
      updateFrame();
      requestAnimationFrame(fitPreview);
      drawStrip(strip, table);
      rebuildLayers();
      stop();
      if (wasPlaying && texture.frames.length > 1) start();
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
    showAuto();
    scheduleHistory();
    schedule();
  });
  editor.addEventListener("scroll", () => {
    syncScroll();
    hideAuto();
  });
  editor.addEventListener("blur", () => setTimeout(hideAuto, 120));
  editor.addEventListener("keydown", event => {
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key.toLowerCase() === "z") {
      event.preventDefault();
      event.shiftKey ? redo() : undo();
      return;
    }
    if (mod && event.key.toLowerCase() === "y") {
      event.preventDefault();
      redo();
      return;
    }
    if (!autoBox.hidden) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        autoIndex = (autoIndex + (event.key === "ArrowDown" ? 1 : -1)
          + autoItems.length) % autoItems.length;
        [...autoBox.children].forEach((row, index) =>
          row.classList.toggle("active", index === autoIndex));
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        acceptAuto();
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        hideAuto();
        return;
      }
    }
    if ((event.metaKey || event.ctrlKey) && event.key === " ") {
      event.preventDefault();
      showAuto(true);
      return;
    }
    if (event.key === "Tab" && !event.shiftKey) {
      event.preventDefault();
      if (showAuto(true)) return;
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      editor.setRangeText("  ", start, end, "end");
      state.source = editor.value;
      updateGutter();
      scheduleHistory();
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
    requestAnimationFrame(fitPreview);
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
    hiddenOps = new Set();
    rebuildLayers();
    rebuildMaskBar();
    if (state.playing) stop();
  });
  frameRange.addEventListener("input", () => {
    state.frame = Number(frameRange.value);
    updateFrame();
  });
  play.addEventListener("click", () => {
    if (state.playing) stop(); else start();
  });
  randomBtn.addEventListener("click", () => {
    try {
      const manifest = parseManifest(state.source);
      if (!hasSeeds(manifest)) return;
      applySource(JSON.stringify(randomizeSeeds(manifest), null, 2), true);
    } catch { /* keep the current source */ }
  });
  tiledBox.addEventListener("change", () => {
    state.tiled = tiledBox.checked;
    updateFrame();
  });
  renderBtn.addEventListener("click", renderNow);
  undoBtn.addEventListener("click", undo);
  redoBtn.addEventListener("click", redo);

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
    const reps = state.tiled ? 3 : 1;
    const x = Math.floor((event.clientX - box.left) / box.width
                         * texture.width * reps) % texture.width;
    const y = Math.floor((event.clientY - box.top) / box.height
                         * texture.height * reps) % texture.height;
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

type MaterialTheme = Theme & { effects: string[]; animated?: boolean };

const MATERIALS: MaterialTheme[] = [
  { name: "Rusted Metal", adjectives: ["Rusted", "Corroded", "Oxide", "Flaking", "Seamed", "Bolted", "Scorched", "Weathered"], nouns: ["Bulkhead", "Plate", "Hull", "Panel", "Grate"],
    palette: [[10, 8, 6], [92, 48, 22], [190, 108, 42], [26, 18, 12]], shapes: ["frame", "grid", "tshape"],
    fills: ["rust", "metal", "damage", "brushed"], contents: ["status"], effects: ["contrast", "emboss", "grain"] },
  { name: "Brushed Steel", adjectives: ["Brushed", "Cold", "Rolled", "Polished", "Seamed", "Riveted", "Industrial", "Grey"], nouns: ["Deck", "Plate", "Hull", "Pillar", "Vent"],
    palette: [[8, 10, 14], [78, 88, 100], [188, 200, 210], [24, 30, 38]], shapes: ["frame", "rect", "grid"],
    fills: ["metal", "brushed", "scanlines", "gradient"], contents: ["dashboard", "telemetry"], effects: ["sharpen", "contrast", "emboss"] },
  { name: "Cast Iron", adjectives: ["Cast", "Black", "Heavy", "Pitted", "Forged", "Sooty", "Rough", "Old"], nouns: ["Machine", "Plate", "Pipe", "Hull", "Bracket"],
    palette: [[6, 6, 8], [54, 58, 62], [120, 126, 130], [18, 20, 24]], shapes: ["gear", "frame", "cross"],
    fills: ["metal", "rust", "brushed", "noise"], contents: [], effects: ["emboss", "grain", "contrast"] },
  { name: "Pitted Rock", adjectives: ["Pitted", "Grey", "Cracked", "Dusty", "Layered", "Broken", "Chalk", "Dark"], nouns: ["Stone", "Wall", "Boulder", "Floor", "Cliff"],
    palette: [[14, 12, 10], [66, 60, 52], [136, 126, 112], [30, 28, 24]], shapes: ["blob", "diamond", "frame"],
    fills: ["rock", "damage", "noise", "voronoi"], contents: [], effects: ["emboss", "grain", "contrast"] },
  { name: "Basalt Columns", adjectives: ["Basalt", "Hex", "Volcanic", "Dark", "Columned", "Cracked", "Matte", "Cold"], nouns: ["Wall", "Floor", "Pillar", "Field", "Chamber"],
    palette: [[6, 6, 8], [42, 44, 50], [96, 100, 110], [20, 22, 28]], shapes: ["hexagon", "grid", "frame"],
    fills: ["rock", "hex", "voronoi"], contents: [], effects: ["emboss", "grain"] },
  { name: "Lava Flow", adjectives: ["Molten", "Lava", "Glowing", "Cracked", "Scorched", "Bright", "Hot", "Radiant"], nouns: ["Flow", "Crust", "River", "Pool", "Fissure"],
    palette: [[20, 4, 2], [190, 50, 8], [255, 190, 60], [70, 12, 4]], shapes: ["blob", "waveplate", "ring"],
    fills: ["plasma", "noise", "damage"], contents: [], effects: ["glow", "contrast"], animated: true },
  { name: "Magma Crust", adjectives: ["Magma", "Dark", "Crusted", "Glowing", "Veined", "Smouldering", "Jagged", "Deep"], nouns: ["Crust", "Rock", "Field", "Crack", "Basin"],
    palette: [[12, 4, 2], [140, 30, 6], [255, 150, 40], [46, 10, 4]], shapes: ["blob", "diamond", "grid"],
    fills: ["plasma", "noise", "damage"], contents: [], effects: ["glow", "emboss"], animated: true },
  { name: "Toxic Sludge", adjectives: ["Toxic", "Green", "Bubbling", "Slimy", "Acid", "Oozing", "Radioactive", "Sickly"], nouns: ["Sludge", "Pool", "Barrel", "Drain", "Vat"],
    palette: [[4, 12, 4], [40, 130, 24], [180, 240, 60], [14, 40, 10]], shapes: ["blob", "ring", "waveplate"],
    fills: ["water", "swirl", "voronoi"], contents: [], effects: ["glow", "contrast"], animated: true },
  { name: "Concrete", adjectives: ["Grey", "Cracked", "Poured", "Dirty", "Seamed", "Brutal", "Dusty", "Flat"], nouns: ["Wall", "Floor", "Slab", "Pillar", "Bunker"],
    palette: [[10, 10, 10], [88, 86, 80], [168, 164, 152], [34, 34, 30]], shapes: ["rect", "frame", "grid"],
    fills: ["rock", "noise"], contents: [], effects: ["emboss", "grain", "vignette"] },
  { name: "Hazard Panels", adjectives: ["Yellow", "Black", "Striped", "Warning", "Industrial", "Sealed", "Caution", "Heavy"], nouns: ["Panel", "Gate", "Stripe", "Deck", "Bulkhead"],
    palette: [[14, 12, 4], [230, 190, 30], [250, 230, 90], [20, 20, 18]], shapes: ["arrow", "chevron", "frame"],
    fills: ["metal", "stripes", "checker"], contents: ["status", "barcode"], effects: ["contrast", "emboss"] },
  { name: "Tech Bulkhead", adjectives: ["Tech", "Sealed", "Riveted", "Armoured", "Navy", "Service", "Airlock", "Heavy"], nouns: ["Door", "Bulkhead", "Hatch", "Panel", "Frame"],
    palette: [[8, 12, 18], [46, 76, 104], [120, 190, 225], [18, 28, 38]], shapes: ["frame", "tshape", "grid"],
    fills: ["metal", "carbon", "scanlines"], contents: ["terminal", "dashboard", "barcode"], effects: ["bevel", "contrast", "emboss"] },
  { name: "Alien Flesh", adjectives: ["Alien", "Fleshy", "Pulsing", "Veined", "Wet", "Pale", "Mutant", "Raw"], nouns: ["Flesh", "Organ", "Sac", "Growth", "Membrane"],
    palette: [[40, 8, 20], [160, 50, 80], [240, 150, 170], [70, 20, 40]], shapes: ["blob", "ellipse", "ring"],
    fills: ["marble", "water", "voronoi"], contents: [], effects: ["glow", "emboss"], animated: true },
  { name: "Bone", adjectives: ["Bone", "Pale", "Cracked", "Ancient", "Dry", "Splintered", "Ivory", "Yellowed"], nouns: ["Wall", "Floor", "Pillar", "Rib", "Skull"],
    palette: [[24, 20, 12], [160, 150, 120], [236, 228, 200], [50, 44, 30]], shapes: ["blob", "arch", "frame"],
    fills: ["rock", "sand", "voronoi"], contents: [], effects: ["emboss", "grain"] },
  { name: "Blood Stone", adjectives: ["Blood", "Red", "Wet", "Dark", "Veined", "Grim", "Slick", "Old"], nouns: ["Stone", "Floor", "Altar", "Wall", "Pool"],
    palette: [[22, 2, 4], [130, 16, 24], [220, 60, 60], [46, 8, 10]], shapes: ["diamond", "blob", "cross"],
    fills: ["rock", "marble", "voronoi"], contents: [], effects: ["glow", "contrast"] },
  { name: "Fungal", adjectives: ["Fungal", "Spore", "Pale", "Glowing", "Damp", "Mossy", "Alien", "Soft"], nouns: ["Growth", "Floor", "Bloom", "Cave", "Mound"],
    palette: [[8, 16, 8], [60, 150, 70], [200, 255, 140], [20, 44, 22]], shapes: ["blob", "ring", "ellipse"],
    fills: ["water", "voronoi", "swirl"], contents: [], effects: ["glow", "grain"], animated: true },
  { name: "Sandstone", adjectives: ["Sand", "Desert", "Layered", "Warm", "Eroded", "Dune", "Gritty", "Sun"], nouns: ["Stone", "Wall", "Floor", "Cliff", "Brick"],
    palette: [[30, 20, 8], [180, 130, 60], [240, 210, 150], [70, 48, 24]], shapes: ["waveplate", "rect", "frame"],
    fills: ["sand", "rock", "waves"], contents: [], effects: ["emboss", "grain"] },
  { name: "Ice", adjectives: ["Ice", "Frozen", "Blue", "Cracked", "Glacial", "Clear", "Cold", "Bright"], nouns: ["Wall", "Floor", "Shard", "Sheet", "Cavern"],
    palette: [[8, 18, 32], [90, 160, 220], [230, 250, 255], [24, 48, 72]], shapes: ["diamond", "hexagon", "blob"],
    fills: ["ice", "crystal", "water"], contents: [], effects: ["glow", "sharpen"] },
  { name: "Crystal", adjectives: ["Crystal", "Violet", "Faceted", "Glowing", "Sharp", "Prism", "Deep", "Bright"], nouns: ["Cluster", "Wall", "Chamber", "Shard", "Geode"],
    palette: [[16, 8, 32], [100, 60, 180], [210, 180, 255], [32, 20, 60]], shapes: ["diamond", "hexagon", "star"],
    fills: ["crystal", "ice", "voronoi"], contents: [], effects: ["glow", "sharpen"] },
  { name: "Copper", adjectives: ["Copper", "Warm", "Oxidised", "Polished", "Wired", "Old", "Seamed", "Shiny"], nouns: ["Coil", "Plate", "Pipe", "Panel", "Wire"],
    palette: [[40, 16, 8], [180, 90, 40], [250, 180, 110], [70, 34, 16]], shapes: ["ring", "gear", "grid"],
    fills: ["metal", "rust", "gradient"], contents: ["telemetry"], effects: ["sharpen", "contrast", "emboss"] },
  { name: "Chrome", adjectives: ["Chrome", "Mirror", "Silver", "Sleek", "Polished", "Liquid", "Bright", "Cold"], nouns: ["Plate", "Hull", "Frame", "Trim", "Machine"],
    palette: [[12, 14, 18], [120, 140, 160], [240, 250, 255], [40, 48, 60]], shapes: ["round", "capsule", "ring"],
    fills: ["metal", "gradient", "scanlines"], contents: ["dashboard"], effects: ["sharpen", "contrast"] },
  { name: "Carbon Fibre", adjectives: ["Carbon", "Woven", "Black", "Matte", "Light", "Racing", "Tech", "Grey"], nouns: ["Weave", "Panel", "Hull", "Frame", "Deck"],
    palette: [[4, 4, 6], [40, 42, 48], [100, 104, 112], [16, 18, 22]], shapes: ["frame", "grid", "rect"],
    fills: ["carbon", "metal", "checker"], contents: ["telemetry"], effects: ["sharpen", "emboss"] },
  { name: "Circuit Plate", adjectives: ["Circuit", "Green", "Etched", "Data", "Powered", "Sealed", "Logic", "Bright"], nouns: ["Board", "Plate", "Array", "Bus", "Core"],
    palette: [[4, 14, 8], [30, 140, 70], [150, 255, 170], [10, 34, 20]], shapes: ["grid", "frame", "cross"],
    fills: ["metal", "circuit", "scanlines"], contents: ["terminal", "telemetry", "progress"], effects: ["glow", "sharpen"] },
  { name: "Marble", adjectives: ["Marble", "White", "Veined", "Polished", "Ancient", "Grey", "Cold", "Lux"], nouns: ["Floor", "Wall", "Slab", "Pillar", "Hall"],
    palette: [[30, 30, 32], [170, 170, 176], [245, 245, 245], [60, 60, 66]], shapes: ["frame", "rect", "octagon"],
    fills: ["marble", "rock", "crystal"], contents: [], effects: ["sharpen", "contrast"] },
  { name: "Obsidian", adjectives: ["Obsidian", "Black", "Glassy", "Sharp", "Volcanic", "Slick", "Dark", "Mirror"], nouns: ["Wall", "Shard", "Floor", "Chamber", "Edge"],
    palette: [[2, 2, 4], [34, 28, 44], [110, 96, 140], [12, 10, 18]], shapes: ["diamond", "blob", "frame"],
    fills: ["crystal", "water", "marble"], contents: [], effects: ["glow", "sharpen"] },
  { name: "Scorched Earth", adjectives: ["Scorched", "Ash", "Burnt", "Grey", "Cracked", "War", "Dusty", "Dead"], nouns: ["Ground", "Field", "Crater", "Road", "Wall"],
    palette: [[12, 10, 8], [78, 66, 54], [150, 130, 108], [30, 26, 20]], shapes: ["blob", "waveplate", "diamond"],
    fills: ["rock", "sand", "voronoi"], contents: [], effects: ["grain", "contrast", "vignette"] },
];

const NATURAL_THEMES = [
  { name: "Volcanic Caldera", adjectives: ["Molten", "Ashen", "Cracked", "Glowing", "Black"],
    nouns: ["Caldera", "Fissure"], animated: true,
    palette: [[12, 4, 2], [150, 40, 8], [255, 190, 60], [50, 10, 4]],
    fills: ["plasma", "noise", "damage"] },
  { name: "Glacier Crevasse", adjectives: ["Frozen", "Blue", "Cracked", "Silent", "Pale"],
    nouns: ["Crevasse", "Icefall"], animated: true,
    palette: [[8, 18, 34], [90, 170, 230], [230, 250, 255], [24, 48, 72]],
    fills: ["ice", "crystal", "water"] },
  { name: "Crystal Geode", adjectives: ["Violet", "Faceted", "Glowing", "Sharp", "Deep"],
    nouns: ["Geode", "Prism"], animated: false,
    palette: [[18, 10, 34], [110, 70, 190], [220, 190, 255], [36, 22, 62]],
    fills: ["crystal", "ice", "marble"] },
  { name: "Deep Cavern", adjectives: ["Damp", "Black", "Hidden", "Cold", "Echoing"],
    nouns: ["Cavern", "Grotto"], animated: false,
    palette: [[6, 8, 12], [54, 64, 72], [130, 150, 160], [18, 24, 30]],
    fills: ["rock", "marble", "water"] },
  { name: "Toxic Marsh", adjectives: ["Toxic", "Green", "Bubbling", "Acid", "Sickly"],
    nouns: ["Marsh", "Slough"], animated: true,
    palette: [[6, 14, 6], [50, 140, 30], [190, 245, 80], [18, 42, 14]],
    fills: ["water", "swirl", "magma"] },
  { name: "Frozen Sea", adjectives: ["Glacial", "White", "Broken", "Arctic", "Still"],
    nouns: ["Pack", "Shelf"], animated: true,
    palette: [[8, 20, 36], [100, 180, 235], [240, 252, 255], [28, 54, 80]],
    fills: ["ice", "water", "crystal"] },
  { name: "Ash Wastes", adjectives: ["Ash", "Grey", "Burnt", "Dead", "Windy"],
    nouns: ["Plain", "Dune"], animated: false,
    palette: [[16, 14, 12], [86, 78, 68], [170, 156, 136], [36, 32, 28]],
    fills: ["rock", "sand", "rust"] },
  { name: "Copper Mine", adjectives: ["Copper", "Rust", "Deep", "Warm", "Seamed"],
    nouns: ["Shaft", "Vein"], animated: false,
    palette: [[36, 16, 8], [170, 86, 36], [245, 170, 90], [70, 34, 16]],
    fills: ["metal", "rust", "rock"] },
  { name: "Coral Reef", adjectives: ["Coral", "Bright", "Tidal", "Living", "Warm"],
    nouns: ["Reef", "Shoal"], animated: true,
    palette: [[10, 28, 34], [30, 160, 170], [255, 150, 120], [18, 54, 62]],
    fills: ["water", "marble", "sand"] },
  { name: "Meteor Crater", adjectives: ["Scorched", "Iron", "Impact", "Black", "Radiant"],
    nouns: ["Crater", "Scar"], animated: false,
    palette: [[10, 8, 8], [90, 72, 56], [210, 150, 70], [26, 20, 16]],
    fills: ["rock", "magma", "metal", "damage"] },
] as (MaterialTheme & { adjectives: string[]; nouns: string[] })[];

const MECH_THEMES = [
  { name: "Reactor Deck", adjectives: ["Reactor", "Sealed", "Heavy", "Scorched", "Grey"],
    nouns: ["Deck", "Bulkhead"], palette: [[14, 16, 18], [88, 96, 100], [176, 184, 184], [34, 38, 40]],
    fills: ["panels", "vent", "steel"] },
  { name: "Maintenance Shaft", adjectives: ["Service", "Dark", "Bolted", "Narrow", "Grimy"],
    nouns: ["Shaft", "Ladder"], palette: [[16, 16, 16], [90, 90, 88], [170, 168, 160], [38, 38, 36]],
    fills: ["panels", "pipes", "grate"] },
  { name: "Hangar Bay", adjectives: ["Hangar", "Stripped", "Industrial", "Wide", "Steel"],
    nouns: ["Bay", "Floor"], palette: [[20, 22, 24], [104, 110, 112], [190, 194, 190], [42, 46, 48]],
    fills: ["steel", "panels", "grate"] },
  { name: "Command Deck", adjectives: ["Command", "Clean", "Armoured", "Blue", "Lit"],
    nouns: ["Deck", "Console"], palette: [[12, 16, 22], [76, 98, 116], [150, 200, 220], [30, 40, 50]],
    fills: ["panels", "hexPlate", "steel"] },
  { name: "Coolant Plant", adjectives: ["Coolant", "Wet", "Rusted", "Piped", "Cold"],
    nouns: ["Plant", "Manifold"], palette: [[14, 22, 22], [72, 116, 116], [158, 210, 205], [30, 48, 48]],
    fills: ["pipes", "panels", "steel"] },
  { name: "Mining Rig", adjectives: ["Mining", "Dirty", "Rusted", "Heavy", "Ochre"],
    nouns: ["Rig", "Shaft"], palette: [[22, 18, 12], [116, 90, 56], [200, 166, 108], [44, 34, 22]],
    fills: ["panels", "grate", "steel"] },
  { name: "Airlock", adjectives: ["Airlock", "Sealed", "Warning", "Steel", "White"],
    nouns: ["Door", "Frame"], palette: [[18, 20, 22], [100, 108, 112], [206, 212, 210], [42, 46, 50]],
    fills: ["panels", "steel", "vent"] },
  { name: "Reactor Core", adjectives: ["Core", "Glowing", "Black", "Hot", "Shielded"],
    nouns: ["Core", "Housing"], palette: [[18, 8, 6], [116, 34, 18], [255, 150, 40], [50, 18, 10]],
    fills: ["panels", "pipes", "hexPlate"] },
  { name: "Service Tunnel", adjectives: ["Service", "Low", "Dark", "Cabled", "Rusted"],
    nouns: ["Tunnel", "Duct"], palette: [[12, 14, 16], [74, 80, 82], [146, 152, 150], [32, 36, 38]],
    fills: ["panels", "pipes", "grate"] },
  { name: "Robot Bay", adjectives: ["Robot", "Armoured", "Clean", "White", "Tech"],
    nouns: ["Bay", "Cradle"], palette: [[20, 22, 26], [106, 116, 124], [210, 216, 218], [44, 50, 56]],
    fills: ["panels", "hexPlate", "steel"] },
];

const GREY_PALETTE = Array.from({ length: 256 }, (_, i) => [i, i, i]);

const SURFACE_THEMES = [
  { name: "Grey Concrete", adjectives: ["Grey", "Poured", "Cracked", "Dusty", "Brutal"],
    nouns: ["Concrete", "Slab"], palette: [[34, 34, 34], [116, 114, 108], [190, 188, 178], [20, 20, 20]],
    fills: ["concrete"] },
  { name: "Grey Steel", adjectives: ["Grey", "Brushed", "Riveted", "Cold", "Industrial"],
    nouns: ["Steel", "Plate"], palette: [[28, 30, 34], [120, 126, 132], [204, 210, 212], [18, 20, 24]],
    fills: ["steel", "panels"] },
];

const ROCK_THEMES = [
  // Six structurally different rock archetypes drawn from the -- rock catalogue.
  { name: "Fine Rock", recipe: "fine",
    adjectives: ["Lunar", "Dust", "Grey", "Blue", "Rough"],
    nouns: ["Wall", "Floor"],
    palettes: [
      [[46, 52, 44], [112, 120, 104], [26, 30, 26]],
      [[44, 50, 56], [108, 120, 132], [24, 28, 32]],
      [[58, 50, 42], [132, 116, 98], [28, 24, 20]],
      [[54, 44, 56], [124, 104, 128], [26, 22, 28]],
      [[34, 36, 34], [92, 96, 92], [16, 18, 16]],
    ] },
  { name: "Cobble Rock", recipe: "cobble",
    adjectives: ["Cobbled", "Blocky", "Seamed", "Worn", "Paved"],
    nouns: ["Wall", "Floor"],
    palettes: [
      [[70, 64, 52], [132, 124, 106], [34, 30, 24]],
      [[76, 60, 50], [142, 116, 96], [36, 28, 22]],
      [[62, 58, 60], [126, 120, 124], [30, 28, 30]],
      [[58, 64, 48], [120, 132, 100], [28, 30, 22]],
      [[52, 54, 58], [110, 116, 124], [24, 26, 30]],
    ] },
  { name: "Crater Rock", recipe: "crater",
    adjectives: ["Cratered", "Pitted", "Volcanic", "Scarred", "Blasted"],
    nouns: ["Wall", "Floor"],
    palettes: [
      [[52, 44, 38], [128, 112, 96], [26, 22, 18]],
      [[64, 38, 28], [150, 88, 58], [30, 18, 12]],
      [[44, 54, 62], [120, 140, 152], [22, 28, 34]],
      [[46, 56, 38], [116, 132, 84], [24, 30, 20]],
      [[36, 36, 34], [96, 94, 88], [18, 18, 16]],
    ] },
  { name: "Strata Rock", recipe: "strata",
    adjectives: ["Layered", "Banded", "Strata", "Bedded", "Weathered"],
    nouns: ["Wall", "Floor"],
    palettes: [
      [[64, 56, 46], [146, 128, 104], [30, 26, 20]],
      [[70, 50, 40], [156, 110, 80], [32, 22, 16]],
      [[50, 56, 64], [118, 132, 146], [24, 28, 34]],
      [[58, 62, 44], [132, 138, 96], [28, 30, 20]],
      [[44, 42, 40], [110, 106, 100], [20, 20, 18]],
    ] },
  { name: "Fractured Rock", recipe: "fractured",
    adjectives: ["Fractured", "Veined", "Shattered", "Cracked", "Broken"],
    nouns: ["Wall", "Floor"],
    palettes: [
      [[40, 42, 40], [104, 108, 102], [18, 20, 18]],
      [[56, 40, 34], [132, 96, 80], [26, 18, 14]],
      [[36, 44, 52], [94, 120, 140], [16, 22, 28]],
      [[40, 48, 36], [100, 120, 84], [18, 24, 16]],
      [[50, 48, 44], [120, 116, 108], [22, 22, 20]],
    ] },
  { name: "Alien Rock", recipe: "alienRock",
    adjectives: ["Alien", "Glowing", "Pink", "Violent", "Mutant"],
    nouns: ["Rock", "Wall"], frames: 12,
    palettes: [
      [[34, 18, 40], [120, 64, 132], [10, 6, 16]],
      [[44, 16, 30], [140, 50, 90], [14, 6, 12]],
      [[28, 20, 48], [90, 80, 150], [8, 6, 18]],
      [[24, 34, 36], [86, 120, 120], [8, 12, 14]],
      [[40, 20, 24], [130, 70, 80], [12, 6, 8]],
    ] },
  { name: "Alien Bloom", recipe: "alienBloom",
    adjectives: ["Blooming", "Pulsing", "Veined", "Radiant", "Alien"],
    nouns: ["Rock", "Wall"], frames: 12,
    palettes: [
      [[34, 18, 40], [120, 64, 132], [10, 6, 16]],
      [[44, 16, 30], [140, 50, 90], [14, 6, 12]],
      [[28, 20, 48], [90, 80, 150], [8, 6, 18]],
      [[24, 34, 36], [86, 120, 120], [8, 12, 14]],
      [[40, 20, 24], [130, 70, 80], [12, 6, 8]],
    ] },
  { name: "Crystal Rock", recipe: "crystal",
    adjectives: ["Crystal", "Faceted", "Glacial", "Quartz", "Shard"],
    nouns: ["Wall", "Floor"],
    palettes: [
      [[40, 48, 58], [150, 170, 190], [18, 22, 30]],
      [[54, 42, 64], [160, 130, 180], [24, 18, 30]],
      [[64, 52, 32], [180, 150, 90], [28, 22, 14]],
      [[36, 58, 50], [110, 180, 150], [16, 28, 24]],
      [[52, 54, 58], [150, 154, 160], [22, 24, 28]],
    ] },
  // Six structurally different metal archetypes.
  { name: "Prism Rock", recipe: "crystalRgb",
    adjectives: ["Prism", "Iridescent", "Glass", "Violet", "Amber"],
    nouns: ["Wall", "Floor"],
    palettes: [
      [[40, 48, 58], [150, 170, 190], [18, 22, 30]],
      [[54, 42, 64], [160, 130, 180], [24, 18, 30]],
      [[64, 52, 32], [180, 150, 90], [28, 22, 14]],
      [[36, 58, 50], [110, 180, 150], [16, 28, 24]],
      [[52, 54, 58], [150, 154, 160], [22, 24, 28]],
    ] },
  { name: "Jungle Rock Slabs", recipe: "jungleRock",
    adjectives: ["Jungle", "Mossy", "Overgrown", "Feral", "Verdant"],
    nouns: ["Rock", "Wall"], frames: 12, paletteFile: "slate-palette.256",
    palettes: [
      [[24, 34, 20], [90, 120, 60], [8, 12, 6]],
      [[30, 40, 24], [100, 130, 70], [10, 14, 8]],
      [[20, 36, 30], [70, 120, 110], [6, 12, 10]],
      [[34, 30, 18], [110, 100, 50], [12, 10, 6]],
      [[24, 30, 24], [80, 100, 80], [8, 10, 8]],
    ] },
  { name: "Hull Plates", recipe: "hull",
    adjectives: ["Hull", "Panel", "Riveted", "Plated", "Sealed"],
    nouns: ["Wall", "Floor"],
    palettes: [
      [[132, 138, 142], [26, 28, 32]],
      [[118, 126, 138], [22, 26, 34]],
      [[140, 132, 120], [30, 28, 24]],
      [[108, 112, 116], [20, 22, 26]],
      [[150, 154, 156], [30, 32, 36]],
    ] },
  { name: "Pipe Run", recipe: "pipe",
    adjectives: ["Pipe", "Conduit", "Coupled", "Service", "Heavy"],
    nouns: ["Wall", "Floor"],
    palettes: [
      [[122, 128, 132], [24, 26, 30]],
      [[112, 120, 132], [22, 26, 34]],
      [[132, 124, 112], [28, 26, 22]],
      [[104, 108, 112], [20, 22, 26]],
      [[138, 142, 144], [28, 30, 34]],
    ] },
  { name: "Louver Vent", recipe: "louver",
    adjectives: ["Louvered", "Vented", "Slatted", "Cooling", "Intake"],
    nouns: ["Wall", "Floor"],
    palettes: [
      [[112, 118, 122], [20, 22, 26]],
      [[104, 112, 124], [18, 22, 30]],
      [[124, 116, 104], [24, 22, 18]],
      [[96, 100, 104], [18, 20, 24]],
      [[128, 132, 134], [24, 26, 30]],
    ] },
  { name: "Grating", recipe: "grate",
    adjectives: ["Grated", "Mesh", "Walkway", "Open", "Industrial"],
    nouns: ["Wall", "Floor"],
    palettes: [
      [[118, 124, 128], [20, 22, 26]],
      [[108, 116, 128], [18, 22, 30]],
      [[128, 120, 108], [24, 22, 18]],
      [[102, 106, 110], [18, 20, 24]],
      [[134, 138, 140], [24, 26, 30]],
    ] },
  { name: "Treadplate", recipe: "tread",
    adjectives: ["Tread", "Diamond", "Checked", "Deck", "Non-slip"],
    nouns: ["Wall", "Floor"],
    palettes: [
      [[126, 132, 136], [24, 26, 30]],
      [[116, 124, 136], [22, 26, 34]],
      [[136, 128, 116], [28, 26, 22]],
      [[110, 114, 118], [20, 22, 26]],
      [[142, 146, 148], [26, 28, 32]],
    ] },
  { name: "Rusted Hull", recipe: "rust",
    adjectives: ["Rusted", "Oxide", "Corroded", "Pitted", "Decayed"],
    nouns: ["Plate", "Bulkhead"],
    palettes: [
      [[146, 96, 56], [38, 24, 18]],
      [[156, 74, 44], [40, 18, 14]],
      [[130, 92, 62], [34, 24, 20]],
      [[120, 104, 60], [32, 28, 18]],
      [[110, 70, 50], [28, 20, 16]],
    ] },
  { name: "Bright Panel", recipe: "brightPanel",
    adjectives: ["Bright", "Clean", "Pale", "Steel", "Polished"],
    nouns: ["Panel", "Wall"],
    palettes: [
      [[188, 192, 196], [52, 56, 62]],
      [[176, 180, 184], [46, 50, 56]],
      [[196, 198, 200], [58, 62, 68]],
      [[168, 174, 182], [42, 46, 54]],
      [[182, 186, 188], [50, 54, 60]],
    ] },
  { name: "Tech Bulkhead", recipe: "techBulkhead",
    adjectives: ["Bright", "Ribbed", "Tech", "Sealed", "Armoured"],
    nouns: ["Bulkhead", "Wall"],
    palettes: [
      [[184, 188, 192], [44, 48, 54]],
      [[172, 178, 186], [40, 44, 52]],
      [[194, 196, 198], [54, 58, 64]],
      [[164, 170, 178], [38, 42, 50]],
      [[178, 184, 190], [48, 52, 58]],
    ] },
  { name: "Steel Rib", recipe: "steelRib",
    adjectives: ["Bright", "Ribbed", "Lined", "Industrial", "Structured"],
    nouns: ["Wall", "Floor"],
    palettes: [
      [[180, 184, 188], [42, 46, 52]],
      [[170, 176, 184], [38, 42, 50]],
      [[192, 194, 196], [52, 56, 62]],
      [[162, 168, 176], [36, 40, 48]],
      [[176, 182, 188], [46, 50, 56]],
    ] },
  { name: "Misc Bright Panel", recipe: "brightPanel",
    adjectives: ["Bright", "Clean", "Pale", "Steel", "Polished"],
    nouns: ["Panel", "Wall"],
    paletteFile: "slate-palette.256",
    palettes: [
      [[192, 196, 200], [54, 58, 64]],
      [[180, 184, 188], [48, 52, 58]],
      [[200, 202, 204], [60, 64, 70]],
      [[172, 178, 186], [44, 48, 56]],
      [[186, 190, 192], [52, 56, 62]],
    ] },
  { name: "Misc Tech Bulkhead", recipe: "techBulkhead",
    adjectives: ["Bright", "Ribbed", "Tech", "Sealed", "Armoured"],
    nouns: ["Bulkhead", "Wall"],
    paletteFile: "slate-palette.256",
    palettes: [
      [[188, 192, 196], [46, 50, 56]],
      [[176, 182, 190], [42, 46, 54]],
      [[198, 200, 202], [56, 60, 66]],
      [[168, 174, 182], [40, 44, 52]],
      [[182, 188, 194], [50, 54, 60]],
    ] },
  { name: "Bright Concrete", recipe: "brightConcrete",
    adjectives: ["Bright", "Pale", "Smooth", "Cast", "Clean"],
    nouns: ["Concrete", "Slab", "Wall", "Block"],
    palettes: [
      [[186, 190, 194], [70, 74, 80]],
      [[176, 182, 188], [64, 68, 74]],
      [[196, 198, 200], [78, 82, 88]],
      [[168, 174, 180], [58, 62, 68]],
      [[182, 188, 192], [72, 76, 82]],
    ] },
  { name: "Misc Bright Concrete", recipe: "brightConcrete",
    adjectives: ["Bright", "Pale", "Smooth", "Cast", "Clean"],
    nouns: ["Concrete", "Slab", "Wall", "Block"],
    paletteFile: "slate-palette.256",
    palettes: [
      [[190, 194, 198], [72, 76, 82]],
      [[180, 186, 192], [66, 70, 76]],
      [[200, 202, 204], [80, 84, 90]],
      [[172, 178, 184], [60, 64, 70]],
      [[186, 192, 196], [74, 78, 84]],
    ] },
  { name: "Lava Rock", recipe: "lavaRock",
    adjectives: ["Cracked", "Molten", "Glowing", "Scorched", "Volcanic"],
    nouns: ["Rock", "Wall"], frames: 12,
    palettes: [
      [[36, 16, 12], [110, 52, 34], [255, 150, 40]],
      [[44, 20, 14], [140, 60, 30], [255, 180, 60]],
      [[28, 12, 10], [96, 44, 28], [255, 120, 30]],
      [[50, 24, 16], [160, 80, 40], [255, 200, 80]],
      [[40, 14, 10], [120, 40, 24], [255, 100, 20]],
    ] },
  { name: "Lava Flow", recipe: "lavaFlow",
    adjectives: ["Molten", "Flowing", "Radiant", "Bright", "Hot"],
    nouns: ["Flow", "Pool"], frames: 16,
    palettes: [
      [[70, 8, 4], [240, 90, 12], [255, 210, 80]],
      [[60, 6, 4], [230, 70, 10], [255, 190, 60]],
      [[80, 10, 4], [255, 110, 20], [255, 230, 120]],
      [[50, 4, 2], [200, 50, 8], [255, 160, 40]],
      [[90, 16, 6], [255, 90, 16], [255, 220, 100]],
    ] },
  { name: "Magma Pulse", recipe: "magmaPulse",
    adjectives: ["Pulsing", "Crusted", "Smouldering", "Ember", "Deep"],
    nouns: ["Crust", "Ember"], frames: 16,
    palettes: [
      [[18, 6, 4], [210, 60, 8], [255, 190, 60]],
      [[24, 8, 4], [230, 80, 10], [255, 210, 80]],
      [[14, 4, 2], [180, 44, 6], [255, 160, 40]],
      [[30, 12, 6], [240, 100, 20], [255, 220, 100]],
      [[20, 6, 2], [200, 50, 4], [255, 170, 50]],
    ] },
];

const ROCK_RAMPS: Record<string, number[][]> = {
  "Fine Rock": [[48, 32], [85, 11], [165, 11], [99, 10], [48, 32]],
  "Cobble Rock": [[165, 11], [189, 19], [48, 32], [141, 11], [85, 11]],
  "Crater Rock": [[183, 25], [189, 19], [85, 11], [141, 11], [48, 32]],
  "Strata Rock": [[165, 11], [189, 19], [85, 11], [141, 11], [48, 32]],
  "Fractured Rock": [[48, 32], [189, 19], [85, 11], [141, 11], [165, 11]],
  "Crystal Rock": [[99, 10], [85, 11], [165, 11], [141, 11], [48, 32]],
  "Prism Rock": [[99, 10], [85, 11], [165, 11], [141, 11], [48, 32]],
  "Hull Plates": [[48, 32], [48, 16], [165, 11], [64, 16], [48, 24]],
  "Pipe Run": [[48, 32], [48, 16], [165, 11], [64, 16], [48, 24]],
  "Louver Vent": [[48, 32], [48, 16], [165, 11], [64, 16], [48, 24]],
  "Grating": [[48, 32], [48, 16], [165, 11], [64, 16], [48, 24]],
  "Treadplate": [[48, 32], [48, 16], [165, 11], [64, 16], [48, 24]],
  "Rusted Hull": [[189, 19], [165, 11], [183, 25], [165, 11], [189, 19]],
  "Bright Panel": [[48, 32], [48, 32], [48, 16], [64, 16], [48, 32]],
  "Tech Bulkhead": [[48, 32], [48, 16], [48, 32], [64, 16], [48, 24]],
  "Steel Rib": [[48, 32], [48, 16], [48, 32], [48, 24], [64, 16]],
  "Misc Bright Panel": [[48, 32], [48, 32], [48, 16], [64, 16], [48, 32]],
  "Misc Tech Bulkhead": [[48, 32], [48, 16], [48, 32], [64, 16], [48, 24]],
  "Bright Concrete": [[48, 32], [48, 16], [48, 32], [64, 16], [48, 24]],
  "Misc Bright Concrete": [[48, 32], [48, 16], [48, 32], [64, 16], [48, 24]],
  "Alien Rock": [[96, 10], [96, 10], [96, 10], [96, 10], [96, 10]],
  "Alien Bloom": [[96, 10], [96, 10], [96, 10], [96, 10], [96, 10]],
  "Jungle Rock Slabs": [[141, 11], [141, 11], [141, 11], [141, 11], [141, 11]],
  "Lava Rock": [[183, 12], [183, 12], [183, 12], [183, 12], [183, 12]],
  "Lava Flow": [[183, 12], [183, 12], [183, 12], [183, 12], [183, 12]],
  "Magma Pulse": [[183, 12], [183, 12], [183, 12], [183, 12], [183, 12]],
};

const COMPOSITE_THEMES = [
  {
    name: "Lava Over Crystal",
    adjectives: ["Layered", "Glowing", "Molten", "Faceted", "Bright",
                 "Cracked", "Radiant", "Deep", "Hot", "Veined"],
    nouns: ["Flow", "Crust", "Pool", "Seam", "Core"],
    backgrounds: [
      { label: "teal crystal", bright: [80, 240, 230],
        fill: { kind: "crystal", colour: [4, 16, 26], colour2: [50, 220, 215],
                colour3: [4, 44, 54], cells: 9 } },
      { label: "violet crystal", bright: [200, 120, 255],
        fill: { kind: "crystal", colour: [12, 4, 24], colour2: [190, 90, 255],
                colour3: [10, 6, 20], cells: 8 } },
      { label: "teal plasma", bright: [90, 240, 220],
        fill: { kind: "plasma", colour: [2, 10, 18], colour2: [80, 240, 220],
                scale: 1.4, speed: 0.8 } },
      { label: "magenta plasma", bright: [255, 90, 180],
        fill: { kind: "plasma", colour: [16, 2, 12], colour2: [255, 70, 170],
                scale: 1.1, speed: 0.9 } },
      { label: "glacier ice", bright: [150, 230, 255],
        fill: { kind: "ice", colour: [6, 18, 34], colour2: [150, 230, 255],
                colour3: [10, 40, 60], cells: 8 } },
    ],
    lavas: [
      { colour: [18, 5, 2], colour2: [255, 150, 30], contrast: 1.7, cells: 10 },
      { colour: [24, 4, 0], colour2: [255, 80, 20], contrast: 1.9, cells: 12 },
      { colour: [10, 6, 14], colour2: [255, 90, 200], contrast: 1.6, cells: 8 },
      { colour: [4, 10, 6], colour2: [180, 255, 80], contrast: 1.8, cells: 11 },
    ],
    keys: [
      { luma: [0, 55] },
      { luma: [0, 48] },
      { colours: [[0, 0, 0]], tolerance: 6 },
      { ranges: [[[0, 0, 0], [30, 18, 12]]] },
    ],
  },
  {
    name: "Lava Over Rock",
    adjectives: ["Cracked", "Molten", "Ember", "Rugged", "Scorched",
                 "Bright", "Deep", "Glowing", "Ash", "Veined"],
    nouns: ["Seam", "Crack", "Fissure", "Vent", "Core"],
    glowAmount: 4.45,
    glowFromLava: true,
    glowRadius: 3,
    glowGrow: 2,
    glowFeather: 2,
    backgrounds: [
      { label: "grey rock", bright: [190, 188, 178],
        fill: { kind: "rock", colour: [18, 17, 16], colour2: [112, 108, 100],
                colour3: [8, 8, 7], cells: 7, contrast: 1.7,
                octaves: 4, roughness: 0.6 } },
      { label: "brown rock", bright: [198, 164, 118],
        fill: { kind: "rock", colour: [24, 16, 10], colour2: [132, 102, 72],
                colour3: [10, 7, 4], cells: 8, contrast: 1.8,
                octaves: 4, roughness: 0.58 } },
      { label: "noisy basalt", bright: [150, 156, 162],
        fill: { kind: "noise", colour: [8, 9, 11], colour2: [86, 90, 96],
                cells: 3, contrast: 2.1 } },
      { label: "pitted slag", bright: [176, 146, 112],
        fill: { kind: "damage", colour: [16, 12, 9], colour2: [108, 86, 68],
                colour3: [5, 4, 3], cells: 7, contrast: 1.9,
                octaves: 3, roughness: 0.6 } },
      { label: "cracked concrete", bright: [182, 180, 172],
        fill: { kind: "concrete", colour: [28, 28, 26], colour2: [138, 136, 128],
                colour3: [6, 6, 6], cells: 6, contrast: 1.8,
                octaves: 4, roughness: 0.55 } },
    ],
    lavas: [
      { colour: [20, 5, 2], colour2: [255, 150, 30], contrast: 1.8, cells: 10 },
      { colour: [26, 4, 0], colour2: [255, 86, 18], contrast: 2.0, cells: 12 },
      { colour: [8, 8, 18], colour2: [160, 210, 255], contrast: 1.7, cells: 9 },
      { colour: [6, 12, 5], colour2: [190, 255, 96], contrast: 1.9, cells: 11 },
    ],
    keys: [
      { luma: [0, 75] },
      { luma: [0, 92] },
      { colours: [[0, 0, 0]], tolerance: 10 },
      { ranges: [[[0, 0, 0], [50, 30, 18]]] },
    ],
  },
];

const ALL_THEMES = [...THEMES, ...MATERIALS, ...NATURAL_THEMES,
                     ...MECH_THEMES, ...SURFACE_THEMES, ...ROCK_THEMES,
                     ...COMPOSITE_THEMES];

function buildMaterialIdeas(startId: number): any[] {
  const ideas: any[] = [];
  const metal = new Set(["Rusted Metal", "Brushed Steel", "Cast Iron", "Copper",
                         "Chrome", "Carbon Fibre", "Circuit Plate"]);
  const rock = new Set(["Pitted Rock", "Basalt Columns", "Concrete",
                        "Sandstone", "Bone", "Scorched Earth"]);
  const fluid = new Set(["Lava Flow", "Magma Crust", "Toxic Sludge",
                         "Alien Flesh", "Fungal", "Blood Stone", "Ice",
                         "Crystal", "Obsidian", "Marble"]);

  MATERIALS.forEach((theme, themeIndex) => {
    for (let n = 0; n < 40; n++) {
      const id = startId + themeIndex * 40 + n;
      const random = mulberry32(0x85EBCA6B ^ (id * 2246822519));
      const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)];
      const int = (lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1));
      const name = `${theme.adjectives[n % 8]} ${theme.nouns[Math.floor(n / 8) % 5]}`;
      const palette = theme.palette;
      const base = palette[0], mid = palette[1], bright = palette[2], dark = palette[3];
      const isMetal = metal.has(theme.name);
      const isRock = rock.has(theme.name);
      const isFluid = fluid.has(theme.name);
      const isLava = /lava|magma/i.test(theme.name);

      const fillSpec = (kind: string, colour: any, colour2: any) => ({
        kind, colour, colour2,
        cells: isRock ? int(2, 6) : int(3, 14), angle: int(0, 90),
        contrast: isRock ? 0.9 + random() * 1.1 : 1.1 + random() * 2.8,
        scale: 0.6 + random() * 1.8, speed: 0.35 + random() * 1.8,
        // Lava/magma breathe their hot pixels; the crust stays still.
        // Keep this draw-free: consuming an extra random value here shifts
        // every later effect choice and changes the whole generated surface.
        ...(isLava ? { pulse: 0.55 + ((id * 17) % 9) * 0.04 } : {}),
      });
      const baseKind = pick(theme.fills);
      const ops: any[] = [{
        paint: { shape: { kind: "whole" },
                 fill: fillSpec(baseKind,
                                random() < 0.18 ? dark : (random() < 0.65 ? mid : base),
                                random() < 0.55 ? mid : bright) },
      }];

      // Surface-first: no polygonal overlay patches. Random angular cut-outs
      // read as icons/decals rather than material, so the old material batch
      // gets its detail from the fills, rivets, veins and damage instead.
      const patches = 0;

      // riveted sheet-metal details (never screens or content)
      if (isMetal && random() < 0.8) {
        const rivets: [number, number, number, number][] = [];
        const step = int(10, 20);
        for (let y = int(4, 10); y < 61; y += step) {
          for (let x = int(4, 10); x < 61; x += step) {
            if (random() < 0.75) {
              const size = int(1, 3);
              rivets.push([x, y, x + size, y + size]);
            }
          }
        }
        if (rivets.length) {
          ops.push({ paint: {
            shape: { kind: "mask", rects: rivets },
            fill: { kind: "flat", colour: random() < 0.7 ? mid : bright },
          } });
        }
      }

      // No random bright vein masks either: on these surface studies the
      // 1px streaks read as stray scratches rather than material detail.

      const guides: [number, number, number, number][] = [];
      if ((isRock || isMetal) && random() < 0.7) {
        const cracks = int(1, 4);
        for (let c = 0; c < cracks; c++) {
          const x0 = int(0, 63), y0 = int(0, 63);
          guides.push([
            x0, y0,
            Math.max(0, Math.min(63, x0 + int(-30, 30))),
            Math.max(0, Math.min(63, y0 + int(-30, 30))),
          ]);
        }
        ops.push({ lines: { shade: -int(5, 28), shade_dark: -int(3, 18) } });
      }

      const effectPool = isMetal
        ? ["sharpen", "contrast", "emboss", "grain", "tint"]
        : isRock
          ? ["emboss", "grain", "contrast", "sharpen"]
          : ["glow", "contrast", "emboss", "grain", "tint", "sharpen"];
      const effects = [...new Set([...effectPool,
        ...theme.effects.filter(effect => effectPool.includes(effect))])];
      const chosen = new Set<string>();
      while (chosen.size < int(2, 4)) chosen.add(pick(effects));
      if (isFluid) chosen.add("glow");
      if (isMetal) chosen.add(pick(["sharpen", "contrast", "emboss"]));
      if (isRock) chosen.add(pick(["emboss", "grain"]));
      for (const effect of chosen) {
        const params: any = {};
        if (effect === "emboss") params.strength = isRock
          ? 0.4 + random() * 0.9 : 0.5 + random() * 1.6;
        if (effect === "contrast") params.amount = isRock
          ? 0.08 + random() * 0.28
          : isMetal ? 0.1 + random() * 0.4 : 0.1 + random() * 0.7;
        if (effect === "grain") params.amount = 0.01 + random() * 0.05;
        if (effect === "glow") {
          params.radius = int(1, 3); params.amount = 0.25 + random() * 0.8;
          params.colour = bright;
        }
        if (effect === "vignette") {
          params.amount = 0.15 + random() * 0.55; params.colour = base;
        }
        if (effect === "sharpen") params.amount = 0.25 + random() * 0.8;
        if (effect === "dither") params.levels = int(3, 8);
        if (effect === "tint") {
          params.colour = pick([mid, bright]); params.amount = 0.05 + random() * 0.18;
        }
        if (effect === "duotone") { params.colour = base; params.colour2 = bright; }
        if (effect === "blur") { params.radius = 1; params.passes = 1; }
        ops.push({ [effect]: params });
      }

      const frames = theme.animated ? (isLava ? 8 : int(4, 8)) : 1;
      const manifest = {
        canvas: { width: 64, height: 64 },
        name: `${theme.name} — ${name}`,
        textures: {
          material: {
            frames,
            seed: `${theme.name}-${name}-${id}`,
            guides,
            ops,
          },
        },
      };
      ideas.push({
        id, name, theme: theme.name,
        description: `${baseKind} surface${patches ? ` · ${patches} patch${patches === 1 ? "" : "es"}` : ""}${frames > 1 ? ` · ${frames}f` : ""}`,
        manifest, source: JSON.stringify(manifest, null, 2),
      });
    }
  });
  return ideas;
}

function buildNaturalIdeas(startId: number): any[] {
  const ideas: any[] = [];
  NATURAL_THEMES.forEach((theme, themeIndex) => {
    for (let n = 0; n < 10; n++) {
      const id = startId + themeIndex * 10 + n;
      const random = mulberry32(0xC2B2AE35 ^ (id * 2246822519));
      const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)];
      const int = (lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1));
      const name = `${theme.adjectives[n % 5]} ${theme.nouns[Math.floor(n / 5) % 2]}`;
      const palette = theme.palette;
      const base = palette[0], mid = palette[1], bright = palette[2], dark = palette[3];
      const fillSpec = (kind: string, colour: any, colour2: any, colour3: any) => ({
        kind, colour, colour2, colour3, cells: int(3, 12),
        angle: int(0, 90), contrast: 1.2 + random() * 2.4,
        octaves: int(3, 6), roughness: 0.35 + random() * 0.4,
        warp: 0.15 + random() * 0.7, scale: 0.7 + random() * 1.4,
        speed: 0.4 + random() * 1.4,
      });
      const baseKind = pick(theme.fills);
      const ops: any[] = [{
        paint: { shape: { kind: "whole" },
                 fill: fillSpec(baseKind, random() < 0.35 ? dark : base,
                                mid, bright) },
      }];
      const isLava = /lava|magma|volcanic|caldera/i.test(theme.name);
      const patches = isLava ? 0 : int(1, 2);
      for (let p = 0; p < patches; p++) {
        const cx = int(18, 46), cy = int(18, 46);
        const points: [number, number][] = [];
        const vertices = int(8, 14);
        const radius = int(8, 22);
        for (let v = 0; v < vertices; v++) {
          const angle = (Math.PI * 2 * v) / vertices + random() * 0.45;
          const r = radius * (0.4 + random() * 0.7);
          points.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
        }
        ops.push({ paint: {
          shape: { kind: "polygon", points },
          fill: fillSpec(pick(theme.fills), pick([mid, bright]),
                         random() < 0.5 ? bright : mid, base),
        } });
      }
      if (!isLava && random() < 0.7) {
        ops.push({ veins: { amount: 0.5 + random() * 0.5,
                            colour: pick([bright, mid]), cells: int(5, 11),
                            seed: id } });
      }
      if (!isLava && random() < 0.6) {
        ops.push({ cracks: { amount: 0.4 + random() * 0.6,
                             colour: dark, cells: int(6, 13), seed: id + 1 } });
      }
      const naturalEffect = pick(["warp", "relief", "erode", "oxide",
                                  "speckle", "facet"]);
      let naturalParams: any;
      if (naturalEffect === "warp") naturalParams = { amount: int(2, 7), scale: int(5, 14), seed: id };
      else if (naturalEffect === "relief") naturalParams = { strength: 0.5 + random() * 1.2, angle: int(0, 360) };
      else if (naturalEffect === "erode") naturalParams = { amount: 0.15 + random() * 0.45, scale: int(3, 12), seed: id };
      else if (naturalEffect === "oxide") naturalParams = { amount: 0.2 + random() * 0.5, colour: pick([mid, bright]), scale: int(4, 12), seed: id };
      else if (naturalEffect === "speckle") naturalParams = { amount: 0.04 + random() * 0.14, light: bright, dark: base, seed: id };
      else naturalParams = { cells: int(6, 13), strength: 0.3 + random() * 0.7, seed: id };
      ops.push({ [naturalEffect]: naturalParams });
      if (random() < 0.8) {
        ops.push({ glow: { radius: int(1, 3), amount: 0.15 + random() * 0.65,
                           colour: bright } });
      }
      ops.push({ contrast: { amount: 0.1 + random() * 0.5 } });
      if (random() < 0.38) {
        ops.push({ shots: { count: int(3, 10), size: int(3, 7),
                            colour: dark, rim: mid, seed: id } });
      }
      if (!isLava && random() < 0.3) {
        ops.push({ scratches: { count: int(6, 20), length: int(8, 24),
                                colour: bright, seed: id } });
      }
      if (random() < 0.22) {
        ops.push({ stains: { count: int(2, 6), size: int(7, 16),
                             colour: mid, amount: 0.35 + random() * 0.4,
                             seed: id } });
      }
      if (random() < 0.55) {
        ops.push({ tile: { blend: int(4, 12) } });
      }
      const frames = theme.animated ? int(4, 8) : 1;
      const manifest = {
        canvas: { width: 64, height: 64 },
        name: `${theme.name} — ${name}`,
        textures: { natural: { frames, seed: `${theme.name}-${name}-${id}`, ops } },
      };
      ideas.push({
        id, name, theme: theme.name,
        description: `${baseKind} natural surface${frames > 1 ? ` · ${frames}f` : ""}`,
        manifest, source: JSON.stringify(manifest, null, 2),
      });
    }
  });
  return ideas;
}

function buildMechIdeas(startId: number): any[] {
  const ideas: any[] = [];
  MECH_THEMES.forEach((theme, themeIndex) => {
    for (let n = 0; n < 10; n++) {
      const id = startId + themeIndex * 10 + n;
      const random = mulberry32(0xA5A5A5A5 ^ (id * 2246822519));
      const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)];
      const int = (lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1));
      const name = `${theme.adjectives[n % 5]} ${theme.nouns[Math.floor(n / 5) % 2]}`;
      const palette = theme.palette;
      const base = palette[0], mid = palette[1], bright = palette[2], dark = palette[3];
      const fillKind = pick(theme.fills);
      const fill = { kind: fillKind, colour: base, colour2: mid,
                     colour3: dark, cells: int(6, 12), contrast: 1.2 + random(),
                     octaves: 4, roughness: 0.5, offset_x: 0, offset_y: 0 };
      const ops: any[] = [{ paint: { shape: { kind: "whole" }, fill } }];
      if (random() < 0.85) ops.push({ greeble: { count: int(10, 30),
        size: int(3, 7), colour: mid, highlight: bright, seed: id } });
      if (random() < 0.75) ops.push({ rivets: { spacing: int(8, 18),
        size: int(1, 3), colour: bright, shadow: dark, seed: id } });
      if (random() < 0.55) ops.push({ scratches: { count: int(8, 24),
        length: int(8, 26), colour: mixColour(mid, bright, 0.4), seed: id } });
      if (random() < 0.45) ops.push({ oxide: { amount: 0.25 + random() * 0.45,
        colour: theme.name === "Mining Rig" ? [168, 82, 26] : [116, 62, 32],
        scale: int(4, 12), seed: id } });
      if (random() < 0.35) ops.push({ stains: { count: int(2, 5), size: int(6, 14),
        colour: dark, amount: 0.35 + random() * 0.35, seed: id } });
      if (random() < 0.35) ops.push({ shots: { count: int(2, 7), size: int(2, 5),
        colour: dark, rim: mid, seed: id } });
      ops.push({ relief: { strength: 0.5 + random() * 0.7, angle: int(0, 360) } });
      ops.push({ contrast: { amount: 0.12 + random() * 0.35 } });
      if (random() < 0.6) ops.push({ tile: { blend: int(4, 12) } });
      const manifest = {
        canvas: { width: 64, height: 64 },
        name: `${theme.name} — ${name}`,
        textures: { mech: { frames: 1, seed: `${theme.name}-${name}-${id}`, ops } },
      };
      ideas.push({ id, name, theme: theme.name,
        description: `${fillKind} mech surface`,
        manifest, source: JSON.stringify(manifest, null, 2) });
    }
  });
  return ideas;
}

function buildSurfaceIdeas(startId: number): any[] {
  const ideas: any[] = [];
  SURFACE_THEMES.forEach((theme, themeIndex) => {
    for (let n = 0; n < 10; n++) {
      const id = startId + themeIndex * 10 + n;
      const random = mulberry32(0x1B873593 ^ (id * 2246822519));
      const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)];
      const int = (lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1));
      const name = `${theme.adjectives[n % 5]} ${theme.nouns[Math.floor(n / 5) % 2]}`;
      const palette = theme.palette;
      const base = palette[0], mid = palette[1], bright = palette[2], dark = palette[3];
      const fillKind = pick(theme.fills);
      const ops: any[] = [{ paint: { shape: { kind: "whole" },
        fill: { kind: fillKind, colour: base, colour2: mid, colour3: dark,
                cells: int(5, 10), contrast: 1.2 + random(), octaves: 4,
                roughness: 0.5, offset_x: 0, offset_y: 0 } } }];
      if (theme.name === "Grey Concrete") {
        ops.push({ speckle: { amount: 0.05 + random() * 0.12, light: bright,
                              dark: dark, seed: id } });
        ops.push({ cracks: { amount: 0.25 + random() * 0.5, colour: dark,
                             cells: int(6, 14), seed: id } });
        ops.push({ stains: { count: int(2, 6), size: int(7, 16), colour: dark,
                             amount: 0.25 + random() * 0.3, seed: id } });
        ops.push({ relief: { strength: 0.4 + random() * 0.6, angle: int(0, 360) } });
        ops.push({ grain: { amount: 0.015 + random() * 0.035 } });
      } else {
        ops.push({ rivets: { spacing: int(10, 18), size: int(1, 3),
                             colour: bright, shadow: dark, seed: id } });
        ops.push({ greeble: { count: int(8, 22), size: int(3, 6),
                              colour: mid, highlight: bright, seed: id } });
        ops.push({ scratches: { count: int(8, 22), length: int(10, 24),
                                colour: mid, seed: id } });
        ops.push({ relief: { strength: 0.4 + random() * 0.7, angle: int(0, 360) } });
        ops.push({ contrast: { amount: 0.1 + random() * 0.3 } });
      }
      if (random() < 0.7) ops.push({ tile: { blend: int(4, 12) } });
      const manifest = {
        canvas: { width: 64, height: 64 },
        name: `${theme.name} — ${name}`,
        palette: { colours: GREY_PALETTE, bits: 8 },
        textures: { surface: { frames: 1, seed: `${theme.name}-${name}-${id}`, ops } },
      };
      ideas.push({ id, name, theme: theme.name,
        description: `${fillKind} surface`,
        manifest, source: JSON.stringify(manifest, null, 2) });
    }
  });
  return ideas;
}

function mixColour(a: any, b: any, t: number) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t,
          a[2] + (b[2] - a[2]) * t];
}

function rockShade(colour: number[], delta: number): number[] {
  return colour.map((v) => Math.max(0, Math.min(255, Math.round(v + delta))));
}

function rockPaint(fill: any, shape: any = { kind: "whole" }, extra: any = {}) {
  return { paint: { shape, fill, ...extra } };
}

function d1Int(random: () => number, lo: number, hi: number) {
  return lo + Math.floor(random() * (hi - lo + 1));
}

function d1Fine(pal: number[][], random: () => number, id: number, n: number) {
  const [, mid, dark] = pal;
  const cells = [8, 10, 12, 6, 9, 12, 8, 10, 7, 11][n];
  const contrast = 0.7 + (n % 4) * 0.08;
  return [
    rockPaint({ kind: "noise", colour: dark, colour2: mid, cells, contrast }),
    { blur: { radius: 3, passes: 1 } },
    { oxide: { amount: 0.10 + (n % 3) * 0.04, colour: [150, 74, 34],
               scale: 10, seed: id } },
    { relief: { strength: 0.35 + random() * 0.15, angle: d1Int(random, 0, 360) } },
    { tile: { blend: 8 } },
  ];
}

function d1Cobble(pal: number[][], random: () => number, id: number, n: number) {
  const [, mid, dark] = pal;
  const cells = [10, 12, 14, 9, 11, 13, 10, 12, 8, 14][n];
  const blocky = n >= 7;
  return [
    rockPaint({ kind: blocky ? "panels" : "bricks", colour: mid,
              colour2: rockShade(dark, 26), colour3: dark, cells }),
    { erode: { amount: 0.04 + (n % 3) * 0.02, scale: 8, seed: id } },
    { oxide: { amount: 0.10 + (n % 3) * 0.03, colour: [150, 74, 34],
               scale: 9, seed: id } },
    { relief: { strength: 0.5 + random() * 0.15, angle: 45 } },
    { tile: { blend: 8 } },
  ];
}

function d1Crater(pal: number[][], random: () => number, id: number, n: number) {
  const [base, mid, dark] = pal;
  const counts = [4, 8, 12, 16, 20, 24, 6, 10, 14, 18];
  const sizes = [2, 3, 4, 5, 6, 7, 8, 3, 5, 6];
  return [
    rockPaint({ kind: "rock", colour: base, colour2: mid, colour3: dark,
              cells: 8 + n, contrast: 1.0 + (n % 4) * 0.12,
              octaves: 4, roughness: 0.5 }),
    { shots: { count: counts[n], size: sizes[n], colour: dark, rim: mid, seed: id } },
    { grain: { amount: 0.03 + random() * 0.03, seed: id } },
    { relief: { strength: 0.5 + random() * 0.25, angle: d1Int(random, 0, 360) } },
    { tile: { blend: 8 } },
  ];
}

function d1Strata(pal: number[][], random: () => number, id: number, n: number) {
  const [base, mid, dark] = pal;
  const vertical = n === 2 || n === 5 || n === 8;
  const ops: any[] = [
    rockPaint({ kind: "stripes", colour: mid, colour2: dark,
              angle: vertical ? 0 : 90, cells: [2, 3, 4, 5, 6, 7, 8, 9, 10, 4][n] }),
    { erode: { amount: 0.10 + (n % 5) * 0.06, scale: 5 + (n % 5), seed: id } },
    { grain: { amount: 0.03 + random() * 0.03, seed: id } },
    { oxide: { amount: 0.05 + (n % 4) * 0.05, colour: [150, 76, 34],
               scale: 8 + (n % 4), seed: id } },
    { relief: { strength: 0.5 + random() * 0.25, angle: vertical ? 0 : 90 } },
    { tile: { blend: 8 } },
  ];
  if (n === 9) ops.push({ cracks: { amount: 0.2, colour: dark, cells: 9, seed: id } });
  return ops;
}

function d1Fractured(pal: number[][], random: () => number, id: number, n: number) {
  const [base, mid, dark] = pal;
  const cells = [5, 7, 9, 11, 13, 15, 8, 10, 12, 16][n];
  const amount = [0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.30, 0.50, 0.60, 0.80][n];
  const ops: any[] = [
    rockPaint({ kind: "rock", colour: base, colour2: mid, colour3: dark,
              cells: 3 + (n % 4), contrast: 1.3 + (n % 5) * 0.12,
              octaves: 4, roughness: 0.6 }),
    { veins: { amount, colour: n >= 6 ? mid : dark, cells, seed: id } },
    { cracks: { amount: 0.08 + (n % 4) * 0.05, colour: dark,
                cells: 7 + (n % 5), seed: id } },
    { grain: { amount: 0.03 + random() * 0.03, seed: id } },
    { relief: { strength: 0.45 + random() * 0.25, angle: d1Int(random, 0, 360) } },
    { tile: { blend: 8 } },
  ];
  if (n === 9) ops.push({ facet: { cells: 12, strength: 0.5, seed: id } });
  return ops;
}

function d1CrystalRgb(pal: number[][], random: () => number, id: number, n: number) {
  const [base, mid, dark] = pal;
  const cells = [6, 8, 10, 12, 14, 16, 7, 9, 11, 13][n];
  return [
    rockPaint({ kind: "crystal", colour: base, colour2: mid, colour3: dark, cells }),
    { facet: { cells, strength: 0.3 + (n % 5) * 0.14, seed: id } },
    { grain: { amount: 0.02, seed: id } },
    { relief: { strength: 0.35 + random() * 0.25, angle: d1Int(random, 0, 360) } },
    { tile: { blend: 8 } },
  ];
}

function d1Crystal(pal: number[][], random: () => number, id: number, n: number) {
  const cells = 12 + (n % 3);
  return [
    rockPaint({ kind: "crystal", colour: [40, 40, 44], colour2: [190, 190, 200],
              colour3: [10, 10, 12], cells, contrast: 0.6,
              octaves: 2, roughness: 0.4 }),
    { facet: { cells, strength: 0.5, seed: id } },
    { blur: { radius: 2, passes: 1 } },
    { grain: { amount: 0.02, seed: id } },
    { relief: { strength: 0.4, angle: 30 } },
    { tile: { blend: 8 } },
  ];
}

function d1Hull(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  const ops: any[] = [
    rockPaint({ kind: "steel", colour: rockShade(base, -42), colour2: rockShade(base, 30),
              colour3: dark, cells: 3 + (n % 4), contrast: 1.1 }),
    { grain: { amount: 0.02 + random() * 0.02, seed: id } },
    { relief: { strength: 0.3, angle: 90 } },
  ];
  let xs = [0, [32, 24, 40, 28, 36, 30, 26, 34, 38, 28][n], 64];
  let ys = [0, [32, 40, 24, 28, 36, 26, 34, 30, 22, 38][n], 64];
  if (n === 4 || n === 9) {
    xs = [0, 21, 43, 64];
    ys = [0, 21, 43, 64];
  }
  const rows = ys.length - 1, cols = xs.length - 1;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (rows === 2 && cols === 2 && random() < 0.18) continue;
      const x0 = xs[col] + (col ? 1 : 0), x1 = xs[col + 1] - (col < cols - 1 ? 1 : 0);
      const y0 = ys[row] + (row ? 1 : 0), y1 = ys[row + 1] - (row < rows - 1 ? 1 : 0);
      const tone = rockShade(base, [-18, -8, 4, 14, -26][d1Int(random, 0, 4)]);
      let kind = "panels";
      const roll = random();
      if (roll < 0.14) kind = "vent";
      else if (roll < 0.24) kind = "grate";
      ops.push(rockPaint({ kind, colour: rockShade(base, -48), colour2: tone,
                         colour3: dark, cells: Math.max(10, x1 - x0) },
        { kind: "rect", rect: [x0, y0, x1, y1] },
        { border: { width: 1, style: "bevel", colour: rockShade(base, -46),
                    highlight: rockShade(base, 52), shadow: [20, 22, 26] } }));
    }
  }
  if (random() < 0.7) {
    ops.push({ scratches: { count: d1Int(random, 2, 6), length: d1Int(random, 8, 18),
                            colour: rockShade(base, 34), seed: id } });
  }
  if (random() < 0.55) {
    ops.push({ stains: { count: d1Int(random, 1, 3), size: d1Int(random, 8, 14),
                         colour: rockShade(dark, 6), amount: 0.25 + random() * 0.15,
                         seed: id } });
  }
  if (n === 6 || n === 8) {
    ops.push({ oxide: { amount: 0.18, colour: [160, 76, 34], scale: 9, seed: id } });
  }
  ops.push({ tile: { blend: 8 } });
  return ops;
}

function d1Pipe(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  return [
    rockPaint({ kind: "pipes", colour: rockShade(base, -50), colour2: rockShade(base, 22),
              colour3: dark, cells: [3, 4, 5, 6, 7, 8, 9, 10, 5, 7][n] }),
    { grain: { amount: 0.02 + random() * 0.02, seed: id } },
    { relief: { strength: 0.4 + random() * 0.2, angle: 90 } },
    { tile: { blend: 8 } },
  ];
}

function d1Louver(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  return [
    rockPaint({ kind: "vent", colour: rockShade(base, -50), colour2: rockShade(base, 24),
              colour3: dark, cells: [8, 16, 8, 4, 16, 8, 4, 16, 8, 16][n] }),
    { rivets: { spacing: [16, 16, 8, 8, 16, 8, 8, 16, 8, 16][n],
                size: 1, colour: rockShade(base, 40), shadow: dark, seed: id } },
  ];
}

function d1Grate(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  return [
    rockPaint({ kind: "grate", colour: rockShade(base, -46), colour2: rockShade(base, 26),
              colour3: [16, 18, 22],
              cells: [8, 16, 8, 4, 16, 8, 4, 16, 8, 16][n] }),
    { rivets: { spacing: [16, 16, 8, 8, 16, 8, 8, 16, 8, 16][n],
                size: 1, colour: rockShade(base, 40), shadow: dark, seed: id } },
  ];
}

function d1Tread(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  return [
    rockPaint({ kind: "diamonds", colour: rockShade(base, -40), colour2: rockShade(base, 26),
              cells: [5, 6, 7, 8, 9, 10, 11, 12, 6, 8][n] }),
    { grain: { amount: 0.02 + random() * 0.02, seed: id } },
    { scratches: { count: d1Int(random, 2, 6), length: d1Int(random, 10, 18),
                   colour: rockShade(base, 34), seed: id } },
    { oxide: { amount: 0.04 + (n % 4) * 0.05, colour: [150, 74, 34],
               scale: 8 + (n % 4), seed: id } },
    { relief: { strength: 0.75 + random() * 0.25, angle: n % 2 ? 135 : 45 } },
    { tile: { blend: 8 } },
  ];
}

function d1Rust(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  return [
    rockPaint({ kind: "rust", colour: rockShade(base, -30), colour2: base,
              colour3: rockShade(dark, 8), cells: [4, 5, 6, 7, 8, 9, 10, 6, 8, 5][n],
              octaves: 4, roughness: 0.6 }),
    { oxide: { amount: 0.15 + (n % 5) * 0.06, colour: [170, 78, 32],
               scale: 8 + (n % 4), seed: id } },
    { shots: { count: [6, 10, 14, 8, 12, 16, 9, 11, 13, 7][n],
               size: 2 + (n % 4), colour: rockShade(dark, -4), rim: base, seed: id } },
    { grain: { amount: 0.03 + random() * 0.03, seed: id } },
    { relief: { strength: 0.5 + random() * 0.25, angle: d1Int(random, 0, 360) } },
    { tile: { blend: 8 } },
  ];
}

function d1BrightPanel(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  const useGrad = n % 2 === 1;
  const ops: any[] = [
    rockPaint(useGrad
      ? { kind: "gradient", colour: rockShade(base, -30), colour2: rockShade(base, 36),
          angle: n % 4 === 1 ? 90 : 135 }
      : { kind: "steel", colour: rockShade(base, -36), colour2: rockShade(base, 34),
          colour3: dark, cells: 3 + (n % 3), contrast: 1.0 }),
    { grain: { amount: 0.012 + random() * 0.01, seed: id } },
    { relief: { strength: 0.22, angle: 90 } },
  ];
  // Big clean bright-grey panels, Doom STARTAN/STARBR-style.
  const layouts = [
    [0, 32, 64], [0, 24, 40, 64], [0, 40, 64], [0, 32, 64], [0, 20, 44, 64],
    [0, 32, 64], [0, 16, 48, 64], [0, 32, 64], [0, 24, 40, 64], [0, 32, 64],
  ];
  const xs = layouts[n];
  const ys = n % 3 === 0 ? [0, 32, 64] : (n % 3 === 1 ? [0, 64] : [0, 24, 40, 64]);
  const rows = ys.length - 1, cols = xs.length - 1;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x0 = xs[col] + (col ? 1 : 0), x1 = xs[col + 1] - (col < cols - 1 ? 1 : 0);
      const y0 = ys[row] + (row ? 1 : 0), y1 = ys[row + 1] - (row < rows - 1 ? 1 : 0);
      const tone = rockShade(base, [-10, 0, 8, 16, -4][d1Int(random, 0, 4)]);
      const kind = useGrad ? (random() < 0.3 ? "gradient" : "panels")
                            : (random() < 0.2 ? "brushed" : "panels");
      const fill: any = kind === "gradient"
        ? { kind: "gradient", colour: rockShade(base, -44), colour2: tone,
            angle: ((row + col + n) % 2 === 0) ? 90 : 0 }
        : { kind, colour: rockShade(base, -40), colour2: tone,
            colour3: dark, cells: Math.max(8, x1 - x0) };
      ops.push(rockPaint(fill,
        { kind: "rect", rect: [x0, y0, x1, y1] },
        { border: { width: 1, style: "bevel", colour: rockShade(base, -34),
                    highlight: rockShade(base, 60), shadow: rockShade(dark, 8) } }));
    }
  }
  if (random() < 0.45) {
    ops.push({ scratches: { count: d1Int(random, 1, 3), length: d1Int(random, 6, 14),
                            colour: rockShade(base, 40), seed: id } });
  }
  ops.push({ tile: { blend: 8 } });
  return ops;
}

function d1TechBulkhead(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  const useGrad = n % 2 === 1;
  const ops: any[] = [
    rockPaint(useGrad
      ? { kind: "gradient", colour: rockShade(base, -34), colour2: rockShade(base, 30),
          angle: 90 }
      : { kind: "brushed", colour: rockShade(base, -32), colour2: rockShade(base, 28),
          colour3: dark, cells: 4 + (n % 3), contrast: 0.9 }),
    { grain: { amount: 0.015 + random() * 0.01, seed: id } },
  ];
  // Horizontal tech ribs like a classic corridor wall. Bands divide 64 for tiling.
  const band = [8, 16, 16, 8, 16, 8, 16, 8, 16, 8][n];
  for (let y = 0; y < 64; y += band) {
    const h = Math.min(band - 1, 64 - y);
    if (h < 4) continue;
    const tone = rockShade(base, (Math.floor(y / band) % 2 === 0) ? 6 : -10);
    const fill: any = useGrad
      ? { kind: "gradient", colour: rockShade(base, -40), colour2: tone, angle: 0 }
      : { kind: "panels", colour: rockShade(base, -44), colour2: tone,
          colour3: dark, cells: 16 };
    ops.push(rockPaint(fill,
      { kind: "rect", rect: [0, y, 64, y + h] },
      { border: { width: 1, style: "bevel", colour: rockShade(base, -30),
                  highlight: rockShade(base, 56), shadow: rockShade(dark, 10) } }));
  }
  // Central inset panel / access plate.
  const inset = [10, 12, 14, 10, 16, 12, 14, 10, 16, 12][n];
  const inner: any = useGrad
    ? { kind: "gradient", colour: rockShade(base, -20), colour2: rockShade(base, 24), angle: 90 }
    : { kind: "steel", colour: rockShade(base, -28), colour2: rockShade(base, 18),
        colour3: dark, cells: 4 };
  ops.push(rockPaint(inner,
    { kind: "rect", rect: [inset, inset, 64 - inset, 64 - inset] },
    { border: { width: 2, style: "bevel", colour: rockShade(base, -38),
                highlight: rockShade(base, 62), shadow: rockShade(dark, 6) } }));
  ops.push({ rivets: { spacing: 16, size: 1, colour: rockShade(base, 50),
                       shadow: dark, seed: id } });
  ops.push({ relief: { strength: 0.28, angle: 90 } });
  ops.push({ tile: { blend: 8 } });
  return ops;
}

function d1SteelRib(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  const vertical = n % 2 === 0;
  const useGrad = n % 3 === 1;
  const cells = [4, 8, 8, 4, 8, 8, 4, 8, 4, 8][n];
  const ops: any[] = [
    rockPaint(useGrad
      ? { kind: "gradient", colour: rockShade(base, -30), colour2: rockShade(base, 32),
          angle: vertical ? 90 : 0 }
      : { kind: "stripes", colour: rockShade(base, -18), colour2: rockShade(base, 26),
          colour3: dark, angle: vertical ? 0 : 90, cells }),
  ];
  // For gradient versions, add rib structure on top so it still reads as a ribbed wall.
  if (useGrad) {
    const step = 64 / cells;
    for (let i = 0; i < cells; i++) {
      if (i % 2 !== 0) continue;
      const a = Math.round(i * step);
      const b = Math.round((i + 1) * step);
      const rect = vertical ? [0, a, 64, b] : [a, 0, b, 64];
      ops.push(rockPaint({ kind: "panels", colour: rockShade(base, -34), colour2: rockShade(base, 10),
                         colour3: dark, cells: 8 },
        { kind: "rect", rect }));
    }
  }
  ops.push({ grain: { amount: 0.018 + random() * 0.012, seed: id } });
  ops.push({ bevel: { width: 2, depth: 0.35 + (n % 3) * 0.08 } });
  // Cross seams to break up the ribs (positions divide 64 for clean tiling).
  const seams = [0, 32, 64];
  for (let i = 1; i < seams.length - 1; i++) {
    const p0 = seams[i];
    if (vertical) {
      ops.push(rockPaint({ kind: "flat", colour: rockShade(dark, 6) },
        { kind: "rect", rect: [0, p0 - 1, 64, p0 + 1] }));
      ops.push(rockPaint({ kind: "flat", colour: rockShade(base, 44) },
        { kind: "rect", rect: [0, p0 - 1, 64, p0] }));
    } else {
      ops.push(rockPaint({ kind: "flat", colour: rockShade(dark, 6) },
        { kind: "rect", rect: [p0 - 1, 0, p0 + 1, 64] }));
      ops.push(rockPaint({ kind: "flat", colour: rockShade(base, 44) },
        { kind: "rect", rect: [p0 - 1, 0, p0, 64] }));
    }
  }
  ops.push({ rivets: { spacing: 16, size: 1,
                       colour: rockShade(base, 48), shadow: dark, seed: id } });
  ops.push({ relief: { strength: 0.35, angle: vertical ? 0 : 90 } });
  ops.push({ tile: { blend: 8 } });
  return ops;
}

function d1BrightConcrete(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  const useGrad = n % 2 === 1;
  const ops: any[] = [
    rockPaint(useGrad
      ? { kind: "gradient", colour: rockShade(base, -20), colour2: rockShade(base, 22),
          angle: n % 4 === 1 ? 90 : 0 }
      : { kind: "concrete", colour: rockShade(base, -18), colour2: rockShade(base, 22),
          colour3: dark, cells: 6 + (n % 4), contrast: 0.9 }),
    { grain: { amount: 0.04 + random() * 0.02, seed: id } },
    { speckle: { amount: 0.08 + (n % 3) * 0.02, colour: rockShade(base, -28), seed: id } },
  ];
  if (n % 3 === 0) {
    ops.push({ cracks: { amount: 0.10 + (n % 4) * 0.03, colour: rockShade(dark, 10),
                         cells: 8 + (n % 3), seed: id } });
  } else {
    ops.push({ stains: { count: 2 + (n % 3), size: 10 + (n % 3) * 2,
                         colour: rockShade(dark, 12), amount: 0.16 + (n % 3) * 0.04, seed: id } });
  }
  if (n % 4 === 0) {
    ops.push({ erode: { amount: 0.08, scale: 6, seed: id } });
  }
  ops.push({ relief: { strength: 0.16 + (n % 3) * 0.05, angle: d1Int(random, 0, 360) } });
  ops.push({ tile: { blend: 8 } });
  return ops;
}

function d1LavaRock(pal: number[][], random: () => number, id: number, n: number) {
  const [base, mid, hot] = pal;
  return [
    rockPaint({ kind: "rock", colour: base, colour2: mid, colour3: [12, 8, 7],
              cells: 6 + (n % 4), contrast: 1.3 + (n % 4) * 0.12,
              octaves: 4, roughness: 0.6 }),
    { veins: { amount: 0.35 + (n % 5) * 0.08, colour: hot, cells: 7 + n, seed: id } },
    { glow: { radius: 2, amount: 0.45 + (n % 3) * 0.12, colour: hot } },
    { cracks: { amount: 0.08 + (n % 4) * 0.04, colour: [10, 6, 5],
                cells: 8 + (n % 4), seed: id } },
    { relief: { strength: 0.3 + random() * 0.2, angle: d1Int(random, 0, 360) } },
    { tile: { blend: 6 } },
  ];
}

function d1LavaFlow(pal: number[][], random: () => number, id: number, n: number) {
  const [, , hot] = pal;
  return [
    rockPaint({ kind: "damage", colour: [24, 4, 0], colour2: [166, 89, 12],
              colour3: hot, cells: 24 + (n % 4) * 2,
              contrast: 0.65 + (n % 3) * 0.05, octaves: 2, roughness: 0.33 }),
    { blur: { radius: 4, passes: 1 } },
    { warp: { amount: 5 + (n % 3), scale: 13, seed: id } },
    { tile: { blend: 8 } },
  ];
}

function d1MagmaPulse(pal: number[][], random: () => number, id: number, n: number) {
  const [, , hot] = pal;
  return [
    rockPaint({ kind: "damage", colour: [24, 4, 0], colour2: [166, 89, 12],
              colour3: hot, cells: 14 + (n % 4) * 2,
              contrast: 0.75 + (n % 3) * 0.05, octaves: 2, roughness: 0.4 }),
    { blur: { radius: 3, passes: 1 } },
    { warp: { amount: 3 + (n % 3), scale: 10, seed: id } },
    { tile: { blend: 8 } },
  ];
}

function d1AlienRock(pal: number[][], random: () => number, id: number, n: number) {
  const [base, mid] = pal;
  const glow = [255, 77, 255];
  return [
    rockPaint({ kind: "rock", colour: base, colour2: mid, colour3: [12, 6, 16],
              cells: 7 + (n % 4), contrast: 1.2 + (n % 3) * 0.12,
              octaves: 3, roughness: 0.55 }),
    { veins: { amount: 0.30 + (n % 4) * 0.07, colour: glow,
               cells: 8 + n, seed: id } },
    { name: "glow", glow: { radius: 3, amount: 0.50 + (n % 3) * 0.10, colour: glow } },
    { name: "bg", tint: { colour: glow, amount: 0.10 + (n % 3) * 0.03 } },
    { cracks: { amount: 0.10, colour: [10, 4, 12], cells: 9, seed: id } },
    { relief: { strength: 0.35 + random() * 0.15, angle: d1Int(random, 0, 360) } },
    { tile: { blend: 8 } },
  ];
}

function d1JungleRock(pal: number[][], random: () => number, id: number, n: number) {
  const [base, mid] = pal;
  const glow = [190, 243, 190];
  return [
    rockPaint({ kind: "rock", colour: base, colour2: mid, colour3: [8, 12, 6],
              cells: 7 + (n % 4), contrast: 1.15 + (n % 3) * 0.12,
              octaves: 3, roughness: 0.55 }),
    { veins: { amount: 0.28 + (n % 4) * 0.07, colour: glow,
               cells: 8 + n, seed: id } },
    { name: "glow", glow: { radius: 3, amount: 0.45 + (n % 3) * 0.10, colour: glow } },
    { name: "bg", tint: { colour: glow, amount: 0.10 + (n % 3) * 0.03 } },
    { cracks: { amount: 0.10, colour: [6, 10, 4], cells: 9, seed: id } },
    { relief: { strength: 0.35 + random() * 0.15, angle: d1Int(random, 0, 360) } },
    { tile: { blend: 8 } },
  ];
}

function d1AlienBloom(pal: number[][], random: () => number, id: number, n: number) {
  const [base, mid] = pal;
  const glow = [255, 77, 255];
  return [
    rockPaint({ kind: "rock", colour: base, colour2: mid, colour3: [12, 6, 16],
              cells: 8 + (n % 4), contrast: 1.2 + (n % 3) * 0.12,
              octaves: 3, roughness: 0.55 }),
    { veins: { amount: 1.00 + (n % 3) * 0.10, colour: glow,
               cells: 9 + n, seed: id } },
    { veins: { amount: 0.65 + (n % 3) * 0.08, colour: glow,
               cells: 11 + n, seed: id + 1 } },
    { name: "glow", glow: { radius: 4, amount: 0.65 + (n % 3) * 0.10, colour: glow } },
    { name: "bg", tint: { colour: glow, amount: 0.10 + (n % 3) * 0.03 } },
    { cracks: { amount: 0.10, colour: [10, 4, 12], cells: 9, seed: id } },
    { relief: { strength: 0.35 + random() * 0.15, angle: d1Int(random, 0, 360) } },
    { tile: { blend: 8 } },
  ];
}

function d1Ops(theme: any, pal: number[][], random: () => number, id: number, n: number, ramp: number[], ramp2: number[]) {
  let ops: any[];
  switch (theme.recipe) {
    case "cobble": ops = d1Cobble(pal, random, id, n); break;
    case "crater": ops = d1Crater(pal, random, id, n); break;
    case "strata": ops = d1Strata(pal, random, id, n); break;
    case "fractured": ops = d1Fractured(pal, random, id, n); break;
    case "crystal": ops = d1Crystal(pal, random, id, n); break;
    case "crystalRgb": ops = d1CrystalRgb(pal, random, id, n); break;
    case "hull": ops = d1Hull(pal, random, id, n); break;
    case "pipe": ops = d1Pipe(pal, random, id, n); break;
    case "louver": ops = d1Louver(pal, random, id, n); break;
    case "grate": ops = d1Grate(pal, random, id, n); break;
    case "tread": ops = d1Tread(pal, random, id, n); break;
    case "rust": ops = d1Rust(pal, random, id, n); break;
    case "brightPanel": ops = d1BrightPanel(pal, random, id, n); break;
    case "techBulkhead": ops = d1TechBulkhead(pal, random, id, n); break;
    case "steelRib": ops = d1SteelRib(pal, random, id, n); break;
    case "brightConcrete": ops = d1BrightConcrete(pal, random, id, n); break;
    case "lavaRock": ops = d1LavaRock(pal, random, id, n); break;
    case "alienRock": ops = d1AlienRock(pal, random, id, n); break;
    case "alienBloom": ops = d1AlienBloom(pal, random, id, n); break;
    case "jungleRock": ops = d1JungleRock(pal, random, id, n); break;
    case "lavaFlow": ops = d1LavaFlow(pal, random, id, n); break;
    case "magmaPulse": ops = d1MagmaPulse(pal, random, id, n); break;
    default: ops = d1Fine(pal, random, id, n); break;
  }
  // The palette itself supplies the tonal depth: map the generated field
  // onto the real rock ramp instead of dithering RGB.
  const firstFill = ops[0]?.paint?.fill;
  if (theme.recipe === "crystal" && firstFill) {
    firstFill.mode = "palette";
    firstFill.palette = { start: ramp[0], length: ramp[1] };
    firstFill.palette2 = { start: ramp2[0], length: ramp2[1] };
    firstFill.split = 0.5;
  } else if (theme.recipe !== "crystalRgb" && theme.recipe !== "fractured"
      && theme.recipe !== "crater" && theme.recipe !== "lavaRock"
      && theme.recipe !== "fine" && theme.recipe !== "cobble"
      && theme.recipe !== "alienRock" && theme.recipe !== "alienBloom"
      && theme.recipe !== "jungleRock" && theme.recipe !== "grate"
      && theme.recipe !== "louver") {
    // crystalRgb, fractured and crater are deliberately RGB-leading: quantise the
    // fill directly, exactly as commit 929f18c did, so their multi-hue
    // shading survives.
    ops.push({ paletteRamp: { start: ramp[0], length: ramp[1] } });
  }
  if (theme.recipe === "lavaFlow" || theme.recipe === "magmaPulse"
      || theme.recipe === "lavaRock") {
    ops.push({ paletteShift: { start: ramp[0], length: ramp[1], step: 1,
      speed: theme.recipe === "lavaFlow" ? 0.8 + (n % 3) * 0.1
        : theme.recipe === "lavaRock" ? 0.7 + (n % 3) * 0.1
        : theme.recipe === "alienRock" ? 0.6 + (n % 3) * 0.1
        : theme.recipe === "alienBloom" ? 0.7 + (n % 3) * 0.1
        : theme.recipe === "jungleRock" ? 0.55 + (n % 3) * 0.1 : 1.0,
      direction: 1, mode: "reflect" } });
  }
  return ops;
}

function buildRockIdeas(startId: number): any[] {
  const ideas: any[] = [];
  ROCK_THEMES.forEach((theme, themeIndex) => {
    for (let n = 0; n < 10; n++) {
      const id = startId + themeIndex * 10 + n;
      const random = mulberry32(0xD1D1D1rock ^ (id * 2246822519));
      const anyTheme = theme as any;
      const pal = anyTheme.palettes[n % anyTheme.palettes.length];
      const name = `${theme.adjectives[n % 5]} ${theme.nouns[Math.floor(n / 5) % 2]}`;
      const rampList = ROCK_RAMPS[theme.name] ?? [[48, 32]];
      const ramp = rampList[n % rampList.length];
      const ramp2 = rampList[(n + 1) % rampList.length];
      const ops = d1Ops(anyTheme, pal, random, id, n, ramp, ramp2);
      const frames = anyTheme.frames > 1 ? anyTheme.frames - (n % 3) * 2 : 1;
      const pulse = ["alienRock", "alienBloom", "jungleRock"].includes(anyTheme.recipe)
        ? [
            { path: "ops.glow.glow.amount", from: anyTheme.recipe === "alienBloom" ? 0.5 : 0.3,
              to: anyTheme.recipe === "alienBloom" ? 1.1 : 0.8,
              duration: frames, ease: "sine", pingpong: true },
            { path: "ops.bg.tint.amount", from: 0.05,
              to: anyTheme.recipe === "alienBloom" ? 0.24 : 0.18,
              duration: frames, ease: "sine", pingpong: true },
          ]
        : [];
      const manifest = {
        canvas: { width: 64, height: 64 },
        name: `${theme.name} — ${name}`,
        palette: { file: anyTheme.paletteFile ?? "grey-palette.256", bits: 6 },
        textures: { d1: { frames, seed: `${theme.name}-${name}-${id}`, ops,
                          ...(pulse.length ? { animate: pulse } : {}) } },
      };
      const family = ["fine", "cobble", "crater", "strata",
                      "fractured"].includes(anyTheme.recipe) ? "rock"
        : ["crystal", "crystalRgb"].includes(anyTheme.recipe) ? "crystal"
        : ["alienRock", "alienBloom"].includes(anyTheme.recipe) ? "alien"
        : anyTheme.recipe === "jungleRock" ? "jungle"
        : ["lavaRock", "lavaFlow", "magmaPulse"].includes(anyTheme.recipe) ? "lava"
        : "metal";
      const era = anyTheme.paletteFile ? "Metal" : "Rock";
      ideas.push({ id, name, theme: theme.name,
        description: `${family} · ${anyTheme.recipe} ${era} surface${frames > 1 ? ` · ${frames}f` : ""}`,
        manifest, source: JSON.stringify(manifest, null, 2) });
    }
  });
  return ideas;
}

function buildCompositeIdeas(startId: number): any[] {
  const ideas: any[] = [];
  COMPOSITE_THEMES.forEach((theme, themeIndex) => {
    for (let n = 0; n < 10; n++) {
      const id = startId + themeIndex * 10 + n;
      const background = theme.backgrounds[n % theme.backgrounds.length];
      const lava = theme.lavas[n % theme.lavas.length];
      const key = theme.keys[n % theme.keys.length];
      const name = `${theme.adjectives[n % theme.adjectives.length]} ${theme.nouns[n % theme.nouns.length]}`;
      const frames = 8;
      const glowAmount = (theme as any).glowAmount ?? 0.45;
      const glowRadius = (theme as any).glowRadius ?? 2;
      const glowGrow = (theme as any).glowGrow ?? 1;
      const glowFeather = (theme as any).glowFeather ?? 1;
      const glowThreshold = (theme as any).glowThreshold ?? 110;
      const glowFalloff = (theme as any).glowFalloff ?? 145;
      const glowColour = (theme as any).glowFromLava
        ? lava.colour2 : background.bright;
      const glowWeights = theme.name === "Lava Over Rock"
        ? [[1, 0], [0, 1], [1, 0.65]]
        : [[1, 0]];
      const [glowInfill, glowOutfill] = glowWeights[n % glowWeights.length];
      const glowLabel = glowInfill === 0 ? "outfill"
        : glowOutfill > 0 ? "both" : "infill";
      const manifest = {
        canvas: { width: 64, height: 64 },
        name: `${theme.name} — ${name}`,
        textures: {
          composite: {
            frames,
            seed: `${theme.name}-${name}-${id}`,
            ops: [
              { paint: { shape: { kind: "whole" },
                         fill: { ...background.fill } } },
              { glow: { radius: 2, amount: 0.35,
                        colour: background.bright } },
              { paint: {
                  shape: { kind: "whole" },
                  fill: { kind: "damage", colour: lava.colour,
                          colour2: lava.colour2, colour3: [0, 0, 0],
                          cells: lava.cells, contrast: lava.contrast,
                          octaves: 3, roughness: 0.55,
                          speed: 0.7 + (n % 3) * 0.25,
                          pulse: 0.6 + (n % 4) * 0.08 },
                  transparent: { ...key, as: "holes", sample: "first" },
                } },
              { grain: { amount: 0.02 } },
              { glow: { radius: glowRadius, amount: glowAmount,
                        colour: glowColour, mask: "holes",
                        infill: glowInfill, outfill: glowOutfill,
                        grow: glowGrow, feather: glowFeather,
                        threshold: glowThreshold, falloff: glowFalloff } },
            ],
          },
        },
      };
      ideas.push({
        id, name, theme: theme.name,
        description: `stable-mask lava over ${background.label} · ${glowLabel} glow · ${frames}f`,
        manifest, source: JSON.stringify(manifest, null, 2),
      });
    }
  });
  return ideas;
}

function buildLQIdeas(startId: number): any[] {
  const ideas: any[] = [];
  const entries: any[] = [
  {
    "key": "lq_conc_d",
    "tex": {
      "frames": 1,
      "width": 128,
      "height": 128,
      "seed": "lq_conc_d",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "noise",
              "colour": [
                70,
                70,
                70
              ],
              "colour2": [
                99,
                99,
                99
              ],
              "cells": 1,
              "contrast": 0.7
            }
          }
        },
        {
          "grain": {
            "amount": 0.02
          }
        },
        {
          "speckle": {
            "amount": 0.015,
            "scale": 2.0,
            "light": [
              99,
              99,
              99
            ],
            "dark": [
              47,
              47,
              47
            ],
            "seed": 9002
          }
        },
        {
          "stains": {
            "count": 3,
            "size": 21,
            "colour": [
              47,
              47,
              47
            ],
            "amount": 0.1,
            "seed": 9003
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                1,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                127,
                0,
                128,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                128,
                1
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                127,
                128,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                0,
                2,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                1,
                128,
                2
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                63,
                0,
                65,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                63,
                128,
                65
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                65,
                0,
                66,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                65,
                128,
                66
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                14,
                19,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                15,
                18,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                14,
                51,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                15,
                50,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                14,
                83,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                15,
                82,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                14,
                115,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                15,
                114,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                46,
                19,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                47,
                18,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                46,
                51,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                47,
                50,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                46,
                83,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                47,
                82,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                46,
                115,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                47,
                114,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                78,
                19,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                79,
                18,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                78,
                51,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                79,
                50,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                78,
                83,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                79,
                82,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                78,
                115,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                79,
                114,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                110,
                19,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                111,
                18,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                110,
                51,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                111,
                50,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                110,
                83,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                111,
                82,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                110,
                115,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                111,
                114,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "relief": {
            "strength": 0.1,
            "angle": 135
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "lq_conc_e",
    "tex": {
      "frames": 1,
      "width": 128,
      "height": 128,
      "seed": "lq_conc_e",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "noise",
              "colour": [
                70,
                70,
                70
              ],
              "colour2": [
                99,
                99,
                99
              ],
              "cells": 1,
              "contrast": 0.7
            }
          }
        },
        {
          "grain": {
            "amount": 0.02
          }
        },
        {
          "speckle": {
            "amount": 0.015,
            "scale": 2.0,
            "light": [
              99,
              99,
              99
            ],
            "dark": [
              47,
              47,
              47
            ],
            "seed": 9003
          }
        },
        {
          "stains": {
            "count": 3,
            "size": 21,
            "colour": [
              47,
              47,
              47
            ],
            "amount": 0.1,
            "seed": 9004
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                1,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                127,
                0,
                128,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                128,
                1
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                127,
                128,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                0,
                2,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                1,
                128,
                2
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                63,
                0,
                65,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                63,
                128,
                65
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                65,
                0,
                66,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                65,
                128,
                66
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                14,
                19,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                15,
                18,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                14,
                51,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                15,
                50,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                14,
                83,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                15,
                82,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                14,
                115,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                15,
                114,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                46,
                19,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                47,
                18,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                46,
                51,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                47,
                50,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                46,
                83,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                47,
                82,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                46,
                115,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                47,
                114,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                78,
                19,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                79,
                18,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                78,
                51,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                79,
                50,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                78,
                83,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                79,
                82,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                78,
                115,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                79,
                114,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                110,
                19,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                111,
                18,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                110,
                51,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                111,
                50,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                110,
                83,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                111,
                82,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                110,
                115,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                111,
                114,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "relief": {
            "strength": 0.1,
            "angle": 135
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "lq_conc_c",
    "tex": {
      "frames": 1,
      "width": 128,
      "height": 128,
      "seed": "lq_conc_c",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "noise",
              "colour": [
                70,
                70,
                70
              ],
              "colour2": [
                99,
                99,
                99
              ],
              "cells": 1,
              "contrast": 0.7
            }
          }
        },
        {
          "grain": {
            "amount": 0.02
          }
        },
        {
          "speckle": {
            "amount": 0.015,
            "scale": 2.0,
            "light": [
              99,
              99,
              99
            ],
            "dark": [
              47,
              47,
              47
            ],
            "seed": 9004
          }
        },
        {
          "stains": {
            "count": 3,
            "size": 21,
            "colour": [
              47,
              47,
              47
            ],
            "amount": 0.1,
            "seed": 9005
          }
        },
        {
          "relief": {
            "strength": 0.1,
            "angle": 135
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "lq_conc_f",
    "tex": {
      "frames": 1,
      "width": 128,
      "height": 128,
      "seed": "lq_conc_f",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "noise",
              "colour": [
                63,
                63,
                63
              ],
              "colour2": [
                107,
                107,
                107
              ],
              "cells": 1,
              "contrast": 0.7
            }
          }
        },
        {
          "grain": {
            "amount": 0.02
          }
        },
        {
          "speckle": {
            "amount": 0.015,
            "scale": 2.0,
            "light": [
              107,
              107,
              107
            ],
            "dark": [
              39,
              39,
              39
            ],
            "seed": 9005
          }
        },
        {
          "stains": {
            "count": 3,
            "size": 21,
            "colour": [
              39,
              39,
              39
            ],
            "amount": 0.1,
            "seed": 9006
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                1,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                127,
                0,
                128,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                128,
                1
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                127,
                128,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                0,
                2,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                107,
                107,
                107
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                1,
                128,
                2
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                107,
                107,
                107
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                63,
                0,
                65,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                63,
                128,
                65
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                65,
                0,
                66,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                107,
                107,
                107
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                65,
                128,
                66
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                107,
                107,
                107
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                14,
                19,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                15,
                18,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                14,
                51,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                15,
                50,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                14,
                83,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                15,
                82,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                14,
                115,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                15,
                114,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                46,
                19,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                47,
                18,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                46,
                51,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                47,
                50,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                46,
                83,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                47,
                82,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                46,
                115,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                47,
                114,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                78,
                19,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                79,
                18,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                78,
                51,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                79,
                50,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                78,
                83,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                79,
                82,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                78,
                115,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                79,
                114,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                110,
                19,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                111,
                18,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                110,
                51,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                111,
                50,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                110,
                83,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                111,
                82,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                110,
                115,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                111,
                114,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "relief": {
            "strength": 0.1,
            "angle": 135
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "lq_conc_a",
    "tex": {
      "frames": 1,
      "width": 128,
      "height": 128,
      "seed": "lq_conc_a",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "noise",
              "colour": [
                39,
                39,
                39
              ],
              "colour2": [
                63,
                63,
                63
              ],
              "cells": 1,
              "contrast": 0.7
            }
          }
        },
        {
          "grain": {
            "amount": 0.02
          }
        },
        {
          "speckle": {
            "amount": 0.015,
            "scale": 2.0,
            "light": [
              63,
              63,
              63
            ],
            "dark": [
              39,
              39,
              47
            ],
            "seed": 9006
          }
        },
        {
          "stains": {
            "count": 3,
            "size": 21,
            "colour": [
              39,
              39,
              47
            ],
            "amount": 0.1,
            "seed": 9007
          }
        },
        {
          "scratches": {
            "count": 2,
            "length": 51,
            "colour": [
              63,
              63,
              75
            ],
            "seed": 9008
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                1,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                127,
                0,
                128,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                128,
                1
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                127,
                128,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                0,
                2,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                1,
                128,
                2
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                63,
                0,
                65,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                63,
                128,
                65
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                65,
                0,
                66,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                65,
                128,
                66
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                14,
                19,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                15,
                18,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                14,
                51,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                15,
                50,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                14,
                83,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                15,
                82,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                14,
                115,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                15,
                114,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                46,
                19,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                47,
                18,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                46,
                51,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                47,
                50,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                46,
                83,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                47,
                82,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                46,
                115,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                47,
                114,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                78,
                19,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                79,
                18,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                78,
                51,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                79,
                50,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                78,
                83,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                79,
                82,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                78,
                115,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                79,
                114,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                110,
                19,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                111,
                18,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                110,
                51,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                111,
                50,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                110,
                83,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                111,
                82,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                110,
                115,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                111,
                114,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "relief": {
            "strength": 0.1,
            "angle": 135
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "lq_conc_b",
    "tex": {
      "frames": 1,
      "width": 128,
      "height": 128,
      "seed": "lq_conc_b",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "noise",
              "colour": [
                39,
                39,
                39
              ],
              "colour2": [
                63,
                63,
                63
              ],
              "cells": 1,
              "contrast": 0.7
            }
          }
        },
        {
          "grain": {
            "amount": 0.02
          }
        },
        {
          "speckle": {
            "amount": 0.015,
            "scale": 2.0,
            "light": [
              63,
              63,
              63
            ],
            "dark": [
              39,
              39,
              47
            ],
            "seed": 9007
          }
        },
        {
          "stains": {
            "count": 3,
            "size": 21,
            "colour": [
              39,
              39,
              47
            ],
            "amount": 0.1,
            "seed": 9008
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                1,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                127,
                0,
                128,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                128,
                1
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                127,
                128,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                0,
                2,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                1,
                128,
                2
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                63,
                0,
                65,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                63,
                128,
                65
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                65,
                0,
                66,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                65,
                128,
                66
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                14,
                19,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                15,
                18,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                14,
                51,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                15,
                50,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                14,
                83,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                15,
                82,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                14,
                115,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                15,
                114,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                46,
                19,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                47,
                18,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                46,
                51,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                47,
                50,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                46,
                83,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                47,
                82,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                46,
                115,
                51
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                47,
                114,
                50
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                78,
                19,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                79,
                18,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                78,
                51,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                79,
                50,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                78,
                83,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                79,
                82,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                78,
                115,
                83
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                79,
                114,
                82
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                14,
                110,
                19,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                15,
                111,
                18,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                46,
                110,
                51,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                47,
                111,
                50,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                78,
                110,
                83,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                79,
                111,
                82,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                110,
                110,
                115,
                115
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "ellipse",
              "rect": [
                111,
                111,
                114,
                114
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "relief": {
            "strength": 0.1,
            "angle": 135
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "lq_conc_g",
    "tex": {
      "frames": 1,
      "width": 128,
      "height": 128,
      "seed": "lq_conc_g",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "steel",
              "colour": [
                47,
                47,
                47
              ],
              "colour2": [
                75,
                75,
                75
              ],
              "colour3": [
                31,
                31,
                31
              ],
              "cells": 8,
              "contrast": 1.0
            }
          }
        },
        {
          "grain": {
            "amount": 0.03
          }
        },
        {
          "speckle": {
            "amount": 0.03,
            "scale": 2.0,
            "light": [
              83,
              83,
              83
            ],
            "dark": [
              31,
              31,
              31
            ],
            "seed": 9008
          }
        },
        {
          "relief": {
            "strength": 0.22,
            "angle": 90
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "lq_conc_h",
    "tex": {
      "frames": 1,
      "width": 128,
      "height": 128,
      "seed": "lq_conc_h",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "steel",
              "colour": [
                39,
                39,
                39
              ],
              "colour2": [
                75,
                75,
                75
              ],
              "colour3": [
                23,
                23,
                23
              ],
              "cells": 8,
              "contrast": 1.0
            }
          }
        },
        {
          "grain": {
            "amount": 0.03
          }
        },
        {
          "speckle": {
            "amount": 0.03,
            "scale": 2.0,
            "light": [
              75,
              75,
              75
            ],
            "dark": [
              23,
              23,
              23
            ],
            "seed": 9009
          }
        },
        {
          "relief": {
            "strength": 0.22,
            "angle": 90
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "lq_floor_a",
    "tex": {
      "frames": 1,
      "width": 64,
      "height": 64,
      "seed": "lq_floor_a",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "noise",
              "colour": [
                63,
                63,
                63
              ],
              "colour2": [
                95,
                95,
                95
              ],
              "cells": 1,
              "contrast": 0.5
            }
          }
        },
        {
          "grain": {
            "amount": 0.03
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "lattice",
              "colour": [
                255,
                0,
                255
              ],
              "colour2": [
                55,
                55,
                55
              ],
              "cells": 3,
              "scale": 1
            },
            "transparent": {
              "colours": [
                [
                  255,
                  0,
                  255
                ]
              ],
              "tolerance": 0
            }
          }
        },
        {
          "relief": {
            "strength": 0.15,
            "angle": 45
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "lq_floor_b",
    "tex": {
      "frames": 1,
      "width": 64,
      "height": 64,
      "seed": "lq_floor_b",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "noise",
              "colour": [
                55,
                55,
                55
              ],
              "colour2": [
                99,
                99,
                99
              ],
              "cells": 1,
              "contrast": 0.6
            }
          }
        },
        {
          "grain": {
            "amount": 0.03
          }
        },
        {
          "speckle": {
            "amount": 0.03,
            "scale": 2.0,
            "light": [
              91,
              91,
              91
            ],
            "dark": [
              55,
              55,
              55
            ],
            "seed": 9011
          }
        },
        {
          "stains": {
            "count": 2,
            "size": 12,
            "colour": [
              55,
              55,
              55
            ],
            "amount": 0.08,
            "seed": 9012
          }
        },
        {
          "relief": {
            "strength": 0.12,
            "angle": 135
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  }
];
  entries.forEach((e, i) => {
    const id = startId + i;
    const manifest = {
      version: 1,
      canvas: { width: 64, height: 64 },
      name: `Example Concrete — ${e.key}`,
      palette: { file: "example-palette.256", bits: 8 },
      textures: { [e.key]: e.tex },
    };
    ideas.push({
      id,
      name: e.key,
      theme: "Example Concrete",
      description: `${e.tex.width}x${e.tex.height} · concrete`,
      manifest,
      source: JSON.stringify(manifest, null, 2),
    });
  });
  return ideas;
}
function buildLQMetalIdeas(startId: number): any[] {
  const ideas: any[] = [];
  const entries: any[] = [
  {
    "key": "reference_flat",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "reference_flat",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "mottle",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 173
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 157
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 338
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 62
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 168
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 310
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 53
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 46
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 2
                }
              ],
              "cells": 6,
              "octaves": 3,
              "roughness": 0.5,
              "contrast": 2.4,
              "dither": 0.3
            }
          }
        },
        {
          "soften": {
            "amount": 0.4,
            "passes": 1
          }
        },
        {
          "relief": {
            "strength": 0.12,
            "angle": 135
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "reference block",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "reference block",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "mottle",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 145
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 460
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 54
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 568
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 315
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 279
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 42
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 141
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 26
                },
                {
                  "colour": [
                    47,
                    35,
                    19
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    75,
                    47,
                    55
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    31,
                    43,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    83,
                    63,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                }
              ],
              "cells": 6,
              "octaves": 3,
              "roughness": 0.5,
              "contrast": 2.4,
              "dither": 0.3,
              "stretch": 1.0,
              "angle": 0.0,
              "families": 0
            }
          }
        },
        {
          "soften": {
            "amount": 0.4,
            "passes": 1
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                64,
                1
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 15
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    15,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                63,
                64,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                1,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 14
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                63,
                0,
                64,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                1,
                63,
                2
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 19
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    27,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                62,
                63,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 49
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                1,
                2,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 17
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    43,
                    23,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                62,
                1,
                63,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 36
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                2,
                2,
                62,
                3
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 47
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    39,
                    47
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                2,
                61,
                62,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 24
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 20
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                2,
                2,
                3,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 51
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                61,
                2,
                62,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                2,
                2,
                3,
                3
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                3,
                2,
                4,
                3
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                2,
                3,
                3,
                4
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        }
      ]
    }
  },
  {
    "key": "reference_sqr",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "reference_sqr",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                32,
                32
              ]
            },
            "fill": {
              "kind": "mottle",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 145
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 460
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 54
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 568
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 315
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 279
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 42
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 141
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 26
                },
                {
                  "colour": [
                    47,
                    35,
                    19
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    75,
                    47,
                    55
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    31,
                    43,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    83,
                    63,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                }
              ],
              "cells": 3,
              "octaves": 3,
              "roughness": 0.5,
              "contrast": 2.4,
              "dither": 0.3,
              "stretch": 1.0,
              "angle": 0.0,
              "families": 0,
              "offset_x": 0,
              "offset_y": 0
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                0,
                64,
                32
              ]
            },
            "fill": {
              "kind": "mottle",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 145
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 460
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 54
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 568
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 315
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 279
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 42
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 141
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 26
                },
                {
                  "colour": [
                    47,
                    35,
                    19
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    75,
                    47,
                    55
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    31,
                    43,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    83,
                    63,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                }
              ],
              "cells": 3,
              "octaves": 3,
              "roughness": 0.5,
              "contrast": 2.4,
              "dither": 0.3,
              "stretch": 1.0,
              "angle": 0.0,
              "families": 0,
              "offset_x": 64,
              "offset_y": 0
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                32,
                32,
                64
              ]
            },
            "fill": {
              "kind": "mottle",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 145
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 460
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 54
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 568
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 315
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 279
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 42
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 141
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 26
                },
                {
                  "colour": [
                    47,
                    35,
                    19
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    75,
                    47,
                    55
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    31,
                    43,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    83,
                    63,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                }
              ],
              "cells": 3,
              "octaves": 3,
              "roughness": 0.5,
              "contrast": 2.4,
              "dither": 0.3,
              "stretch": 1.0,
              "angle": 0.0,
              "families": 0,
              "offset_x": 0,
              "offset_y": 64
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                32,
                64,
                64
              ]
            },
            "fill": {
              "kind": "mottle",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 145
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 460
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 54
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 568
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 315
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 279
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 42
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 141
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 26
                },
                {
                  "colour": [
                    47,
                    35,
                    19
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    75,
                    47,
                    55
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    31,
                    43,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    83,
                    63,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                }
              ],
              "cells": 3,
              "octaves": 3,
              "roughness": 0.5,
              "contrast": 2.4,
              "dither": 0.3,
              "stretch": 1.0,
              "angle": 0.0,
              "families": 0,
              "offset_x": 64,
              "offset_y": 64
            }
          }
        },
        {
          "soften": {
            "amount": 0.4,
            "passes": 1
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                32,
                1
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 15
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    15,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                32,
                32,
                33
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                1,
                32
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 14
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                0,
                33,
                32
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                32,
                1
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 19
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    27,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                31,
                32,
                32
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 49
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                1,
                32
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 17
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    43,
                    23,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                31,
                0,
                32,
                32
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 36
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                1,
                31,
                2
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 47
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    39,
                    47
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                30,
                31,
                31
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 24
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 20
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                1,
                2,
                31
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 51
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                30,
                1,
                31,
                31
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                1,
                2,
                2
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                2,
                1,
                3,
                2
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                2,
                2,
                3
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                0,
                64,
                1
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 15
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    15,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                32,
                64,
                33
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                0,
                33,
                32
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 14
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                64,
                0,
                65,
                32
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                0,
                64,
                1
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 19
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    27,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                31,
                64,
                32
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 49
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                0,
                33,
                32
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 17
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    43,
                    23,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                63,
                0,
                64,
                32
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 36
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                1,
                63,
                2
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 47
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    39,
                    47
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                30,
                63,
                31
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 24
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 20
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                1,
                34,
                31
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 51
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                62,
                1,
                63,
                31
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                1,
                34,
                2
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                34,
                1,
                35,
                2
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                2,
                34,
                3
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                32,
                32,
                33
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 15
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    15,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                64,
                32,
                65
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                32,
                1,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 14
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                32,
                33,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                32,
                32,
                33
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 19
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    27,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                63,
                32,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 49
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                32,
                1,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 17
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    43,
                    23,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                31,
                32,
                32,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 36
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                33,
                31,
                34
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 47
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    39,
                    47
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                62,
                31,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 24
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 20
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                33,
                2,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 51
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                30,
                33,
                31,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                33,
                2,
                34
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                2,
                33,
                3,
                34
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                34,
                2,
                35
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                32,
                64,
                33
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 15
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    15,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                64,
                64,
                65
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                32,
                33,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 14
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                64,
                32,
                65,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                32,
                64,
                33
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 19
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    27,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                63,
                64,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 49
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                32,
                33,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 17
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    43,
                    23,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                63,
                32,
                64,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 36
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                33,
                63,
                34
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 47
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    39,
                    47
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                62,
                63,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 24
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 20
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                33,
                34,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 51
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                62,
                33,
                63,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                33,
                34,
                34
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                34,
                33,
                35,
                34
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                34,
                34,
                35
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                30,
                0,
                32,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                11,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                0,
                33,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                7,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                0,
                34,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                34,
                0,
                35,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                30,
                64,
                32
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                11,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                32,
                64,
                33
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                1,
                1,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                33,
                64,
                34
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                34,
                64,
                35
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                47,
                47,
                47
              ]
            }
          }
        }
      ]
    }
  },
  {
    "key": "reference_sqrd",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "reference_sqrd",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "mottle",
              "cells": 5,
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 19
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 13
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    27,
                    39
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                }
              ]
            }
          }
        },
        {
          "soften": {
            "amount": 0.4,
            "passes": 1
          }
        },
        {
          "striate": {
            "period": 6,
            "angle": 90,
            "amount": 8,
            "contrast": 1.3,
            "scale": 0.4
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                30,
                64,
                31
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                27,
                27,
                39
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                31,
                64,
                32
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                11,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                32,
                64,
                33
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                1,
                1,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                33,
                64,
                34
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                34,
                64,
                35
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                51,
                51,
                51
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                35,
                64,
                36
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                39,
                39,
                39
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                29,
                0,
                30,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                30,
                0,
                31,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                11,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                31,
                0,
                32,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                1,
                1,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                0,
                33,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                15,
                11
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                0,
                34,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                51,
                51,
                51
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                34,
                0,
                35,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                35,
                19,
                19
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                64,
                1
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                7,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                1,
                64,
                2
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                2,
                64,
                3
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                51,
                51,
                51
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                3,
                64,
                4
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                39,
                39,
                39
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                63,
                64,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                7,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                62,
                64,
                63
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                61,
                64,
                62
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                23,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                1,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                7,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                0,
                2,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                2,
                0,
                3,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                51,
                51,
                51
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                3,
                0,
                4,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                39,
                39,
                39
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                63,
                0,
                64,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                7,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                62,
                0,
                63,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "reference_rect",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "reference_rect",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                32,
                64
              ]
            },
            "fill": {
              "kind": "mottle",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 145
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 460
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 54
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 568
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 315
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 279
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 42
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 141
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 26
                },
                {
                  "colour": [
                    47,
                    35,
                    19
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    75,
                    47,
                    55
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    31,
                    43,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    83,
                    63,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                }
              ],
              "cells": 3,
              "octaves": 3,
              "roughness": 0.5,
              "contrast": 2.4,
              "dither": 0.3,
              "stretch": 1.0,
              "angle": 0.0,
              "families": 0,
              "offset_x": 0,
              "offset_y": 0
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                0,
                64,
                64
              ]
            },
            "fill": {
              "kind": "mottle",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 145
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 460
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 54
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 568
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 315
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 279
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 42
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 141
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 26
                },
                {
                  "colour": [
                    47,
                    35,
                    19
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    75,
                    47,
                    55
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    31,
                    43,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    83,
                    63,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                }
              ],
              "cells": 3,
              "octaves": 3,
              "roughness": 0.5,
              "contrast": 2.4,
              "dither": 0.3,
              "stretch": 1.0,
              "angle": 0.0,
              "families": 0,
              "offset_x": 64,
              "offset_y": 0
            }
          }
        },
        {
          "soften": {
            "amount": 0.4,
            "passes": 1
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                32,
                1
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 15
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    15,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                63,
                32,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                1,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 14
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                0,
                33,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                1,
                32,
                2
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 19
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    27,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                62,
                32,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 49
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                1,
                1,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 17
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    43,
                    23,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                31,
                1,
                32,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 36
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                2,
                31,
                3
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 47
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    39,
                    47
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                61,
                31,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 24
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 20
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                2,
                2,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 51
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                30,
                2,
                31,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                2,
                2,
                3
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                2,
                2,
                3,
                3
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                3,
                2,
                4
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                0,
                64,
                1
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 15
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    15,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                63,
                64,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                0,
                33,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 14
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                64,
                0,
                65,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                1,
                64,
                2
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 19
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    27,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                62,
                64,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 49
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                1,
                33,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 17
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    43,
                    23,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                63,
                1,
                64,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 36
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                2,
                63,
                3
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 47
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    39,
                    47
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                61,
                63,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 24
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 20
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                2,
                34,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 51
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                62,
                2,
                63,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                2,
                34,
                3
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                34,
                2,
                35,
                3
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                3,
                34,
                4
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                30,
                0,
                32,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                11,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                0,
                33,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                7,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                0,
                34,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                34,
                0,
                35,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        }
      ]
    }
  },
  {
    "key": "reference_slat",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "reference_slat",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                16,
                64
              ]
            },
            "fill": {
              "kind": "mottle",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 145
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 460
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 54
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 568
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 315
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 279
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 42
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 141
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 26
                },
                {
                  "colour": [
                    47,
                    35,
                    19
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    75,
                    47,
                    55
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    31,
                    43,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    83,
                    63,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                }
              ],
              "cells": 2,
              "octaves": 3,
              "roughness": 0.5,
              "contrast": 2.4,
              "dither": 0.3,
              "stretch": 1.0,
              "angle": 0.0,
              "families": 0,
              "offset_x": 0,
              "offset_y": 0
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                16,
                0,
                32,
                64
              ]
            },
            "fill": {
              "kind": "mottle",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 145
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 460
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 54
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 568
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 315
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 279
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 42
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 141
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 26
                },
                {
                  "colour": [
                    47,
                    35,
                    19
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    75,
                    47,
                    55
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    31,
                    43,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    83,
                    63,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                }
              ],
              "cells": 2,
              "octaves": 3,
              "roughness": 0.5,
              "contrast": 2.4,
              "dither": 0.3,
              "stretch": 1.0,
              "angle": 0.0,
              "families": 0,
              "offset_x": 32,
              "offset_y": 0
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                0,
                48,
                64
              ]
            },
            "fill": {
              "kind": "mottle",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 145
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 460
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 54
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 568
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 315
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 279
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 42
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 141
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 26
                },
                {
                  "colour": [
                    47,
                    35,
                    19
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    75,
                    47,
                    55
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    31,
                    43,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    83,
                    63,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                }
              ],
              "cells": 2,
              "octaves": 3,
              "roughness": 0.5,
              "contrast": 2.4,
              "dither": 0.3,
              "stretch": 1.0,
              "angle": 0.0,
              "families": 0,
              "offset_x": 64,
              "offset_y": 0
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                48,
                0,
                64,
                64
              ]
            },
            "fill": {
              "kind": "mottle",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 145
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 460
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 54
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 568
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 315
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 279
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 42
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 141
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 26
                },
                {
                  "colour": [
                    47,
                    35,
                    19
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    75,
                    47,
                    55
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    31,
                    43,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    83,
                    63,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                }
              ],
              "cells": 2,
              "octaves": 3,
              "roughness": 0.5,
              "contrast": 2.4,
              "dither": 0.3,
              "stretch": 1.0,
              "angle": 0.0,
              "families": 0,
              "offset_x": 96,
              "offset_y": 0
            }
          }
        },
        {
          "soften": {
            "amount": 0.4,
            "passes": 1
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                16,
                1
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 15
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    15,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                63,
                16,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                1,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 14
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                16,
                0,
                17,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                1,
                16,
                2
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 19
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    27,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                62,
                16,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 49
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                1,
                1,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 17
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    43,
                    23,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                16,
                1,
                17,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 36
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                2,
                16,
                3
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 47
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    39,
                    47
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                61,
                16,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 24
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 20
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                2,
                1,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 51
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                15,
                2,
                16,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                2,
                1,
                3
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                2,
                2,
                3
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                3,
                1,
                4
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                16,
                0,
                32,
                1
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 15
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    15,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                16,
                63,
                32,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                16,
                0,
                17,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 14
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                0,
                33,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                16,
                1,
                32,
                2
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 19
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    27,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                16,
                62,
                32,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 49
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                16,
                1,
                17,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 17
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    43,
                    23,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                1,
                33,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 36
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                16,
                2,
                32,
                3
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 47
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    39,
                    47
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                16,
                61,
                32,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 24
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 20
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                16,
                2,
                17,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 51
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                31,
                2,
                32,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                16,
                2,
                17,
                3
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                17,
                2,
                18,
                3
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                16,
                3,
                17,
                4
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                0,
                48,
                1
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 15
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    15,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                63,
                48,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                0,
                33,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 14
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                48,
                0,
                49,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                1,
                48,
                2
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 19
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    27,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                62,
                48,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 49
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                1,
                33,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 17
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    43,
                    23,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                48,
                1,
                49,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 36
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                2,
                48,
                3
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 47
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    39,
                    47
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                61,
                48,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 24
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 20
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                2,
                33,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 51
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                47,
                2,
                48,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                2,
                33,
                3
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                2,
                34,
                3
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                3,
                33,
                4
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                48,
                0,
                64,
                1
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 15
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    15,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                48,
                63,
                64,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                48,
                0,
                49,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 14
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                64,
                0,
                65,
                64
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                48,
                1,
                64,
                2
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 19
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    27,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                48,
                62,
                64,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 49
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                48,
                1,
                49,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 17
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 16
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    43,
                    23,
                    27
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                64,
                1,
                65,
                63
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 36
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                48,
                2,
                64,
                3
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 47
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    39,
                    47
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                48,
                61,
                64,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 24
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 20
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                48,
                2,
                49,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 51
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                63,
                2,
                64,
                62
              ]
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 37
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    35,
                    51,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 1
                }
              ],
              "cells": 1
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                48,
                2,
                49,
                3
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                49,
                2,
                50,
                3
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                91,
                91,
                91
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                48,
                3,
                49,
                4
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                14,
                0,
                16,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                11,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                16,
                0,
                17,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                7,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                17,
                0,
                18,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                18,
                0,
                19,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                30,
                0,
                32,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                11,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                32,
                0,
                33,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                7,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                0,
                34,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                34,
                0,
                35,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                46,
                0,
                48,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                11,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                48,
                0,
                49,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                7,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                49,
                0,
                50,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                50,
                0,
                51,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        }
      ]
    }
  },
  {
    "key": "blk_a",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "blk_a",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "mottle",
              "colours": [
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 80
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 130
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 54
                },
                {
                  "colour": [
                    11,
                    11,
                    0
                  ],
                  "weight": 15
                },
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 346
                },
                {
                  "colour": [
                    11,
                    19,
                    11
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    15,
                    27,
                    19
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    19,
                    19,
                    0
                  ],
                  "weight": 12
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 111
                },
                {
                  "colour": [
                    19,
                    19,
                    31
                  ],
                  "weight": 206
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    23,
                    35,
                    23
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 31
                },
                {
                  "colour": [
                    27,
                    27,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    27,
                    27,
                    39
                  ],
                  "weight": 55
                },
                {
                  "colour": [
                    27,
                    27,
                    47
                  ],
                  "weight": 53
                },
                {
                  "colour": [
                    31,
                    23,
                    11
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    43,
                    31
                  ],
                  "weight": 23
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    35,
                    51,
                    39
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    39,
                    27,
                    15
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    43,
                    59,
                    47
                  ],
                  "weight": 25
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    47,
                    47,
                    63
                  ],
                  "weight": 17
                },
                {
                  "colour": [
                    47,
                    67,
                    55
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 14
                },
                {
                  "colour": [
                    55,
                    55,
                    75
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    63,
                    63,
                    87
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 25
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 17
                },
                {
                  "colour": [
                    83,
                    63,
                    51
                  ],
                  "weight": 4
                }
              ],
              "cells": 6,
              "octaves": 3,
              "roughness": 0.5,
              "contrast": 2.4,
              "dither": 0.3
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "lattice",
              "colour": [
                255,
                0,
                255
              ],
              "colour2": [
                19,
                19,
                27
              ],
              "cells": 3,
              "scale": 1
            },
            "transparent": {
              "colours": [
                [
                  255,
                  0,
                  255
                ]
              ],
              "tolerance": 0
            }
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "blk_b",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "blk_b",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "confetti",
              "colours": [
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 38
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 18
                },
                {
                  "colour": [
                    27,
                    27,
                    39
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    1,
                    1,
                    0
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    27,
                    27,
                    47
                  ],
                  "weight": 6
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 8
                },
                {
                  "colour": [
                    67,
                    51,
                    39
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 1
                }
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                64,
                1
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                1,
                1,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                1,
                64,
                2
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                54,
                54,
                54
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                2,
                64,
                3
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                38,
                38,
                38
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                13,
                64,
                14
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                1,
                1,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                29,
                64,
                30
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                47,
                47,
                47
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                30,
                64,
                31
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                63,
                63
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                31,
                64,
                32
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                1,
                1,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                32,
                64,
                33
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                0,
                0,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                33,
                64,
                34
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                54,
                54,
                54
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                34,
                64,
                35
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                38,
                38,
                38
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                61,
                64,
                62
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                62,
                64,
                63
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                60,
                60,
                60
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                63,
                64,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                1,
                1,
                0
              ]
            }
          }
        },
        {
          "relief": {
            "strength": 0.08,
            "angle": 135
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "blu_a",
    "tex": {
      "width": 32,
      "height": 32,
      "frames": 1,
      "seed": "blu_a",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "mottle",
              "cells": 6,
              "colours": [
                {
                  "colour": [
                    11,
                    11,
                    15
                  ],
                  "weight": 14
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 11
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    15,
                    15,
                    15
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 4
                },
                {
                  "colour": [
                    27,
                    27,
                    39
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 2
                }
              ]
            }
          }
        },
        {
          "soften": {
            "amount": 0.3,
            "passes": 1
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                5,
                5,
                27,
                6
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                175,
                151,
                139
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                5,
                5,
                27,
                9
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                191,
                163,
                155
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                5,
                9,
                27,
                10
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                175,
                151,
                139
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                5,
                14,
                27,
                15
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                175,
                151,
                139
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                5,
                15,
                27,
                18
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                191,
                163,
                155
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                5,
                18,
                27,
                19
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                175,
                151,
                139
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                5,
                24,
                27,
                25
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                175,
                151,
                139
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                5,
                25,
                27,
                28
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                191,
                163,
                155
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                5,
                28,
                27,
                29
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                175,
                151,
                139
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                3,
                13,
                28,
                14
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                7,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                3,
                23,
                28,
                24
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                7,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                32,
                1
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                7,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                1,
                32,
                2
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                19,
                19,
                27
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                2,
                32,
                3
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                47,
                47,
                47
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                31,
                32,
                32
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                7,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                30,
                32,
                31
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                11,
                11,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                1,
                32
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                7,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                0,
                2,
                32
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                19,
                19,
                27
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                2,
                0,
                3,
                32
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                39,
                39,
                51
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                29,
                0,
                30,
                32
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                19,
                19,
                27
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                30,
                0,
                31,
                32
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                11,
                11,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                31,
                0,
                32,
                32
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                0,
                0,
                0
              ]
            }
          }
        },
        {
          "relief": {
            "strength": 0.08,
            "angle": 135
          }
        },
        {
          "tile": {
            "blend": 4
          }
        }
      ]
    }
  },
  {
    "key": "reference_lit2b",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "reference_lit2b",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "mottle",
              "colours": [
                {
                  "colour": [
                    0,
                    0,
                    0
                  ],
                  "weight": 41
                },
                {
                  "colour": [
                    7,
                    0,
                    0
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    7,
                    7,
                    0
                  ],
                  "weight": 40
                },
                {
                  "colour": [
                    7,
                    11,
                    7
                  ],
                  "weight": 14
                },
                {
                  "colour": [
                    11,
                    7,
                    0
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    15,
                    7,
                    7
                  ],
                  "weight": 38
                },
                {
                  "colour": [
                    15,
                    11,
                    7
                  ],
                  "weight": 83
                },
                {
                  "colour": [
                    15,
                    27,
                    19
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    19,
                    19,
                    27
                  ],
                  "weight": 62
                },
                {
                  "colour": [
                    19,
                    19,
                    31
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    23,
                    11,
                    11
                  ],
                  "weight": 17
                },
                {
                  "colour": [
                    23,
                    15,
                    11
                  ],
                  "weight": 41
                },
                {
                  "colour": [
                    27,
                    19,
                    15
                  ],
                  "weight": 63
                },
                {
                  "colour": [
                    27,
                    27,
                    39
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    31,
                    23,
                    11
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    31,
                    31,
                    31
                  ],
                  "weight": 462
                },
                {
                  "colour": [
                    35,
                    19,
                    19
                  ],
                  "weight": 80
                },
                {
                  "colour": [
                    39,
                    27,
                    15
                  ],
                  "weight": 9
                },
                {
                  "colour": [
                    39,
                    31,
                    23
                  ],
                  "weight": 374
                },
                {
                  "colour": [
                    39,
                    39,
                    51
                  ],
                  "weight": 31
                },
                {
                  "colour": [
                    43,
                    35,
                    15
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    47,
                    47,
                    47
                  ],
                  "weight": 270
                },
                {
                  "colour": [
                    47,
                    47,
                    63
                  ],
                  "weight": 7
                },
                {
                  "colour": [
                    55,
                    31,
                    35
                  ],
                  "weight": 279
                },
                {
                  "colour": [
                    55,
                    43,
                    23
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    55,
                    43,
                    31
                  ],
                  "weight": 246
                },
                {
                  "colour": [
                    63,
                    63,
                    63
                  ],
                  "weight": 156
                },
                {
                  "colour": [
                    63,
                    63,
                    87
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    75,
                    47,
                    55
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    255,
                    247,
                    199
                  ],
                  "weight": 10
                },
                {
                  "colour": [
                    107,
                    107,
                    107
                  ],
                  "weight": 3
                },
                {
                  "colour": [
                    255,
                    243,
                    147
                  ],
                  "weight": 2
                },
                {
                  "colour": [
                    23,
                    35,
                    23
                  ],
                  "weight": 1
                },
                {
                  "colour": [
                    75,
                    75,
                    75
                  ],
                  "weight": 5
                },
                {
                  "colour": [
                    91,
                    91,
                    91
                  ],
                  "weight": 2
                }
              ],
              "cells": 6,
              "octaves": 3,
              "roughness": 0.5,
              "contrast": 2.4,
              "dither": 0.3
            }
          }
        },
        {
          "soften": {
            "amount": 0.4,
            "passes": 1
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                1,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                63,
                0,
                64,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                64,
                1
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                63,
                64,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                31,
                0,
                33,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                31,
                64,
                33
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                0,
                34,
                64
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                51,
                47
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                33,
                64,
                34
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                51,
                47
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                20,
                20,
                44,
                44
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                22,
                22,
                42,
                42
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                47,
                35,
                19
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                22,
                22,
                42,
                23
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                51,
                47
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                22,
                22,
                23,
                42
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                51,
                47
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                42,
                23,
                43,
                42
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                23,
                42,
                42,
                43
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                26,
                26,
                38,
                38
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                28,
                28,
                36,
                36
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                55,
                43,
                35
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                28,
                28,
                36,
                29
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                51,
                47
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                28,
                28,
                29,
                36
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                51,
                47
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                29,
                29,
                35,
                35
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                30,
                30,
                34,
                34
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                255,
                255,
                255
              ]
            }
          }
        },
        {
          "relief": {
            "strength": 0.1,
            "angle": 135
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  }
];
  entries.forEach((e, i) => {
    const id = startId + i;
    const manifest = {
      version: 1,
      canvas: { width: 64, height: 64 },
      name: `Example Metal — ${e.key}`,
      palette: { file: "example-palette.256", bits: 8 },
      textures: { [e.key]: e.tex },
    };
    ideas.push({
      id,
      name: e.key,
      theme: "Example Metal",
      description: `${e.tex.width}x${e.tex.height} · metal`,
      manifest,
      source: JSON.stringify(manifest, null, 2),
    });
  });
  return ideas;
}
function buildLQTechIdeas(startId: number): any[] {
  const ideas: any[] = [];
  const entries: any[] = [
  {
    "key": "lqtex03",
    "tex": {
      "width": 64,
      "height": 128,
      "frames": 1,
      "seed": "lqtex03",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "hazard",
              "colour": [
                19,
                19,
                27
              ],
              "colour2": [
                119,
                83,
                15
              ],
              "cells": 3,
              "duty": 0.45
            }
          }
        },
        {
          "grain": {
            "amount": 0.02
          }
        },
        {
          "speckle": {
            "amount": 0.02,
            "scale": 2.0,
            "light": [
              131,
              103,
              35
            ],
            "dark": [
              7,
              7,
              0
            ],
            "seed": 8001
          }
        },
        {
          "rivets": {
            "spacing": 16,
            "size": 1,
            "colour": [
              131,
              103,
              35
            ],
            "shadow": [
              15,
              15,
              15
            ],
            "seed": 8002
          }
        },
        {
          "relief": {
            "strength": 0.12,
            "angle": 45
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "lqtex04",
    "tex": {
      "width": 64,
      "height": 128,
      "frames": 1,
      "seed": "lqtex04",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "hazard",
              "colour": [
                19,
                19,
                27
              ],
              "colour2": [
                107,
                83,
                19
              ],
              "cells": 4,
              "duty": 0.42
            }
          }
        },
        {
          "grain": {
            "amount": 0.02
          }
        },
        {
          "speckle": {
            "amount": 0.02,
            "scale": 2.0,
            "light": [
              131,
              103,
              35
            ],
            "dark": [
              7,
              7,
              0
            ],
            "seed": 8003
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                31,
                0,
                33,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                33,
                0,
                34,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                131,
                103,
                35
              ]
            }
          }
        },
        {
          "rivets": {
            "spacing": 16,
            "size": 1,
            "colour": [
              131,
              103,
              35
            ],
            "shadow": [
              15,
              15,
              15
            ],
            "seed": 8004
          }
        },
        {
          "relief": {
            "strength": 0.12,
            "angle": 45
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "lqtex02",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "lqtex02",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "noise",
              "colour": [
                27,
                19,
                7
              ],
              "colour2": [
                59,
                31,
                15
              ],
              "cells": 1,
              "contrast": 0.9
            }
          }
        },
        {
          "grain": {
            "amount": 0.04
          }
        },
        {
          "speckle": {
            "amount": 0.03,
            "scale": 2.0,
            "light": [
              75,
              35,
              19
            ],
            "dark": [
              7,
              7,
              0
            ],
            "seed": 8005
          }
        },
        {
          "relief": {
            "strength": 0.1,
            "angle": 90
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "lqtex01",
    "tex": {
      "width": 128,
      "height": 128,
      "frames": 1,
      "seed": "lqtex01",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "stripes",
              "colour": [
                31,
                23,
                11
              ],
              "colour2": [
                55,
                43,
                23
              ],
              "angle": 0,
              "cells": 8
            }
          }
        },
        {
          "grain": {
            "amount": 0.03
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                8,
                128,
                10
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                10,
                128,
                11
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                55,
                43,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                119,
                128,
                121
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                118,
                128,
                119
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                55,
                43,
                31
              ]
            }
          }
        },
        {
          "relief": {
            "strength": 0.16,
            "angle": 90
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "lqtex09",
    "tex": {
      "width": 128,
      "height": 16,
      "frames": 1,
      "seed": "lqtex09",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "stripes",
              "colour": [
                39,
                27,
                15
              ],
              "colour2": [
                63,
                47,
                23
              ],
              "angle": 45,
              "cells": 10
            }
          }
        },
        {
          "grain": {
            "amount": 0.02
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                128,
                1
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                51,
                47
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                1,
                128,
                2
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                7,
                11,
                7
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                14,
                128,
                15
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                11,
                7
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                15,
                128,
                16
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                63,
                51,
                47
              ]
            }
          }
        },
        {
          "relief": {
            "strength": 0.05,
            "angle": 135
          }
        },
        {
          "tile": {
            "blend": 4
          }
        }
      ]
    }
  },
  {
    "key": "lqtex10",
    "tex": {
      "width": 128,
      "height": 16,
      "frames": 1,
      "seed": "lqtex10",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                128,
                16
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                47,
                35,
                19
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                128,
                1
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                1,
                128,
                2
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                67,
                51,
                39
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                6,
                128,
                7
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                7,
                128,
                8
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                7,
                11,
                7
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                8,
                128,
                9
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                9,
                128,
                10
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                67,
                51,
                39
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                15,
                128,
                16
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                7,
                11,
                7
              ]
            }
          }
        },
        {
          "grain": {
            "amount": 0.02
          }
        },
        {
          "relief": {
            "strength": 0.05,
            "angle": 135
          }
        },
        {
          "tile": {
            "blend": 4
          }
        }
      ]
    }
  },
  {
    "key": "lqtex05",
    "tex": {
      "width": 64,
      "height": 128,
      "frames": 1,
      "seed": "lqtex05",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                64,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                7,
                7,
                0
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                2,
                0,
                10,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                39,
                27,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                2,
                0,
                3,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                55,
                43,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                11,
                0,
                17,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                39,
                39,
                39
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                11,
                0,
                12,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                55,
                55,
                55
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                19,
                0,
                25,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                39,
                27,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                19,
                0,
                20,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                39,
                27,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                27,
                0,
                33,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                39,
                27,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                27,
                0,
                28,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                55,
                43,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                35,
                0,
                41,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                35,
                0,
                36,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                39,
                39,
                39
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                43,
                0,
                49,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                39,
                27,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                43,
                0,
                44,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                39,
                27,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                51,
                0,
                59,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                39,
                39,
                39
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                51,
                0,
                52,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                55,
                55,
                55
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                11,
                40,
                17,
                45
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                131,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                35,
                18,
                41,
                23
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                47,
                103
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                27,
                70,
                33,
                75
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                83,
                47
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                2,
                92,
                10,
                96
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                131,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                51,
                30,
                59,
                34
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                47,
                103
              ]
            }
          }
        },
        {
          "grain": {
            "amount": 0.02
          }
        },
        {
          "relief": {
            "strength": 0.12,
            "angle": 90
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "lqtex06",
    "tex": {
      "width": 64,
      "height": 128,
      "frames": 1,
      "seed": "lqtex06",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                0,
                0,
                64,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                15,
                15,
                15
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                1,
                0,
                3,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                23,
                11
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                4,
                0,
                6,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                55,
                35
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                7,
                0,
                9,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                27,
                27,
                27
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                10,
                0,
                12,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                23,
                11
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                13,
                0,
                15,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                55,
                35
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                16,
                0,
                18,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                27,
                27,
                27
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                19,
                0,
                21,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                23,
                11
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                22,
                0,
                24,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                55,
                35
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                25,
                0,
                27,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                27,
                27,
                27
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                28,
                0,
                30,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                23,
                11
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                31,
                0,
                33,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                55,
                35
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                34,
                0,
                36,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                27,
                27,
                27
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                37,
                0,
                39,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                23,
                11
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                40,
                0,
                42,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                55,
                35
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                43,
                0,
                45,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                27,
                27,
                27
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                46,
                0,
                48,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                23,
                11
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                49,
                0,
                51,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                55,
                35
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                52,
                0,
                54,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                27,
                27,
                27
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                55,
                0,
                57,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                23,
                11
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                58,
                0,
                60,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                55,
                35
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                61,
                0,
                63,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                27,
                27,
                27
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                6,
                0,
                12,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                6,
                0,
                8,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                47,
                47,
                47
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                54,
                0,
                60,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                31,
                31
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                54,
                0,
                56,
                128
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                47,
                47,
                47
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                6,
                20,
                12,
                26
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                107,
                23,
                23
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                54,
                80,
                60,
                86
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                27,
                39,
                83
              ]
            }
          }
        },
        {
          "paint": {
            "shape": {
              "kind": "rect",
              "rect": [
                6,
                100,
                12,
                104
              ]
            },
            "fill": {
              "kind": "flat",
              "colour": [
                31,
                55,
                35
              ]
            }
          }
        },
        {
          "grain": {
            "amount": 0.02
          }
        },
        {
          "relief": {
            "strength": 0.1,
            "angle": 90
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "lqtex07",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "lqtex07",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "rust",
              "colour": [
                39,
                27,
                15
              ],
              "colour2": [
                47,
                35,
                31
              ],
              "colour3": [
                39,
                47,
                39
              ],
              "cells": 6,
              "octaves": 3,
              "roughness": 0.55
            }
          }
        },
        {
          "oxide": {
            "amount": 0.2,
            "colour": [
              47,
              35,
              19
            ],
            "scale": 7,
            "seed": 8011
          }
        },
        {
          "grain": {
            "amount": 0.03
          }
        },
        {
          "speckle": {
            "amount": 0.04,
            "scale": 2.0,
            "light": [
              47,
              47,
              63
            ],
            "dark": [
              7,
              7,
              0
            ],
            "seed": 8012
          }
        },
        {
          "relief": {
            "strength": 0.12,
            "angle": 135
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  },
  {
    "key": "lqtex08",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "lqtex08",
      "ops": [
        {
          "paint": {
            "shape": {
              "kind": "whole"
            },
            "fill": {
              "kind": "stripes",
              "colour": [
                15,
                15,
                15
              ],
              "colour2": [
                47,
                35,
                27
              ],
              "angle": 90,
              "cells": 8
            }
          }
        },
        {
          "grain": {
            "amount": 0.025
          }
        },
        {
          "speckle": {
            "amount": 0.05,
            "scale": 2.0,
            "light": [
              67,
              63,
              63
            ],
            "dark": [
              7,
              7,
              0
            ],
            "seed": 8013
          }
        },
        {
          "relief": {
            "strength": 0.28,
            "angle": 0
          }
        },
        {
          "tile": {
            "blend": 8
          }
        }
      ]
    }
  }
];
  entries.forEach((e, i) => {
    const id = startId + i;
    const manifest = {
      version: 1,
      canvas: { width: 64, height: 64 },
      name: `Example Tech — ${e.key}`,
      palette: { file: "example-palette.256", bits: 8 },
      textures: { [e.key]: e.tex },
    };
    ideas.push({
      id,
      name: e.key,
      theme: "Example Tech",
      description: `${e.tex.width}x${e.tex.height} · tech`,
      manifest,
      source: JSON.stringify(manifest, null, 2),
    });
  });
  return ideas;
}
function buildLQImprovedConcIdeas(startId: number): any[] {
  const ideas: any[] = [];
  const entries: any[] = [
  {
    "key": "lq_conc_c",
    "tex": {
      "width": 128,
      "height": 128,
      "frames": 1,
      "seed": "lq_conc_c",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_conc/conc_c.idx",
            "width": 128,
            "height": 128
          }
        }
      ]
    }
  },
  {
    "key": "lq_conc_d",
    "tex": {
      "width": 128,
      "height": 128,
      "frames": 1,
      "seed": "lq_conc_d",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_conc/conc_d.idx",
            "width": 128,
            "height": 128
          }
        }
      ]
    }
  },
  {
    "key": "lq_conc_e",
    "tex": {
      "width": 128,
      "height": 128,
      "frames": 1,
      "seed": "lq_conc_e",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_conc/conc_e.idx",
            "width": 128,
            "height": 128
          }
        }
      ]
    }
  },
  {
    "key": "lq_conc_f",
    "tex": {
      "width": 128,
      "height": 128,
      "frames": 1,
      "seed": "lq_conc_f",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_conc/conc_f.idx",
            "width": 128,
            "height": 128
          }
        }
      ]
    }
  },
  {
    "key": "lq_conc_a",
    "tex": {
      "width": 128,
      "height": 128,
      "frames": 1,
      "seed": "lq_conc_a",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_conc/conc_a.idx",
            "width": 128,
            "height": 128
          }
        }
      ]
    }
  },
  {
    "key": "lq_conc_b",
    "tex": {
      "width": 128,
      "height": 128,
      "frames": 1,
      "seed": "lq_conc_b",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_conc/conc_b.idx",
            "width": 128,
            "height": 128
          }
        }
      ]
    }
  },
  {
    "key": "lq_conc_g",
    "tex": {
      "width": 128,
      "height": 128,
      "frames": 1,
      "seed": "lq_conc_g",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_conc/conc_g.idx",
            "width": 128,
            "height": 128
          }
        }
      ]
    }
  },
  {
    "key": "lq_conc_h",
    "tex": {
      "width": 128,
      "height": 128,
      "frames": 1,
      "seed": "lq_conc_h",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_conc/conc_h.idx",
            "width": 128,
            "height": 128
          }
        }
      ]
    }
  },
  {
    "key": "lq_floor_a",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "lq_floor_a",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_conc/floor_a.idx",
            "width": 64,
            "height": 64
          }
        }
      ]
    }
  },
  {
    "key": "lq_floor_b",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "lq_floor_b",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_conc/floor_b.idx",
            "width": 64,
            "height": 64
          }
        }
      ]
    }
  }
];
  entries.forEach((e, i) => {
    const id = startId + i;
    const manifest = {
      version: 1,
      canvas: { width: 64, height: 64 },
      name: `Example Improved Concrete — ${e.key}`,
      palette: { file: "example-palette.256", bits: 8 },
      textures: { [e.key]: e.tex },
    };
    ideas.push({
      id,
      name: e.key,
      theme: "Example Improved Concrete",
      description: `${e.tex.width}x${e.tex.height} · exact`,
      manifest,
      source: JSON.stringify(manifest, null, 2),
    });
  });
  return ideas;
}
function buildLQImprovedMetalIdeas(startId: number): any[] {
  const ideas: any[] = [];
  const entries: any[] = [
  {
    "key": "reference_flat",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "reference_flat",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_metal/reference_flat.idx",
            "width": 64,
            "height": 64
          }
        }
      ]
    }
  },
  {
    "key": "reference block",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "reference block",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_metal/reference block.idx",
            "width": 64,
            "height": 64
          }
        }
      ]
    }
  },
  {
    "key": "reference_sqr",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "reference_sqr",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_metal/reference_sqr.idx",
            "width": 64,
            "height": 64
          }
        }
      ]
    }
  },
  {
    "key": "reference_sqrd",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "reference_sqrd",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_metal/reference_sqrd.idx",
            "width": 64,
            "height": 64
          }
        }
      ]
    }
  },
  {
    "key": "reference_rect",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "reference_rect",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_metal/reference_rect.idx",
            "width": 64,
            "height": 64
          }
        }
      ]
    }
  },
  {
    "key": "reference_slat",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "reference_slat",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_metal/reference_slat.idx",
            "width": 64,
            "height": 64
          }
        }
      ]
    }
  },
  {
    "key": "blk_a",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "blk_a",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_metal/blk_a.idx",
            "width": 64,
            "height": 64
          }
        }
      ]
    }
  },
  {
    "key": "blk_b",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "blk_b",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_metal/blk_b.idx",
            "width": 64,
            "height": 64
          }
        }
      ]
    }
  },
  {
    "key": "blu_a",
    "tex": {
      "width": 32,
      "height": 32,
      "frames": 1,
      "seed": "blu_a",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_metal/blu_a.idx",
            "width": 32,
            "height": 32
          }
        }
      ]
    }
  },
  {
    "key": "reference_lit2b",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "reference_lit2b",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_metal/reference_lit2b.idx",
            "width": 64,
            "height": 64
          }
        }
      ]
    }
  }
];
  entries.forEach((e, i) => {
    const id = startId + i;
    const manifest = {
      version: 1,
      canvas: { width: 64, height: 64 },
      name: `Example Improved Metal — ${e.key}`,
      palette: { file: "example-palette.256", bits: 8 },
      textures: { [e.key]: e.tex },
    };
    ideas.push({
      id,
      name: e.key,
      theme: "Example Improved Metal",
      description: `${e.tex.width}x${e.tex.height} · exact`,
      manifest,
      source: JSON.stringify(manifest, null, 2),
    });
  });
  return ideas;
}
function buildLQImprovedTechIdeas(startId: number): any[] {
  const ideas: any[] = [];
  const entries: any[] = [
  {
    "key": "lqtex03",
    "tex": {
      "width": 64,
      "height": 128,
      "frames": 1,
      "seed": "lqtex03",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_tech/lqtex03.idx",
            "width": 64,
            "height": 128
          }
        }
      ]
    }
  },
  {
    "key": "lqtex04",
    "tex": {
      "width": 64,
      "height": 128,
      "frames": 1,
      "seed": "lqtex04",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_tech/lqtex04.idx",
            "width": 64,
            "height": 128
          }
        }
      ]
    }
  },
  {
    "key": "lqtex02",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "lqtex02",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_tech/lqtex02.idx",
            "width": 64,
            "height": 64
          }
        }
      ]
    }
  },
  {
    "key": "lqtex01",
    "tex": {
      "width": 128,
      "height": 128,
      "frames": 1,
      "seed": "lqtex01",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_tech/lqtex01.idx",
            "width": 128,
            "height": 128
          }
        }
      ]
    }
  },
  {
    "key": "lqtex09",
    "tex": {
      "width": 128,
      "height": 16,
      "frames": 1,
      "seed": "lqtex09",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_tech/lqtex09.idx",
            "width": 128,
            "height": 16
          }
        }
      ]
    }
  },
  {
    "key": "lqtex10",
    "tex": {
      "width": 128,
      "height": 16,
      "frames": 1,
      "seed": "lqtex10",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_tech/lqtex10.idx",
            "width": 128,
            "height": 16
          }
        }
      ]
    }
  },
  {
    "key": "lqtex05",
    "tex": {
      "width": 64,
      "height": 128,
      "frames": 1,
      "seed": "lqtex05",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_tech/lqtex05.idx",
            "width": 64,
            "height": 128
          }
        }
      ]
    }
  },
  {
    "key": "lqtex06",
    "tex": {
      "width": 64,
      "height": 128,
      "frames": 1,
      "seed": "lqtex06",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_tech/lqtex06.idx",
            "width": 64,
            "height": 128
          }
        }
      ]
    }
  },
  {
    "key": "lqtex07",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "lqtex07",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_tech/lqtex07.idx",
            "width": 64,
            "height": 64
          }
        }
      ]
    }
  },
  {
    "key": "lqtex08",
    "tex": {
      "width": 64,
      "height": 64,
      "frames": 1,
      "seed": "lqtex08",
      "ops": [
        {
          "source": {
            "file": "example-source/lq_tech/lqtex08.idx",
            "width": 64,
            "height": 64
          }
        }
      ]
    }
  }
];
  entries.forEach((e, i) => {
    const id = startId + i;
    const manifest = {
      version: 1,
      canvas: { width: 64, height: 64 },
      name: `Example Improved Tech — ${e.key}`,
      palette: { file: "example-palette.256", bits: 8 },
      textures: { [e.key]: e.tex },
    };
    ideas.push({
      id,
      name: e.key,
      theme: "Example Improved Tech",
      description: `${e.tex.width}x${e.tex.height} · exact`,
      manifest,
      source: JSON.stringify(manifest, null, 2),
    });
  });
  return ideas;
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
  return [...ideas, ...buildMaterialIdeas(500), ...buildNaturalIdeas(1500),
          ...buildMechIdeas(1600), ...buildSurfaceIdeas(1700),
          ...buildRockIdeas(1720), ...buildCompositeIdeas(1910),
          ...buildLQIdeas(2010), ...buildLQMetalIdeas(2020),
          ...buildLQTechIdeas(2030), ...buildLQImprovedConcIdeas(2040),
          ...buildLQImprovedMetalIdeas(2050),
          ...buildLQImprovedTechIdeas(2060)];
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
  const count = make("b", "", `${IDEAS.length} ideas`);
  const search = make<HTMLInputElement>("input", "tg-search");
  search.placeholder = `search ${IDEAS.length} ideas…`;
  search.spellcheck = false;
  const themeSelect = make<HTMLSelectElement>("select", "tg-select");
  themeSelect.append(make("option", "", "all themes"));
  const d1Group = document.createElement("optgroup");
  d1Group.label = "Rock";
  const otherGroup = document.createElement("optgroup");
  otherGroup.label = "Other themes";
  const lqGroup = document.createElement("optgroup");
  lqGroup.label = "LQ";
  for (const theme of ALL_THEMES) {
    const option = make<HTMLOptionElement>("option", "", theme.name);
    option.value = theme.name;
    (theme.name.startsWith("rock ") ? d1Group : otherGroup).append(option);
  }
  // Example themes come from manifest-based builders, not ALL_THEMES
  for (const name of [...new Set(IDEAS.filter(i => i.theme.startsWith("Example ")).map(i => i.theme))]) {
    const option = make<HTMLOptionElement>("option", "", name);
    option.value = name;
    lqGroup.append(option);
  }
  themeSelect.append(d1Group, lqGroup, otherGroup);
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
        paintIdeaCard(idea, card, canvas);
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
    for (const old of [...grid.querySelectorAll<HTMLElement>(".tg-idea")]) {
      (old as any).__tgStopHover?.();
    }
    grid.innerHTML = "";
    for (const idea of shown) {
      const card = make<HTMLButtonElement>("button", "tg-idea");
      card.dataset.idea = String(idea.id);
      const canvas = make<HTMLCanvasElement>("canvas", "tg-idea-canvas");
      const meta = make("span", "tg-idea-meta");
      meta.append(make("b", "", idea.name), make("small", "", idea.theme),
                  make("em", "", idea.description));
      if (hasSeeds(idea.manifest)) {
        meta.append(makeRandomButton(() => {
          try {
            const manifest = parseManifest(idea.source);
            idea.manifest = randomizeSeeds(manifest);
            idea.source = JSON.stringify(idea.manifest, null, 2);
            paintIdeaCard(idea, card, canvas);
          } catch { /* keep the old card */ }
        }));
      }
      card.append(canvas, meta);
      card.addEventListener("click", () => {
        (card as any).__tgStopHover?.();
        openIdea(idea);
      });
      grid.append(card);
      observer.observe(card);
    }
  }

  search.addEventListener("input", () => {
    query = search.value.trim().toLowerCase();
    refresh();
    root.scrollIntoView({ block: "start" });
  });
  themeSelect.addEventListener("change", () => {
    theme = themeSelect.value === "all themes" ? "" : themeSelect.value;
    refresh();
    root.scrollIntoView({ block: "start" });
  });

  refresh();

  function openIdea(idea: any) {
    const modal = make("div", "tg-modal");
    const panel = make("div", "tg-modal-panel");
    const backdrop = make("div", "tg-modal-backdrop");
    const bar = make("div", "tg-modal-bar");
    bar.append(make("b", "", idea.name),
               make("span", "", idea.theme + " · " + idea.description));
    const close = make("button", "tg-btn", "✕ close");
    bar.append(make("span", "tg-modal-hint", "esc to close"), close);
    const holder = make("div", "texgen-playground tg-modal-playground");
    const source = make<HTMLScriptElement>("script");
    source.type = "text/plain";
    source.className = "texgen-source";
    source.textContent = idea.source;
    holder.append(source);
    panel.append(bar, holder);
    modal.append(backdrop, panel);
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
