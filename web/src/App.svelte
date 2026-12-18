<script>
  import { onMount, onDestroy } from "svelte";
  import OpEditor from "./OpEditor.svelte";
  import NumberField from "./NumberField.svelte";
  import TextureCanvas from "./TextureCanvas.svelte";
  import Thumb from "./Thumb.svelte";
  import TweenEditor from "./TweenEditor.svelte";
  import { css, nearest } from "./fields.js";
  import { parseManifest, tableFromBytes, renderAll, renderTexture,
         sha256 } from "./engine/index";
  import { maskToRects, rectsToMask, stamp as stampMask, line as lineMask } from "./mask";
  import { setValue as editSet, insertValue as editInsert,
           deleteValue as editDelete, moveValue as editMove,
           insertKey as editInsertKey, deleteKey as editDeleteKey,
           renameKey as editRename, parse as parseJSON5 } from "./json5edit";

  let manifestText = "";
  let originalText = "";      // what was loaded; reload restores this
  let dirty = false;
  let manifest = null;        // engine Manifest (plain data)
  let table = null;           // ColourTable
  let rendered = {};          // name -> engine Rendered
  let textures = [];          // [{name,width,height,frames,alphaIndex}]
  let hash = "";
  let renderMs = 0;

  let selected = null;
  let frame = 0;
  let zoom = 8;
  let playing = false;
  let timer = null;
  let status = "";
  let error = "";
  let busy = false;
  let selectedOp = 0;
  let dragIndex = null;
  let tab = "inspect";
  let importText = "";
  let importName = "";
  let importError = "";

  let golden = null;
  let verifyResult = null;
  let verifying = false;
  let past = [];             // text snapshots, newest last
  let future = [];
  let canUndo = false;
  let canRedo = false;
  let toast = null;          // {message, undo}
  let toastTimer = null;
  let newOpKind = "paint";
  let multi = [];             // selected op indices
  let overlayMode = "show";   // show | border | hide (persisted)
  let clipboardOps = [];
  let hovered = null;

  // mask painting
  let paintMode = false;
  let brush = 3;
  let eraser = false;
  let paintBits = null;
  let paintCanvas = null;
  let painting = false;
  let pickColour = false;     // click a pixel to build a mask from its colour
  let lastPaint = null;
  let query = "";
  $: visibleTextures = textures.filter(t =>
    !query || t.name.toLowerCase().includes(query.toLowerCase()));
  let version = 0;           // bumped when the document is replaced
  // view-only op filtering, like layer visibility: not written to the file
  let hiddenOps = new Map();
  let hiddenList = [];       // per-op visibility for the current texture

  let drag = null;
  let previewRect = null;

  const api = async (path, options) => {
    const res = await fetch(path, options);
    if (!res.ok) throw new Error((await res.text()).slice(0, 500));
    return res;
  };

  let staticMode = false;

  async function fetchManifest() {
    const api = await fetch("/api/manifest");
    if (api.ok) {
      const meta = await api.json();
      return { text: meta.text, value: meta.value, hash: meta.hash,
               paletteURL: "/api/palette.bin", goldenURL: "/api/golden" };
    }
    staticMode = true;
    const text = await (await fetch("data/manifest.json5")).text();
    return { text, value: null, hash: null, paletteURL: "data/palette.256",
             goldenURL: "data/golden.json" };
  }

  onMount(async () => {
    const saved = localStorage.getItem("texgen.overlay");
    if (saved === "show" || saved === "border" || saved === "hide") {
      overlayMode = saved;
    }
    try {
      await loadAll(false);
      const meta = staticMode ? { goldenURL: "data/golden.json" } : { goldenURL: "/api/golden" };
      golden = await fetch(meta.goldenURL).then(r => (r.ok ? r.json() : null))
        .catch(() => null);
    } catch (e) {
      error = String(e);
    }
  });

  onDestroy(() => stop());

  function beforeUnload(event) {
    if (!dirty) return;
    event.preventDefault();
    event.returnValue = "";
  }

  onMount(() => {
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", beforeUnload);
    };
  });

  async function loadAll(keepSelection) {
    const meta = await fetchManifest();
    const paletteBytes = await fetch(meta.paletteURL).then(r => r.arrayBuffer());
    manifestText = meta.text;
    originalText = meta.text;
    dirty = false;
    past = [];
    future = [];
    canUndo = false;
    canRedo = false;
    if (meta.hash) {
      hash = meta.hash;
    } else {
      hash = (await sha256(new TextEncoder().encode(manifestText))).slice(0, 16);
    }
    const bits = (meta.value?.palette?.bits) ?? 6;
    table = tableFromBytes(new Uint8Array(paletteBytes), bits);
    build(manifestText);
    if (!keepSelection || !rendered[selected]) {
      selected = textures[0]?.name ?? null;
    }
    frame = Math.min(frame, (frameCount() - 1));
    selectedOp = 0;
  }

  function textureList(parsed, renderedMap) {
    return Object.entries(parsed.textures ?? {}).map(([name, tex]) => {
      const r = renderedMap[name];
      return {
        name,
        width: r?.width ?? tex.width ?? parsed.canvas.width,
        height: r?.height ?? tex.height ?? parsed.canvas.height,
        frames: r?.frames.length ?? Math.max(1, tex.frames ?? 1),
        alphaIndex: r?.alphaIndex ?? tex.alpha_index ?? null,
        virtual: !!tex.virtual,
      };
    });
  }

  function renderPreviewOne(parsed, name) {
    const tex = parsed.textures?.[name];
    if (!tex) return undefined;
    return renderTexture({ ...tex, name }, table, parsed);
  }

  function renderEditorAll(parsed) {
    const out = renderAll(parsed, table);
    for (const [name, tex] of Object.entries(parsed.textures ?? {})) {
      if (!out[name]) out[name] = renderTexture({ ...tex, name }, table, parsed);
    }
    return out;
  }

  function build(text) {
    manifest = parseManifest(text);
    const started = performance.now();
    rendered = renderEditorAll(manifest);
    renderMs = performance.now() - started;
    textures = textureList(manifest, rendered);
    if (!selected || !rendered[selected]) selected = textures[0]?.name ?? null;
  }

  function hasSeeds(node) {
    if (!node || typeof node !== "object") return false;
    for (const [key, value] of Object.entries(node)) {
      if (key === "seed") return true;
      if (hasSeeds(value)) return true;
    }
    return false;
  }

  function randomizeSeeds() {
    if (!manifest) return;
    const copy = JSON.parse(JSON.stringify(manifest));
    const walk = (node) => {
      if (!node || typeof node !== "object") return;
      for (const key of Object.keys(node)) {
        if (key === "seed") {
          node[key] = typeof node[key] === "string"
            ? `rnd-${(Math.random() * 0xFFFFFFFF) >>> 0}`
            : (Math.random() * 0xFFFFFFFF) >>> 0;
        } else {
          walk(node[key]);
        }
      }
    };
    walk(copy);
    past.push(manifestText);
    future = [];
    canUndo = true;
    canRedo = false;
    manifestText = JSON.stringify(copy, null, 2);
    dirty = true;
    build(manifestText);
    showToast("seeds randomized");
  }

  function frameCount() {
    return rendered[selected]?.frames.length ?? 1;
  }

  function textureMeta() {
    return textures.find(t => t.name === selected) ?? null;
  }

  function start() {
    stop();
    if (frameCount() < 2) return;
    playing = true;
    timer = setInterval(() => { frame = (frame + 1) % frameCount(); }, 120);
  }

  function stop() {
    playing = false;
    if (timer) { clearInterval(timer); timer = null; }
  }

  function togglePlay() { playing ? stop() : start(); }

  function selectOp(index, event) {
    if (event && (event.metaKey || event.ctrlKey)) {
      multi = multi.includes(index)
        ? multi.filter(i => i !== index)
        : [...multi, index].sort((a, b) => a - b);
      selectedOp = index;
      return;
    }
    selectedOp = index;
    multi = [index];
  }

  function selectedIndices() {
    if (multi.length) return [...multi];
    return selectedOp === null ? [] : [selectedOp];
  }

  function clearSelection() {
    selectedOp = null;
    multi = [];
    paintMode = false;
    showToast("selection cleared");
  }

  function renameTexture(next) {
    const name = (next ?? "").trim();
    if (!name || name === selected) return;
    if (manifest.textures[name]) {
      error = `texture ${name} already exists`;
      return;
    }
    error = "";
    snapshot();
    try {
      const text = editRename(manifestText, ["textures", selected], name);
      selected = name;
      adoptLocal(text);
      showToast(`renamed to ${name}`);
    } catch (e) {
      past.pop();
      canUndo = past.length > 0;
      error = String(e);
    }
  }

  function addMaskOp() {
    // keep alpha last: insert before it, otherwise the painted mask is never
    // visible
    const op = {
      paint: {
        shape: { kind: "mask", rects: [] },
        fill: { kind: "flat", colour: [8, 9, 10] },
      },
    };
    const alphaAt = activeOps.findIndex(value => value && value.alpha);
    const index = alphaAt >= 0 ? alphaAt : activeOps.length;
    if (!structuralLocal(ops => { ops.splice(index, 0, op); return ops; })) {
      commit({ inserts: [[opsPath, index, op]] });
    }
    selectedOp = index;
    paintMode = true;
    showToast("mask op added — paint on the canvas", true);
  }

  function maskShape() {
    return activeBody?.shape?.kind === "mask" ? activeBody.shape : null;
  }

  function ensurePaintBits() {
    const shape = maskShape();
    if (!shape) return null;
    if (!paintBits) {
      paintBits = rectsToMask(shape.rects ?? [], meta.width, meta.height);
    }
    return paintBits;
  }

  function drawPaintLayer() {
    if (!paintCanvas || !paintBits) return;
    const w = meta.width, h = meta.height;
    paintCanvas.width = w;
    paintCanvas.height = h;
    const ctx = paintCanvas.getContext("2d");
    const image = ctx.createImageData(w, h);
    for (let i = 0; i < paintBits.length; i++) {
      if (!paintBits[i]) continue;
      image.data[i * 4] = 88;
      image.data[i * 4 + 1] = 152;
      image.data[i * 4 + 2] = 230;
      image.data[i * 4 + 3] = 110;
    }
    ctx.putImageData(image, 0, 0);
  }

  function paintPoint(event) {
    const shape = maskShape();
    if (!shape) return;
    const bits = ensurePaintBits();
    const box = document.querySelector(".canvas").getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width * meta.width;
    const y = (event.clientY - box.top) / box.height * meta.height;
    const erasing = eraser || event.button === 2 || event.altKey;
    if (lastPaint && painting) {
      lineMask(bits, meta.width, meta.height, lastPaint[0], lastPaint[1], x, y,
           Math.max(0.5, brush / 2), erasing ? 0 : 1);
    } else {
      stampMask(bits, meta.width, meta.height, x, y, Math.max(0.5, brush / 2),
                erasing ? 0 : 1);
    }
    lastPaint = [x, y];
    drawPaintLayer();
  }

  function beginPaint(event) {
    if (!paintMode || !maskShape()) return;
    event.preventDefault();
    event.stopPropagation();
    painting = true;
    lastPaint = null;
    paintPoint(event);
    window.addEventListener("pointermove", paintPoint);
    window.addEventListener("pointerup", endPaint);
  }

  function endPaint() {
    window.removeEventListener("pointermove", paintPoint);
    window.removeEventListener("pointerup", endPaint);
    if (!painting) return;
    painting = false;
    lastPaint = null;
    const bits = paintBits;
    if (!bits || !shapePath) return;
    setValue([...shapePath, "rects"],
             maskToRects(bits, meta.width, meta.height));
  }

  function togglePickColour() {
    pickColour = !pickColour;
    if (pickColour) {
      paintMode = false;
      paintBits = null;
      showToast("click a pixel to build a mask from its colour");
    }
  }

  function pickPixel(event) {
    if (!pickColour || !selected || !selectedRendered || !table) return;
    event.preventDefault();
    event.stopPropagation();
    const box = event.currentTarget.getBoundingClientRect();
    const w = selectedRendered.width, h = selectedRendered.height;
    const x = Math.min(w - 1, Math.max(0,
      Math.floor((event.clientX - box.left) / box.width * w)));
    const y = Math.min(h - 1, Math.max(0,
      Math.floor((event.clientY - box.top) / box.height * h)));
    const data = selectedRendered.frames[Math.min(frame,
      selectedRendered.frames.length - 1)];
    const index = data[y * w + x];
    const bits = new Uint8Array(w * h);
    let count = 0;
    for (let i = 0; i < data.length; i++) {
      if (data[i] === index) {
        bits[i] = 1;
        count++;
      }
    }
    const rects = maskToRects(bits, w, h);
    const op = {
      paint: {
        shape: { kind: "mask", rects },
        fill: { kind: "flat", colour: table.toRgb(index) },
      },
    };
    const alphaAt = activeOps.findIndex(value => value && value.alpha);
    const at = alphaAt >= 0 ? alphaAt : activeOps.length;
    if (!structuralLocal(ops => { ops.splice(at, 0, op); return ops; })) {
      commit({ inserts: [[opsPath, at, op]] });
    }
    selectedOp = at;
    pickColour = false;
    showToast(`mask from palette ${index} · ${count} px`, true);
  }

  function setOverlayMode(mode) {
    overlayMode = mode;
    localStorage.setItem("texgen.overlay", mode);
  }

  function togglePaint() {
    paintMode = !paintMode;
    paintBits = null;
    if (paintMode) showToast("painting mask — drag to paint, alt/right to erase");
  }

  function clearMask() {
    const shape = maskShape();
    if (!shape || !shapePath) return;
    paintBits = new Uint8Array(meta.width * meta.height);
    drawPaintLayer();
    setValue([...shapePath, "rects"], []);
  }

  function newTexture() {
    const width = manifest.canvas.width;
    const height = manifest.canvas.height;
    let n = 1;
    while (manifest.textures[`texture_${n}`]) n++;
    const name = `texture_${n}`;
    const inset = Math.max(2, Math.round(width * 0.05));
    const corner = Math.max(0, Math.round(width * 0.16));
    const value = {
      frames: 1,
      seed: name,
      ops: [
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "flat", colour: [8, 9, 10] } } },
        { paint: { shape: { kind: "chamfer",
                            rect: [inset, inset, width - inset, height - inset],
                            corner },
                   fill: { kind: "brushed", colour: [26, 28, 24],
                           brushed: 0.05 } } },
        { bevel: { strength: 0.06 } },
      ],
    };
    commit({ insertKeys: [[["textures"], name, value]] });
    select(name);
    showToast(`${name} created`);
  }

  function duplicateTexture() {
    if (!selected) return;
    let name = `${selected}_copy`;
    let n = 2;
    while (manifest.textures[name]) name = `${selected}_copy${n++}`;
    const copy = JSON.parse(JSON.stringify(manifest.textures[selected]));
    copy.name = name;
    commit({ insertKeys: [[["textures"], name, copy]] });
    select(name);
    showToast("texture duplicated", true);
  }

  function toggleVirtual(on) {
    if (!selected) return;
    const has = Object.prototype.hasOwnProperty.call(textureValue ?? {}, "virtual");
    if (on) {
      if (has) setValue([...rootPath, "virtual"], true);
      else commit({ insertKeys: [[rootPath, "virtual", true]] });
    } else if (has) {
      commit({ deleteKeys: [[...rootPath, "virtual"]] });
    }
    showToast(on ? `${selected} is definition-only now`
                 : `${selected} renders again`, true);
  }

  /** Pasted JSON -> [name, texture] entries.
   *
   * Accepts a texture entry, a docs playground entry ({ key, tex }) and a
   * manifest snippet with a textures object.
   */
  function texturesFromJSON(text) {
    const value = parseJSON5(text).value;
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("expected a JSON object");
    }
    if (value.textures && typeof value.textures === "object") {
      return Object.entries(value.textures);
    }
    if (value.tex && typeof value.tex === "object") {
      return [[value.key ?? value.tex.name ?? "imported", value.tex]];
    }
    if (value.ops) return [[value.key ?? value.name ?? "imported", value]];
    throw new Error("no texture ops or textures found in the JSON");
  }

  function importTexture() {
    importError = "";
    let entries;
    try {
      entries = texturesFromJSON(importText);
    } catch (e) {
      importError = e.message ?? String(e);
      return;
    }
    if (!entries.length) {
      importError = "nothing to import";
      return;
    }
    const taken = new Set(Object.keys(manifest.textures));
    const pending = { ...manifest.textures };
    const wanted = importName.trim();
    const inserts = [];
    const names = [];
    for (const [rawName, rawValue] of entries) {
      const value = JSON.parse(JSON.stringify(rawValue));
      delete value.name;
      let name = (wanted && entries.length === 1 ? wanted : String(rawName || "imported"))
        .replace(/[^\w.-]+/g, "_");
      if (!name) name = "imported";
      if (taken.has(name)) {
        const base = name;
        let n = 2;
        while (taken.has(`${base}_${n}`)) n++;
        name = `${base}_${n}`;
      }
      taken.add(name);
      pending[name] = value;
      try {
        // pre-validate with the rest of the manifest so references resolve
        renderTexture({ ...value, name }, table,
                      { ...manifest, textures: pending });
      } catch (e) {
        importError = `${name}: ${e.message ?? e}`;
        return;
      }
      inserts.push([["textures"], name, value]);
      names.push(name);
    }
    commit({ insertKeys: inserts });
    select(names[0]);
    importText = "";
    importName = "";
    showToast(`imported ${names.join(", ")}`, true);
  }

  function deleteTexture() {
    const name = selected;
    if (!name || !manifest.textures[name]) return;
    if (Object.keys(manifest.textures).length <= 1) {
      error = "cannot delete the last texture";
      return;
    }
    const next = Object.keys(manifest.textures).find(key => key !== name);
    commit({ deleteKeys: [["textures", name]] });
    if (error) return;
    if (next) select(next);
    showToast(`deleted ${name}`, true);
  }

  function localOps(tex = textureValue, at = frame) {
    return tex?.frame_ops?.[String(at)] ?? null;
  }

  /** Merge per-op patches for one frame on top of the shared op list. */
  function withPatches(ops, patches) {
    if (!patches) return ops;
    const copy = [...ops];
    for (const [index, replacement] of Object.entries(patches)) {
      const at = Number(index);
      if (at >= 0 && at < copy.length) copy[at] = replacement;
    }
    return copy;
  }

  /** Inserts that give this frame a full local op list. */
  function frameOpsInserts(list) {
    const key = String(frame);
    if (textureValue?.frame_ops) {
      return [[[...rootPath, "frame_ops"], key, list]];
    }
    return [[rootPath, "frame_ops", {}],
            [[...rootPath, "frame_ops"], key, list]];
  }

  /** Deletes that drop this frame's partial overrides, if any. */
  function patchDeletePaths() {
    const patches = textureValue?.frame_patches;
    const frameKey = String(frame);
    if (!patches?.[frameKey]) return [];
    return Object.keys(patches).length === 1
      ? [[...rootPath, "frame_patches"]]
      : [[...rootPath, "frame_patches", frameKey]];
  }

  /**
   * Path rewrite + inserts for a single-op copy-on-write edit: the first time
   * a shared op is edited on this frame, its own copy lands in frame_patches
   * and the edit is redirected there.
   */
  function patchPath(path, create = true) {
    if (frameLocal || selectedOp === null || !textureValue) return null;
    const base = [...rootPath, "ops", selectedOp];
    if (path.length < base.length) return null;
    for (let i = 0; i < base.length; i++) {
      if (path[i] !== base[i]) return null;
    }
    const frameKey = String(frame);
    const opKey = String(selectedOp);
    const inserts = [];
    if (create) {
      const patches = textureValue.frame_patches;
      if (!patches) inserts.push([rootPath, "frame_patches", {}]);
      const framePatches = patches?.[frameKey];
      if (!framePatches) {
        inserts.push([[...rootPath, "frame_patches"], frameKey, {}]);
      }
      if (!framePatches?.[opKey]) {
        inserts.push([[...rootPath, "frame_patches", frameKey], opKey,
                      JSON.parse(JSON.stringify(activeOps[selectedOp]))]);
      }
    }
    return {
      path: [...rootPath, "frame_patches", frameKey, opKey,
             ...path.slice(base.length)],
      inserts,
    };
  }

  function dedupeInserts(items) {
    const seen = new Set();
    const out = [];
    for (const item of items) {
      const key = JSON.stringify(item.slice(0, 2));
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
    }
    return out;
  }

  /** Apply a structural change by giving the shared frame a full local list. */
  function structuralLocal(mutate) {
    if (frameLocal || !textureValue) return false;
    const next = mutate(JSON.parse(JSON.stringify(activeOps)));
    commit({ insertKeys: frameOpsInserts(next), deleteKeys: patchDeletePaths() });
    return true;
  }

  function makeFrameLocal() {
    if (!textureValue) return;
    // copy-on-write: the frame keeps its current look (including any per-op
    // patches) and gets a full local list from here on
    const ops = JSON.parse(JSON.stringify(activeOps));
    commit({ insertKeys: frameOpsInserts(ops), deleteKeys: patchDeletePaths() });
    showToast(`frame ${frame} is local now — edits only affect this frame`, true);
  }

  function revertOpLocal() {
    if (frameLocal || selectedOp === null || !textureValue) return;
    const frameKey = String(frame);
    const opKey = String(selectedOp);
    const patches = textureValue.frame_patches;
    const framePatches = patches?.[frameKey];
    if (!framePatches || !(opKey in framePatches)) return;
    const deletes = Object.keys(framePatches).length === 1
      ? (Object.keys(patches).length === 1
          ? [[...rootPath, "frame_patches"]]
          : [[...rootPath, "frame_patches", frameKey]])
      : [[...rootPath, "frame_patches", frameKey, opKey]];
    commit({ deleteKeys: deletes });
    showToast(`op ${selectedOp} shares the texture op again on frame ${frame}`);
  }

  function revertFrameLocal() {
    if (!textureValue || !localOps()) return;
    const key = String(frame);
    const only = Object.keys(textureValue.frame_ops ?? {}).length === 1;
    // drop the whole frame_ops object once the last local frame returns to shared
    commit({ deleteKeys: [only ? [...rootPath, "frame_ops"]
                               : [...rootPath, "frame_ops", key]] });
    showToast(`frame ${frame} shares the texture ops again`);
  }

  function copyOps() {
    const indices = selectedIndices();
    clipboardOps = indices.map(i => JSON.parse(JSON.stringify(activeOps[i])));
    showToast(`${clipboardOps.length} op(s) copied`);
  }

  function pasteOps() {
    if (!clipboardOps.length) return;
    const start = activeOps.length;
    if (!structuralLocal(ops => {
      ops.push(...clipboardOps.map(op => JSON.parse(JSON.stringify(op))));
      return ops;
    })) {
      const inserts = clipboardOps.map((op, k) => [opsPath, start + k,
        JSON.parse(JSON.stringify(op))]);
      commit({ inserts });
    }
    selectedOp = start;
    multi = clipboardOps.map((_, k) => start + k);
    showToast(`${clipboardOps.length} op(s) pasted`, true);
  }

  function hideSelected() {
    const set = hiddenFor(selected);
    for (const index of selectedIndices()) set.add(index);
    hiddenOps = new Map(hiddenOps);
    const one = renderOneFiltered(selected);
    rendered = { ...rendered, [selected]: one };
    selectedRendered = one;
    frameTotal = one.frames.length;
    refreshHidden();
  }

  function deleteSelected() {
    const indices = selectedIndices().sort((a, b) => b - a);
    if (!indices.length) return;
    if (activeOps.length - indices.length < 1) return;
    if (!structuralLocal(ops => {
      for (const index of indices) ops.splice(index, 1);
      return ops;
    })) {
      commit({ deletes: indices.map(index => [opsPath, index]) });
    }
    multi = [];
    showToast(`${indices.length} op(s) removed`, true);
  }

  function select(name) {
    if (hiddenOps.get(hiddenKey(name))?.size) {
      rendered = { ...rendered, [name]: renderOneFiltered(name) };
    }
    selected = name;
    frame = 0;
    selectedOp = 0;
    stop();
  }

  function snapshot() {
    past.push(manifestText);
    if (past.length > 100) past.shift();
    future = [];
    canUndo = past.length > 0;
    canRedo = false;
  }

  function commit(payload) {
    error = "";
    snapshot();
    try {
      let text = manifestText;
      // insert keys first: a patch commit creates the object and then updates
      // a value inside it in the same step
      for (const [path, key, value] of payload.insertKeys ?? []) {
        text = editInsertKey(text, path, key, value);
      }
      for (const [path, value] of payload.updates ?? []) {
        text = editSet(text, path, value);
      }
      for (const [path, index, value] of payload.inserts ?? []) {
        text = editInsert(text, path, index, value);
      }
      for (const [path, index] of payload.deletes ?? []) {
        text = editDelete(text, path, index);
      }
      for (const [path, from, to] of payload.moves ?? []) {
        text = editMove(text, path, from, to);
      }
      for (const path of payload.deleteKeys ?? []) {
        text = editDeleteKey(text, path);
      }
      // a new texture needs the full render pass, not just the selected one
      adoptLocal(text, payload.insertKeys?.length ? null : selected);
      status = "";
    } catch (e) {
      past.pop();
      canUndo = past.length > 0;
      error = String(e);
    }
  }

  function adoptLocal(text, only = null) {
    const parsed = parseManifest(text);
    if (!parsed || !parsed.textures) throw new Error("manifest has no textures");
    manifestText = text;
    manifest = parsed;
    const started = performance.now();
    // references and virtual definitions mean any edit can affect other
    // previews, so re-render the manifest for the editor
    rendered = renderEditorAll(manifest);
    textures = textureList(manifest, rendered);
    dirty = text !== originalText;
    paintBits = null;          // the mask may have changed under the brush
    if (!rendered[selected]) selected = textures[0]?.name ?? null;
    for (const [name, hidden] of hiddenOps) {
      if (hidden.size && rendered[name]) rendered[name] = renderOneFiltered(name);
    }
    textureValue = manifest.textures[selected] ?? null;
    selectedRendered = rendered[selected] ?? null;
    frameTotal = selectedRendered?.frames.length ?? 1;
    meta = textures.find(t => t.name === selected) ?? null;
    if (selectedOp !== null) {
      const local = textureValue?.frame_ops?.[String(frame)];
      const count = (local ?? textureValue?.ops ?? []).length || 1;
      selectedOp = Math.max(0, Math.min(selectedOp, count - 1));
    }
    frame = Math.min(frame, Math.max(0, frameTotal - 1));
    renderMs = performance.now() - started;
  }

  function undo() {
    if (!past.length) return;
    const previous = past.pop();
    future.push(manifestText);
    canUndo = past.length > 0;
    canRedo = true;
    adoptLocal(previous);
    showToast("undo");
  }

  function redo() {
    if (!future.length) return;
    const next = future.pop();
    past.push(manifestText);
    canUndo = true;
    canRedo = future.length > 0;
    adoptLocal(next);
    showToast("redo");
  }

  function download() {
    const blob = new Blob([manifestText], { type: "application/json5" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${manifest?.name ?? "manifest"}.json5`;
    link.click();
    URL.revokeObjectURL(url);
    showToast("manifest downloaded");
  }

  function revert() {
    if (!dirty) return;
    if (!confirm("Discard all unsaved changes and go back to the loaded manifest?")) return;
    past = [];
    future = [];
    canUndo = false;
    canRedo = false;
    adoptLocal(originalText);
    showToast("reverted to loaded manifest");
  }

  function onKey(event) {
    const target = event.target;
    const typing = target && (target.tagName === "INPUT"
      || target.tagName === "TEXTAREA" || target.isContentEditable);
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      event.shiftKey ? redo() : undo();
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "y") {
      event.preventDefault();
      redo();
      return;
    }
    if (event.key === "Escape" && pickColour) {
      pickColour = false;
      showToast("colour pick cancelled");
      return;
    }
    if (event.key.toLowerCase() === "b" && !typing && isMask) {
      event.preventDefault();
      togglePaint();
      return;
    }
    if (event.key.toLowerCase() === "h" && !typing) {
      event.preventDefault();
      toggleOp(selectedOp);
      return;
    }
    if (event.code === "Space" && !typing) {
      event.preventDefault();
      togglePlay();
    }
  }

  function showToast(message, undoable = false) {
    toast = { message, undo: undoable };
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast = null), 4000);
  }

  // ---- rendering helpers ----------------------------------------------
  function renderOne(name) {
    return renderPreviewOne(manifest, name);
  }

  function hiddenKey(name, at = frame) {
    return `${name}@${at}`;
  }

  function hiddenFor(name, at = frame) {
    const key = hiddenKey(name, at);
    if (!hiddenOps.has(key)) hiddenOps.set(key, new Set());
    return hiddenOps.get(key);
  }

  function opHidden(index) {
    return selected ? hiddenFor(selected).has(index) : false;
  }

  function refreshHidden() {
    const count = activeOps.length;
    // build a fresh array so Svelte sees the change (a Set mutation does not)
    hiddenList = Array.from({ length: count }, (_, i) => opHidden(i));
  }

  function toggleOp(index, event) {
    if (event) event.stopPropagation();
    if (!selected || index === null || index === undefined) return;
    const set = hiddenFor(selected);
    set.has(index) ? set.delete(index) : set.add(index);
    hiddenOps = new Map(hiddenOps);
    const one = renderOneFiltered(selected);
    rendered = { ...rendered, [selected]: one };
    selectedRendered = one;
    frameTotal = one.frames.length;
    refreshHidden();
    showToast(set.has(index) ? "op hidden (view only)" : "op shown");
  }

  function renderOneFiltered(name) {
    const texture = manifest.textures[name];
    const hidden = hiddenFor(name, name === selected ? frame : 0);
    if (!hidden.size) return renderOne(name);
    const local = texture.frame_ops?.[String(name === selected ? frame : 0)];
    if (local) {
      // filter only this frame's list; the other frames stay as they are
      const ops = local.filter((_, index) => !hidden.has(index));
      const copy = { ...texture,
                     frame_ops: { ...texture.frame_ops,
                                  [String(name === selected ? frame : 0)]: ops } };
      return renderTexture({ ...copy, name }, table, manifest);
    }
    const frameIndex = name === selected ? frame : 0;
    const base = withPatches(texture.ops ?? [],
                             texture.frame_patches?.[String(frameIndex)]);
    const ops = base.filter((_, index) => !hidden.has(index));
    const copy = { ...texture, ops };
    return renderTexture({ ...copy, name }, table, manifest);
  }

  function opTemplate(kind) {
    if (kind === "paint") {
      return { paint: { shape: { kind: "rect", rect: [8, 8, 56, 56] },
                        fill: { kind: "flat", colour: [64, 64, 64] } } };
    }
    if (kind === "bevel") return { bevel: { strength: 0.06 } };
    if (kind === "lines") return { lines: { shade: -22 } };
    if (kind === "grain") return { grain: { amount: 0.01 } };
    if (kind === "blur") return { blur: { radius: 1, passes: 1 } };
    if (kind === "sharpen") return { sharpen: { amount: 0.6 } };
    if (kind === "tint") return { tint: { colour: [40, 80, 140], amount: 0.35 } };
    if (kind === "duotone") return { duotone: { colour: [10, 20, 50],
                                                colour2: [220, 200, 120] } };
    if (kind === "contrast") return { contrast: { amount: 0.3 } };
    if (kind === "emboss") return { emboss: { strength: 0.8 } };
    if (kind === "edges") return { edges: { threshold: 28,
                                            colour: [220, 240, 255] } };
    if (kind === "dither") return { dither: { levels: 4 } };
    if (kind === "vignette") return { vignette: { amount: 0.55,
                                                 colour: [0, 0, 0] } };
    if (kind === "glow") return { glow: { radius: 2, amount: 0.5,
                                          colour: [120, 180, 255] } };
    if (kind === "warp") return { warp: { amount: 4, scale: 10, seed: 1 } };
    if (kind === "relief") return { relief: { strength: 1.0, angle: 45 } };
    if (kind === "cracks") return { cracks: { amount: 0.8, colour: [4, 4, 4],
                                              cells: 8, seed: 1 } };
    if (kind === "veins") return { veins: { amount: 0.8, colour: [240, 220, 140],
                                            cells: 8, seed: 1 } };
    if (kind === "erode") return { erode: { amount: 0.35, scale: 7, seed: 1 } };
    if (kind === "oxide") return { oxide: { amount: 0.5, colour: [150, 70, 30],
                                            scale: 8, seed: 1 } };
    if (kind === "speckle") return { speckle: { amount: 0.12,
                                                light: [220, 220, 210],
                                                dark: [8, 8, 8], seed: 1 } };
    if (kind === "facet") return { facet: { cells: 9, strength: 0.6, seed: 1 } };
    if (kind === "shots") return { shots: { count: 6, size: 5,
                                            colour: [6, 4, 3],
                                            rim: [220, 210, 190], seed: 1 } };
    if (kind === "scratches") return { scratches: { count: 12, length: 16,
                                                    colour: [220, 220, 210], seed: 1 } };
    if (kind === "stains") return { stains: { count: 4, size: 12,
                                              colour: [80, 10, 12], amount: 0.6,
                                              seed: 1 } };
    if (kind === "tile") return { tile: { blend: 8 } };
    if (kind === "rivets") return { rivets: { spacing: 12, size: 2,
                                               colour: [150, 150, 145],
                                               shadow: [20, 20, 22], seed: 1 } };
    if (kind === "greeble") return { greeble: { count: 18, size: 5,
                                                colour: [90, 90, 88],
                                                highlight: [190, 190, 180],
                                                seed: 1 } };
    if (kind === "explosion") return { explosion: { kind: "fireball",
                                                     radius: 0.5, seed: 1 } };
    if (kind === "spark") return { spark: { rays: 10, radius: 0.4, seed: 1 } };
    if (kind === "paletteShift") return { paletteShift: { start: 0, length: 256,
                                                          step: 1, speed: 1,
                                                          direction: 1,
                                                          mode: "cycle" } };
    if (kind === "reference") {
      const names = Object.keys(manifest?.textures ?? {})
        .filter(name => name !== selected);
      return { reference: names[0] ?? "" };
    }
    return { alpha: { index: textureValue?.alpha_index ?? 255, rects: [] } };
  }

  function addOp() {
    const index = activeOps.length;
    const op = opTemplate(newOpKind);
    if (!structuralLocal(ops => { ops.push(op); return ops; })) {
      insertOp(opsPath, index, op);
    }
    selectedOp = index;
    showToast(`${newOpKind} added`, true);
  }

  function duplicateOp() {
    if (!activeOps[selectedOp]) return;
    const copy = JSON.parse(JSON.stringify(activeOps[selectedOp]));
    const index = activeOps.length;
    if (!structuralLocal(ops => {
      ops.push(JSON.parse(JSON.stringify(copy)));
      return ops;
    })) {
      insertOp(opsPath, index, copy);
    }
    selectedOp = index;
    showToast("op duplicated", true);
  }

  function setOpName(name) {
    if (selectedOp === null) return;
    const parent = [...opsPath, selectedOp];
    if (activeOp && Object.prototype.hasOwnProperty.call(activeOp, "name")) {
      commit({ updates: [[[...parent, "name"], name]] });
    } else {
      commit({ insertKeys: [[parent, "name", name]] });
    }
  }

  function setTweens(next) {
    if (textureValue?.animate) {
      setValue([...rootPath, "animate"], next);
    } else if (next.length) {
      commit({ insertKeys: [[rootPath, "animate", next]] });
    }
  }

  function setValue(path, value) {
    const patch = patchPath(path);
    if (patch) {
      commit({ updates: [[patch.path, value]], insertKeys: patch.inserts });
    } else {
      commit({ updates: [[path, value]] });
    }
  }

  function setMany(updates, inserts = []) {
    const rewritten = [];
    const insertKeys = [];
    for (const [path, value] of updates) {
      const patch = patchPath(path);
      if (patch) {
        insertKeys.push(...patch.inserts);
        rewritten.push([patch.path, value]);
      } else {
        rewritten.push([path, value]);
      }
    }
    // missing-field inserts also have to point inside the new patch object
    for (const entry of inserts) {
      const patch = patchPath(entry[0]);
      if (patch) {
        insertKeys.push(...patch.inserts);
        insertKeys.push([patch.path, entry[1], entry[2]]);
      } else {
        insertKeys.push(entry);
      }
    }
    commit({ updates: rewritten, insertKeys: dedupeInserts(insertKeys) });
  }
  function insertOp(path, index, value) { commit({ inserts: [[path, index, value]] }); }
  function deleteOp(path, index) { commit({ deletes: [[path, index]] }); }

  $: textureValue = manifest && selected ? manifest.textures[selected] : null;
  $: selectedRendered = selected ? rendered[selected] : null;
  $: frameTotal = selectedRendered?.frames.length ?? 1;
  $: meta = textures.find(t => t.name === selected) ?? null;
  $: rootPath = ["textures", selected];
  $: frameOps = textureValue?.frame_ops ?? null;
  $: localFrames = new Set(Object.keys(frameOps ?? {}).map(Number));
  $: localFrameOps = frameOps?.[String(frame)] ?? null;
  $: frameLocal = !!localFrameOps;
  $: framePatches = textureValue?.frame_patches ?? null;
  $: framePatch = frameLocal ? null : framePatches?.[String(frame)] ?? null;
  $: patchCount = framePatch ? Object.keys(framePatch).length : 0;
  $: isSelectedOpLocal = !frameLocal && selectedOp !== null
    && !!framePatch?.[String(selectedOp)];
  $: activeOps = localFrameOps
    ?? withPatches(textureValue?.ops ?? [], framePatch);
  $: opsPath = frameLocal
    ? [...rootPath, "frame_ops", String(frame)] : [...rootPath, "ops"];
  $: activeOp = activeOps[selectedOp] ?? null;
  $: tweenPath = (() => {
    const base = frameLocal ? `frame_ops.${frame}` : "ops";
    const index = selectedOp ?? 0;
    const ref = activeOp?.name || index;
    if (activeOp && activeKind) {
      if (activeKind === "paint" && activeOp.paint?.fill) {
        const fill = activeOp.paint.fill;
        return fill.kind === "flat"
          ? `${base}.${ref}.fill.colour.0`
          : `${base}.${ref}.fill.cells`;
      }
      if (activeKind === "paint" && activeOp.paint?.shape)
        return `${base}.${ref}.shape.rect.0`;
    }
    return `${base}.${ref}.${activeKind ?? "paint"}.scale`;
  })();
  $: activeKind = activeOp && typeof activeOp === "object" ? Object.keys(activeOp)[0] : null;
  $: activeBody = activeOp && activeKind ? activeOp[activeKind] : null;
  $: shapePath = activeBody?.shape
    ? [...opsPath, selectedOp, activeKind, "shape"] : null;
  $: shapeRect = activeBody?.shape?.rect ?? null;
  $: activeBox = activeBody?.shape ? shapeBox(activeBody.shape) : null;
  $: isMask = activeBody?.shape?.kind === "mask";
  $: paintKey = `${selected}:${frame}:${selectedOp}`;
  $: if (paintKey) paintBits = null;     // a different op means a different mask
  $: if (!isMask) { paintMode = false; }
  $: if (isMask && paintMode) { paintBits = null; ensurePaintBits(); }
  $: if (paintCanvas && paintBits) drawPaintLayer();
  $: refreshHiddenKey = `${selected}:${frame}:${activeOps.length}`;
  $: if (refreshHiddenKey) refreshHidden();

  $: if (textureValue && selectedOp !== null
         && selectedOp >= activeOps.length) {
    selectedOp = Math.max(0, activeOps.length - 1);
  }

  function opKind(op) {
    if (!op || typeof op !== "object") return "?";
    return Object.keys(op).find(key => key !== "name") ?? "?";
  }

  function shapeBox(shape) {
    if (!shape) return null;
    if (shape.rect) return [...shape.rect];
    const points = shape.points ?? [];
    if (points.length) {
      const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs) + 1, Math.max(...ys) + 1];
    }
    const rects = shape.rects ?? [];
    if (rects.length) {
      return [Math.min(...rects.map(r => r[0])), Math.min(...rects.map(r => r[1])),
              Math.max(...rects.map(r => r[2])), Math.max(...rects.map(r => r[3]))];
    }
    return null;
  }

  function opColour(op) {
    const fill = op?.paint?.fill;
    if (fill?.colour) return fill.colour;
    if (fill?.stops?.length) {
      const stop = fill.stops[Math.floor(fill.stops.length / 2)];
      return stop?.[1] ?? null;
    }
    if (op?.paint?.content?.ink) return op.paint.content.ink;
    return null;
  }

  function opLabel(op) {
    const kind = opKind(op);
    if (kind === "paint") {
      const p = op.paint ?? {};
      const shape = p.shape?.kind ?? "?";
      const content = p.content?.kind;
      const base = content && content !== "none"
        ? `paint · ${shape} · ${content}` : `paint · ${shape}`;
      return op.name ? `${op.name} · ${base}` : base;
    }
    if (kind === "reference") {
      const base = `reference · ${op.reference || "?"}`;
      return op.name ? `${op.name} · ${base}` : base;
    }
    return op.name ? `${op.name} · ${kind}` : kind;
  }

  function hex(rgb) {
    return "#" + rgb.map(v => Math.max(0, Math.min(255, v)).toString(16)
      .padStart(2, "0")).join("");
  }

  function fromHex(text) {
    const v = text.replace("#", "");
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16),
            parseInt(v.slice(4, 6), 16)];
  }

  function paletteInfo(rgb) {
    if (!table || !Array.isArray(rgb) || rgb.length !== 3) return null;
    return nearest(table.colours, rgb);
  }

  // ---- canvas manipulation --------------------------------------------
  const ZOOMS = [1, 2, 3, 4, 6, 8, 12, 16];

  function onWheel(event) {
    const index = Math.max(0, ZOOMS.indexOf(zoom));
    const next = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1,
      index + (event.deltaY > 0 ? -1 : 1)))];
    if (next !== zoom) zoom = next;
  }

  function startDrag(event, mode, handle) {
    if (!shapeRect && !activeBox) return;
    event.preventDefault();
    event.stopPropagation();
    const box = document.querySelector(".canvas").getBoundingClientRect();
    const startX = (event.clientX - box.left) / box.width * 64;
    const startY = (event.clientY - box.top) / box.height * 64;
    const base = shapeRect ?? activeBox;
    drag = { mode: shapeRect ? mode : (mode === "resize" ? "scale" : "translate"),
             handle, start: [startX, startY], rect: [...base] };
    previewRect = [...base];
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", endDrag);
  }

  function onMove(event) {
    if (!drag) return;
    const box = document.querySelector(".canvas").getBoundingClientRect();
    const x = Math.max(0, Math.min(64, (event.clientX - box.left) / box.width * 64));
    const y = Math.max(0, Math.min(64, (event.clientY - box.top) / box.height * 64));
    const dx = Math.round(x - drag.start[0]);
    const dy = Math.round(y - drag.start[1]);
    let [x0, y0, x1, y1] = drag.rect;
    if (drag.mode === "move" || drag.mode === "translate") {
      x0 += dx; x1 += dx; y0 += dy; y1 += dy;
      if (x0 < 0) { x1 -= x0; x0 = 0; }
      if (y0 < 0) { y1 -= y0; y0 = 0; }
      if (x1 > 64) { x0 -= x1 - 64; x1 = 64; }
      if (y1 > 64) { y0 -= y1 - 64; y1 = 64; }
    } else if (drag.mode === "scale") {
      const [bx0, by0, bx1, by1] = drag.rect;
      x0 = bx0; y0 = by0; x1 = bx1; y1 = by1;
      if (drag.handle.includes("w")) x0 = Math.max(0, Math.min(bx1 - 2, bx0 + dx));
      if (drag.handle.includes("e")) x1 = Math.min(64, Math.max(bx0 + 2, bx1 + dx));
      if (drag.handle.includes("n")) y0 = Math.max(0, Math.min(by1 - 2, by0 + dy));
      if (drag.handle.includes("s")) y1 = Math.min(64, Math.max(by0 + 2, by1 + dy));
    } else {
      if (drag.handle.includes("w")) x0 = Math.max(0, Math.min(x1 - 1, x0 + dx));
      if (drag.handle.includes("e")) x1 = Math.min(64, Math.max(x0 + 1, x1 + dx));
      if (drag.handle.includes("n")) y0 = Math.max(0, Math.min(y1 - 1, y0 + dy));
      if (drag.handle.includes("s")) y1 = Math.min(64, Math.max(y0 + 1, y1 + dy));
    }
    previewRect = [x0, y0, x1, y1];
  }

  function endDrag() {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", endDrag);
    const rect = previewRect;
    const before = drag?.rect;
    const mode = drag?.mode;
    drag = null;
    previewRect = null;
    if (!rect || !before || !shapePath) return;
    if (rect.every((v, i) => v === before[i])) return;
    if (shapeRect) {
      setValue([...shapePath, "rect"], rect);
      return;
    }
    // polygons and masks: translate or scale their geometry
    const shape = activeBody?.shape;
    if (!shape) return;
    const [ox0, oy0, ox1, oy1] = before;
    const width = Math.max(1, ox1 - ox0);
    const height = Math.max(1, oy1 - oy0);
    if (mode === "scale") {
      const sx = (rect[2] - rect[0]) / width;
      const sy = (rect[3] - rect[1]) / height;
      const ox = rect[0] - ox0 * sx;
      const oy = rect[1] - oy0 * sy;
      const scaleX = (x) => Math.round(ox + x * sx);
      const scaleY = (y) => Math.round(oy + y * sy);
      if (Array.isArray(shape.points) && shape.points.length) {
        setValue([...shapePath, "points"],
                 shape.points.map(([x, y]) => [scaleX(x), scaleY(y)]));
      } else if (Array.isArray(shape.rects) && shape.rects.length) {
        const scaled = shape.rects.map(([x0, y0, x1, y1]) => {
          const nx0 = Math.min(scaleX(x0), scaleX(x1) - 1);
          const ny0 = Math.min(scaleY(y0), scaleY(y1) - 1);
          return [nx0, ny0, Math.max(nx0 + 1, scaleX(x1)),
                  Math.max(ny0 + 1, scaleY(y1))];
        });
        setValue([...shapePath, "rects"], scaled);
      }
      return;
    }
    const dx = Math.round(rect[0] - before[0]);
    const dy = Math.round(rect[1] - before[1]);
    if (!dx && !dy) return;
    if (Array.isArray(shape.points) && shape.points.length) {
      setValue([...shapePath, "points"],
               shape.points.map(([x, y]) => [x + dx, y + dy]));
    } else if (Array.isArray(shape.rects) && shape.rects.length) {
      setValue([...shapePath, "rects"],
               shape.rects.map(([x0, y0, x1, y1]) =>
                 [x0 + dx, y0 + dy, x1 + dx, y1 + dy]));
    }
  }

  // ---- validation ------------------------------------------------------
  async function verify() {
    if (!golden) return;
    verifying = true;
    verifyResult = null;
    try {
      const started = performance.now();
      const fresh = renderAll(manifest, table);
      const elapsed = performance.now() - started;
      let frames = 0, bad = 0;
      const problems = [];
      for (const [name, texture] of Object.entries(fresh)) {
        const expected = golden.textures[name];
        if (!expected) { problems.push(`${name}: missing in golden`); bad++; continue; }
        const joined = [];
        for (let f = 0; f < texture.frames.length; f++) {
          const bytes = texture.frames[f];
          frames++;
          joined.push(bytes);
          const digest = await sha256(bytes);
          if (digest !== expected.frames[f]) {
            problems.push(`${name}.${String(f).padStart(2, "0")} differs`);
            bad++;
          }
        }
        const all = new Uint8Array(joined.reduce((n, b) => n + b.length, 0));
        let offset = 0;
        for (const b of joined) { all.set(b, offset); offset += b.length; }
        if ((await sha256(all)) !== expected.sha256) problems.push(`${name}: texture hash`);
      }
      verifyResult = {
        ok: bad === 0 && frames === golden.counts.frames,
        frames, textures: Object.keys(fresh).length, bad,
        elapsed, problems: problems.slice(0, 12),
      };
    } catch (e) {
      verifyResult = { ok: false, frames: 0, textures: 0, bad: 1,
                       elapsed: 0, problems: [String(e)] };
    } finally {
      verifying = false;
    }
  }
</script>

<svelte:head>
  <title>texgen — {manifest?.name ?? ""}</title>
</svelte:head>

<div class="app">
  <aside class="gallery">
    <header>
      <div class="title">texgen</div>
      <div class="path">
        {manifest?.name} · {textures.length} textures
        <button class="tiny" onclick={newTexture} title="create a texture">+ new</button>
      </div>
      <div class="hash">{hash} · {renderMs.toFixed(0)} ms</div>
    </header>
    <div class="search">
      <input type="text" bind:value={query} placeholder="filter textures…"
             spellcheck="false" />
    </div>
    <div class="list">
      {#each visibleTextures as texture}
        <button class:active={texture.name === selected}
                onclick={() => select(texture.name)}
                onpointerenter={() => (hovered = texture.name)}
                onpointerleave={() => (hovered = null)}>
          {#if rendered[texture.name]}
            <Thumb rendered={rendered[texture.name]} {table} cssSize={40}
                   play={hovered === texture.name} />
          {/if}
          <span>{texture.name}</span>
          <em class:virtual={texture.virtual}
              title={texture.virtual
                ? "definition-only: previewed here, not rendered in output"
                : null}>{texture.virtual ? "virtual" : `${texture.frames}f`}</em>
        </button>
      {/each}
    </div>
  </aside>

  <main>
    <div class="toolbar">
      <label>zoom
        <select bind:value={zoom}>
          {#each ZOOMS as z}<option value={z}>{z}×</option>{/each}
        </select>
      </label>
      <button class="icon" onclick={() => onWheel({ deltaY: -1 })}
              title="zoom in">+</button>
      <button class="icon" onclick={() => onWheel({ deltaY: 1 })}
              title="zoom out">−</button>
      <span class="muted">{meta?.width}×{meta?.height}</span>
      {#if meta?.alphaIndex != null}
        <span class="badge">alpha {meta.alphaIndex}</span>
      {/if}
      {#if isMask}
        <button class="icon" class:active={paintMode}
                onclick={() => { paintMode = !paintMode; paintBits = null; }}
                title="paint the mask">paint</button>
        {#if paintMode}
          <label class="brush">brush
            <input type="range" min="1" max="12" bind:value={brush} />
            <span class="muted">{brush}</span>
          </label>
          <button class="icon" class:active={eraser}
                  onclick={() => (eraser = !eraser)}>erase</button>
          <button class="icon" onclick={clearMask}>clear</button>
        {/if}
      {/if}
      <span class="seg" title="how the selection is drawn">
        <span class="muted">selection</span>
        <button class:on={overlayMode === "show"}
                onclick={() => setOverlayMode("show")}>show</button>
        <button class:on={overlayMode === "border"}
                onclick={() => setOverlayMode("border")}>border</button>
        <button class:on={overlayMode === "hide"}
                onclick={() => setOverlayMode("hide")}>hide</button>
      </span>
      <button class="icon" onclick={undo} disabled={!canUndo}
              title="undo (⌘Z) — {past.length} step(s)">↶</button>
      <button class="icon" onclick={redo} disabled={!canRedo}
              title="redo (⇧⌘Z) — {future.length} step(s)">↷</button>
      {#if hasSeeds(manifest)}
        <button class="icon" onclick={randomizeSeeds}
                title="randomize every seed">🎲 randomize</button>
      {/if}
      <span class="muted hint">space play · drag numbers · H hide · B paint mask · ⌘-click multi-select</span>
      <span class="badge client">client-rendered</span>
      <a class="docs" href="/book/" target="_blank" rel="noreferrer">docs</a>
      {#if staticMode}<span class="badge">static</span>{/if}
      {#if dirty}
        <span class="badge warn">unsaved changes</span>
        <button class="icon" onclick={download} title="download manifest.json5">save…</button>
        <button class="icon" onclick={revert} title="discard changes">revert</button>
      {:else}
        <span class="badge">loaded</span>
      {/if}
      <span class="spacer"></span>
      {#if status}<span class="ok">{status}</span>{/if}
    </div>

    {#if error}<div class="error">{error}</div>{/if}
    {#if toast}
      <div class="toast">
        {toast.message}
        {#if toast.undo}
          <button onclick={undo}>undo</button>
        {/if}
      </div>
    {/if}

    <div class="stage" onwheel={(e) => { e.preventDefault(); onWheel(e); }}>
      {#if selected && rendered[selected]}
        <div class="canvas" class:painting={paintMode && isMask}
             style={`width:${meta.width * zoom}px;height:${meta.height * zoom}px`}>
          <TextureCanvas rendered={rendered[selected]} {table} {frame} {zoom} />
          {#if paintMode && isMask}
            <canvas bind:this={paintCanvas} class="paintlayer"
                    style={`width:${meta.width * zoom}px;height:${meta.height * zoom}px`}
                    onpointerdown={beginPaint}
                    oncontextmenu={(e) => e.preventDefault()}></canvas>
          {/if}
          {#if activeBox || shapeRect}
            {@const rect = previewRect ?? shapeRect ?? activeBox}
            <svg class={`overlay mode-${overlayMode}`} viewBox="0 0 64 64"
                 preserveAspectRatio="none">
              <rect class="shape" class:static={!shapeRect}
                    x={rect[0]} y={rect[1]}
                    width={rect[2] - rect[0]} height={rect[3] - rect[1]}
                    onpointerdown={(e) => startDrag(e, "move")} />
              {#each ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as handle}
                {@const hx = handle.includes("w") ? rect[0] : handle.includes("e") ? rect[2] : (rect[0] + rect[2]) / 2}
                {@const hy = handle.includes("n") ? rect[1] : handle.includes("s") ? rect[3] : (rect[1] + rect[3]) / 2}
                <rect class="handle" x={hx - 1.2} y={hy - 1.2} width="2.4" height="2.4"
                      onpointerdown={(e) => startDrag(e, "resize", handle)} />
              {/each}
            </svg>
          {/if}
          {#if pickColour}
            <div class="picklayer"
                 title="click a pixel to make a mask from its colour"
                 onpointerdown={pickPixel}></div>
          {/if}
        </div>
        {#if pickColour}
          <div class="painthint">click a pixel · esc cancels</div>
        {:else if paintMode && isMask}
          <div class="painthint">painting · brush {brush} · alt/right-drag erases</div>
        {/if}
        {#if selectedOp !== null}
          <button class="clearsel" onclick={clearSelection}
                  title="deselect the current op">clear selection</button>
        {/if}
        <div class="hud">
          {#if shapeRect || activeBox}
            {@const rect = previewRect ?? shapeRect ?? activeBox}
            {rect[0]},{rect[1]} → {rect[2]},{rect[3]}
            ({rect[2] - rect[0]}×{rect[3] - rect[1]})
            {#if !shapeRect}<span class="muted">· drag to move</span>{/if}
          {:else}
            no shape on this op
          {/if}
        </div>
      {/if}
    </div>

    <div class="frames">
      <button onclick={togglePlay} disabled={frameTotal < 2}>{playing ? "pause" : "play"}</button>
      <input type="range" min="0" max={Math.max(0, frameTotal - 1)} bind:value={frame} />
      <span class="muted">{frame + 1}/{frameTotal}</span>
    </div>

    <div class="names">
      {#each Array(frameTotal) as _, index}
        {@const patched = !localFrames.has(index)
          && !!framePatches?.[String(index)]}
        <button class:active={index === frame}
                class:local={localFrames.has(index)}
                class:patched={patched}
                title={localFrames.has(index)
                  ? `frame ${index} has its own ops`
                  : patched
                    ? `frame ${index} has ${Object.keys(framePatches[String(index)]).length} local op(s)`
                    : `frame ${index} shares the texture ops`}
                onclick={() => { stop(); frame = index; }}>{index}</button>
      {/each}
    </div>
  </main>

  <aside class="inspector">
    <div class="tabs">
      <button class:active={tab === "inspect"} onclick={() => (tab = "inspect")}>inspect</button>
      <button class:active={tab === "verify"} onclick={() => (tab = "verify")}>verify</button>
      <button class:active={tab === "advanced"} onclick={() => (tab = "advanced")}>advanced</button>
    </div>

    {#if tab === "verify"}
      <section class="verify">
        <p class="muted">
          Renders every texture in the browser and compares SHA-256 per frame
          with the Python engine's output.
        </p>
        <button onclick={verify} disabled={verifying || !golden}>
          {verifying ? "verifying…" : "verify all"}
        </button>
        {#if !golden}
          <p class="muted">no golden file for this manifest</p>
        {/if}
        {#if verifyResult}
          <div class:ok={verifyResult.ok} class:bad={!verifyResult.ok} class="verdict">
            {verifyResult.ok ? "PASS" : "FAIL"} — {verifyResult.frames} frames,
            {verifyResult.textures} textures, {verifyResult.elapsed.toFixed(0)} ms
          </div>
          {#if verifyResult.problems.length}
            <ul class="problems">
              {#each verifyResult.problems as problem}<li>{problem}</li>{/each}
            </ul>
          {/if}
        {/if}
      </section>
    {:else if tab === "advanced"}
      <section class="advanced">
        <h2>import texture</h2>
        <p class="muted">
          Paste a texture entry, a docs playground entry
          (<code>&#123;"key", "tex"&#125;</code>) or a manifest snippet with
          <code>textures</code>.
        </p>
        <textarea bind:value={importText} spellcheck="false"
                  placeholder={'{\n  "ops": [ … ]\n}'}></textarea>
        <input class="importname" type="text" bind:value={importName}
               placeholder="name override (optional)" spellcheck="false" />
        <div class="importactions">
          <button onclick={importTexture} disabled={!importText.trim()}>import</button>
          <button onclick={() => { importText = ""; importName = ""; importError = ""; }}>
            clear
          </button>
        </div>
        {#if importError}<p class="bad">{importError}</p>{/if}

        <h2>delete texture</h2>
        <p class="muted">
          Removes <b>{selected ?? "–"}</b> from the set. Undo brings it back.
        </p>
        <div class="importactions">
          <button class="danger" onclick={deleteTexture}
                  disabled={!selected || textures.length <= 1}>
            delete {selected}
          </button>
        </div>
      </section>
    {:else if textureValue}
      <h2>
        <input class="rename" value={selected} spellcheck="false"
               title="texture name (the manifest key)"
               onchange={(e) => renameTexture(e.currentTarget.value)} />
        <button class="tiny" onclick={duplicateTexture}
                title="copy this texture under a new name">duplicate</button>
      </h2>

      <section class="fields">
        <div class="field">
          <label for="f-virtual">definition only</label>
          <input id="f-virtual" type="checkbox" checked={!!textureValue.virtual}
                 onchange={(e) => toggleVirtual(e.currentTarget.checked)} />
        </div>
        {#each Object.entries(textureValue) as [key, value]}
          {#if key !== "virtual" && key !== "ops" && key !== "frame_ops"
                && key !== "frame_patches" && key !== "animate"}
            <div class="field">
              <label for={`f-${key}`}>{key}</label>
              {#if typeof value === "number"}
                <NumberField label={key} value={value}
                             min={key === "frames" ? 1 : key === "alpha_index" ? 0 : 1}
                             max={key === "frames" ? 60 : key === "alpha_index" ? 255 : 256}
                             step={1} integer={true}
                             onchange={(next) => setValue([...rootPath, key], next)} />
              {:else if typeof value === "boolean"}
                <input type="checkbox" checked={value}
                       onchange={(e) => setValue([...rootPath, key], e.target.checked)} />
              {:else if typeof value === "string"}
                <input id={`f-${key}`} value={value}
                       onchange={(e) => setValue([...rootPath, key], e.target.value)} />
              {:else}
                <span class="muted">{(value ?? "null").toString().slice(0, 40)}</span>
              {/if}
            </div>
          {/if}
        {/each}
      </section>

      <section class="tweenpanel">
        <div class="framehead">
          <span>numeric tweens</span>
          <span class="muted">{textureValue.animate?.length ?? 0} track(s)</span>
        </div>
        <TweenEditor value={textureValue.animate ?? []}
                     defaultPath={tweenPath} frames={frameTotal}
                     onchange={setTweens} />
      </section>

      <section class="frametools">
        <div class="framehead">
          <span>frame {frame + 1} of {frameTotal}</span>
          <span class:localbadge={frameLocal || patchCount > 0}
                class:sharedbadge={!frameLocal && patchCount === 0}>
            {frameLocal ? "local"
              : patchCount ? `${patchCount} local op${patchCount === 1 ? "" : "s"}`
              : "shared"}
          </span>
        </div>
        <div class="framerow">
          <button onclick={frameLocal ? revertFrameLocal : makeFrameLocal}
                  title={frameLocal
                    ? "delete this frame's copy and use the shared ops again"
                    : "give this frame its own copy of the ops so edits stop affecting every frame"}>
            {frameLocal ? "revert to shared" : "make frame local"}
          </button>
          <button onclick={revertOpLocal} disabled={!isSelectedOpLocal}
                  title="make the selected op shared again on this frame">
            revert op
          </button>
        </div>
        <p class="muted hintline">
          {frameLocal
            ? "edits here only affect this frame"
            : patchCount
              ? "only the highlighted ops are local to this frame"
              : "editing one op makes just that op local to this frame"}
        </p>
      </section>

      <section class="ops">
        <div class="oplist">
          {#each activeOps as op, index}
            <button class:active={index === selectedOp}
                    class:multi={multi.length > 1 && multi.includes(index)}
                    class:dragging={dragIndex === index}
                    class:hidden={hiddenList[index]}
                    class:localop={!frameLocal && !!framePatch?.[String(index)]}
                    title={!frameLocal && framePatch?.[String(index)]
                      ? `op ${index} is local to frame ${frame}` : null}
                    draggable="true"
                    onclick={(e) => selectOp(index, e)}
                    ondragstart={() => (dragIndex = index)}
                    ondragover={(e) => e.preventDefault()}
                    ondrop={() => {
                      if (dragIndex !== null && dragIndex !== index) {
                        const from = dragIndex;
                        if (!structuralLocal(ops => {
                          const [moved] = ops.splice(from, 1);
                          ops.splice(index, 0, moved);
                          return ops;
                        })) {
                          commit({ moves: [[opsPath, from, index]] });
                        }
                      }
                      dragIndex = null;
                    }}
                    ondragend={() => (dragIndex = null)}>
              <span class="eye" role="button" tabindex="0"
                    title={hiddenList[index] ? "show this op" : "hide this op (view only)"}
                    onclick={(e) => toggleOp(index, e)}
                    onkeydown={(e) => { if (e.key === "Enter" || e.key === " ") toggleOp(index, e); }}>
                {hiddenList[index] ? "○" : "●"}
              </span>
              <b>{index}</b>
              {#if opColour(op)}
                <i class="chip" style={`background:${css(opColour(op))}`}></i>
              {/if}
              {opLabel(op)}
            </button>
          {/each}
        </div>
        <div class="opactions">
          <select bind:value={newOpKind}>
            <option value="paint">paint</option>
            <option value="bevel">bevel</option>
            <option value="lines">lines</option>
            <option value="grain">grain</option>
            <option value="blur">blur</option>
            <option value="sharpen">sharpen</option>
            <option value="tint">tint</option>
            <option value="duotone">duotone</option>
            <option value="contrast">contrast</option>
            <option value="emboss">emboss</option>
            <option value="edges">edges</option>
            <option value="dither">dither</option>
            <option value="vignette">vignette</option>
            <option value="glow">glow</option>
            <option value="warp">warp</option>
            <option value="relief">relief</option>
            <option value="cracks">cracks</option>
            <option value="veins">veins</option>
            <option value="erode">erode</option>
            <option value="oxide">oxide</option>
            <option value="speckle">speckle</option>
            <option value="facet">facet</option>
            <option value="shots">shots</option>
            <option value="scratches">scratches</option>
            <option value="stains">stains</option>
            <option value="tile">tile</option>
            <option value="reference">reference</option>
            <option value="paletteShift">palette shift</option>
            <option value="rivets">rivets</option>
            <option value="greeble">greeble</option>
            <option value="explosion">explosion</option>
            <option value="spark">spark</option>
            <option value="alpha">alpha</option>
          </select>
          <button onclick={() => addOp()}>+ op</button>
          <button onclick={addMaskOp} title="add a paintable mask layer">+ mask</button>
          <button class:on={pickColour} onclick={togglePickColour}
                  title="click a pixel to turn every pixel of its colour into a mask layer">
            mask from colour
          </button>
          <button onclick={() => duplicateOp()}>duplicate</button>
          <button onclick={copyOps} disabled={!activeOps.length}>copy</button>
          <button onclick={pasteOps} disabled={!clipboardOps.length}>paste</button>
          <button onclick={hideSelected}>hide</button>
          <button class="danger" onclick={() => deleteSelected()}>remove</button>
          {#if multi.length > 1}<span class="muted">{multi.length} selected</span>{/if}
        </div>

        {#if isMask}
          <section class="masktools">
            <div class="maskhead">mask tools</div>
            <div class="maskrow">
              <button class:on={paintMode} onclick={togglePaint}>
                {paintMode ? "stop painting" : "paint mask"}
              </button>
              <button class:on={eraser} onclick={() => (eraser = !eraser)}>erase</button>
              <button onclick={clearMask}>clear</button>
            </div>
            <label class="brushrow">brush
              <input type="range" min="1" max="12" bind:value={brush} />
              <span class="muted">{brush}</span>
            </label>
            <p class="muted hintline">
              drag on the canvas to paint · alt or right-drag erases · one undo
              per stroke
            </p>
          </section>
        {/if}

        {#if textureValue.ops?.[selectedOp]}
          <OpEditor op={activeOps[selectedOp]}
                    path={[...opsPath, selectedOp]}
                    {setValue} {setMany} setName={setOpName}
                    textureNames={Object.keys(manifest?.textures ?? {})}
                    palette={{ colours: table.colours, bits: table.bits }} />
        {/if}
      </section>
    {:else}
      <p class="muted">no texture selected</p>
    {/if}
  </aside>
</div>

<style>
  :global(:root) { color-scheme: dark; }
  :global(body) { margin: 0; }
  .app {
    display: grid;
    grid-template-columns: 220px minmax(0, 1fr) 380px;
    height: 100vh;
    font: 13px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace;
    background: #0d1014;
    color: #d8dde4;
  }
  aside { overflow: auto; }
  .gallery { border-right: 1px solid #1e242c; }
  .gallery header { padding: 10px 12px; border-bottom: 1px solid #1e242c; }
  .title { color: #9fd0ff; font-weight: 600; }
  .path { color: #b9c4d0; font-size: 11px; }
  .hash { color: #55606d; font-size: 10px; }
  .search { padding: 6px 10px; border-bottom: 1px solid #161b21; }
  .search input { width: 100%; background: #121821; color: #e6ebf2;
                  border: 1px solid #2b3542; border-radius: 4px;
                  padding: 2px 6px; font: inherit; }
  .list { display: flex; flex-direction: column; }
  .list button {
    display: grid; grid-template-columns: 40px 1fr auto; align-items: center;
    gap: 8px; padding: 6px 10px; background: transparent; border: 0;
    border-bottom: 1px solid #161b21; color: inherit; font: inherit;
    cursor: pointer; text-align: left;
  }
  .list button:hover { background: #121821; }
  .list button.active { background: #16202b; box-shadow: inset 3px 0 #4a90d9; }
  .list :global(canvas) { background: #000; }
  .list em { color: #6f7a87; font-style: normal; font-size: 11px; }
  .list em.virtual { color: #ffca7a; }

  main { display: flex; flex-direction: column; min-width: 0; padding: 10px 14px; gap: 10px; }
  .toolbar { display: flex; align-items: center; gap: 10px; color: #9aa4b2;
             flex-wrap: wrap; row-gap: 6px; min-width: 0; }
  .toolbar .spacer { flex: 1; }
  .badge { background: #1b2631; border-radius: 3px; padding: 0 6px; color: #9fd0ff; }
  .badge.client { background: #17301d; color: #8fe0a0; }
  .badge.warn { background: #3a2a12; color: #f0c274; }
  .docs { color: #7cc4ff; text-decoration: none; font-size: 12px; }
  .hint { font-size: 11px; }

  /* narrow screens: panes stack, the gallery becomes a horizontal strip */
  @media (max-width: 1000px) {
    .app { grid-template-columns: 1fr; height: auto; min-height: 100vh; }
    .gallery { border-right: 0; border-bottom: 1px solid #1e242c; }
    .gallery header { display: flex; gap: 10px; align-items: baseline;
                      flex-wrap: wrap; }
    .list { flex-direction: row; overflow-x: auto; gap: 2px; }
    .list button { grid-template-columns: 32px auto auto; border-bottom: 0;
                   border-right: 1px solid #161b21; white-space: nowrap; }
    .list :global(canvas) { width: 32px !important; height: 32px !important; }
    main { padding: 8px; }
    .stage { min-height: 52vh; }
    .inspector { border-left: 0; border-top: 1px solid #1e242c; }
    .fields { grid-template-columns: 1fr; }
    .toolbar { flex-wrap: wrap; gap: 8px; }
  }
  button.icon { background: #1b222a; color: #cfe0f0; border: 1px solid #2b3542;
                border-radius: 4px; padding: 0 7px; font: inherit; cursor: pointer; }
  button.icon:disabled { opacity: .35; cursor: default; }
  .opactions select { background: #121821; color: #e6ebf2;
                      border: 1px solid #2b3542; border-radius: 4px;
                      font: inherit; padding: 1px 4px; }
  .opactions button.danger { border-color: #5a2b2b; color: #ffb4b4; }
  .toast { position: fixed; right: 18px; bottom: 18px;
           background: #16202b; border: 1px solid #2b3542; border-radius: 6px;
           padding: 6px 12px; display: flex; gap: 10px; align-items: center;
           box-shadow: 0 6px 20px #0008; z-index: 10; }
  .toast button { background: #223040; color: #cfe0f0; border: 1px solid #3a4a5c;
                  border-radius: 4px; padding: 1px 8px; font: inherit;
                  cursor: pointer; }
  .ok { color: #7fd18a; }
  .bad { color: #ff8a8a; }
  .muted { color: #7f8894; }
  .error { color: #ff8a8a; white-space: pre-wrap; }

  .stage {
    position: relative; flex: 1; display: grid; place-items: center; overflow: auto;
    background: repeating-conic-gradient(#161b21 0 25%, #10151a 0 50%) 0 0 / 16px 16px;
    border: 1px solid #1e242c; border-radius: 6px; min-height: 0;
  }
  .canvas { position: relative; box-shadow: 0 0 0 1px #2a3340; }
  .paintlayer { position: absolute; inset: 0; image-rendering: pixelated;
                cursor: crosshair; touch-action: none; z-index: 2; }
  .canvas.painting .overlay { pointer-events: none; opacity: .45; }
  .brush { display: flex; align-items: center; gap: 4px; font-size: 11px; }
  .brush input { width: 80px; }

  .seg { display: flex; align-items: center; gap: 4px; font-size: 11px;
         color: #7f8894; }
  .seg button { background: #1b222a; color: #cfe0f0; border: 1px solid #2b3542;
                border-radius: 4px; padding: 0 6px; font: 11px/1.6 inherit;
                cursor: pointer; }
  .seg button.on { border-color: #4a90d9; color: #e6ebf2; background: #16202b; }
  .clearsel { position: absolute; right: 8px; bottom: 8px; z-index: 4;
              background: #1b222acc; color: #cfe0f0; border: 1px solid #2b3542;
              border-radius: 4px; padding: 2px 8px; font: 11px/1.5 inherit;
              cursor: pointer; }
  .clearsel:hover { border-color: #4a90d9; }

  .localbadge, .sharedbadge { border-radius: 4px; padding: 0 6px;
                font-size: 11px; line-height: 1.7; }
  .localbadge { background: #2a3a1c; color: #bfe08a; border: 1px solid #4d6a2c; }
  .sharedbadge { background: #161c24; color: #7f8894; border: 1px solid #2b3542; }
  .frametools { border: 1px solid #232c36; border-radius: 6px; padding: 8px 10px;
                margin: 10px 0; display: flex; flex-direction: column; gap: 6px; }
  .framehead { display: flex; align-items: center; justify-content: space-between;
               font-size: 11px; color: #b9c4d0; }
  .tweenpanel { border: 1px solid #232c36; border-radius: 6px;
                padding: 8px 10px; margin: 10px 0; }
  .framerow { display: flex; gap: 6px; }
  .frametools button { background: #1b222a; color: #cfe0f0; border: 1px solid #2b3542;
                       border-radius: 4px; padding: 2px 8px; font: inherit;
                       cursor: pointer; }
  .frametools button:hover:not(:disabled) { border-color: #4a90d9; }
  .frametools button:disabled { opacity: .45; cursor: default; }
  .tiny { background: #1b222a; color: #cfe0f0; border: 1px solid #2b3542;
          border-radius: 4px; padding: 0 6px; font: 11px/1.6 inherit;
          cursor: pointer; }
  .tiny:hover { border-color: #4a90d9; }

  .masktools { border: 1px solid #2b3542; border-radius: 6px; padding: 8px 10px;
               margin: 10px 0; background: #10161d; display: flex;
               flex-direction: column; gap: 6px; }
  .maskhead { color: #7cc4ff; font-size: 11px; text-transform: uppercase;
              letter-spacing: .06em; }
  .maskrow { display: flex; gap: 6px; flex-wrap: wrap; }
  .maskrow button { background: #1b222a; color: #cfe0f0; border: 1px solid #2b3542;
                    border-radius: 4px; padding: 2px 8px; font: inherit;
                    cursor: pointer; }
  .maskrow button.on { border-color: #4a90d9; background: #16202b; color: #e6ebf2; }
  .brushrow { display: flex; align-items: center; gap: 6px; font-size: 11px;
              color: #7f8894; }
  .brushrow input { flex: 1; }
  .hintline { font-size: 10px; margin: 0; line-height: 1.3; }
  .painthint { position: absolute; top: 6px; left: 50%;
               transform: translateX(-50%); background: #0b0f13cc;
               color: #9fd0ff; font-size: 11px; padding: 2px 8px;
               border-radius: 4px; z-index: 3; pointer-events: none; }
  .overlay { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .overlay .shape { fill: rgba(74, 144, 217, .10); stroke: #4a90d9;
                    stroke-width: 0.5; cursor: move; }
  .overlay .shape.static { fill: rgba(74, 144, 217, .04);
                           stroke-dasharray: 1.6 1.2; cursor: default; }
  .overlay.mode-border .shape { fill: transparent; }
  .overlay.mode-hide { display: none; }
  .overlay .handle { fill: #e6f0fb; stroke: #1b222a; stroke-width: 0.35;
                     cursor: nwse-resize; }
  .hud { position: absolute; bottom: 8px; left: 50%; transform: translateX(-50%);
         background: #0b0f13cc; color: #b9c4d0; font-size: 11px;
         padding: 2px 8px; border-radius: 4px; }

  .frames { display: flex; align-items: center; gap: 10px; }
  .frames input[type=range] { flex: 1; }
  .names { display: flex; gap: 4px; flex-wrap: wrap; }
  .names button, .opactions button, .frames button, .verify button {
    background: #1b222a; color: #cfe0f0; border: 1px solid #2b3542;
    border-radius: 4px; padding: 2px 8px; font: inherit; cursor: pointer;
  }
  .names button.active { outline: 1px solid #4a90d9; }
  .names button.local { border-color: #4d6a2c; background: #1d2617;
                        color: #bfe08a; box-shadow: inset 0 -2px 0 #5d8a34; }
  .names button.local.active { outline-color: #8fbf4a; }
  .names button.patched { border-color: #3e5a33; color: #a9cf7a; }
  .names button.patched.active { outline-color: #6f9a4a; }

  .inspector { border-left: 1px solid #1e242c; padding: 10px 12px; }
  .tabs { display: flex; gap: 6px; margin-bottom: 10px; }
  .tabs button {
    background: #121821; color: #9aa4b2; border: 1px solid #232c36;
    border-radius: 4px; padding: 2px 10px; font: inherit; cursor: pointer;
  }
  .tabs button.active { border-color: #4a90d9; color: #e6ebf2; }
  .verify { display: flex; flex-direction: column; gap: 10px; }
  .verdict { font-weight: 600; }
  .problems { margin: 0; padding-left: 16px; color: #ffb4b4; font-size: 11px; }

  .advanced { display: flex; flex-direction: column; gap: 8px; }
  .advanced textarea {
    min-height: 180px; resize: vertical;
    font: 11px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace;
    background: #121821; color: #e6ebf2; border: 1px solid #2b3542;
    border-radius: 4px; padding: 6px;
  }
  .advanced input.importname {
    background: #121821; color: #e6ebf2; border: 1px solid #2b3542;
    border-radius: 4px; padding: 2px 6px; font: inherit;
  }
  .importactions { display: flex; gap: 6px; flex-wrap: wrap; }
  .advanced button {
    background: #1b222a; color: #cfe0f0; border: 1px solid #2b3542;
    border-radius: 4px; padding: 2px 10px; font: inherit; cursor: pointer;
  }
  .advanced button.danger { border-color: #5a2b2b; color: #ff8a8a; }
  .advanced button.danger:hover:not(:disabled) { background: #2b1616; }
  .advanced button:disabled { opacity: .45; cursor: default; }

  h2 { font-size: 13px; margin: 0 0 8px; color: #9fd0ff; display: flex;
       align-items: center; gap: 8px; }
  .tiny { background: #1b222a; color: #cfe0f0; border: 1px solid #2b3542;
          border-radius: 4px; padding: 0 6px; font: 11px/1.6 inherit;
          cursor: pointer; }
  .rename { background: #121821; color: #9fd0ff; border: 1px solid #2b3542;
            border-radius: 4px; padding: 1px 6px; font: 13px/1.4 inherit;
            flex: 1; min-width: 0; }
  .fields { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 10px; }
  .field { display: flex; flex-direction: column; gap: 2px; }
  .field label { color: #7f8894; font-size: 11px; }
  .field input, .field select {
    background: #121821; color: #e6ebf2; border: 1px solid #2b3542;
    border-radius: 4px; padding: 2px 6px; font: inherit; width: 100%;
  }
  .ops { margin-top: 14px; display: flex; flex-direction: column; gap: 8px; }
  .oplist { display: flex; flex-direction: column; gap: 3px; }
  .oplist button {
    text-align: left; background: #121821; border: 1px solid #232c36;
    color: #b9c4d0; border-radius: 4px; padding: 3px 8px; font: inherit; cursor: pointer;
  }
  .oplist button.active { border-color: #4a90d9; color: #e6ebf2; }
  .oplist b { color: #6f7a87; margin-right: 6px; }
  .oplist button.dragging { opacity: .4; }
  .oplist button.hidden { opacity: .45; }
  .oplist button.multi { box-shadow: inset 2px 0 #ffca7a; }
  .oplist button.localop { border-color: #4d6a2c; color: #cfeb9f;
                           background: #1a2115; }
  .oplist button.localop.active { border-color: #8fbf4a; }
  .oplist .eye { color: #7cc4ff; margin-right: 6px; cursor: pointer; }
  .oplist .chip { width: 8px; height: 8px; border-radius: 2px;
                  display: inline-block; margin-right: 5px;
                  border: 1px solid #0a0d11; vertical-align: middle; }
  .opactions { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
  .opactions button.on { border-color: #4a90d9; background: #16202b; color: #e6ebf2; }

  .picklayer { position: absolute; inset: 0; z-index: 6; cursor: crosshair; }
</style>
