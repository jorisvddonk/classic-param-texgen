<script>
  import { onMount, onDestroy } from "svelte";
  import OpEditor from "./OpEditor.svelte";
  import TextureCanvas from "./TextureCanvas.svelte";
  import { css, nearest } from "./fields.js";
  import { parseManifest, tableFromBytes, renderAll, sha256 } from "./engine/index";

  let manifestText = "";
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

  let golden = null;
  let verifyResult = null;
  let verifying = false;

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

  async function loadAll(keepSelection) {
    const meta = await fetchManifest();
    const paletteBytes = await fetch(meta.paletteURL).then(r => r.arrayBuffer());
    manifestText = meta.text;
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

  function build(text) {
    manifest = parseManifest(text);
    const started = performance.now();
    rendered = renderAll(manifest, table);
    renderMs = performance.now() - started;
    textures = Object.values(rendered).map(r => ({
      name: r.name, width: r.width, height: r.height,
      frames: r.frames.length, alphaIndex: r.alphaIndex,
    }));
    if (!selected || !rendered[selected]) selected = textures[0]?.name ?? null;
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

  function select(name) {
    selected = name;
    frame = 0;
    selectedOp = 0;
    stop();
  }

  async function commit(payload) {
    if (staticMode) {
      status = "static bundle: editing disabled";
      setTimeout(() => (status = ""), 1600);
      return;
    }
    busy = true;
    error = "";
    status = "";
    // optimistic local edit: the preview must not wait for the server, which
    // has a multi-megabyte file to parse and write
    let optimistic = false;
    if (payload.updates && applyLocally(payload.updates)) {
      try {
        const one = renderOne(selected);
        rendered = { ...rendered, [selected]: one };
        optimistic = true;
        status = "saving…";
      } catch (e) {
        optimistic = false;
      }
    }
    try {
      const res = await api("/api/edit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      manifestText = body.text;
      hash = body.hash;
      const started = performance.now();
      // the optimistically-rendered preview is already on screen; now adopt
      // the server's text so the parsed manifest matches the file exactly
      manifest = parseManifest(manifestText);
      try {
        const one = renderOne(selected);
        rendered = { ...rendered, [selected]: one };
        textures = textures.map(t => t.name === selected
          ? { name: one.name, width: one.width, height: one.height,
              frames: one.frames.length, alphaIndex: one.alphaIndex }
          : t);
      } catch (e) {
        console.warn("re-render after save failed", e);
      }
      renderMs = performance.now() - started;
      status = "saved";
      setTimeout(() => (status = ""), 1500);
    } catch (e) {
      error = String(e);
      await loadAll(true).catch(() => {});
    } finally {
      busy = false;
    }
  }

  function applyLocally(updates) {
    try {
      for (const [path, value] of updates) {
        let node = manifest;
        for (let i = 0; i < path.length - 1; i++) node = node[path[i]];
        node[path[path.length - 1]] = value;
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function renderOne(name) {
    const one = renderAll({ ...manifest, textures: { [name]: manifest.textures[name] } },
                          table);
    return one[name];
  }

  function setValue(path, value) { commit({ updates: [[path, value]] }); }
  function insertOp(path, index, value) { commit({ inserts: [[path, index, value]] }); }
  function deleteOp(path, index) { commit({ deletes: [[path, index]] }); }

  $: textureValue = manifest && selected ? manifest.textures[selected] : null;
  $: rootPath = ["textures", selected];
  $: activeOp = textureValue?.ops?.[selectedOp] ?? null;
  $: activeKind = activeOp && typeof activeOp === "object" ? Object.keys(activeOp)[0] : null;
  $: activeBody = activeOp && activeKind ? activeOp[activeKind] : null;
  $: shapePath = activeBody?.shape
    ? [...rootPath, "ops", selectedOp, activeKind, "shape"] : null;
  $: shapeRect = activeBody?.shape?.rect ?? null;
  $: if (textureValue && selectedOp >= (textureValue.ops?.length ?? 0)) {
    selectedOp = Math.max(0, (textureValue.ops?.length ?? 1) - 1);
  }

  function opKind(op) {
    return op && typeof op === "object" ? Object.keys(op)[0] : "?";
  }

  function opLabel(op) {
    const kind = opKind(op);
    if (kind === "paint") {
      const p = op.paint ?? {};
      const shape = p.shape?.kind ?? "?";
      const content = p.content?.kind;
      return content && content !== "none"
        ? `paint · ${shape} · ${content}` : `paint · ${shape}`;
    }
    return kind;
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
  function startDrag(event, mode, handle) {
    if (!shapeRect) return;
    event.preventDefault();
    event.stopPropagation();
    const box = document.querySelector(".canvas").getBoundingClientRect();
    const startX = (event.clientX - box.left) / box.width * 64;
    const startY = (event.clientY - box.top) / box.height * 64;
    drag = { mode, handle, start: [startX, startY], rect: [...shapeRect] };
    previewRect = [...shapeRect];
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
    if (drag.mode === "move") {
      x0 += dx; x1 += dx; y0 += dy; y1 += dy;
      if (x0 < 0) { x1 -= x0; x0 = 0; }
      if (y0 < 0) { y1 -= y0; y0 = 0; }
      if (x1 > 64) { x0 -= x1 - 64; x1 = 64; }
      if (y1 > 64) { y0 -= y1 - 64; y1 = 64; }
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
    drag = null;
    previewRect = null;
    if (!rect || !before || !shapePath) return;
    if (rect.some((v, i) => v !== before[i])) setValue([...shapePath, "rect"], rect);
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
      <div class="path">{manifest?.name} · {textures.length} textures</div>
      <div class="hash">{hash} · {renderMs.toFixed(0)} ms</div>
    </header>
    <div class="list">
      {#each textures as texture}
        <button class:active={texture.name === selected} onclick={() => select(texture.name)}>
          {#if rendered[texture.name]}
            <TextureCanvas rendered={rendered[texture.name]} {table} frame={0}
                           zoom={1} cssSize={40} />
          {/if}
          <span>{texture.name}</span>
          <em>{texture.frames}f</em>
        </button>
      {/each}
    </div>
  </aside>

  <main>
    <div class="toolbar">
      <label>zoom
        <select bind:value={zoom}>
          {#each [1, 2, 4, 6, 8, 12] as z}<option value={z}>{z}×</option>{/each}
        </select>
      </label>
      <span class="muted">{textureMeta()?.width}×{textureMeta()?.height}</span>
      {#if textureMeta()?.alphaIndex != null}
        <span class="badge">alpha {textureMeta().alphaIndex}</span>
      {/if}
      <span class="badge client">client-rendered</span>
      <a class="docs" href="/book/" target="_blank" rel="noreferrer">docs</a>
      {#if staticMode}<span class="badge">static</span>{/if}
      <span class="spacer"></span>
      {#if status}<span class="ok">{status}</span>{/if}
      {#if busy}<span class="muted">working…</span>{/if}
    </div>

    {#if error}<div class="error">{error}</div>{/if}

    <div class="stage">
      {#if selected && rendered[selected]}
        <div class="canvas" style={`width:${textureMeta().width * zoom}px;height:${textureMeta().height * zoom}px`}>
          <TextureCanvas rendered={rendered[selected]} {table} {frame} {zoom} />
          {#if shapeRect}
            {@const rect = previewRect ?? shapeRect}
            <svg class="overlay" viewBox="0 0 64 64" preserveAspectRatio="none">
              <rect class="shape" x={rect[0]} y={rect[1]}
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
        </div>
        <div class="hud">
          {#if shapeRect}
            {@const rect = previewRect ?? shapeRect}
            {rect[0]},{rect[1]} → {rect[2]},{rect[3]}
            ({rect[2] - rect[0]}×{rect[3] - rect[1]})
          {:else}
            no rect on this op
          {/if}
        </div>
      {/if}
    </div>

    <div class="frames">
      <button onclick={togglePlay} disabled={frameCount() < 2}>{playing ? "pause" : "play"}</button>
      <input type="range" min="0" max={Math.max(0, frameCount() - 1)} bind:value={frame} />
      <span class="muted">{frame + 1}/{frameCount()}</span>
    </div>

    <div class="names">
      {#each Array(frameCount()) as _, index}
        <button class:active={index === frame} onclick={() => { stop(); frame = index; }}>{index}</button>
      {/each}
    </div>
  </main>

  <aside class="inspector">
    <div class="tabs">
      <button class:active={tab === "inspect"} onclick={() => (tab = "inspect")}>inspect</button>
      <button class:active={tab === "verify"} onclick={() => (tab = "verify")}>verify</button>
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
    {:else if textureValue}
      <h2>{selected}</h2>

      <section class="fields">
        {#each Object.entries(textureValue) as [key, value]}
          {#if key !== "ops"}
            <div class="field">
              <label for={`f-${key}`}>{key}</label>
              {#if typeof value === "number"}
                <input id={`f-${key}`} type="number" value={value}
                       onchange={(e) => setValue([...rootPath, key], Number(e.target.value))} />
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

      <section class="ops">
        <div class="oplist">
          {#each textureValue.ops ?? [] as op, index}
            <button class:active={index === selectedOp}
                    class:dragging={dragIndex === index}
                    draggable="true"
                    onclick={() => (selectedOp = index)}
                    ondragstart={() => (dragIndex = index)}
                    ondragover={(e) => e.preventDefault()}
                    ondrop={() => {
                      if (dragIndex !== null && dragIndex !== index) {
                        commit({ moves: [[[...rootPath, "ops"], dragIndex, index]] });
                      }
                      dragIndex = null;
                    }}
                    ondragend={() => (dragIndex = null)}>
              <b>{index}</b> {opLabel(op)}
            </button>
          {/each}
        </div>
        <div class="opactions">
          <button onclick={() => insertOp([...rootPath, "ops"], textureValue.ops?.length ?? 0,
            { paint: { shape: { kind: "rect", rect: [8, 8, 56, 56] },
                       fill: { kind: "flat", colour: [64, 64, 64] } } })}>+ op</button>
          <button disabled={(textureValue.ops?.length ?? 0) <= 1}
                  onclick={() => deleteOp([...rootPath, "ops"], selectedOp)}>remove</button>
        </div>

        {#if textureValue.ops?.[selectedOp]}
          <OpEditor op={textureValue.ops[selectedOp]}
                    path={[...rootPath, "ops", selectedOp]}
                    {setValue} palette={{ colours: table.colours }} />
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

  main { display: flex; flex-direction: column; min-width: 0; padding: 10px 14px; gap: 10px; }
  .toolbar { display: flex; align-items: center; gap: 14px; color: #9aa4b2; }
  .toolbar .spacer { flex: 1; }
  .badge { background: #1b2631; border-radius: 3px; padding: 0 6px; color: #9fd0ff; }
  .badge.client { background: #17301d; color: #8fe0a0; }
  .docs { color: #7cc4ff; text-decoration: none; font-size: 12px; }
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
  .overlay { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .overlay .shape { fill: rgba(74, 144, 217, .10); stroke: #4a90d9;
                    stroke-width: 0.5; cursor: move; }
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

  h2 { font-size: 13px; margin: 0 0 8px; color: #9fd0ff; }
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
  .opactions { display: flex; gap: 6px; }
</style>
