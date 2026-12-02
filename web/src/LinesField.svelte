<script>
  // One input per line of screen text. Enter adds a line, an empty line can be
  // removed with the × button or backspace, and every change commits the whole
  // array through the normal edit path.

  export let label = "lines";
  export let value = [];
  export let onchange = () => {};

  let lines = [...value];
  $: lines = [...value];

  let timer = null;
  let pending = null;

  function flush() {
    if (timer) { clearTimeout(timer); timer = null; }
    if (pending === null) return;
    const next = pending;
    pending = null;
    if (JSON.stringify(next) !== JSON.stringify(value)) onchange(next);
  }

  // typing must not fire one manifest edit per keystroke: settle first, and
  // always flush on blur/Enter
  function commit(next) {
    lines = next;
    pending = next;
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, 500);
  }

  function edit(index, text) {
    const next = [...lines];
    next[index] = text;
    commit(next);
  }

  function add(after = lines.length - 1) {
    const next = [...lines];
    next.splice(after + 1, 0, "");
    commit(next);
    // focus the new input after Svelte renders it
    requestAnimationFrame(() => {
      const inputs = document.querySelectorAll(`[data-lines="${label}"] input`);
      inputs[after + 1]?.focus();
    });
  }

  function remove(index) {
    if (lines.length <= 1) return;
    const next = [...lines];
    next.splice(index, 1);
    commit(next);
  }

  function key(event, index) {
    if (event.key === "Enter") {
      event.preventDefault();
      flush();
      add(index);
    } else if (event.key === "Backspace" && lines[index] === "" && lines.length > 1) {
      event.preventDefault();
      remove(index);
    }
  }
</script>

<div class="lines" data-lines={label}>
  <div class="head">
    <span class="muted">{label}</span>
    <button class="add" onclick={() => add()} title="add a line">+ line</button>
  </div>
  {#each lines as line, index}
    <div class="row">
      <input type="text" value={line} maxlength="20" spellcheck="false"
             placeholder={index === 0 ? "text drawn on the screen" : ""}
             oninput={(e) => edit(index, e.currentTarget.value)}
             onchange={flush}
             onblur={flush}
             onkeydown={(e) => key(e, index)} />
      <button class="remove" disabled={lines.length <= 1}
              onclick={() => remove(index)} title="remove this line">×</button>
    </div>
  {/each}
  <div class="hint muted">
    {lines.join(" / ").length > 0
      ? `${lines.join(" / ").length} chars`
      : "the 5×7 font fits about 10 characters per line"}
  </div>
</div>

<style>
  .lines { display: flex; flex-direction: column; gap: 3px; padding: 3px 0; }
  .head { display: flex; align-items: center; justify-content: space-between; }
  .muted { color: #7f8894; font-size: 11px; }
  .row { display: grid; grid-template-columns: 1fr 24px; gap: 4px; }
  input {
    background: #121821; color: #e6ebf2; border: 1px solid #2b3542;
    border-radius: 4px; padding: 2px 6px; font: inherit; width: 100%;
  }
  input:focus { border-color: #4a90d9; outline: none; }
  button {
    background: #1b222a; color: #cfe0f0; border: 1px solid #2b3542;
    border-radius: 4px; font: inherit; cursor: pointer; padding: 0 6px;
  }
  button:disabled { opacity: .35; cursor: default; }
  .add { font-size: 11px; padding: 0 6px; }
  .remove { padding: 0 4px; }
  .hint { font-size: 10px; }
</style>
