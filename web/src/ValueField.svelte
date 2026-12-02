<script>
  import { CONTENT, FILLS, SHAPES, STYLES, css, nearest } from "./fields.js";
  import ValueField from "./ValueField.svelte";

  export let label;
  export let value;
  export let path;          // parent path (unused, kept for context)
  export let childPath;     // exact path of this value
  export let setValue;
  export let palette;

  $: type = Array.isArray(value) ? "array"
    : value && typeof value === "object" ? "object"
    : typeof value;

  $: colour = Array.isArray(value) && value.length === 3
    && value.every(v => typeof v === "number");

  $: options = optionsFor(childPath, value);

  function optionsFor(path, value) {
    if (typeof value !== "string") return null;
    const text = path.join(".");
    if (path[path.length - 1] === "style") return STYLES;
    if (text.includes(".content.kind") || /\.kind$/.test(text) && text.includes("content"))
      return CONTENT;
    if (text.includes(".shape.") || /shape\.kind$/.test(text)) {
      if (path[path.length - 1] === "kind") return SHAPES;
    }
    if (path[path.length - 1] === "kind") {
      if (text.includes("fill")) return FILLS;
      if (text.includes("shape")) return SHAPES;
      if (text.includes("content")) return CONTENT;
      if (text.includes("border")) return STYLES;
    }
    return null;
  }

  function paletteInfo(rgb) {
    if (!palette || !colour) return null;
    return nearest(palette.colours, rgb);
  }

  function hex(rgb) {
    return "#" + rgb.map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("");
  }

  function fromHex(text) {
    const v = text.replace("#", "");
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
  }

  let expanded = true;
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

{#if colour}
  {@const info = paletteInfo(value)}
  <div class="row">
    <label>{label}</label>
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
  <div class="row">
    <label>{label}</label>
    <input type="number" step="any" {value}
           onchange={(e) => setValue(childPath, Number(e.target.value))} />
  </div>

{:else if type === "boolean"}
  <div class="row">
    <label>{label}</label>
    <input type="checkbox" checked={value}
           onchange={(e) => setValue(childPath, e.target.checked)} />
  </div>

{:else if type === "string"}
  <div class="row">
    <label>{label}</label>
    {#if options}
      <select value={value} onchange={(e) => setValue(childPath, e.target.value)}>
        {#each options as option}<option value={option}>{option}</option>{/each}
      </select>
    {:else}
      <input type="text" {value}
             onchange={(e) => setValue(childPath, e.target.value)} />
    {/if}
  </div>

{:else if type === "object"}
  <div class="group">
    <button class="head" onclick={() => (expanded = !expanded)}>
      <span>{expanded ? "▾" : "▸"}</span>{label}
    </button>
    {#if expanded}
      <div class="body">
        {#each Object.entries(value) as [key, child]}
          <ValueField label={key} {path} {setValue} {palette}
                      value={child} childPath={[...childPath, key]} />
        {/each}
      </div>
    {/if}
  </div>

{:else}
  <div class="row">
    <label>{label}</label>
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
  .group { border-top: 1px solid #1b222a; padding-top: 4px; margin-top: 4px; }
  .head { display: flex; gap: 6px; align-items: center; background: none;
          border: 0; color: #b9c4d0; font: inherit; cursor: pointer;
          padding: 2px 0; }
  .head span { color: #6f7a87; }
  .body { padding-left: 10px; border-left: 1px solid #1b222a; margin-left: 4px; }
</style>
