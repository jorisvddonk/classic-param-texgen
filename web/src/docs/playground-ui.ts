// The editable JSON5 manifest playground and live preview pane.

import { parseManifest, renderAll } from "../engine/index";
import { make, drawPreview, drawMask, drawStrip, hasSeeds, randomizeSeeds, fmtMs } from "./dom";
import { tableFor, hex } from "./palette";
import { highlightJson, highlightCodeBlocks } from "./highlight";
import { autoCompleteFor } from "./autocomplete";
import { SAMPLES } from "./samples";

// --------------------------------------------------------------- playground ----

export function mountPlayground(root: HTMLElement) {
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
