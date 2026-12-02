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
  header.append(title, stats);

  const body = make("div", "tg-body");
  const editorPane = make("div", "tg-editor-pane");
  const editorBar = make("div", "tg-bar");
  const file = make("span", "tg-file", "manifest.json5");
  const lineCount = make("span", "tg-lines-count", "");
  editorBar.append(file, lineCount);
  const editorWrap = make("div", "tg-editor-wrap");
  const gutter = make("div", "tg-gutter", "1");
  const editor = make<HTMLTextAreaElement>("textarea", "tg-editor");
  editor.value = initial;
  editor.spellcheck = false;
  editor.setAttribute("aria-label", "manifest JSON5 editor");
  editorWrap.append(gutter, editor);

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

  function updateGutter() {
    const count = editor.value.split("\n").length;
    gutter.textContent = Array.from({ length: count }, (_, i) => i + 1).join("\n");
    lineCount.textContent = `${count} lines`;
    gutter.scrollTop = editor.scrollTop;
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
  editor.addEventListener("scroll", () => {
    gutter.scrollTop = editor.scrollTop;
  });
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
    state.source = initial;
    editor.value = initial;
    updateGutter();
    renderNow();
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

  (root as any).__tgSetSource = (text: string) => {
    state.source = text;
    editor.value = text;
    updateGutter();
    renderNow();
  };

  updateGutter();
  renderNow();
}

// -------------------------------------------------------------------- boot ----

function boot() {
  for (const node of document.querySelectorAll<HTMLElement>(".texgen-playground")) {
    if (node.dataset.mounted) continue;
    node.dataset.mounted = "1";
    try {
      mountPlayground(node);
    } catch (error) {
      node.append(make("pre", "tg-error", `playground failed: ${(error as Error).message}`));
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
