<script>
  import ValueField from "./ValueField.svelte";

  export let op;
  export let path;
  export let setValue;
  export let palette;

  $: kind = op && typeof op === "object" ? Object.keys(op)[0] : "?";
  $: body = kind === "?" ? null : op[kind];
</script>

<div class="op">
  <div class="kind">{kind}</div>
  {#if body && typeof body === "object"}
    {#each Object.entries(body) as [key, value]}
      <ValueField label={key} {path} {setValue} {palette}
                  value={value} childPath={[...path, kind, key]} />
    {/each}
  {:else if body !== null && body !== undefined}
    <ValueField label={kind} {path} {setValue} {palette}
                value={body} childPath={[...path, kind]} />
  {/if}
</div>

<style>
  .op { border: 1px solid #232c36; border-radius: 6px; padding: 8px 10px; }
  .kind { color: #ffca7a; font-size: 11px; text-transform: uppercase;
          letter-spacing: .06em; margin-bottom: 6px; }
</style>
