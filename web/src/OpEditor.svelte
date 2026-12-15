<script>
  import ValueField from "./ValueField.svelte";

  export let op;
  export let path;
  export let setValue;
  export let setMany;
  export let setName = null;
  export let palette;
  export let textureNames = [];

  $: kind = op && typeof op === "object"
    ? Object.keys(op).find(key => key !== "name") ?? "?"
    : "?";
  $: body = kind === "?" ? null : op[kind];
  // content first: it is what people actually edit on a screen op
  const ORDER = ["content", "shape", "fill", "trim", "border", "clip",
                 "radius", "passes", "colour", "colour2", "amount",
                 "strength", "threshold", "levels", "clamp", "gap", "shade",
                 "clean_above", "index", "rects"];
 
  function addTrim() {
    setMany([], [[[...path, kind], "trim", [{
      side: "in", size: 2, colour: [0, 0, 0], style: "none",
      highlight: [92, 92, 84], shadow: [6, 6, 6],
    }]]]);
  }

  $: entries = body && typeof body === "object"
    ? Object.entries(body).sort((a, b) => {
        const ai = ORDER.indexOf(a[0]), bi = ORDER.indexOf(b[0]);
        return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
      })
    : [];
</script>

<div class="op">
  <div class="kind">{kind}</div>
  <div class="name-row">
    <label>name</label>
    <input value={op.name ?? ""} spellcheck="false"
           placeholder="optional, for tween paths"
           onchange={(e) => setName
             ? setName(e.currentTarget.value)
             : setMany([], [[path, "name", e.currentTarget.value]])} />
  </div>
  {#if body && typeof body === "object"}
    {#each entries as [key, value]}
      <ValueField label={key} {path} {setValue} {setMany} {palette}
                  {textureNames}
                  value={value} childPath={[...path, kind, key]} />
    {/each}
    {#if kind === "paint" && !("trim" in body)}
      <button class="addtrim" onclick={addTrim}
              title="add an in/out colour band that follows the shape">
        + edge trim
      </button>
    {/if}
  {:else if body !== null && body !== undefined}
    <ValueField label={kind} {path} {setValue} {setMany} {palette}
                {textureNames}
                value={body} childPath={[...path, kind]} />
  {/if}
</div>

<style>
  .op { border: 1px solid #232c36; border-radius: 6px; padding: 8px 10px; }
  .kind { color: #ffca7a; font-size: 11px; text-transform: uppercase;
          letter-spacing: .06em; margin-bottom: 6px; }
  .name-row { display: grid; grid-template-columns: 88px 1fr; gap: 8px;
              align-items: center; margin-bottom: 6px; }
  .name-row label { color: #7f8894; font-size: 11px; }
  .name-row input { background: #121821; color: #e6ebf2;
                    border: 1px solid #2b3542; border-radius: 4px;
                    padding: 2px 6px; font: 11px/1.6 ui-monospace, monospace; }
  .addtrim { background: #1b222a; color: #cfe0f0; border: 1px solid #2b3542;
             border-radius: 4px; padding: 0 6px; font: 11px/1.7 inherit;
             cursor: pointer; margin-top: 4px; }
  .addtrim:hover { border-color: #4a90d9; }
</style>
