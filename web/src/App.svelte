<script>
  import { onMount, onDestroy } from "svelte";
  import OpEditor from "./OpEditor.svelte";
  import ValueField from "./ValueField.svelte";
  import NumberField from "./NumberField.svelte";
  import TextureCanvas from "./TextureCanvas.svelte";
  import MaskCanvas from "./MaskCanvas.svelte";
  import Thumb from "./Thumb.svelte";
  import TweenEditor from "./TweenEditor.svelte";
  import { OPS, css, nearest } from "./fields.js";
  import { remapAfterDelete, remapAfterInsert, remapAfterMove } from "./opVisibility";
  import { parseManifest, tableFromBytes, renderAll, renderTexture,
         sha256, shapeMask, encodeMaskBits } from "./engine/index";
  import { stamp as stampMask, line as lineMask,
           maskToRects, rectsToMask } from "./mask";
  import { setValue as editSet, insertValue as editInsert,
           deleteValue as editDelete, moveValue as editMove,
           insertKey as editInsertKey, deleteKey as editDeleteKey,
           renameKey as editRename, parse as parseJSON5 } from "./json5edit";

  let manifestText = "";
  let originalText = "";      // last loaded/saved text; revert restores this
  let dirty = false;
  let saving = false;
  let savedTextureJson = new Map(); // baseline per-texture signatures
  let modifiedTextures = new Set(); // texture names with unsaved changes
  let manifest = null;        // engine Manifest (plain data)
  let table = null;           // ColourTable
  let rendered = {};          // name -> engine Rendered
  let textures = [];          // [{name,width,height,frames,alphaIndex}]
  let hash = "";
  let renderMs = 0;

  let selected = null;
  let selectedMask = null;     // top-level reusable mask selected in sidebar
  let galleryTab = "textures"; // textures | masks
  let maskSort = "usage";      // name | usage | usageAsc
  let maskUsageCounts = new Map();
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
  let past = [];             // undo entries {text, label, at}, newest last
  let future = [];           // redo entries, next redo at the end
  let canUndo = false;
  let canRedo = false;
  let lastEditKey = null;    // coalesce rapid edits to the same field
  let lastEditAt = 0;
  let editSharedOps = false; // edit shared ops instead of auto-patching frame
  let toast = null;          // {message, undo}
  let toastTimer = null;
  let newOpKind = "paint";
  let multi = [];             // selected op indices
  let overlayMode = "show";   // show | border | hide (persisted)
  let tiled = false;          // repeat the texture 3x3 to preview tiling
  let sidebarWidth = 220;     // gallery width in px (persisted)
  let resizingSidebar = false;
  let clipboardOps = [];
  let hovered = null;

  // mask painting
  let paintMode = false;
  let viewMask = null;         // null = texture view, string = mask black/white
  let brush = 3;
  let paintBits = null;
  let paintCanvas = null;
  let painting = false;
  let strokeErase = false;    // right-button/alt stroke is an erase stroke
  let pickColour = false;     // click a pixel to build a mask from its colour
  let pickAlphaColour = false; // click a pixel to key its colour out as alpha
  let pointPicker = null;     // { path, pathKey, contextKey, apply }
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
  let previewPoints = null;   // live polygon points while dragging a vertex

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

  function textureFromHash() {
    const raw = location.hash.replace(/^#/, "");
    if (!raw) return "";
    try { return decodeURIComponent(raw); } catch { return raw; }
  }

  function syncTextureHash(name) {
    if (!name) return;
    const next = "#" + encodeURIComponent(name);
    if (location.hash !== next) {
      history.replaceState(null, "", next);
    }
  }

  onMount(async () => {
    const initialHash = textureFromHash();
    const saved = localStorage.getItem("texgen.overlay");
    if (saved === "show" || saved === "border" || saved === "hide") {
      overlayMode = saved;
    }
    const savedWidth = Number(localStorage.getItem("texgen.sidebarWidth"));
    if (Number.isFinite(savedWidth) && savedWidth >= 140 && savedWidth <= 640) {
      sidebarWidth = savedWidth;
    }
    tiled = localStorage.getItem("texgen.tiled") === "1";
    try {
      await loadAll(false);
      if (initialHash.startsWith("mask:")) {
        const maskName = initialHash.slice(5);
        if (manifest?.masks?.[maskName]) selectMask(maskName);
      } else if (initialHash && manifest?.textures?.[initialHash]) {
        select(initialHash);
      }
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
    lastEditKey = null;
    if (meta.hash) {
      hash = meta.hash;
    } else {
      hash = (await sha256(new TextEncoder().encode(manifestText))).slice(0, 16);
    }
    const bits = (meta.value?.palette?.bits) ?? 6;
    table = tableFromBytes(new Uint8Array(paletteBytes), bits);
    build(manifestText);
    savedTextureJson = textureSignatures(manifest);
    modifiedTextures = new Set();
    if (!keepSelection || !rendered[selected]) {
      selected = textures[0]?.name ?? null;
    }
    frame = Math.min(frame, (frameCount() - 1));
    selectedOp = 0;
  }

  function textureSignatures(parsed) {
    const map = new Map();
    for (const [name, tex] of Object.entries(parsed?.textures ?? {})) {
      map.set(name, JSON.stringify(tex));
    }
    return map;
  }

  function updateModifiedTextures(parsed, changedNames) {
    const next = new Set(modifiedTextures);
    for (const name of changedNames) {
      const tex = parsed.textures?.[name];
      if (!tex) {
        next.delete(name);
        continue;
      }
      const base = savedTextureJson.get(name);
      if (base !== undefined && JSON.stringify(tex) === base) next.delete(name);
      else next.add(name);
    }
    modifiedTextures = next;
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

  function textureReferences(texture) {
    const refs = new Set();
    const scanOps = (ops) => {
      if (!Array.isArray(ops)) return;
      for (const op of ops) {
        if (op && typeof op === "object" && typeof op.reference === "string")
          refs.add(op.reference);
      }
    };
    scanOps(texture?.ops);
    for (const ops of Object.values(texture?.frame_ops ?? {})) scanOps(ops);
    for (const patch of Object.values(texture?.frame_patches ?? {}))
      scanOps(Object.values(patch ?? {}));
    return refs;
  }

  function dependentsMap(parsed) {
    const map = new Map();
    for (const [name, texture] of Object.entries(parsed.textures ?? {})) {
      for (const ref of textureReferences(texture)) {
        if (!map.has(ref)) map.set(ref, []);
        map.get(ref).push(name);
      }
    }
    return map;
  }

  function renderEditorAll(parsed) {
    const out = renderAll(parsed, table);
    for (const [name, tex] of Object.entries(parsed.textures ?? {})) {
      if (!out[name]) out[name] = renderTexture({ ...tex, name }, table, parsed);
    }
    return out;
  }

  // Re-render only the textures whose definition changed, plus any texture
  // that (transitively) references them. Everything else reuses its previous
  // Rendered object, so gallery thumbnails stay untouched.
  function renderEditorIncremental(parsed, previousManifest, previousRendered) {
    const nextTextures = parsed.textures ?? {};
    const oldTextures = previousManifest?.textures ?? {};
    const dirty = new Set();
    if (!previousManifest) {
      for (const name of Object.keys(nextTextures)) dirty.add(name);
    } else {
      for (const [name, tex] of Object.entries(nextTextures)) {
        const old = oldTextures[name];
        if (!old || JSON.stringify(old) !== JSON.stringify(tex)) dirty.add(name);
      }
      for (const name of Object.keys(oldTextures)) {
        if (!nextTextures[name]) dirty.add(name);
      }
    }
    if (previousManifest) {
      const oldMasks = previousManifest.masks ?? {};
      const newMasks = parsed.masks ?? {};
      if (JSON.stringify(oldMasks) !== JSON.stringify(newMasks)) {
        const affected = new Set();
        for (const [name, def] of Object.entries(newMasks)) {
          if (JSON.stringify(def) !== JSON.stringify(oldMasks[name])) {
            affected.add(name);
          }
        }
        for (const name of Object.keys(oldMasks)) {
          if (!newMasks[name]) affected.add(name);
        }
        // include masks that reference a changed mask
        let grew = true;
        while (grew) {
          grew = false;
          for (const [name, def] of Object.entries({ ...oldMasks, ...newMasks })) {
            if (def?.ref && affected.has(def.ref) && !affected.has(name)) {
              affected.add(name);
              grew = true;
            }
          }
        }
        if (affected.size) {
          const textureMaskRefs = (tex) => {
            const refs = new Set();
            const scanShape = (shape) => {
              if (shape?.kind === "mask" && typeof shape.ref === "string") {
                refs.add(shape.ref);
              }
            };
            const scanOps = (ops) => {
              for (const op of ops ?? []) {
                if (!op || typeof op !== "object") continue;
                if (op.paint) {
                  scanShape(op.paint.shape);
                  scanShape(op.paint.clip);
                  if (op.paint.mask) refs.add(op.paint.mask);
                }
                if (op.blur?.mask) refs.add(op.blur.mask);
                if (op.glow?.mask) refs.add(op.glow.mask);
                if (op.alpha?.mask) refs.add(op.alpha.mask);
              }
            };
            scanOps(tex.ops);
            for (const ops of Object.values(tex.frame_ops ?? {})) scanOps(ops);
            for (const patch of Object.values(tex.frame_patches ?? {}))
              scanOps(Object.values(patch ?? {}));
            return refs;
          };
          for (const [name, tex] of Object.entries(nextTextures)) {
            for (const ref of textureMaskRefs(tex)) {
              if (affected.has(ref)) { dirty.add(name); break; }
            }
          }
        }
      }
      const oldDeps = dependentsMap(previousManifest);
      const newDeps = dependentsMap(parsed);
      const queue = [...dirty];
      while (queue.length) {
        const name = queue.pop();
        for (const map of [oldDeps, newDeps]) {
          for (const dependent of map.get(name) ?? []) {
            if (!dirty.has(dependent)) {
              dirty.add(dependent);
              queue.push(dependent);
            }
          }
        }
      }
    }
    const out = {};
    for (const name of Object.keys(nextTextures)) {
      if (!dirty.has(name) && previousRendered?.[name]) {
        out[name] = previousRendered[name];
      }
    }
    for (const name of dirty) {
      const tex = nextTextures[name];
      if (!tex) continue;
      out[name] = renderTexture({ ...tex, name }, table, parsed);
    }
    return { rendered: out, changed: dirty };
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
    snapshot("randomize seeds");
    adoptLocal(JSON.stringify(copy, null, 2));
    showToast("seeds randomized", true);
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
    pointPicker = null;
    if (event && (event.metaKey || event.ctrlKey)) {
      multi = multi.includes(index)
        ? multi.filter(i => i !== index)
        : [...multi, index].sort((a, b) => a - b);
      selectedOp = index;
    } else {
      selectedOp = index;
      multi = [index];
    }
    if (editSharedOps && !frameLocal && isSelectedOpLocal) {
      applyOpToShared();
    }
  }

  function selectedIndices() {
    if (multi.length) return [...multi];
    return selectedOp === null ? [] : [selectedOp];
  }

  function clearSelection() {
    selectedOp = null;
    multi = [];
    paintMode = false;
    pointPicker = null;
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
    const entry = snapshot("rename texture");
    try {
      const text = editRename(manifestText, ["textures", selected], name);
      selected = name;
      adoptLocal(text);
      showToast(`renamed to ${name}`);
    } catch (e) {
      rollbackSnapshot(entry);
      error = String(e);
    }
  }

  function addMaskOp() {
    // keep alpha last: insert before it, otherwise the painted mask is never
    // visible
    const op = {
      paint: {
        shape: { kind: "mask", bits: "" },
        fill: { kind: "flat", colour: [8, 9, 10] },
      },
    };
    const alphaAt = activeOps.findIndex(value => value && value.alpha);
    const index = alphaAt >= 0 ? alphaAt : activeOps.length;
    remapHiddenForCurrent(set => remapAfterInsert(set, index));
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
    if (selectedMask) {
      if (!paintBits) {
        const raw = shapeMask(paintWidth, paintHeight,
                              { kind: "mask", ref: selectedMask }, manifest);
        paintBits = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) paintBits[i] = raw[i] ? 1 : 0;
      }
      return paintBits;
    }
    if (isAlpha) {
      if (!paintBits) {
        paintBits = rectsToMask(activeBody?.rects ?? [],
                                paintWidth, paintHeight);
      }
      return paintBits;
    }
    const shape = maskShape();
    if (!shape) return null;
    if (!paintBits) {
      paintBits = shapeMask(paintWidth, paintHeight, { ...shape, inset: 0 }, manifest);
    }
    return paintBits;
  }

  function setAlphaRects(rects) {
    if (!isAlpha || selectedOp === null) return;
    const path = [...opsPath, selectedOp, activeKind];
    if (activeBody && Object.prototype.hasOwnProperty.call(activeBody, "rects")) {
      setValue([...path, "rects"], rects);
    } else {
      commit({ insertKeys: [[path, "rects", rects]] });
    }
  }

  function drawPaintLayer() {
    if (!paintCanvas || !paintBits) return;
    const w = paintWidth, h = paintHeight;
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
    if (!selectedMask && !maskShape() && !isAlpha) return;
    const bits = ensurePaintBits();
    if (!bits) return;
    const box = document.querySelector(".canvas").getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width * paintWidth;
    const y = (event.clientY - box.top) / box.height * paintHeight;
    const erasing = strokeErase || event.altKey;
    if (lastPaint && painting) {
      lineMask(bits, paintWidth, paintHeight, lastPaint[0], lastPaint[1], x, y,
           Math.max(0.5, brush / 2), erasing ? 0 : 1);
    } else {
      stampMask(bits, paintWidth, paintHeight, x, y, Math.max(0.5, brush / 2),
                erasing ? 0 : 1);
    }
    lastPaint = [x, y];
    drawPaintLayer();
  }

  function beginPaint(event) {
    if (!paintMode || (!selectedMask && !maskShape() && !isAlpha)) return;
    if (event.button !== undefined && event.button !== 0 && event.button !== 2)
      return;
    event.preventDefault();
    event.stopPropagation();
    strokeErase = event.button === 2 || event.altKey;
    painting = true;
    lastPaint = null;
    paintPoint(event);
    window.addEventListener("pointermove", paintPoint);
    window.addEventListener("pointerup", endPaint);
  }

  function commitMaskBits(encoded) {
    if (!selectedMask) return;
    const path = ["masks", selectedMask];
    const def = manifest?.masks?.[selectedMask] ?? {};
    const deletes = [];
    for (const key of ["rects", "ellipses", "circles", "ref"]) {
      if (Object.prototype.hasOwnProperty.call(def, key)) {
        deletes.push([...path, key]);
      }
    }
    if (Object.prototype.hasOwnProperty.call(def, "bits")) {
      commit({ updates: [[[...path, "bits"], encoded]], deleteKeys: deletes });
    } else {
      commit({ insertKeys: [[path, "bits", encoded]], deleteKeys: deletes });
    }
  }

  function endPaint() {
    window.removeEventListener("pointermove", paintPoint);
    window.removeEventListener("pointerup", endPaint);
    if (!painting) return;
    painting = false;
    strokeErase = false;
    lastPaint = null;
    const bits = paintBits;
    if (!bits) return;
    const encoded = encodeMaskBits(bits, paintWidth, paintHeight);
    if (selectedMask) {
      commitMaskBits(encoded);
      paintBits = null;
      ensurePaintBits();
      drawPaintLayer();
      return;
    }
    if (isAlpha) {
      setAlphaRects(maskToRects(bits, paintWidth, paintHeight));
      return;
    }
    const shape = maskShape();
    if (!shapePath || !shape) return;
    const deletes = [];
    for (const key of ["rects", "ellipses", "circles", "ref", "width", "height"]) {
      if (Object.prototype.hasOwnProperty.call(shape, key)) {
        deletes.push([...shapePath, key]);
      }
    }
    if (Object.prototype.hasOwnProperty.call(shape, "bits")) {
      commit({ updates: [[[...shapePath, "bits"], encoded]], deleteKeys: deletes });
    } else {
      commit({ insertKeys: [[shapePath, "bits", encoded]], deleteKeys: deletes });
    }
  }

  function togglePickColour() {
    pickColour = !pickColour;
    if (pickColour) {
      pointPicker = null;
      pickAlphaColour = false;
      paintMode = false;
      paintBits = null;
      showToast("click a pixel to build a mask from its colour");
    }
  }

  function togglePickAlphaColour() {
    pickAlphaColour = !pickAlphaColour;
    if (pickAlphaColour) {
      pointPicker = null;
      pickColour = false;
      viewMask = null;
      paintMode = false;
      paintBits = null;
      showToast("click a pixel to make every pixel of its colour transparent");
    }
  }

  function requestPointPick(path, apply) {
    const pathKey = JSON.stringify(path);
    if (pointPicker && pointPicker.pathKey === pathKey) {
      pointPicker = null;
      showToast("position pick cancelled");
      return;
    }
    pointPicker = {
      path,
      pathKey,
      contextKey: `${selected}:${selectedOp}:${frame}`,
      apply,
    };
    pickColour = false;
    pickAlphaColour = false;
    viewMask = null;
    paintMode = false;
    paintBits = null;
    showToast("click the texture to set the position");
  }

  function pickCanvasPoint(event) {
    if (!pointPicker) return;
    event.preventDefault();
    event.stopPropagation();
    const box = event.currentTarget.getBoundingClientRect();
    const w = selectedRendered?.width ?? meta?.width ?? 64;
    const h = selectedRendered?.height ?? meta?.height ?? 64;
    const reps = Math.max(1, tileReps || 1);
    const localW = box.width / reps, localH = box.height / reps;
    let px = (event.clientX - box.left) / localW * w;
    let py = (event.clientY - box.top) / localH * h;
    if (reps > 1) {
      px = ((px % w) + w) % w;
      py = ((py % h) + h) % h;
    }
    const x = Math.min(w - 1, Math.max(0, Math.floor(px)));
    const y = Math.min(h - 1, Math.max(0, Math.floor(py)));
    const picker = pointPicker;
    pointPicker = null;
    picker.apply([x, y]);
    showToast(`position ${x}, ${y}`);
  }

  function pickAlphaPixel(event) {
    if (!pickAlphaColour || !selected || !selectedRendered || !table) return;
    event.preventDefault();
    event.stopPropagation();
    const box = event.currentTarget.getBoundingClientRect();
    const w = selectedRendered.width, h = selectedRendered.height;
    const reps = Math.max(1, tileReps || 1);
    const localW = box.width / reps, localH = box.height / reps;
    let px = (event.clientX - box.left) / localW * w;
    let py = (event.clientY - box.top) / localH * h;
    if (reps > 1) {
      px = ((px % w) + w) % w;
      py = ((py % h) + h) % h;
    }
    const x = Math.min(w - 1, Math.max(0, Math.floor(px)));
    const y = Math.min(h - 1, Math.max(0, Math.floor(py)));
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
    const key = textureValue?.alpha_index ?? 255;
    const op = {
      alpha: {
        index: key,
        rects: maskToRects(bits, w, h),
      },
    };
    const at = activeOps.length;
    remapHiddenForCurrent(set => remapAfterInsert(set, at));
    const extraInserts = [];
    const extraUpdates = [];
    if (textureValue && textureValue.alpha_index == null) {
      if (Object.prototype.hasOwnProperty.call(textureValue, "alpha_index")) {
        extraUpdates.push([[...rootPath, "alpha_index"], key]);
      } else {
        extraInserts.push([rootPath, "alpha_index", key]);
      }
    }
    if (!structuralLocal(ops => { ops.push(op); return ops; },
                         extraInserts, extraUpdates)) {
      commit({ inserts: [[opsPath, at, op]],
               insertKeys: extraInserts, updates: extraUpdates });
    }
    selectedOp = at;
    pickAlphaColour = false;
    showToast(`alpha from palette ${index} · ${count} px`, true);
  }

  function pickPixel(event) {
    if (!pickColour || !selected || !selectedRendered || !table) return;
    event.preventDefault();
    event.stopPropagation();
    const box = event.currentTarget.getBoundingClientRect();
    const w = selectedRendered.width, h = selectedRendered.height;
    const reps = Math.max(1, tileReps || 1);
    const localW = box.width / reps, localH = box.height / reps;
    let px = (event.clientX - box.left) / localW * w;
    let py = (event.clientY - box.top) / localH * h;
    if (reps > 1) {
      px = ((px % w) + w) % w;
      py = ((py % h) + h) % h;
    }
    const x = Math.min(w - 1, Math.max(0, Math.floor(px)));
    const y = Math.min(h - 1, Math.max(0, Math.floor(py)));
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
    const op = {
      paint: {
        shape: { kind: "mask", bits: encodeMaskBits(bits, w, h) },
        fill: { kind: "flat", colour: table.toRgb(index) },
      },
    };
    const alphaAt = activeOps.findIndex(value => value && value.alpha);
    const at = alphaAt >= 0 ? alphaAt : activeOps.length;
    remapHiddenForCurrent(set => remapAfterInsert(set, at));
    if (!structuralLocal(ops => { ops.splice(at, 0, op); return ops; })) {
      commit({ inserts: [[opsPath, at, op]] });
    }
    selectedOp = at;
    pickColour = false;
    showToast(`mask from palette ${index} · ${count} px`, true);
  }

  function collectMaskNames(parsed, name, seen = new Set()) {
    const names = [];
    if (!parsed || !name || seen.has(name)) return names;
    seen.add(name);
    const texture = parsed.textures?.[name];
    if (!texture) return names;
    const scanOps = (ops) => {
      for (const op of ops ?? []) {
        if (!op || typeof op !== "object") continue;
        if (typeof op.reference === "string") {
          names.push(...collectMaskNames(parsed, op.reference, seen));
        }
        if (op.paint && typeof op.name === "string" && op.name) {
          names.push(op.name);
        }
        const producer = op.paint?.transparent;
        if (producer && typeof producer.as === "string" && producer.as) {
          names.push(producer.as);
        }
      }
    };
    scanOps(texture.ops);
    for (const ops of Object.values(texture.frame_ops ?? {})) scanOps(ops);
    for (const patch of Object.values(texture.frame_patches ?? {}))
      scanOps(Object.values(patch ?? {}));
    return names;
  }

  function collectTextureMaskRefs(parsed, name, seen = new Set(),
                                  out = new Set()) {
    if (!parsed || !name || seen.has(name)) return out;
    seen.add(name);
    const texture = parsed.textures?.[name];
    if (!texture) return out;
    const scanShape = (shape) => {
      if (!shape || typeof shape !== "object") return;
      if (shape.kind === "mask" && typeof shape.ref === "string" && shape.ref) {
        addMaskRef(shape.ref);
      }
    };
    const addMaskRef = (ref) => {
      if (out.has(ref)) return;
      out.add(ref);
      const def = parsed.masks?.[ref];
      if (def && typeof def.ref === "string" && def.ref) addMaskRef(def.ref);
    };
    const scanOps = (ops) => {
      for (const op of ops ?? []) {
        if (!op || typeof op !== "object") continue;
        if (typeof op.reference === "string") {
          collectTextureMaskRefs(parsed, op.reference, seen, out);
        }
        if (op.paint) {
          scanShape(op.paint.shape);
          scanShape(op.paint.clip);
          if (typeof op.paint.mask === "string" && op.paint.mask) {
            out.add(op.paint.mask);
          }
        }
        if (typeof op.blur?.mask === "string" && op.blur.mask) {
          out.add(op.blur.mask);
        }
        if (typeof op.glow?.mask === "string" && op.glow.mask) {
          out.add(op.glow.mask);
        }
        if (typeof op.alpha?.mask === "string" && op.alpha.mask) {
          out.add(op.alpha.mask);
        }
      }
    };
    scanOps(texture.ops);
    for (const ops of Object.values(texture.frame_ops ?? {})) scanOps(ops);
    for (const patch of Object.values(texture.frame_patches ?? {}))
      scanOps(Object.values(patch ?? {}));
    return out;
  }

  function saveMaskAsNamed() {
    const shape = maskShape();
    if (!shape || !meta) return;
    const suggested = `${selected ?? "mask"}_mask`;
    const raw = prompt("Save this mask as a reusable named mask:", suggested);
    if (raw === null) return;
    const name = raw.trim();
    if (!name) return;
    if (manifest.masks?.[name]) {
      error = `mask ${name} already exists`;
      return;
    }
    error = "";
    const bits = shapeMask(meta.width, meta.height, { ...shape, inset: 0 }, manifest);
    const def = { width: meta.width, height: meta.height,
                  bits: encodeMaskBits(bits, meta.width, meta.height) };
    if (shape.inset) def.inset = shape.inset;
    const inserts = manifest.masks
      ? [[["masks"], name, def]]
      : [[[], "masks", {}], [["masks"], name, def]];
    commit({ insertKeys: inserts });
    if (!error) showToast(`saved reusable mask ${name}`, true);
  }

  function setOverlayMode(mode) {
    overlayMode = mode;
    localStorage.setItem("texgen.overlay", mode);
  }

  function setTiled(value) {
    tiled = !!value;
    localStorage.setItem("texgen.tiled", tiled ? "1" : "0");
  }

  function beginSidebarResize(event) {
    if (event.button !== undefined && event.button !== 0) return;
    event.preventDefault();
    resizingSidebar = true;
    const startX = event.clientX;
    const startWidth = sidebarWidth;
    let width = startWidth;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const move = (e) => {
      width = Math.max(140, Math.min(640, Math.round(startWidth + e.clientX - startX)));
      sidebarWidth = width;
    };
    const end = () => {
      resizingSidebar = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      localStorage.setItem("texgen.sidebarWidth", String(width));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
  }

  function resetSidebarWidth() {
    sidebarWidth = 220;
    localStorage.setItem("texgen.sidebarWidth", "220");
  }

  async function copySelectedJson() {
    if (!selectedJson) return;
    try {
      await navigator.clipboard.writeText(selectedJson);
      showToast("copied texture JSON");
    } catch {
      showToast("could not copy to clipboard");
    }
  }

  function togglePaint() {
    paintMode = !paintMode;
    paintBits = null;
    if (paintMode) {
      pointPicker = null;
      viewMask = null;
      showToast(isAlpha
        ? "drawing alpha mask — left-drag makes pixels transparent, right-drag restores"
        : "painting mask — left-drag paints, right-drag erases");
    }
  }

  function setViewMask(name) {
    viewMask = name || null;
    if (viewMask) {
      paintMode = false;
      pickColour = false;
      pickAlphaColour = false;
      pointPicker = null;
      paintBits = null;
    }
  }

  function clearMask() {
    if (selectedMask) {
      commitMaskBits("");
      paintBits = null;
      ensurePaintBits();
      drawPaintLayer();
      return;
    }
    if (isAlpha) {
      paintBits = new Uint8Array(meta.width * meta.height);
      drawPaintLayer();
      setAlphaRects([]);
      return;
    }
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
    const updates = [];
    const names = [];
    const replaced = [];
    for (const [rawName, rawValue] of entries) {
      const value = JSON.parse(JSON.stringify(rawValue));
      delete value.name;
      let name = (wanted && entries.length === 1 ? wanted : String(rawName || "imported"))
        .replace(/[^\w.-]+/g, "_");
      if (!name) name = "imported";
      // An explicit single-texture name override replaces the existing texture
      // of that name instead of inventing a _2 suffix.
      const override = Boolean(wanted && entries.length === 1);
      const replacing = override
        && Object.prototype.hasOwnProperty.call(manifest.textures, name);
      if (!replacing && taken.has(name)) {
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
      if (replacing) {
        updates.push([["textures", name], value]);
        replaced.push(name);
      } else {
        inserts.push([["textures"], name, value]);
      }
      names.push(name);
    }
    commit({ insertKeys: inserts, updates });
    select(names[0]);
    importText = "";
    importName = "";
    showToast(replaced.length
      ? `replaced ${replaced.join(", ")}`
      : `imported ${names.join(", ")}`, true);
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
    if (frameLocal || (editSharedOps && !isSelectedOpLocal)
        || selectedOp === null || !textureValue) return null;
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
  function structuralLocal(mutate, extraInserts = [], extraUpdates = []) {
    if (frameLocal || !textureValue) return false;
    const next = mutate(JSON.parse(JSON.stringify(activeOps)));
    commit({ insertKeys: [...frameOpsInserts(next), ...extraInserts],
             updates: extraUpdates, deleteKeys: patchDeletePaths() });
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

  function applyOpToShared() {
    if (frameLocal || selectedOp === null || !textureValue) return;
    const frameKey = String(frame);
    const opKey = String(selectedOp);
    const patches = textureValue.frame_patches;
    const framePatches = patches?.[frameKey];
    if (!framePatches || !(opKey in framePatches)) return;
    const op = JSON.parse(JSON.stringify(activeOps[selectedOp]));
    const deleteKeys = [];
    if (Object.keys(framePatches).length === 1) {
      deleteKeys.push(Object.keys(patches).length === 1
        ? [...rootPath, "frame_patches"]
        : [...rootPath, "frame_patches", frameKey]);
    } else {
      deleteKeys.push([...rootPath, "frame_patches", frameKey, opKey]);
    }
    commit({
      updates: [[[...rootPath, "ops", selectedOp], op]],
      deleteKeys,
      label: `share op ${selectedOp} with all frames`,
    });
    showToast(`op ${selectedOp} now shared across frames`, true);
  }

  function setEditSharedOps(on) {
    editSharedOps = on;
    if (on && isSelectedOpLocal) applyOpToShared();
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
    remapHiddenForCurrent(set => remapAfterDelete(set, indices));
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
    pointPicker = null;
    if (hiddenOps.get(hiddenKey(name))?.size) {
      rendered = { ...rendered, [name]: renderOneFiltered(name) };
    }
    selected = name;
    selectedMask = null;
    frame = 0;
    selectedOp = 0;
    stop();
  }

  function selectMask(name) {
    if (!manifest?.masks?.[name]) return;
    selectedMask = name;
    viewMask = null;
    paintMode = false;
    pickColour = false;
    pickAlphaColour = false;
    pointPicker = null;
    paintBits = null;
    frame = 0;
    stop();
    tab = "inspect";
    galleryTab = "masks";
  }

  function describePayload(payload) {
    const texOf = (path) =>
      Array.isArray(path) && path[0] === "textures" ? path[1] : null;
    const withTex = (path, text) => {
      const tex = texOf(path);
      return tex ? `${tex}: ${text}` : text;
    };
    if (payload.updates?.length) {
      if (payload.updates.length === 1) {
        const [path] = payload.updates[0];
        return withTex(path, `edit ${path.slice(-2).join(".")}`);
      }
      return `edit ${payload.updates.length} values`;
    }
    if (payload.insertKeys?.length) {
      if (payload.insertKeys.length === 1) {
        const [path, key] = payload.insertKeys[0];
        if (path.length === 1 && path[0] === "textures")
          return `add texture ${key}`;
        return withTex(path, `add ${key}`);
      }
      return `add ${payload.insertKeys.length} fields`;
    }
    if (payload.inserts?.length) {
      const [path] = payload.inserts[0];
      const n = payload.inserts.length;
      return withTex(path, n === 1 ? "add op" : `add ${n} ops`);
    }
    if (payload.deletes?.length) {
      const [path] = payload.deletes[0];
      const n = payload.deletes.length;
      return withTex(path, n === 1 ? "delete op" : `delete ${n} ops`);
    }
    if (payload.moves?.length) {
      const [path] = payload.moves[0];
      return withTex(path, "reorder ops");
    }
    if (payload.deleteKeys?.length) {
      if (payload.deleteKeys.length === 1) {
        const [path] = payload.deleteKeys;
        if (path[0] === "textures" && path.length === 2)
          return `delete texture ${path[1]}`;
        return withTex(path, `remove ${path[path.length - 1]}`);
      }
      return `remove ${payload.deleteKeys.length} fields`;
    }
    return "edit";
  }

  // Push the current text onto the undo buffer. Rapid edits to the same field
  // (e.g. dragging a colour picker) coalesce into one undo step.
  function snapshot(label = "edit", coalesceKey = null) {
    const now = Date.now();
    if (coalesceKey && coalesceKey === lastEditKey
        && now - lastEditAt < 900 && past.length) {
      lastEditAt = now;
      future = [];
      canRedo = false;
      return null;
    }
    const entry = { text: manifestText, label, at: now };
    past = [...past, entry];
    if (past.length > 100) past = past.slice(past.length - 100);
    future = [];
    canUndo = true;
    canRedo = false;
    lastEditKey = coalesceKey;
    lastEditAt = now;
    return entry;
  }

  function rollbackSnapshot(entry) {
    if (!entry || past[past.length - 1] !== entry) return;
    past = past.slice(0, -1);
    canUndo = past.length > 0;
    lastEditKey = null;
  }

  function commit(payload) {
    error = "";
    const label = payload.label ?? describePayload(payload);
    const entry = snapshot(label, payload.coalesceKey ?? null);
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
      rollbackSnapshot(entry);
      error = String(e);
    }
  }

  function adoptLocal(text, only = null) {
    const parsed = parseManifest(text);
    if (!parsed || !parsed.textures) throw new Error("manifest has no textures");
    const previousManifest = manifest;
    const previousRendered = rendered;
    manifestText = text;
    manifest = parsed;
    const started = performance.now();
    // only re-render edited textures and anything that references them
    const incremental = renderEditorIncremental(
      manifest, previousManifest, previousRendered);
    rendered = incremental.rendered;
    updateModifiedTextures(manifest, incremental.changed);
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
    const entry = past[past.length - 1];
    past = past.slice(0, -1);
    future = [...future, { text: manifestText, label: entry.label, at: Date.now() }];
    canUndo = past.length > 0;
    canRedo = true;
    lastEditKey = null;
    adoptLocal(entry.text);
    showToast(`undo: ${entry.label}`, past.length > 0);
  }

  function redo() {
    if (!future.length) return;
    const entry = future[future.length - 1];
    future = future.slice(0, -1);
    past = [...past, { text: manifestText, label: entry.label, at: Date.now() }];
    canUndo = true;
    canRedo = future.length > 0;
    lastEditKey = null;
    adoptLocal(entry.text);
    showToast(`redo: ${entry.label}`, false);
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

  async function saveManifest() {
    if (staticMode) {
      download();
      return;
    }
    if (saving) return;
    saving = true;
    error = "";
    // Save only the selected texture when it has local changes; if there are
    // no per-texture changes (e.g. a top-level mask edit) save the whole text.
    const saveTexture = !selectedMask
      && !!(selected && modifiedTextures.has(selected));
    let baseTexture;
    if (saveTexture) {
      const base = savedTextureJson.get(selected);
      if (base !== undefined) {
        try { baseTexture = JSON.parse(base); } catch { /* ignore */ }
      }
    }
    try {
      const response = await fetch("/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: manifestText,
          texture: saveTexture ? selected : undefined,
          base_hash: hash,
          base_texture: saveTexture ? baseTexture : undefined,
        }),
      });
      if (!response.ok) {
        let message = await response.text();
        try {
          const parsed = JSON.parse(message);
          if (parsed.detail) message = typeof parsed.detail === "string"
            ? parsed.detail : JSON.stringify(parsed.detail);
        } catch {}
        throw new Error(message.slice(0, 500));
      }
      const data = await response.json();
      if (data.hash) hash = data.hash;
      if (saveTexture) {
        const savedName = selected;
        const others = [...modifiedTextures].filter(name => name !== savedName);
        if (typeof data.text === "string") {
          // The server returns the merged disk text. Reapply any other local
          // texture edits on top so unrelated disk changes sync without
          // dropping local work.
          originalText = data.text;
          let mergedText = data.text;
          if (others.length) {
            let localValue = null;
            try { localValue = parseJSON5(manifestText).value; } catch {}
            for (const other of others) {
              const raw = localValue?.textures?.[other];
              if (raw === undefined) continue;
              try {
                mergedText = editSet(mergedText, ["textures", other], raw);
              } catch {
                mergedText = editInsertKey(mergedText, ["textures"], other, raw);
              }
            }
          }
          const oldSaved = savedTextureJson;
          const mergedManifest = parseManifest(mergedText);
          const nextSaved = textureSignatures(mergedManifest);
          for (const other of others) {
            const base = oldSaved.get(other);
            if (base !== undefined) nextSaved.set(other, base);
          }
          savedTextureJson = nextSaved;
          modifiedTextures = new Set(others);
          adoptLocal(mergedText, savedName);
        } else {
          if (manifest?.textures?.[selected]) {
            savedTextureJson.set(selected,
              JSON.stringify(manifest.textures[selected]));
          }
          const nextModified = new Set(modifiedTextures);
          nextModified.delete(selected);
          modifiedTextures = nextModified;
          dirty = manifestText !== originalText || nextModified.size > 0;
        }
      } else {
        if (typeof data.text === "string") originalText = data.text;
        savedTextureJson = textureSignatures(manifest);
        modifiedTextures = new Set();
        dirty = manifestText !== originalText;
      }
      const name = (data.path ?? "manifest").split("/").pop();
      showToast(saveTexture
        ? `saved texture ${selected} to ${name}`
        : `saved ${name} to disk`);
    } catch (e) {
      error = String(e.message ?? e);
    } finally {
      saving = false;
    }
  }

  function revert() {
    if (!dirty) return;
    if (!confirm("Discard all unsaved changes and go back to the last saved manifest?")) return;
    snapshot("revert all changes");
    adoptLocal(originalText);
    showToast("reverted to last saved manifest", true);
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
    if (event.key === "Escape" && pointPicker) {
      pointPicker = null;
      showToast("position pick cancelled");
      return;
    }
    if (event.key === "Escape" && (pickColour || pickAlphaColour)) {
      pickColour = false;
      pickAlphaColour = false;
      showToast("colour pick cancelled");
      return;
    }
    if (event.key.toLowerCase() === "b" && !typing && (isMask || isAlpha)) {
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

  function remapHiddenForCurrent(remap) {
    if (!selected) return;
    const key = hiddenKey(selected);
    const set = hiddenOps.get(key);
    if (!set?.size) return;
    const next = remap(set);
    if (next.size) hiddenOps.set(key, next);
    else hiddenOps.delete(key);
    hiddenOps = new Map(hiddenOps);
    refreshHidden();
  }

  function toggleOp(index, event) {
    if (event) event.stopPropagation();
    if (!selected || index === null || index === undefined) return;
    const set = hiddenFor(selected);
    const wasHidden = set.has(index);
    wasHidden ? set.delete(index) : set.add(index);
    hiddenOps = new Map(hiddenOps);
    let one;
    try {
      one = renderOneFiltered(selected);
    } catch (e) {
      wasHidden ? set.add(index) : set.delete(index);
      hiddenOps = new Map(hiddenOps);
      refreshHidden();
      showToast(`cannot ${wasHidden ? "show" : "hide"} op: ${e.message ?? e}`);
      return;
    }
    rendered = { ...rendered, [selected]: one };
    selectedRendered = one;
    frameTotal = one.frames.length;
    refreshHidden();
    showToast(set.has(index) ? "op hidden (view only)" : "op shown");
  }

  function renderFiltered(copy, name) {
    try {
      return renderTexture({ ...copy, name }, table, manifest);
    } catch (first) {
      // a hidden op may have produced a named mask (paint name or
      // transparent.as) that later visible ops still reference. Reuse the
      // full texture's masks as top-level masks for the filtered preview.
      const full = renderOne(name);
      const extra = {};
      const width = full.width, height = full.height;
      for (const [maskName, frames] of Object.entries(full.masks ?? {})) {
        if (manifest.masks?.[maskName]) continue;
        const bitmap = frames?.[0];
        if (!bitmap) continue;
        const bits = new Uint8Array(width * height);
        for (let i = 0; i < bits.length; i++) bits[i] = bitmap[i] ? 1 : 0;
        extra[maskName] = { width, height,
          bits: encodeMaskBits(bits, width, height) };
      }
      if (!Object.keys(extra).length) throw first;
      const maskManifest = { ...manifest,
        masks: { ...(manifest.masks ?? {}), ...extra } };
      return renderTexture({ ...copy, name }, table, maskManifest);
    }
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
      return renderFiltered(copy, name);
    }
    const frameIndex = name === selected ? frame : 0;
    const base = withPatches(texture.ops ?? [],
                             texture.frame_patches?.[String(frameIndex)]);
    const ops = base.filter((_, index) => !hidden.has(index));
    const copy = { ...texture, ops };
    return renderFiltered(copy, name);
  }

  function opTemplate(kind) {
    if (kind === "paint") {
      return { paint: { shape: { kind: "rect", rect: [8, 8, 56, 56] },
                        fill: { kind: "flat", colour: [64, 64, 64] } } };
    }
    if (kind === "bevel") return { bevel: { strength: 0.06 } };
    if (kind === "bevelTiles") return { bevelTiles: { period: 32, offset_a: 16,
                                                       offset_b: 15, base: 54,
                                                       strength: 1 } };
    if (kind === "gridTiles") return { gridTiles: { period_x: 64, period_y: 32,
                                                     offset_x: 34, offset_y: 19,
                                                     groove_x: 3, groove_y: 4,
                                                     strength: 1 } };
    if (kind === "hexTiles") return { hexTiles: { period_x: 24, period_y: 16,
                                                   offset_x: 0, offset_y: 0,
                                                   groove: 0.6, inner: 1.8,
                                                   outer: 2.9, strength: 1,
                                                   highlight: 1, shadow: 1 } };
    if (kind === "alpha") return { alpha: { index: textureValue?.alpha_index ?? 255,
                                            rects: [] } };
    if (kind === "lines") return { lines: { shade: -22 } };
    if (kind === "grain") return { grain: { amount: 0.01 } };
    if (kind === "blur") return { blur: { radius: 1, passes: 1 } };
    if (kind === "soften") return { soften: { amount: 0.5, passes: 1 } };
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
    if (kind === "shade") return { shade: { amount: 0.55, falloff: 0.62,
                                            power: 1.4, colour: [0, 0, 0],
                                            edge: "top" } };
    if (kind === "glow") return { glow: { radius: 2, amount: 0.5,
                                          colour: [120, 180, 255] } };
    if (kind === "warp") return { warp: { amount: 4, scale: 10, seed: 1 } };
    if (kind === "relief") return { relief: { strength: 1.0, angle: 45 } };
    if (kind === "striate") return { striate: { amount: 10, period: 8, angle: 0,
                                                  scale: 0.4, contrast: 1.0, seed: 1 } };
    if (kind === "rays") return { rays: { count: 16, length: 110, start: 0,
                                          width: 1, colour: [244, 44, 24],
                                          glow: [178, 22, 12], glow_radius: 3.5,
                                          glow_amount: 0.6, branch: 0.5,
                                          jitter: 0.22, falloff: 0.3, seed: 1 } };
    if (kind === "scanlines") return { scanlines: { period: 2, offset: 0,
                                                     amount: 0.14,
                                                     colour: [0, 0, 0] } };
    if (kind === "glitch") return { glitch: { bands: [{ y: 20, height: 4,
                                                        shift: 4 }],
                                              radius: 0,
                                              highlight: [100, 20, 14],
                                              highlight_amount: 0.35 } };
    if (kind === "shadow") return { shadow: { shape: { kind: "rect",
                                                       rect: [10, 10, 54, 54] },
                                              distance: 7, amount: 0.42,
                                              colour: [0, 0, 0] } };
    if (kind === "feather") return { feather: { shape: { kind: "rect",
                                                         rect: [10, 10, 54, 54] },
                                                radius: 1, width: 3,
                                                amount: 0.65 } };
    if (kind === "starfield") return { starfield: { count: 120, seed: 1 } };
    if (kind === "bezel") return { bezel: { strength: 0.14, edge: 2,
                                            highlight: 0.16, highlight2: 0.07,
                                            shadow: 0.08 } };
    if (kind === "source") return { source: { file: "example-source/lq_metal/reference_slat.idx",
                                               width: 64, height: 64 } };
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
    if (kind === "impact") return { impact: { count: 1, size: 8,
                                               seed: Math.floor(Math.random() * 100000) } };
    if (kind === "scratches") return { scratches: { count: 12, length: 16,
                                                    colour: [220, 220, 210], seed: 1 } };
    if (kind === "stains") return { stains: { count: 4, size: 12,
                                              colour: [80, 10, 12], amount: 0.6,
                                              seed: 1 } };
    if (kind === "blood") return { blood: { count: 1, size: 7,
                                            colour: [160, 8, 0],
                                            bright: [200, 8, 0],
                                            dark: [92, 0, 0],
                                            edge: [86, 32, 26], spread: 2.4,
                                            splat: 0.8, droplets: 0.8,
                                            angle: 0, wrap: true, seed: 1 } };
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
    if (kind === "paletteRamp") return { paletteRamp: { start: 0, length: 16,
                                                        normalize: true } };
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
    if (newOpKind === "alpha") {
      viewMask = null;
      paintMode = true;
      paintBits = null;
      showToast("alpha op added — draw the transparent pixels on the canvas", true);
    } else {
      showToast(`${newOpKind} added`, true);
    }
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
      commit({ updates: [[patch.path, value]], insertKeys: patch.inserts,
               coalesceKey: JSON.stringify(patch.path) });
    } else {
      commit({ updates: [[path, value]],
               coalesceKey: JSON.stringify(path) });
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
  $: selectedModified = !!selected && modifiedTextures.has(selected);
  $: namedMaskNames = Object.keys(manifest?.masks ?? {});
  $: maskSummaries = (() => {
    if (!manifest) return [];
    const cw = manifest.canvas?.width ?? 64;
    const ch = manifest.canvas?.height ?? 64;
    return Object.entries(manifest.masks ?? {}).map(([name, def]) => {
      const width = def.width || cw;
      const height = def.height || ch;
      const bits = shapeMask(width, height, { kind: "mask", ref: name },
                             manifest);
      const bitmap = new Uint8Array(bits.length);
      for (let i = 0; i < bits.length; i++) bitmap[i] = bits[i] ? 255 : 0;
      return { name, width, height, bitmap, def };
    });
  })();
  $: selectedMaskInfo = selectedMask
    ? (maskSummaries.find(m => m.name === selectedMask) ?? null) : null;
  $: if (selectedMask && !manifest?.masks?.[selectedMask]) selectedMask = null;
  $: if (manifest && (galleryTab === "masks" || selectedMask)) {
    const counts = new Map();
    const masks = manifest.masks ?? {};
    for (const name of Object.keys(masks)) counts.set(name, 0);
    const closureCache = new Map();
    const closure = (name) => {
      if (closureCache.has(name)) return closureCache.get(name);
      const set = new Set([name]);
      closureCache.set(name, set);
      const def = masks[name];
      if (def?.ref && masks[def.ref]) {
        for (const dep of closure(def.ref)) set.add(dep);
      }
      return set;
    };
    for (const tname of Object.keys(manifest.textures ?? {})) {
      const refs = collectTextureMaskRefs(manifest, tname);
      const used = new Set();
      for (const ref of refs) {
        if (!masks[ref]) continue;
        for (const m of closure(ref)) used.add(m);
      }
      for (const m of used) counts.set(m, (counts.get(m) ?? 0) + 1);
    }
    maskUsageCounts = counts;
  }
  $: maskEditorRefNames = namedMaskNames.filter(n => n !== selectedMask);
  $: maskUseTargets = (() => {
    if (!selectedMask || !manifest) return new Set();
    const affected = new Set([selectedMask]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const [name, def] of Object.entries(manifest.masks ?? {})) {
        if (def?.ref && affected.has(def.ref) && !affected.has(name)) {
          affected.add(name);
          grew = true;
        }
      }
    }
    return affected;
  })();
  $: texturesUsingSelectedMask = (() => {
    if (!selectedMask || !manifest) return [];
    const out = [];
    for (const name of Object.keys(manifest.textures ?? {})) {
      const refs = collectTextureMaskRefs(manifest, name);
      for (const ref of refs) {
        if (maskUseTargets.has(ref)) { out.push(name); break; }
      }
    }
    return out;
  })();
  $: if (!selectedMask && tab === "uses") tab = "inspect";
  $: usableMaskNames = (() => {
    const names = ["@previous", ...namedMaskNames];
    if (manifest && selected) {
      for (const name of collectMaskNames(manifest, selected)) {
        if (!names.includes(name)) names.push(name);
      }
    }
    return names;
  })();
  $: selectedJson = textureValue ? JSON.stringify(textureValue, null, 2) : "";
  $: if (selectedMask && manifest) syncTextureHash(`mask:${selectedMask}`);
  $: if (!selectedMask && selected && manifest) syncTextureHash(selected);
  $: selectedRendered = selected ? rendered[selected] : null;
  $: frameTotal = selectedRendered?.frames.length ?? 1;
  $: meta = textures.find(t => t.name === selected) ?? null;
  $: renderedMasks = selectedRendered?.masks ?? {};
  $: allTopMasks = Object.keys(manifest?.masks ?? {});
  $: usedMaskViewNames = [...new Set([
    ...Object.keys(renderedMasks),
    ...(manifest && selected
      ? [...collectTextureMaskRefs(manifest, selected)] : []),
  ])];
  $: otherMaskViewNames = allTopMasks.filter(n => !usedMaskViewNames.includes(n));
  $: maskViewNames = [...usedMaskViewNames, ...otherMaskViewNames];
  $: if (viewMask && !maskViewNames.includes(viewMask)) viewMask = null;
  $: visibleMasks = maskSummaries
    .map(mask => ({ ...mask, uses: maskUsageCounts.get(mask.name) ?? 0 }))
    .filter(mask => !query
      || mask.name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => {
      if (maskSort === "usage" && b.uses !== a.uses) return b.uses - a.uses;
      if (maskSort === "usageAsc" && b.uses !== a.uses) return a.uses - b.uses;
      return a.name.localeCompare(b.name);
    });
  $: paintWidth = selectedMask ? (selectedMaskInfo?.width ?? 64)
    : (meta?.width ?? 64);
  $: paintHeight = selectedMask ? (selectedMaskInfo?.height ?? 64)
    : (meta?.height ?? 64);
  $: stageWidth = selectedMask ? (selectedMaskInfo?.width ?? 64)
    : (meta?.width ?? 64);
  $: stageHeight = selectedMask ? (selectedMaskInfo?.height ?? 64)
    : (meta?.height ?? 64);
  $: viewMaskBitmap = (() => {
    if (!viewMask || !meta) return null;
    const bitmaps = renderedMasks[viewMask];
    if (bitmaps?.length) {
      return bitmaps[Math.min(frame, bitmaps.length - 1)];
    }
    if (manifest?.masks?.[viewMask]) {
      const bits = shapeMask(meta.width, meta.height,
                             { kind: "mask", ref: viewMask }, manifest);
      const out = new Uint8Array(bits.length);
      for (let i = 0; i < bits.length; i++) out[i] = bits[i] ? 255 : 0;
      return out;
    }
    return null;
  })();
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
  $: activeShape = activeBody?.shape ?? null;
  $: polygonPoints = activeShape?.kind === "polygon"
    ? (previewPoints ?? activeShape.points ?? []) : null;
  $: activeBox = activeShape
    ? shapeBox(activeShape.kind === "polygon" && polygonPoints?.length
        ? { points: polygonPoints } : activeShape)
    : null;
  $: isMask = activeBody?.shape?.kind === "mask";
  $: isAlpha = activeKind === "alpha" && !!activeBody;
  $: activeOrigin = Array.isArray(activeBody?.origin)
    && activeBody.origin.length >= 2
    && activeBody.origin.every(v => typeof v === "number")
    ? [Number(activeBody.origin[0]), Number(activeBody.origin[1])] : null;
  $: if (pointPicker && pointPicker.contextKey !== `${selected}:${selectedOp}:${frame}`) {
    pointPicker = null;
  }
  // mask editing stays single-tile so paint strokes map 1:1 to mask bits
  $: tileReps = tiled && !selectedMask && !viewMask
    && !(paintMode && (isMask || isAlpha)) ? 3 : 1;
  $: paintKey = `${selected}:${frame}:${selectedOp}`;
  $: if (paintKey) { paintBits = null; previewPoints = null; } // different op/mask
  $: if (selectedMask) { paintBits = null; }
  $: if (!isMask && !isAlpha && !selectedMask) { paintMode = false; }
  $: if ((isMask || isAlpha || selectedMask) && paintMode) {
    paintBits = null;
    ensurePaintBits();
  }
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

  function canvasPoint(event) {
    const box = document.querySelector(".canvas").getBoundingClientRect();
    const width = meta?.width ?? 64;
    const height = meta?.height ?? 64;
    const reps = Math.max(1, tileReps || 1);
    let x = (event.clientX - box.left) / (box.width / reps) * width;
    let y = (event.clientY - box.top) / (box.height / reps) * height;
    if (reps > 1) {
      x = ((x % width) + width) % width;
      y = ((y % height) + height) % height;
    }
    return [
      Math.max(0, Math.min(width, x)),
      Math.max(0, Math.min(height, y)),
    ];
  }

  function startPointDrag(event, index) {
    if (!shapePath || !polygonPoints) return;
    event.preventDefault();
    event.stopPropagation();
    const [px, py] = polygonPoints[index];
    const [x, y] = canvasPoint(event);
    drag = { mode: "point", index, points: polygonPoints.map(p => [...p]),
             offset: [px - x, py - y] };
    previewPoints = polygonPoints.map(p => [...p]);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", endDrag);
  }

  function startDrag(event, mode, handle) {
    if (!shapeRect && !activeBox) return;
    event.preventDefault();
    event.stopPropagation();
    const [startX, startY] = canvasPoint(event);
    const base = shapeRect ?? activeBox;
    drag = { mode: shapeRect ? mode : (mode === "resize" ? "scale" : "translate"),
             handle, start: [startX, startY], rect: [...base] };
    previewRect = [...base];
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", endDrag);
  }

  function onMove(event) {
    if (!drag) return;
    const width = meta?.width ?? 64;
    const height = meta?.height ?? 64;
    const [x, y] = canvasPoint(event);
    if (drag.mode === "point") {
      const px = Math.max(0, Math.min(width,
        Math.round(x + drag.offset[0])));
      const py = Math.max(0, Math.min(height,
        Math.round(y + drag.offset[1])));
      previewPoints = drag.points.map((point, i) =>
        i === drag.index ? [px, py] : point);
      return;
    }
    const dx = Math.round(x - drag.start[0]);
    const dy = Math.round(y - drag.start[1]);
    let [x0, y0, x1, y1] = drag.rect;
    if (drag.mode === "move" || drag.mode === "translate") {
      x0 += dx; x1 += dx; y0 += dy; y1 += dy;
      if (x0 < 0) { x1 -= x0; x0 = 0; }
      if (y0 < 0) { y1 -= y0; y0 = 0; }
      if (x1 > width) { x0 -= x1 - width; x1 = width; }
      if (y1 > height) { y0 -= y1 - height; y1 = height; }
    } else if (drag.mode === "scale") {
      const [bx0, by0, bx1, by1] = drag.rect;
      x0 = bx0; y0 = by0; x1 = bx1; y1 = by1;
      if (drag.handle.includes("w")) x0 = Math.max(0, Math.min(bx1 - 2, bx0 + dx));
      if (drag.handle.includes("e")) x1 = Math.min(width, Math.max(bx0 + 2, bx1 + dx));
      if (drag.handle.includes("n")) y0 = Math.max(0, Math.min(by1 - 2, by0 + dy));
      if (drag.handle.includes("s")) y1 = Math.min(height, Math.max(by0 + 2, by1 + dy));
    } else {
      if (drag.handle.includes("w")) x0 = Math.max(0, Math.min(x1 - 1, x0 + dx));
      if (drag.handle.includes("e")) x1 = Math.min(width, Math.max(x0 + 1, x1 + dx));
      if (drag.handle.includes("n")) y0 = Math.max(0, Math.min(y1 - 1, y0 + dy));
      if (drag.handle.includes("s")) y1 = Math.min(height, Math.max(y0 + 1, y1 + dy));
    }
    previewRect = [x0, y0, x1, y1];
  }

  function endDrag() {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", endDrag);
    const rect = previewRect;
    const points = previewPoints;
    const before = drag?.rect;
    const mode = drag?.mode;
    const pointDrag = mode === "point" ? drag : null;
    drag = null;
    previewRect = null;
    previewPoints = null;
    if (pointDrag) {
      if (!shapePath || !points) return;
      const moved = points.some((p, i) => p[0] !== pointDrag.points[i][0]
        || p[1] !== pointDrag.points[i][1]);
      if (moved) setValue([...shapePath, "points"], points);
      return;
    }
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

<div class="app" style={`--sidebar:${sidebarWidth}px`}>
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
      <input type="text" bind:value={query} placeholder="filter textures / masks…"
             spellcheck="false" />
    </div>
    <div class="gallerytabs">
      <button class:active={galleryTab === "textures"}
              onclick={() => (galleryTab = "textures")}>
        textures <span>{textures.length}</span>
      </button>
      <button class:active={galleryTab === "masks"}
              onclick={() => (galleryTab = "masks")}>
        masks <span>{maskSummaries.length}</span>
      </button>
    </div>
    {#if galleryTab === "masks"}
      <div class="sortrow">
        <label>sort
          <select bind:value={maskSort}>
            <option value="name">name</option>
            <option value="usage">most used</option>
            <option value="usageAsc">least used</option>
          </select>
        </label>
      </div>
    {/if}
    <div class="list">
      {#if galleryTab === "textures"}
        {#each visibleTextures as texture (texture.name)}
          <button class:active={!selectedMask && texture.name === selected}
                  class:modified={modifiedTextures.has(texture.name)}
                  onclick={() => select(texture.name)}
                  onpointerenter={() => (hovered = texture.name)}
                  onpointerleave={() => (hovered = null)}>
            {#if rendered[texture.name]}
              <Thumb rendered={rendered[texture.name]} {table} cssSize={40}
                     play={hovered === texture.name} />
            {/if}
            <span class:modified={modifiedTextures.has(texture.name)}
                  title={modifiedTextures.has(texture.name)
                    ? "modified — local unsaved changes" : null}>{texture.name}</span>
            <em class:virtual={texture.virtual}
                title={texture.virtual
                  ? "definition-only: previewed here, not rendered in output"
                  : null}>{texture.virtual ? "virtual" : `${texture.frames}f`}</em>
          </button>
        {/each}
      {:else}
        {#each visibleMasks as mask (mask.name)}
          <button class:active={selectedMask === mask.name}
                  title={`${mask.name} · used by ${mask.uses} texture${mask.uses === 1 ? "" : "s"}`}
                  onclick={() => selectMask(mask.name)}>
            <MaskCanvas bitmap={mask.bitmap} width={mask.width}
                        height={mask.height} zoom={1} cssSize={40} />
            <span>{mask.name}</span>
            <em class="uses">{mask.uses} {mask.uses === 1 ? "use" : "uses"}</em>
          </button>
        {/each}
        {#if !visibleMasks.length}
          <p class="muted emptylist">no named masks</p>
        {/if}
      {/if}
    </div>
  </aside>

  <div class="resizer" class:dragging={resizingSidebar}
       role="separator" aria-orientation="vertical"
       aria-label="resize texture sidebar"
       title="drag to resize sidebar · double-click to reset"
       onpointerdown={beginSidebarResize}
       ondblclick={resetSidebarWidth}></div>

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
      <span class="muted">{stageWidth}×{stageHeight}</span>
      <span class="seg tileview" title="repeat the rendered texture 3×3 to check tiling">
        <span class="muted">tile</span>
        <button class:on={tileReps > 1}
                disabled={!!selectedMask || !!viewMask}
                onclick={() => setTiled(!tiled)}
                title="toggle a 3×3 tiled preview">3×3</button>
      </span>
      {#if !selectedMask && meta?.alphaIndex != null}
        <span class="badge">alpha {meta.alphaIndex}</span>
      {/if}
      {#if maskViewNames.length && !selectedMask}
        <label class="maskview">view
          <select value={viewMask ?? ""}
                  onchange={(e) => setViewMask(e.currentTarget.value)}>
            <option value="">texture</option>
            {#if usedMaskViewNames.length}
              <optgroup label="used by this texture">
                {#each usedMaskViewNames as name}
                  <option value={name}>{name}</option>
                {/each}
              </optgroup>
            {/if}
            {#if otherMaskViewNames.length}
              <optgroup label="other manifest masks">
                {#each otherMaskViewNames as name}
                  <option value={name}>{name}</option>
                {/each}
              </optgroup>
            {/if}
          </select>
        </label>
      {/if}
      {#if (isMask || isAlpha) && !selectedMask}
        <button class="icon" class:active={paintMode}
                onclick={() => { viewMask = null; paintMode = !paintMode; paintBits = null; }}
                title={isAlpha ? "draw the alpha mask" : "paint the mask"}>
          {isAlpha ? "draw alpha" : "paint"}</button>
        {#if paintMode}
          <label class="brush">brush
            <input type="range" min="1" max="12" bind:value={brush} />
            <span class="muted">{brush}</span>
          </label>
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
              title={canUndo
                ? `undo ${past[past.length - 1].label} (⌘Z) — ${past.length} step(s)`
                : "undo (⌘Z)"}>↶ undo</button>
      <button class="icon" onclick={redo} disabled={!canRedo}
              title={canRedo
                ? `redo ${future[future.length - 1].label} (⇧⌘Z) — ${future.length} step(s)`
                : "redo (⇧⌘Z)"}>redo ↷</button>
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
        <button class="icon" onclick={saveManifest}
                disabled={saving || (!staticMode && !selectedMask
                  && modifiedTextures.size > 0 && !selectedModified)}
                title={staticMode
                  ? "download manifest.json5"
                  : selectedMask
                    ? "save the manifest file (including mask edits) on disk"
                    : selectedModified
                      ? `save texture ${selected} to the manifest file on disk`
                      : modifiedTextures.size > 0
                        ? "select a modified texture to save it"
                        : "save the manifest file on disk"}>
          {saving ? "saving…" : staticMode ? "download"
            : selectedMask ? "save all" : selectedModified ? "save texture" : "save"}
        </button>
        {#if !staticMode}
          <button class="icon" onclick={download}
                  title="download a copy of manifest.json5">download</button>
        {/if}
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
      {#if selectedMask && selectedMaskInfo}
        <div class="canvas viewingmask"
             style={`width:${selectedMaskInfo.width * zoom}px;height:${selectedMaskInfo.height * zoom}px`}>
          <MaskCanvas bitmap={selectedMaskInfo.bitmap}
                      width={selectedMaskInfo.width}
                      height={selectedMaskInfo.height} {zoom} />
          {#if paintMode}
            <canvas bind:this={paintCanvas} class="paintlayer"
                    style={`width:${selectedMaskInfo.width * zoom}px;height:${selectedMaskInfo.height * zoom}px`}
                    onpointerdown={beginPaint}
                    oncontextmenu={(e) => e.preventDefault()}></canvas>
          {/if}
        </div>
        {#if paintMode}
          <div class="painthint">left-drag paints · right-drag erases · brush {brush}</div>
        {:else}
          <div class="painthint">mask: {selectedMask} · black / white</div>
        {/if}
        <div class="hud">
          mask: {selectedMask} · {selectedMaskInfo.width}×{selectedMaskInfo.height}
        </div>
      {:else if selected && rendered[selected]}
        <div class="canvas" class:painting={paintMode && (isMask || isAlpha)}
             class:viewingmask={!!viewMask}
             class:tiled={tileReps > 1}
             style={`width:${meta.width * zoom * tileReps}px;height:${meta.height * zoom * tileReps}px`}>
          {#if viewMask && viewMaskBitmap}
            <MaskCanvas bitmap={viewMaskBitmap} width={meta.width}
                        height={meta.height} {zoom} />
          {:else}
            <TextureCanvas rendered={rendered[selected]} {table} {frame}
                           {zoom} reps={tileReps} />
            {#if activeOrigin}
              {#each Array(tileReps) as _, ty}
                {#each Array(tileReps) as _, tx}
                  <svg class="origin-marker" class:picking={!!pointPicker}
                       aria-hidden="true"
                       style={`left:${(tx * meta.width + activeOrigin[0] + 0.5) * zoom}px;top:${(ty * meta.height + activeOrigin[1] + 0.5) * zoom}px`}
                       viewBox="-10 -10 20 20">
                    <circle cx="0" cy="0" r="4.2" />
                    <line x1="-9" y1="0" x2="9" y2="0" />
                    <line x1="0" y1="-9" x2="0" y2="9" />
                  </svg>
                {/each}
              {/each}
            {/if}
            {#if paintMode && (isMask || isAlpha)}
              <canvas bind:this={paintCanvas} class="paintlayer"
                      style={`width:${meta.width * zoom}px;height:${meta.height * zoom}px`}
                      onpointerdown={beginPaint}
                      oncontextmenu={(e) => e.preventDefault()}></canvas>
            {/if}
            {#if activeBox || shapeRect}
              {@const rect = previewRect ?? shapeRect ?? activeBox}
              {#each Array(tileReps) as _, ty}
                {#each Array(tileReps) as _, tx}
                  <svg class={`overlay mode-${overlayMode}`}
                       style={`inset:auto;left:${tx * meta.width * zoom}px;top:${ty * meta.height * zoom}px;width:${meta.width * zoom}px;height:${meta.height * zoom}px`}
                       viewBox={`0 0 ${meta.width} ${meta.height}`}
                       preserveAspectRatio="none">
                    <rect class="shape" class:static={!shapeRect}
                          x={rect[0]} y={rect[1]}
                          width={rect[2] - rect[0]} height={rect[3] - rect[1]}
                          onpointerdown={(e) => startDrag(e, "move")} />
                    {#if polygonPoints?.length}
                      <polygon class="polyoutline"
                               points={polygonPoints.map(p => `${p[0]},${p[1]}`).join(" ")} />
                    {/if}
                    {#each ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as handle}
                      {@const hx = handle.includes("w") ? rect[0] : handle.includes("e") ? rect[2] : (rect[0] + rect[2]) / 2}
                      {@const hy = handle.includes("n") ? rect[1] : handle.includes("s") ? rect[3] : (rect[1] + rect[3]) / 2}
                      <rect class="handle" x={hx - 1.2} y={hy - 1.2} width="2.4" height="2.4"
                            onpointerdown={(e) => startDrag(e, "resize", handle)} />
                    {/each}
                    {#if polygonPoints?.length}
                      {#each polygonPoints as point, index}
                        <circle class="vertex"
                                class:active={drag?.mode === "point" && drag.index === index}
                                cx={point[0]} cy={point[1]} r="1.25"
                                onpointerdown={(e) => startPointDrag(e, index)}>
                          <title>point {index}: {point[0]}, {point[1]} — drag to reshape</title>
                        </circle>
                      {/each}
                    {/if}
                  </svg>
                {/each}
              {/each}
            {/if}
            {#if pickColour || pickAlphaColour || pointPicker}
              <div class="picklayer"
                   title={pointPicker
                     ? "click the texture to set the position"
                     : pickAlphaColour
                       ? "click a pixel to make its colour transparent"
                       : "click a pixel to make a mask from its colour"}
                   onpointerdown={pointPicker
                     ? pickCanvasPoint
                     : pickAlphaColour ? pickAlphaPixel : pickPixel}></div>
            {/if}
          {/if}
        </div>
        {#if viewMask}
          <div class="painthint">mask view: {viewMask} · black / white</div>
        {:else if pointPicker}
          <div class="painthint">click the texture to set the position · esc cancels</div>
        {:else if pickColour}
          <div class="painthint">click a pixel · esc cancels</div>
        {:else if pickAlphaColour}
          <div class="painthint">click a pixel to key its colour out · esc cancels</div>
        {:else if paintMode && isAlpha}
          <div class="painthint">left-drag marks transparent · right-drag restores · brush {brush}</div>
        {:else if paintMode && isMask}
          <div class="painthint">left-drag paints · right-drag erases · brush {brush}</div>
        {/if}
        {#if selectedOp !== null && !viewMask}
          <button class="clearsel" onclick={clearSelection}
                  title="deselect the current op">clear selection</button>
        {/if}
        <div class="hud">
          {#if viewMask}
            mask: {viewMask} · {meta.width}×{meta.height}
            ({frame + 1}/{frameTotal})
          {:else if drag?.mode === "point" && previewPoints?.[drag.index]}
            {@const point = previewPoints[drag.index]}
            point {drag.index}: {point[0]}, {point[1]}
          {:else if shapeRect || activeBox}
            {@const rect = previewRect ?? shapeRect ?? activeBox}
            {rect[0]},{rect[1]} → {rect[2]},{rect[3]}
            ({rect[2] - rect[0]}×{rect[3] - rect[1]})
            {#if polygonPoints?.length}
              <span class="muted">· drag points to reshape</span>
            {:else if !shapeRect}
              <span class="muted">· drag to move</span>
            {/if}
          {:else}
            no shape on this op
          {/if}
        </div>
      {/if}
    </div>

    {#if !selectedMask}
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
    {/if}
  </main>

  <aside class="inspector">
    <div class="tabs">
      <button class:active={tab === "inspect"} onclick={() => (tab = "inspect")}>inspect</button>
      <button class:active={tab === "verify"} onclick={() => (tab = "verify")}>verify</button>
      <button class:active={tab === "advanced"} onclick={() => (tab = "advanced")}>advanced</button>
      {#if selectedMask}
        <button class:active={tab === "uses"} onclick={() => (tab = "uses")}>
          used by ({texturesUsingSelectedMask.length})
        </button>
      {/if}
    </div>

    {#if tab === "uses" && selectedMask}
      <section class="maskuses">
        <p class="muted">
          Textures referencing <b>{selectedMask}</b> (directly, through a
          composite mask, or via a reference op). Thumbnails update live when
          the mask changes.
        </p>
        {#if !texturesUsingSelectedMask.length}
          <p class="muted">No textures use this mask yet.</p>
        {:else}
          <div class="usagegrid">
            {#each texturesUsingSelectedMask as name (name)}
              {@const info = textures.find(t => t.name === name)}
              <button class="usagecard"
                      title={`open texture ${name}`}
                      onclick={() => {
                        select(name);
                        galleryTab = "textures";
                        tab = "inspect";
                      }}
                      onpointerenter={() => (hovered = name)}
                      onpointerleave={() => (hovered = null)}>
                {#if rendered[name]}
                  <Thumb rendered={rendered[name]} {table} cssSize={104}
                         play={hovered === name} />
                {/if}
                <span class="usagename">{name}</span>
                <em class:virtual={info?.virtual}>
                  {info?.virtual ? "virtual" : `${info?.frames ?? 1}f`}
                </em>
              </button>
            {/each}
          </div>
        {/if}
      </section>
    {:else if tab === "verify"}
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
        <h2>selected texture JSON</h2>
        {#if selected && textureValue}
          <div class="rawhead">
            <span class="muted">{selected}</span>
            <button onclick={copySelectedJson} disabled={!selectedJson}>copy</button>
          </div>
          <pre class="rawjson">{selectedJson}</pre>
        {:else}
          <p class="muted">no texture selected</p>
        {/if}

        <h2>import texture</h2>
        <p class="muted">
          Paste a texture entry, a docs playground entry
          (<code>&#123;"key", "tex"&#125;</code>) or a manifest snippet with
          <code>textures</code>.
        </p>
        <textarea bind:value={importText} spellcheck="false"
                  placeholder={'{\n  "ops": [ … ]\n}'}></textarea>
        <input class="importname" type="text" bind:value={importName}
               placeholder="name override (replaces existing texture)" spellcheck="false" />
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
    {:else if selectedMask && selectedMaskInfo}
      <h2>
        {selectedMask}
        <span class="muted maskkind">reusable mask</span>
      </h2>
      <p class="muted hintline">
        {selectedMaskInfo.width}×{selectedMaskInfo.height} ·
        edits update every texture using this mask
      </p>
      <section class="masktools">
        <div class="maskhead">mask tools</div>
        <div class="maskrow">
          <button class:on={paintMode} onclick={togglePaint}>
            {paintMode ? "stop painting" : "paint mask"}
          </button>
          <button onclick={clearMask}>clear</button>
        </div>
        <label class="brushrow">brush
          <input type="range" min="1" max="12" bind:value={brush} />
          <span class="muted">{brush}</span>
        </label>
        <p class="muted hintline">
          left-drag draws · right-drag (or alt-drag) erases · saves into
          <code>masks.{selectedMask}.bits</code>
        </p>
      </section>
      <section class="maskfields">
        {#each Object.entries(manifest.masks[selectedMask] ?? {}) as [key, value]}
          <ValueField label={key} path={["masks", selectedMask]}
                      {setValue} {setMany}
                      palette={{ colours: table.colours, bits: table.bits }}
                      maskNames={usableMaskNames}
                      namedMaskNames={maskEditorRefNames}
                      value={value}
                      childPath={["masks", selectedMask, key]} />
        {/each}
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
                  title="discard this frame's copy and share the base op again">
            revert op
          </button>
          <button onclick={applyOpToShared} disabled={!isSelectedOpLocal}
                  title="write the selected op's current values into the shared ops, so every frame gets this edit">
            apply to shared
          </button>
        </div>
        <label class="sharedtoggle" class:on={editSharedOps && !frameLocal}
               title={frameLocal
                 ? "revert to shared first to edit the shared ops"
                 : "parameter edits change the shared op instead of copying it to this frame"}>
          <input type="checkbox" checked={editSharedOps}
                 disabled={frameLocal}
                 onchange={(e) => setEditSharedOps(e.currentTarget.checked)} />
          edit shared op
          <span class="muted">
            {frameLocal ? "revert to shared first"
              : editSharedOps ? "edits apply to every shared frame"
              : "edits copy just this op locally"}
          </span>
        </label>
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
                        remapHiddenForCurrent(set => remapAfterMove(set, from, index));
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
            {#each OPS as kind}
              <option value={kind}>{kind === "paletteShift" ? "palette shift"
                : kind === "paletteRamp" ? "palette ramp" : kind}</option>
            {/each}
          </select>
          <button onclick={() => addOp()}>+ op</button>
          <button onclick={addMaskOp} title="add a paintable mask layer">+ mask</button>
          <button class:on={pickColour} onclick={togglePickColour}
                  title="click a pixel to turn every pixel of its colour into a mask layer">
            mask from colour
          </button>
          <button class:on={pickAlphaColour} onclick={togglePickAlphaColour}
                  title="click a pixel to make every pixel of its colour transparent in an alpha op">
            alpha from colour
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
              <button onclick={clearMask}>clear</button>
              <button onclick={saveMaskAsNamed}
                      title="save this mask to top-level masks for reuse">save as reusable</button>
            </div>
            <label class="brushrow">brush
              <input type="range" min="1" max="12" bind:value={brush} />
              <span class="muted">{brush}</span>
            </label>
            <p class="muted hintline">
              left-drag draws · right-drag (or alt-drag) erases · one undo per
              stroke
            </p>
          </section>
        {/if}

        {#if isAlpha}
          <section class="masktools">
            <div class="maskhead">alpha mask</div>
            <div class="maskrow">
              <button class:on={paintMode} onclick={togglePaint}>
                {paintMode ? "stop drawing" : "draw alpha"}
              </button>
              <button onclick={clearMask}>clear</button>
            </div>
            <label class="brushrow">brush
              <input type="range" min="1" max="12" bind:value={brush} />
              <span class="muted">{brush}</span>
            </label>
            <p class="muted hintline">
              left-drag makes pixels transparent · right-drag (or alt-drag)
              restores them · {activeBody?.rects?.length ?? 0} rect(s) in
              <code>alpha.rects</code>
            </p>
          </section>
        {/if}

        {#if activeOps[selectedOp]}
          <OpEditor op={activeOps[selectedOp]}
                    path={[...opsPath, selectedOp]}
                    {setValue} {setMany} setName={setOpName}
                    textureNames={Object.keys(manifest?.textures ?? {})}
                    maskNames={usableMaskNames}
                    namedMaskNames={namedMaskNames}
                    pickPointKey={pointPicker?.pathKey ?? null}
                    {requestPointPick}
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
    --sidebar: 220px;
    display: grid;
    grid-template-columns: var(--sidebar) 7px minmax(0, 1fr) 380px;
    height: 100vh;
    font: 13px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace;
    background: #0d1014;
    color: #d8dde4;
  }
  aside { overflow: auto; }
  .gallery { border-right: 0; }
  .resizer {
    cursor: col-resize; touch-action: none; background: #10151a;
    border-left: 1px solid #1e242c; border-right: 1px solid #1e242c;
  }
  .resizer:hover, .resizer.dragging { background: #4a90d9; }
  .gallery header { padding: 10px 12px; border-bottom: 1px solid #1e242c; }
  .title { color: #9fd0ff; font-weight: 600; }
  .path { color: #b9c4d0; font-size: 11px; }
  .hash { color: #55606d; font-size: 10px; }
  .search { padding: 6px 10px; border-bottom: 1px solid #161b21; }
  .search input { width: 100%; background: #121821; color: #e6ebf2;
                  border: 1px solid #2b3542; border-radius: 4px;
                  padding: 2px 6px; font: inherit; }
  .gallerytabs { display: flex; gap: 4px; padding: 6px 10px;
                 border-bottom: 1px solid #161b21; }
  .gallerytabs button { flex: 1; background: #121821; color: #9aa4b2;
                        border: 1px solid #232c36; border-radius: 4px;
                        padding: 1px 6px; font: 11px/1.7 inherit; cursor: pointer; }
  .gallerytabs button.active { border-color: #4a90d9; color: #e6ebf2;
                               background: #16202b; }
  .gallerytabs button span { color: #6f7a87; }
  .sortrow { display: flex; align-items: center; justify-content: flex-end;
             padding: 4px 10px; border-bottom: 1px solid #161b21; }
  .sortrow label { display: flex; align-items: center; gap: 5px;
                   font-size: 11px; color: #7f8894; }
  .sortrow select { background: #121821; color: #e6ebf2;
                    border: 1px solid #2b3542; border-radius: 4px;
                    font: inherit; padding: 1px 4px; }
  .list button > span { min-width: 0; overflow: hidden; text-overflow: ellipsis;
                        white-space: nowrap; }
  .list em.uses { color: #9fd0ff; }
  .emptylist { padding: 8px 10px; }
  .maskkind { font-size: 10px; font-weight: normal; margin-left: 4px; }
  .maskfields { display: flex; flex-direction: column; gap: 4px;
                margin-top: 8px; }
  .list { display: flex; flex-direction: column; }
  .list button {
    display: grid; grid-template-columns: 40px 1fr auto; align-items: center;
    gap: 8px; padding: 6px 10px; background: transparent; border: 0;
    border-bottom: 1px solid #161b21; color: inherit; font: inherit;
    cursor: pointer; text-align: left;
  }
  .list button:hover { background: #121821; }
  .list button.active { background: #16202b; box-shadow: inset 3px 0 #4a90d9; }
  .list span.modified { color: #f0c274; font-style: italic; }
  .list :global(canvas) { background: #000; }
  .list em { color: #6f7a87; font-style: normal; font-size: 11px; }
  .list em.virtual { color: #ffca7a; }

  main { display: flex; flex-direction: column; min-width: 0; padding: 10px 14px; gap: 10px; }
  .toolbar { display: flex; align-items: center; gap: 10px; color: #9aa4b2;
             flex-wrap: wrap; row-gap: 6px; min-width: 0; }
  .toolbar .spacer { flex: 1; }
  .maskview { display: flex; align-items: center; gap: 5px; font-size: 11px;
              color: #7f8894; }
  .maskview select { background: #121821; color: #e6ebf2;
                    border: 1px solid #2b3542; border-radius: 4px;
                    font: inherit; padding: 1px 4px; max-width: 160px; }
  .badge { background: #1b2631; border-radius: 3px; padding: 0 6px; color: #9fd0ff; }
  .badge.client { background: #17301d; color: #8fe0a0; }
  .badge.warn { background: #3a2a12; color: #f0c274; }
  .docs { color: #7cc4ff; text-decoration: none; font-size: 12px; }
  .hint { font-size: 11px; }

  /* narrow screens: panes stack, the gallery becomes a horizontal strip */
  @media (max-width: 1000px) {
    .app { grid-template-columns: 1fr; height: auto; min-height: 100vh; }
    .resizer { display: none; }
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
  .toast { position: fixed; right: auto; bottom: 66px;
           left: calc(var(--sidebar) + 7px + (100vw - var(--sidebar) - 7px - 380px) / 2);
           transform: translateX(-50%);
           background: #16202b; border: 1px solid #2b3542; border-radius: 6px;
           padding: 6px 12px; display: flex; gap: 10px; align-items: center;
           box-shadow: 0 6px 20px #0008; z-index: 10;
           pointer-events: none; white-space: nowrap; }
  .toast button { background: #223040; color: #cfe0f0; border: 1px solid #3a4a5c;
                  border-radius: 4px; padding: 1px 8px; font: inherit;
                  cursor: pointer; pointer-events: auto; }
  @media (max-width: 1000px) {
    .toast { left: 50%; bottom: 72px; }
  }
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
  .framerow { display: flex; gap: 6px; flex-wrap: wrap; }
  .sharedtoggle { display: flex; align-items: center; gap: 6px; font-size: 11px;
                  color: #b9c4d0; cursor: pointer; }
  .sharedtoggle.on { color: #bfe08a; }
  .sharedtoggle input { width: auto; accent-color: #6f9a4a; }
  .sharedtoggle .muted { margin-left: auto; font-size: 10px; }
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
  .overlay .polyoutline { fill: rgba(74, 144, 217, .06); stroke: #7cc4ff;
                          stroke-width: 0.5; stroke-dasharray: 1.4 1;
                          pointer-events: none; }
  .overlay .vertex { fill: #ffca7a; stroke: #1b222a; stroke-width: 0.4;
                     cursor: grab; }
  .overlay .vertex:hover, .overlay .vertex.active { fill: #fff; stroke: #4a90d9;
                                                    stroke-width: 0.6;
                                                    cursor: grabbing; }
  .origin-marker { position: absolute; width: 22px; height: 22px;
                   transform: translate(-50%, -50%); pointer-events: none;
                   z-index: 3; overflow: visible; }
  .origin-marker circle { fill: rgba(10, 15, 22, .62); stroke: #ffca7a;
                          stroke-width: 1.4; }
  .origin-marker line { stroke: #ffca7a; stroke-width: 1.4;
                        stroke-linecap: round; }
  .origin-marker.picking circle, .origin-marker.picking line {
    stroke: #9fd0ff;
  }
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
  .maskuses { display: flex; flex-direction: column; gap: 8px; }
  .usagegrid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
               gap: 8px; }
  .usagecard { display: flex; flex-direction: column; align-items: center;
               gap: 4px; padding: 8px 6px; background: #121821;
               border: 1px solid #232c36; border-radius: 6px;
               color: #d8dde4; font: inherit; cursor: pointer;
               text-align: center; min-width: 0; }
  .usagecard:hover { border-color: #4a90d9; background: #16202b; }
  .usagecard :global(canvas) { background: #000; }
  .usagename { font-size: 11px; max-width: 100%; overflow: hidden;
               text-overflow: ellipsis; white-space: nowrap; }
  .usagecard em { font-style: normal; font-size: 10px; color: #6f7a87; }
  .usagecard em.virtual { color: #ffca7a; }
  .verdict { font-weight: 600; }
  .problems { margin: 0; padding-left: 16px; color: #ffb4b4; font-size: 11px; }

  .advanced { display: flex; flex-direction: column; gap: 8px; }
  .advanced textarea {
    min-height: 180px; resize: vertical;
    font: 11px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace;
    background: #121821; color: #e6ebf2; border: 1px solid #2b3542;
    border-radius: 4px; padding: 6px;
  }
  .rawhead { display: flex; align-items: center; justify-content: space-between;
             gap: 8px; }
  .rawjson {
    margin: 0; padding: 8px; max-height: 320px; overflow: auto;
    background: #121821; border: 1px solid #2b3542; border-radius: 4px;
    color: #cfe0f0; font: 11px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace;
    white-space: pre; tab-size: 2;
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
