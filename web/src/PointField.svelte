<script>
  // Optional pixel position [x, y], with a button that enters canvas-pick mode.
  export let label = "origin";
  export let value = null;
  export let picking = false;
  export let onchange = () => {};
  export let onpick = () => {};

  $: parts = Array.isArray(value) && value.length >= 2
    && typeof value[0] === "number" && typeof value[1] === "number"
    ? [Number(value[0]), Number(value[1])] : null;

  function setPart(index, raw) {
    const n = Math.round(Number(raw));
    if (!Number.isFinite(n)) return;
    const next = parts ? [...parts] : [32, 32];
    next[index] = n;
    onchange([next[0], next[1]]);
  }

  function clear() {
    onchange(null);
  }
</script>

<div class="point-row">
  <span class="plabel" title={`${label} — [x, y] in pixels; optional anchor for the first stamp`}>position</span>
  <div class="pcontrols">
    <label class="axis" title="x coordinate in pixels">x
      <input type="number" step="1" value={parts ? parts[0] : ""}
             placeholder="auto"
             onchange={(e) => setPart(0, e.currentTarget.value)} />
    </label>
    <label class="axis" title="y coordinate in pixels">y
      <input type="number" step="1" value={parts ? parts[1] : ""}
             placeholder="auto"
             onchange={(e) => setPart(1, e.currentTarget.value)} />
    </label>
    <button class="pick" class:on={picking} onclick={onpick}
            title={picking
              ? "click the texture to set the position (esc cancels)"
              : "pick a position by clicking the texture"}>
      {picking ? "click texture…" : "pick"}
    </button>
    {#if parts}
      <button class="clear" onclick={clear}
              title="clear origin and use the seed-derived position">×</button>
    {/if}
  </div>
</div>

<style>
  .point-row { display: grid; grid-template-columns: 88px 1fr; gap: 8px;
               align-items: center; padding: 1px 0; }
  .plabel { color: #7f8894; font-size: 11px; overflow: hidden;
            text-overflow: ellipsis; }
  .pcontrols { display: flex; align-items: center; gap: 4px; min-width: 0; }
  .axis { display: flex; align-items: center; gap: 3px; color: #7f8894;
          font-size: 11px; }
  .axis input { background: #121821; color: #e6ebf2; border: 1px solid #2b3542;
                border-radius: 4px; padding: 2px 4px; font: inherit;
                width: 46px; min-width: 0; }
  .pick, .clear { background: #1b222a; color: #cfe0f0; border: 1px solid #2b3542;
                  border-radius: 4px; padding: 1px 6px; font: 11px/1.7 inherit;
                  cursor: pointer; white-space: nowrap; }
  .pick:hover, .clear:hover { border-color: #4a90d9; }
  .pick.on { border-color: #4a90d9; background: #16202b; color: #e6ebf2; }
  .clear { padding: 1px 5px; }
</style>
