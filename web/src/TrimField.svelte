<script>
  import NumberField from "./NumberField.svelte";

  export let value = [];
  export let onchange;

  const STYLES = ["inset", "none", "raised"];

  function hex(rgb) {
    return "#" + (rgb ?? [0, 0, 0])
      .map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("");
  }

  function fromHex(text) {
    const v = text.replace("#", "");
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16),
            parseInt(v.slice(4, 6), 16)];
  }

  function update(index, key, next) {
    onchange(value.map((trim, at) => at === index ? { ...trim, [key]: next } : trim));
  }

  function add(side) {
    onchange([...value, {
      side, size: 2, colour: [0, 0, 0], style: "none",
      highlight: [92, 92, 84], shadow: [6, 6, 6],
    }]);
  }

  function remove(index) {
    const copy = [...value];
    copy.splice(index, 1);
    onchange(copy);
  }
</script>

<div class="trims">
  {#each value as trim, index}
    <div class="trim">
      <div class="head">
        <b>trim {index}</b>
        <select value={trim.side ?? "in"}
                onchange={(e) => update(index, "side", e.target.value)}>
          <option value="in">in</option>
          <option value="out">out</option>
        </select>
        <button class="remove" onclick={() => remove(index)}
                title="remove this band">×</button>
      </div>
      <div class="line">
        <NumberField label="size" value={trim.size ?? 2} min={0} max={512}
                     step={1} integer={true}
                     onchange={(next) => update(index, "size", next)} />
        <input type="color" value={hex(trim.colour)}
               title="band colour"
               oninput={(e) => update(index, "colour", fromHex(e.target.value))} />
        <select value={trim.style ?? "none"} title="edge lighting"
                onchange={(e) => update(index, "style", e.target.value)}>
          {#each STYLES as style}<option value={style}>{style}</option>{/each}
        </select>
      </div>
      {#if (trim.style ?? "none") !== "none"}
        <div class="line lights">
          <label>lit
            <input type="color" value={hex(trim.highlight)}
                   oninput={(e) => update(index, "highlight", fromHex(e.target.value))} />
          </label>
          <label>shadow
            <input type="color" value={hex(trim.shadow)}
                   oninput={(e) => update(index, "shadow", fromHex(e.target.value))} />
          </label>
        </div>
      {/if}
    </div>
  {/each}
  <div class="addrow">
    <button onclick={() => add("in")}>+ in band</button>
    <button onclick={() => add("out")}>+ out band</button>
    <span class="muted">applied in order</span>
  </div>
</div>

<style>
  .trims { display: flex; flex-direction: column; gap: 6px; margin: 2px 0 4px; }
  .trim { border: 1px solid #232c36; border-radius: 4px; padding: 4px 6px;
          display: flex; flex-direction: column; gap: 4px; }
  .head { display: flex; align-items: center; gap: 6px; }
  .head b { color: #7cc4ff; font-size: 11px; font-weight: normal;
            text-transform: uppercase; letter-spacing: .05em; flex: 1; }
  .line { display: flex; align-items: center; gap: 6px; }
  .line :global(.number-row) { flex: 1; }
  select { background: #121821; color: #e6ebf2; border: 1px solid #2b3542;
           border-radius: 4px; padding: 2px 4px; font: inherit; }
  input[type=color] { width: 28px; height: 22px; padding: 0; border: 0;
                      background: none; }
  .lights label { display: flex; align-items: center; gap: 4px;
                  font-size: 11px; color: #7f8894; }
  button { background: #1b222a; color: #cfe0f0; border: 1px solid #2b3542;
           border-radius: 4px; padding: 0 6px; font: 11px/1.7 inherit;
           cursor: pointer; }
  button:hover { border-color: #4a90d9; }
  .remove { color: #ff9a9a; }
  .addrow { display: flex; align-items: center; gap: 6px; }
  .muted { color: #7f8894; font-size: 11px; }
</style>
