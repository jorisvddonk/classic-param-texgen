<script>
  import { BORDER_STYLES, CONTENT, DIRECTIONS, FILLS, SHAPES, STYLES,
           TRIM_STYLES, css, nearest, pretty } from "./fields.js";
  import ValueField from "./ValueField.svelte";
  import NumberField from "./NumberField.svelte";
  import LinesField from "./LinesField.svelte";
  import TrimField from "./TrimField.svelte";

  export let label;
  export let value;
  export let path;          // parent path (unused, kept for context)
  export let childPath;     // exact path of this value
  export let setValue;
  export let setMany = null;
  export let palette;
  export let textureNames = [];
  export let maskNames = [];
  export let namedMaskNames = [];
  export let sibling = null;

  $: shown = pretty(label);
  $: type = value === null || value === undefined ? "null"
    : Array.isArray(value) ? "array"
    : typeof value === "object" ? "object"
    : typeof value;

  function chooseKind(next) {
    // switching shape kind replaces the small shape object in one update;
    // missing geometry is seeded so a new kind renders immediately
    if (label === "kind" && options === SHAPES && sibling) {
      const shape = { ...sibling, kind: next };
      const RECT_KINDS = new Set([
        "rect", "chamfer", "round", "ellipse", "ring", "regular", "star",
        "gear", "cross", "capsule", "arch", "diamond", "triangle", "hexagon",
        "octagon", "frame", "grid", "stripes", "checker", "waveplate", "arrow",
        "blob", "chevron", "tshape", "lshape", "ushape", "hshape",
        "semicircle", "quarter", "pentagon", "heptagon", "nonagon", "decagon",
      ]);
      if (RECT_KINDS.has(next) && !shape.rect) {
        shape.rect = [8, 8, 56, 56];
      }
      if (next === "polygon" && !(shape.points?.length >= 3)) {
        shape.points = [[32, 6], [58, 32], [32, 58], [6, 32]];
      }
      if (next === "mask" && !(shape.rects?.length)) {
        shape.rects = [[24, 8, 40, 56], [8, 24, 56, 40]];
      }
      if (next === "round" && !(shape.radius > 0)) {
        shape.radius = Math.max(1, shape.corner ?? 6);
      }
      if (next === "chamfer" && !(shape.corner > 0)) {
        shape.corner = Math.max(1, shape.radius ?? 6);
      }
      setValue(childPath.slice(0, -1), shape);
      return;
    }
    setValue(childPath, next);
  }

  function setBlank() {
    // null means "auto" for rows, zero elsewhere
    setValue(childPath, label === "rows" ? 2 : 0);
  }

  function chooseShapeMaskRef(shape, path, name) {
    const next = { ...shape };
    delete next.ref;
    if (name) {
      delete next.rects;
      delete next.ellipses;
      delete next.circles;
      delete next.bits;
      delete next.width;
      delete next.height;
      next.ref = name;
    } else if (next.bits === undefined && !next.rects?.length
               && !next.ellipses?.length && !next.circles?.length) {
      next.bits = "";
    }
    setValue(path, next);
  }

  $: colour = Array.isArray(value) && value.length === 3
    && value.every(v => typeof v === "number");

  $: options = optionsFor(childPath, value);

  function alpha(list) {
    return [...list].sort((a, b) =>
      String(a).toLowerCase().localeCompare(String(b).toLowerCase()));
  }

  function optionsFor(path, value) {
    if (typeof value !== "string") return null;
    const text = path.join(".");
    const last = path[path.length - 1];
    if (last === "style") {
      if (text.includes("spark")) return alpha(["pulse", "flash"]);
      if (text.includes("trim")) return TRIM_STYLES;
      if (text.includes("border")) return BORDER_STYLES;
      return STYLES;
    }
    if (last === "reference") return alpha(textureNames);
    if (last === "mask" && maskNames.length)
      return alpha(maskNames.includes(value) ? maskNames : [value, ...maskNames]);
    if (last === "ref" && namedMaskNames.length)
      return alpha(namedMaskNames.includes(value)
        ? namedMaskNames : [value, ...namedMaskNames]);
    if (last === "direction") return DIRECTIONS;
    if (last === "mode") {
      if (text.includes("paletteShift"))
        return alpha(["cycle", "pingpong", "reflect"]);
      if (text.includes("fill")) return alpha(["rgb", "palette"]);
      return alpha(["cycle", "pingpong", "reflect"]);
    }
    if (last === "motion") return alpha(["wrap", "bounce", "mirror"]);
    if (last === "scan") return alpha(["linear", "quadrant"]);
    if (last === "sequence") return alpha(["hash", "r2"]);
    if (last === "edge") return alpha(["top", "bottom"]);
    if (last === "blend") return alpha(["replace", "screen"]);
    if (last === "valign") return alpha(["center", "top"]);
    if (last === "publish") return alpha(["keyed", "opaque"]);
    if (last === "sample") return alpha(["live", "first"]);
    if (last === "side") return alpha(["in", "out"]);
    if (last === "ease") return alpha(["linear", "sine", "quad", "cubic", "step"]);
    if (text.includes(".content.kind") || /\.kind$/.test(text) && text.includes("content"))
      return CONTENT;
    if (text.includes(".shape.") || /shape\.kind$/.test(text)) {
      if (last === "kind") return SHAPES;
    }
    if (last === "kind") {
      if (text.includes("fill")) return FILLS;
      if (text.includes("shape")) return SHAPES;
      if (text.includes("content")) return CONTENT;
      if (text.includes("border")) return STYLES;
      if (text.includes("explosion")) return alpha(["fireball", "ring"]);
    }
    return null;
  }

  function paletteInfo(rgb) {
    if (!palette || !colour) return null;
    return nearest(palette.colours, rgb, palette.bits ?? 6);
  }

  function hex(rgb) {
    return "#" + rgb.map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("");
  }

  function fromHex(text) {
    const v = text.replace("#", "");
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
  }

  const RANGES = {
    frames: [1, 60, 1, true],
    corner: [0, 24, 1, true],
    radius: [0, 24, 1, true],
    inset: [0, 8, 1, true],
    width: [0, 8, 1, true],
    rows: [1, 16, 1, true],
    index: [0, 255, 1, true],
    speed: [0, 4, 0.05, false],
    strength: [0, 2, 0.02, false],
    clamp: [0, 40, 1, true],
    gap: [0, 255, 5, true],
    amount: [0, 1, 0.01, false],
    clean_above: [128, 255, 1, true],
    shade: [-64, 0, 1, true],
    shade_dark: [-64, 0, 1, true],
    brushed: [0, 0.4, 0.01, false],
    size: [0, 512, 1, true],
    passes: [1, 8, 1, true],
    levels: [2, 16, 1, true],
    threshold: [0, 255, 1, false],
    octaves: [1, 8, 1, true],
    roughness: [0, 1, 0.05, false],
    warp: [0, 3, 0.05, false],
    terms: [0, 15, 1, true],
    start: [0, 255, 1, true],
    length: [1, 256, 1, true],
    step: [0, 16, 1, true],
    direction: [-1, 1, 1, true],
    spacing: [2, 64, 1, true],
    freq_x: [0, 8, 0.05, false],
    freq_y: [0, 8, 0.05, false],
    phase: [-6.28, 6.28, 0.05, false],
    period: [1, 128, 1, true],
    period_x: [1, 128, 1, true],
    period_y: [1, 128, 1, true],
    offset_a: [0, 64, 1, true],
    offset_b: [0, 64, 1, true],
    groove: [0, 8, 0.1, false],
    groove_x: [0, 16, 1, true],
    groove_y: [0, 16, 1, true],
    base: [0, 255, 1, false],
    inner: [0, 8, 0.05, false],
    outer: [0, 12, 0.05, false],
    count: [0, 1000, 1, true],
    trail: [0, 128, 0.5, false],
    tile: [0, 256, 1, true],
    echo_step: [0, 64, 0.5, false],
    distance: [0, 64, 1, true],
    feather: [0, 16, 1, true],
    edge: [0, 16, 1, true],
    glow_radius: [0, 32, 0.1, false],
    glow_amount: [0, 1, 0.01, false],
    branch: [0, 1, 0.01, false],
    jitter: [0, 2, 0.01, false],
    spread: [0, 8, 0.05, false],
    splat: [0, 1, 0.01, false],
    droplets: [0, 1, 0.01, false],
    dim_share: [0, 1, 0.01, false],
    mid_share: [0, 1, 0.01, false],
    warm_share: [0, 1, 0.01, false],
    flare_share: [0, 1, 0.01, false],

    sides: [3, 24, 1, true],
    teeth: [3, 32, 1, true],
    depth: [5, 100, 1, true],
    thickness: [0, 200, 1, true],
    spacing: [2, 64, 1, true],
    waves: [1, 24, 1, true],
    amplitude: [0, 24, 1, true],
    angle: [-360, 360, 1, false],
    power: [0.1, 8, 0.05, false],
    cells: [2, 64, 1, true],
    contrast: [0, 8, 0.1, false],
    cloud: [0, 1, 0.05, false],
    split: [0, 1, 0.01, false],
    seed: [0, 99999, 1, true],
  };

  function rangeFor(name, value, path = []) {
    const text = path.join(".");
    if (name === "width") {
      if (/\.shape\.|source|feather|rays/.test(text))
        return { min: 0, max: 256, step: 1, integer: true };
      return { min: 0, max: 8, step: 1, integer: true };
    }
    if (name === "falloff") {
      if (text.includes("glow"))
        return { min: 0, max: 255, step: 1, integer: false };
      return { min: 0, max: 1, step: 0.01, integer: false };
    }
    if (name === "radius") {
      if (/spark|explosion/.test(text))
        return { min: 0, max: 2, step: 0.01, integer: false };
      if (text.includes("glitch"))
        return { min: 0, max: 64, step: 1, integer: false };
      return { min: 0, max: 24, step: 1, integer: true };
    }
    const preset = RANGES[name];
    if (preset) {
      return { min: preset[0], max: preset[1], step: preset[2],
               integer: preset[3] };
    }
    const magnitude = Math.max(1, Math.abs(value));
    return { min: 0, max: Math.ceil(magnitude * 4 / 10) * 10 || 100,
             step: Number.isInteger(value) ? 1 : 0.01,
             integer: Number.isInteger(value) };
  }

  let expanded = false;
  let touched = false;
  // props are not guaranteed to be set when the script runs, so decide the
  // initial state on the first reactive pass
  $: if (!touched) {
    expanded = ["content", "shape", "border", "lines"].includes(label);
  }

  function toggle() {
    touched = true;
    expanded = !expanded;
  }
  let raw = JSON.stringify(value);
  $: raw = JSON.stringify(value);

  function commitRaw(text) {
    try {
      setValue(childPath, JSON.parse(text));
    } catch (e) {
      // leave the text as typed; the server is the validator
      console.error(e);
    }
  }
