<script>
  import NumberField from "./NumberField.svelte";

  export let value = [];
  export let defaultPath = "ops.0.fill.cells";
  export let frames = 1;
  export let onchange;

  const EASES = ["linear", "sine", "quad", "cubic", "step"];

  function update(index, key, next) {
    onchange(value.map((track, at) => at === index
      ? { ...track, [key]: next } : track));
  }

  function defaults(path) {
    if (path.includes(".colour.")) return [0, 63];
    if (path.includes(".rect.")) return [8, 40];
    if (path.includes("cells")) return [4, 10];
    if (path.includes("offset")) return [0, 24];
    if (path.includes("speed")) return [0.5, 2];
    return [1, 2];
  }

  function add() {
    const [from, to] = defaults(defaultPath);
    onchange([...value, {
      path: defaultPath,
      from,
      to,
      duration: Math.max(1, frames - 1),
      delay: 0,
      ease: "sine",
      loop: true,
      pingpong: false,
    }]);
  }

  function remove(index) {
    const copy = [...value];
    copy.splice(index, 1);
    onchange(copy);
  }
</script>

<div class="tweens">
  {#each value as track, index}
    <div class="tween">
      <div class="head">
        <span>track {index}</span>
        <button class="remove" onclick={() => remove(index)}
                title="remove this tween">×</button>
      </div>
      <input class="path" value={track.path} spellcheck="false"
             title="dotted path into the texture"
             onchange={(e) => update(index, "path", e.currentTarget.value)} />
      <div class="row">
        <label>from
          <NumberField label="from" value={track.from ?? 0}
                       min={-1024} max={1024} step={0.01}
                       onchange={(next) => update(index, "from", next)} />
        </label>
        <label>to
          <NumberField label="to" value={track.to ?? 0}
                       min={-1024} max={1024} step={0.01}
                       onchange={(next) => update(index, "to", next)} />
        </label>
      </div>
      <div class="row">
        <label>ease
          <select value={track.ease ?? "sine"}
                  onchange={(e) => update(index, "ease", e.target.value)}>
            {#each EASES as ease}<option value={ease}>{ease}</option>{/each}
          </select>
        </label>
        <label>duration
          <NumberField label="duration" value={track.duration ?? 0}
                       min={0} max={120} step={1} integer={true}
                       onchange={(next) => update(index, "duration", next)} />
        </label>
        <label>delay
          <NumberField label="delay" value={track.delay ?? 0}
                       min={0} max={120} step={1} integer={true}
                       onchange={(next) => update(index, "delay", next)} />
        </label>
      </div>
      <div class="row checks">
        <label><input type="checkbox" checked={track.loop ?? true}
                      onchange={(e) => update(index, "loop", e.target.checked)} /> loop</label>
        <label><input type="checkbox" checked={track.pingpong ?? false}
                      onchange={(e) => update(index, "pingpong", e.target.checked)} /> pingpong</label>
      </div>
    </div>
  {/each}
  <div class="addrow">
    <button onclick={add}>+ tween {value.length ? "another" : "a number"}</button>
    <span class="muted">path like ops.0.fill.cells</span>
  </div>
</div>

<style>
  .tweens { display: flex; flex-direction: column; gap: 6px; }
  .tween { border: 1px solid #232c36; border-radius: 4px; padding: 5px 6px;
           display: flex; flex-direction: column; gap: 4px; }
  .head { display: flex; justify-content: space-between; align-items: center;
          color: #7cc4ff; font-size: 11px; text-transform: uppercase;
          letter-spacing: .05em; }
  .path { background: #121821; color: #e6ebf2; border: 1px solid #2b3542;
          border-radius: 4px; padding: 2px 6px; font: 11px/1.6 ui-monospace, monospace; }
  .row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .row label { display: flex; align-items: center; gap: 3px; color: #7f8894;
               font-size: 10px; }
  .row :global(.number-row) { flex: 1; }
  select { background: #121821; color: #e6ebf2; border: 1px solid #2b3542;
           border-radius: 4px; padding: 1px 4px; font: inherit; }
  .checks label { gap: 4px; }
  button { background: #1b222a; color: #cfe0f0; border: 1px solid #2b3542;
           border-radius: 4px; padding: 0 6px; font: 11px/1.7 inherit;
           cursor: pointer; }
  button:hover { border-color: #4a90d9; }
  .remove { color: #ff9a9a; }
  .addrow { display: flex; align-items: center; gap: 6px; }
  .muted { color: #7f8894; font-size: 10px; }
</style>
