<script>
  import ValueField from "./ValueField.svelte";

  export let op;
  export let path;
  export let setValue;
  export let setMany;
  export let palette;

  $: kind = op && typeof op === "object" ? Object.keys(op)[0] : "?";
  $: body = kind === "?" ? null : op[kind];
  // content first: it is what people actually edit on a screen op
  const ORDER = ["content", "shape", "fill", "border", "clip", "strength",
                 "clamp", "gap", "shade", "amount", "clean_above", "index",
                 "rects"];
  $: entries = body && typeof body === "object"
    ? Object.entries(body).sort((a, b) => {
        const ai = ORDER.indexOf(a[0]), bi = ORDER.indexOf(b[0]);
        return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
      })
    : [];
</script>

<div class="op">
  <div class="kind">{kind}</div>
  {#if body && typeof body === "object"}
    {#each entries as [key, value]}
      <ValueField label={key} {path} {setValue} {setMany} {palette}
                  value={value} childPath={[...path, kind, key]} />
    {/each}
  {:else if body !== null && body !== undefined}
    <ValueField label={kind} {path} {setValue} {setMany} {palette}
                value={body} childPath={[...path, kind]} />
  {/if}
</div>

<style>
  .op { border: 1px solid #232c36; border-radius: 6px; padding: 8px 10px; }
  .kind { color: #ffca7a; font-size: 11px; text-transform: uppercase;
          letter-spacing: .06em; margin-bottom: 6px; }
</style>
