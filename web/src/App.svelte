<script>
  import { onMount, onDestroy } from "svelte";
  import OpEditor from "./OpEditor.svelte";
  import { css, nearest } from "./fields.js";

  let manifest = null;        // {path, text, hash, value}
  let textures = [];          // [{name,width,height,frames,alpha_index}]
  let palette = null;
  let selected = null;
  let frame = 0;
  let zoom = 8;
  let playing = false;
  let timer = null;
  let status = "";
  let error = "";
  let busy = false;
  let showNumbers = true;
  let selectedOp = 0;
  let dragIndex = null;

  // canvas manipulation of the selected op's rectangle
  let drag = null;            // {mode, handle, start:[x,y], rect:[x0,y0,x1,y1]}
  let previewRect = null;     // live rect while dragging

  const api = async (path, options) => {
    const res = await fetch(path, options);
    if (!res.ok) throw new Error((await res.text()).slice(0, 500));
    return res;
  };

  onMount(async () => {
    try {
      await loadAll(false);
    } catch (e) {
      error = String(e);
    }
  });

  onDestroy(() => stop());

  async function loadAll(keepSelection) {
    const [m, t] = await Promise.all([
      api("/api/manifest").then(r => r.json()),
      api("/api/textures").then(r => r.json()),
    ]);
    if (!palette) palette = await api("/api/palette").then(r => r.json());
    manifest = m;
    textures = t.textures;
    if (!keepSelection || !textures.some(x => x.name === selected)) {
      selected = textures[0]?.name ?? null;
    }
    frame = Math.min(frame, frameCount() - 1);
  }

  function frameCount() {
    return textures.find(t => t.name === selected)?.frames ?? 1;
  }

  function textureMeta() {
    return textures.find(t => t.name === selected) ?? null;
  }

  function previewURL() {
    if (!selected) return "";
    return `/api/render/${encodeURIComponent(selected)}/${frame}.png?h=${manifest.hash}`;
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
    busy = true;
    error = "";
    status = "";
    try {
      const res = await api("/api/edit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      await res.json();
      await loadAll(true);
      status = "saved";
      setTimeout(() => (status = ""), 1000);
    } catch (e) {
      error = String(e);
    } finally {
      busy = false;
    }
  }

  function setValue(path, value) { commit({ updates: [[path, value]] }); }
  function insertOp(path, index, value) { commit({ inserts: [[path, index, value]] }); }
  function deleteOp(path, index) { commit({ deletes: [[path, index]] }); }

  $: textureValue = manifest && selected ? manifest.value.textures[selected] : null;
  $: activeOp = textureValue?.ops?.[selectedOp] ?? null;
  $: activeKind = activeOp ? opKind(activeOp) : null;
  $: activeBody = activeOp && activeKind ? activeOp[activeKind] : null;
  $: shapePath = activeBody?.shape
    ? [...rootPath, "ops", selectedOp, activeKind, "shape"] : null;
  $: shapeRect = activeBody?.shape?.rect ?? null;
  $: editable = !!shapeRect && !drag;
  $: rootPath = ["textures", selected];
  $: if (textureValue && selectedOp >= (textureValue.ops?.length ?? 0)) {
    selectedOp = Math.max(0, (textureValue.ops?.length ?? 1) - 1);
  }

  function isColour(value) {
    return Array.isArray(value) && value.length === 3
      && value.every(v => typeof v === "number");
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

  function toTexture(event) {
    const box = event.currentTarget.ownerSVGElement.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width * 64;
    const y = (event.clientY - box.top) / box.height * 64;
    return [Math.max(0, Math.min(64, x)), Math.max(0, Math.min(64, y))];
  }

  function startDrag(event, mode, handle) {
    if (!shapeRect) return;
    event.preventDefault();
    event.stopPropagation();
    const [x, y] = toTexture(event);
    drag = { mode, handle, start: [x, y], rect: [...shapeRect] };
    previewRect = [...shapeRect];
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", endDrag);
  }

  function onMove(event) {
    if (!drag) return;
    const box = event.target.ownerDocument
      ? null : null;  // unused; coordinates come from the stage element
    const stage = document.querySelector(".canvas");
    if (!stage) return;
    const bounds = stage.getBoundingClientRect();
    const x = Math.max(0, Math.min(64, (event.clientX - bounds.left) / bounds.width * 64));
    const y = Math.max(0, Math.min(64, (event.clientY - bounds.top) / bounds.height * 64));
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

  function paletteInfo(rgb) {
    if (!palette || !isColour(rgb)) return null;
    return nearest(palette.colours, rgb);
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
</script>

<svelte:head>
  <title>texgen — {manifest?.value?.name ?? ""}</title>
</svelte:head>

<div class="app">
  <aside class="gallery">
    <header>
      <div class="title">texgen</div>
      <div class="path" title={manifest?.path}>{manifest?.value?.name}</div>
      <div class="hash">{manifest?.hash}</div>
    </header>
    <div class="list">
      {#each textures as texture}
        <button class:active={texture.name === selected} onclick={() => select(texture.name)}>
          <img src={`/api/render/${encodeURIComponent(texture.name)}/0.png?h=${manifest.hash}`} alt="" />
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
      {#if textureMeta()?.alpha_index != null}
        <span class="badge">alpha {textureMeta().alpha_index}</span>
      {/if}
      <span class="spacer"></span>
      {#if status}<span class="ok">{status}</span>{/if}
      {#if busy}<span class="muted">working…</span>{/if}
    </div>

    {#if error}<div class="error">{error}</div>{/if}

    <div class="stage" style={`--zoom:${zoom}`}>
      {#if selected}
        <div class="canvas" style={`width:${64 * zoom}px;height:${64 * zoom}px`}>
          <img src={previewURL()} alt={selected} width={64 * zoom} height={64 * zoom} />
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
    {#if textureValue}
      <h2>{selected}</h2>

      <section class="fields">
        {#each Object.entries(textureValue) as [key, value]}
          {#if key !== "ops"}
            <div class="field">
              <label for={`f-${key}`}>{key}</label>
              {#if isColour(value)}
                {@const info = paletteInfo(value)}
                <div class="colour">
                  <input type="color" value={hex(value)}
                         oninput={(e) => setValue([...rootPath, key], fromHex(e.target.value))} />
                  {#if info}
                    <span class="swatch" style={`background:${css(info.colour)}`}></span>
                  {/if}
                  <span class="muted">{hex(value)}</span>
                </div>
              {:else if typeof value === "number"}
                <input id={`f-${key}`} type="number" value={value}
                       onchange={(e) => setValue([...rootPath, key], Number(e.target.value))} />
              {:else if typeof value === "boolean"}
                <input type="checkbox" checked={value}
                       onchange={(e) => setValue([...rootPath, key], e.target.checked)} />
              {:else}
                <input id={`f-${key}`} value={value}
                       onchange={(e) => setValue([...rootPath, key], e.target.value)} />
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
                    {setValue} {palette} />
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
  .path { color: #b9c4d0; font-size: 11px; word-break: break-all; }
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
  .list img { width: 40px; height: 40px; image-rendering: pixelated; background: #000; }
  .list em { color: #6f7a87; font-style: normal; font-size: 11px; }

  main { display: flex; flex-direction: column; min-width: 0; padding: 10px 14px; gap: 10px; }
  .toolbar { display: flex; align-items: center; gap: 14px; color: #9aa4b2; }
  .toolbar .spacer { flex: 1; }
  .badge { background: #1b2631; border-radius: 3px; padding: 0 6px; color: #9fd0ff; }
  .ok { color: #7fd18a; }
  .muted { color: #7f8894; }
  .error { color: #ff8a8a; white-space: pre-wrap; }

  .stage {
    flex: 1; display: grid; place-items: center; overflow: auto;
    background: repeating-conic-gradient(#161b21 0 25%, #10151a 0 50%) 0 0 / 16px 16px;
    border: 1px solid #1e242c; border-radius: 6px; min-height: 0;
  }
  .stage img { image-rendering: pixelated; box-shadow: 0 0 0 1px #2a3340; display: block; }
  .canvas { position: relative; }
  .overlay { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .overlay .shape {
    fill: rgba(74, 144, 217, .10);
    stroke: #4a90d9;
    stroke-width: 0.5;
    cursor: move;
  }
  .overlay .handle {
    fill: #e6f0fb;
    stroke: #1b222a;
    stroke-width: 0.35;
    cursor: nwse-resize;
  }
  .hud { position: absolute; bottom: 6px; left: 50%; transform: translateX(-50%);
         background: #0b0f13cc; color: #b9c4d0; font-size: 11px;
         padding: 2px 8px; border-radius: 4px; }
  .oplist button.dragging { opacity: .4; }

  .frames { display: flex; align-items: center; gap: 10px; }
  .frames input[type=range] { flex: 1; }
  .names { display: flex; gap: 4px; flex-wrap: wrap; }
  .names button, .opactions button, .frames button {
    background: #1b222a; color: #cfe0f0; border: 1px solid #2b3542;
    border-radius: 4px; padding: 2px 8px; font: inherit; cursor: pointer;
  }
  .names button.active { outline: 1px solid #4a90d9; }

  .inspector { border-left: 1px solid #1e242c; padding: 10px 12px; }
  h2 { font-size: 13px; margin: 0 0 8px; color: #9fd0ff; }
  .fields { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 10px; }
  .field { display: flex; flex-direction: column; gap: 2px; }
  .field label { color: #7f8894; font-size: 11px; }
  .field input, .field select {
    background: #121821; color: #e6ebf2; border: 1px solid #2b3542;
    border-radius: 4px; padding: 2px 6px; font: inherit; width: 100%;
  }
  .colour { display: flex; gap: 6px; align-items: center; }
  .colour input[type=color] { width: 28px; height: 22px; padding: 0; border: 0; background: none; }
  .swatch { width: 12px; height: 12px; border-radius: 2px;
            display: inline-block; border: 1px solid #0a0d11; }

  .ops { margin-top: 14px; display: flex; flex-direction: column; gap: 8px; }
  .oplist { display: flex; flex-direction: column; gap: 3px; }
  .oplist button {
    text-align: left; background: #121821; border: 1px solid #232c36;
    color: #b9c4d0; border-radius: 4px; padding: 3px 8px; font: inherit; cursor: pointer;
  }
  .oplist button.active { border-color: #4a90d9; color: #e6ebf2; }
  .oplist b { color: #6f7a87; margin-right: 6px; }
  .opactions { display: flex; gap: 6px; }
</style>