</script>

{#if type === "null"}
  <div class="row">
    <label title={label}>{shown}</label>
    <div class="blank">
      <span class="muted">{label === "rows" ? "auto" : "unset"}</span>
      <button onclick={setBlank}>set</button>
    </div>
  </div>

{:else if label === "lines" && Array.isArray(value)
      && value.every(v => typeof v === "string")}
  <div class="row-lines">
    <LinesField label="lines" value={value}
                onchange={(next) => setValue(childPath, next)} />
  </div>

{:else if label === "trim" && Array.isArray(value)}
  <div class="row-lines">
    <div class="trimhead">
      <span class="muted" title={label}>{shown}</span>
      <span class="muted">{value.length} band{value.length === 1 ? "" : "s"}</span>
    </div>
    <TrimField value={value} onchange={(next) => setValue(childPath, next)} />
  </div>

{:else if Array.isArray(value) && value.length === 4
      && value.every(v => typeof v === "number") && label === "rect"}
  <div class="rect">
    <span class="muted" title={label}>{shown}</span>
    <div class="quartet">
      {#each value as component, index}
        <NumberField label={["x0", "y0", "x1", "y1"][index]}
                     value={component} min={0} max={64} step={1} integer={true}
                     onchange={(next) => {
                       const copy = [...value];
                       copy[index] = next;
                       setValue(childPath, copy);
                     }} />
      {/each}
    </div>
  </div>

{:else if colour}
  {@const info = paletteInfo(value)}
  <div class="row">
    <label title={label}>{shown}</label>
    <div class="colour">
      <input type="color" value={hex(value)}
             oninput={(e) => setValue(childPath, fromHex(e.target.value))} />
      <span class="muted">{hex(value)}</span>
      {#if info}
        <span class="swatch" style={`background:${css(info.colour)}`}></span>
        <span class="muted" title="nearest palette entry">
          palette {info.index}{info.distance > 6 ? ` (${Math.round(info.distance)} off)` : ""}
        </span>
      {/if}
    </div>
  </div>

{:else if type === "number"}
  {@const range = rangeFor(label, value, childPath)}
  <div class="number-row">
    <NumberField label={shown} value={value} min={range.min} max={range.max}
                 step={range.step} integer={range.integer}
                 onchange={(next) => setValue(childPath, next)} />
    {#if label === "rows"}
      <button class="auto" title="let the renderer choose"
              onclick={() => setValue(childPath, null)}>auto</button>
    {/if}
  </div>

{:else if type === "boolean"}
  <div class="row">
    <label title={label}>{shown}</label>
    <input type="checkbox" checked={value}
           onchange={(e) => setValue(childPath, e.target.checked)} />
  </div>

{:else if type === "string"}
  <div class="row">
    <label title={label}>{shown}</label>
    {#if options}
      <select value={value} onchange={(e) => chooseKind(e.target.value)}>
        {#each options as option}<option value={option}>{option}</option>{/each}
      </select>
    {:else}
      <input type="text" {value}
             onchange={(e) => setValue(childPath, e.target.value)} />
    {/if}
  </div>

{:else if type === "object"}
  <div class="group">
    <button class="head" onclick={toggle}>
      <span>{expanded ? "▾" : "▸"}</span><span title={label}>{shown}</span>
    </button>
    {#if expanded}
      <div class="body">
        {#if label === "shape" && value.kind === "mask"}
          <div class="maskref">
            <label title="reuse a mask from the top-level masks section">mask ref</label>
            <select value={value.ref ?? ""}
                    onchange={(e) => chooseShapeMaskRef(value, childPath, e.currentTarget.value)}>
              <option value="">(local geometry)</option>
              {#each namedMaskNames as name}<option value={name}>{name}</option>{/each}
              {#if value.ref && !namedMaskNames.includes(value.ref)}
                <option value={value.ref}>{value.ref}</option>
              {/if}
            </select>
          </div>
        {/if}
        {#each Object.entries(value).filter(([key]) =>
            !(label === "shape" && ((value.kind === "round" && key === "corner")
              || (value.kind === "chamfer" && key === "radius")
              || (value.kind === "mask" && key === "ref")))) as [key, child]}
          <ValueField label={key} {path} {setValue} {setMany} {palette}
                      {textureNames} {maskNames} {namedMaskNames} sibling={value}
                      value={child} childPath={[...childPath, key]} />
        {/each}
      </div>
    {/if}
  </div>

{:else}
  <div class="row">
    <label title={label}>{shown}</label>
    <textarea rows="2" bind:value={raw}
              onchange={() => commitRaw(raw)}></textarea>
  </div>
{/if}

<style>
  .row { display: grid; grid-template-columns: 88px 1fr; gap: 8px;
         align-items: center; padding: 1px 0; }
  .row label { color: #7f8894; font-size: 11px; overflow: hidden;
               text-overflow: ellipsis; }
  input, select, textarea {
    background: #121821; color: #e6ebf2; border: 1px solid #2b3542;
    border-radius: 4px; padding: 2px 6px; font: inherit; width: 100%;
    min-width: 0;
  }
  input[type=checkbox] { width: auto; }
  textarea { font-size: 11px; resize: vertical; }
  .colour { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .colour input[type=color] { width: 28px; height: 22px; padding: 0; border: 0;
                              background: none; }
  .swatch { width: 12px; height: 12px; border-radius: 2px;
            display: inline-block; border: 1px solid #0a0d11; }
  .muted { color: #7f8894; font-size: 11px; }
  .maskref { display: grid; grid-template-columns: 88px 1fr; gap: 8px;
             align-items: center; margin-bottom: 4px; }
  .maskref label { color: #7f8894; font-size: 11px; }
  .group { border-top: 1px solid #1b222a; padding-top: 4px; margin-top: 4px; }
  .head { display: flex; gap: 6px; align-items: center; background: none;
          border: 0; color: #b9c4d0; font: inherit; cursor: pointer;
          padding: 2px 0; }
  .head span { color: #6f7a87; }
  .body { padding-left: 10px; border-left: 1px solid #1b222a; margin-left: 4px; }
  .blank { display: flex; align-items: center; gap: 6px; }
  .blank button, .auto { background: #1b222a; color: #cfe0f0;
    border: 1px solid #2b3542; border-radius: 4px; padding: 0 6px;
    font: 11px/1.5 inherit; cursor: pointer; }
  .number-row { display: grid; grid-template-columns: 1fr auto; gap: 4px;
                align-items: center; grid-column: 1 / -1; }
  .rect { display: flex; flex-direction: column; gap: 2px; padding: 2px 0; }
  .rect > .muted { font-size: 11px; }
  .quartet { display: grid; gap: 2px; }
  .row-lines { grid-column: 1 / -1; }
  .trimhead { display: flex; justify-content: space-between; align-items: baseline; }
</style>
