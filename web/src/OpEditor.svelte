<script>
  import ValueField from "./ValueField.svelte";
  import NumberField from "./NumberField.svelte";
  import PointField from "./PointField.svelte";

  export let op;
  export let path;
  export let setValue;
  export let setMany;
  export let setName = null;
  export let palette;
  export let textureNames = [];
  export let maskNames = [];
  export let namedMaskNames = [];
  export let pickPointKey = null;
  export let requestPointPick = () => {};

  const ORIGIN_OPS = new Set(["rays", "glitch", "impact", "blood"]);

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

  function addMask(name) {
    if (!name) return;
    setMany([], [[[...path, kind], "mask", name]]);
  }

  function setField(key, value) {
    if (body && Object.prototype.hasOwnProperty.call(body, key)) {
      setValue([...path, kind, key], value);
    } else {
      setMany([], [[[...path, kind], key, value]]);
    }
  }

  $: entries = body && typeof body === "object"
    ? Object.entries(body)
        .filter(([key]) => !(key === "origin" && ORIGIN_OPS.has(kind)))
        .sort((a, b) => {
          const ai = ORDER.indexOf(a[0]), bi = ORDER.indexOf(b[0]);
          return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
        })
    : [];
  $: originPath = [...path, kind, "origin"];
  $: originPicking = pickPointKey === JSON.stringify(originPath);
</script>

<div class="op">
  <div class="kind">{kind}</div>
  <div class="name-row">
    <label>name</label>
    <input value={op.name ?? ""} spellcheck="false"
           placeholder="optional — tweens & named mask"
           title="op name: used by tween paths and as a reusable mask name for paint ops"
           onchange={(e) => setName
             ? setName(e.currentTarget.value)
             : setMany([], [[path, "name", e.currentTarget.value]])} />
  </div>
  {#if body && typeof body === "object"}
    {#each entries as [key, value]}
      <ValueField label={key} {path} {setValue} {setMany} {palette}
                  {textureNames} {maskNames} {namedMaskNames}
                  value={value} childPath={[...path, kind, key]} />
    {/each}
    {#if ORIGIN_OPS.has(kind)}
      <PointField value={body.origin ?? null} picking={originPicking}
                  onchange={(next) => setField("origin", next)}
                  onpick={() => requestPointPick(originPath,
                    (point) => setField("origin", point))} />
    {/if}
    {#if (kind === "paint" || kind === "glow" || kind === "blur"
          || kind === "alpha") && !("mask" in body)}
      {@const listId = `masks-${path.join("-")}`}
      <div class="maskpick">
        <label for={`mask-${path.join("-")}`}>named mask</label>
        <input id={`mask-${path.join("-")}`} list={listId} value=""
               spellcheck="false" placeholder="+ use a mask…"
               title={maskNames.length
                 ? "pick a named mask or type its name"
                 : "no named masks yet — create one from a mask op with 'save as reusable', or type a producer name"}
               onchange={(e) => {
                 const name = e.currentTarget.value.trim();
                 if (name) addMask(name);
                 e.currentTarget.value = "";
               }} />
        <datalist id={listId}>
          {#each maskNames as name}<option value={name}></option>{/each}
        </datalist>
      </div>
    {/if}
    {#if (kind === "blur" || kind === "glow") && "mask" in body}
      <div class="maskopts">
        <div class="maskopt-title">mask shaping</div>
        <NumberField label="mask grow" value={body.grow ?? 0}
                     min={0} max={16} step={1} integer={true}
                     onchange={(next) => setField("grow", next)} />
        <NumberField label="mask feather" value={body.feather ?? 0}
                     min={0} max={16} step={1} integer={true}
                     onchange={(next) => setField("feather", next)} />
        <NumberField label="inside weight" value={body.infill ?? 1}
                     min={0} max={2} step={0.05} integer={false}
                     onchange={(next) => setField("infill", next)} />
        <NumberField label="outside weight" value={body.outfill ?? 0}
                     min={0} max={2} step={0.05} integer={false}
                     onchange={(next) => setField("outfill", next)} />
      </div>
    {/if}
    {#if (kind === "paint" || kind === "alpha") && "mask" in body}
      <label class="maskcheck">
        <input type="checkbox" checked={!!body.mask_invert}
               onchange={(e) => setField("mask_invert", e.currentTarget.checked)} />
        invert mask
      </label>
    {/if}
    {#if kind === "paint" && !("trim" in body)}
      <button class="addtrim" onclick={addTrim}
              title="add an in/out colour band that follows the shape">
        + edge trim
      </button>
    {/if}
  {:else if body !== null && body !== undefined}
    <ValueField label={kind} {path} {setValue} {setMany} {palette}
                {textureNames} {maskNames} {namedMaskNames}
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
  .maskpick { display: grid; grid-template-columns: 88px 1fr; gap: 8px;
              align-items: center; margin-top: 4px; }
  .maskpick label { color: #7f8894; font-size: 11px; }
  .maskpick input { background: #121821; color: #e6ebf2;
                    border: 1px solid #2b3542; border-radius: 4px;
                    padding: 2px 6px; font: inherit; min-width: 0; }
  .maskopts { border: 1px solid #232c36; border-radius: 5px;
              padding: 6px 8px; margin-top: 6px;
              display: flex; flex-direction: column; gap: 3px;
              background: #10161d; }
  .maskopt-title { color: #7cc4ff; font-size: 10px; text-transform: uppercase;
                   letter-spacing: .05em; margin-bottom: 2px; }
  .maskcheck { display: flex; align-items: center; gap: 6px; color: #b9c4d0;
               font-size: 11px; margin-top: 5px; cursor: pointer; }
  .maskcheck input { width: auto; accent-color: #4a90d9; }
  .addtrim { background: #1b222a; color: #cfe0f0; border: 1px solid #2b3542;
             border-radius: 4px; padding: 0 6px; font: 11px/1.7 inherit;
             cursor: pointer; margin-top: 4px; }
  .addtrim:hover { border-color: #4a90d9; }
</style>
