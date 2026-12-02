<script>
  // A number you can drag, slide or type. Dragging the label scrubs the value
  // (shift = fine, alt = coarse); the slider covers the common range; the box
  // is there for precision, not as the only way in.

  export let label = "";
  export let value = 0;
  export let min = 0;
  export let max = 100;
  export let step = 1;
  export let integer = true;
  export let onchange = () => {};

  let live = value;
  $: live = value;

  let dragging = false;
  let startX = 0;
  let startValue = 0;

  function clamp(v) {
    const bounded = Math.min(max, Math.max(min, v));
    if (integer) return Math.round(bounded);
    const decimals = step < 0.01 ? 3 : step < 0.1 ? 2 : 2;
    return Math.round(bounded / step) * step === 0
      ? Number(bounded.toFixed(decimals))
      : Number((Math.round(bounded / step) * step).toFixed(decimals));
  }

  function begin(event) {
    event.preventDefault();
    dragging = true;
    startX = event.clientX;
    startValue = live;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    document.body.style.cursor = "ew-resize";
  }

  function move(event) {
    if (!dragging) return;
    const speed = event.altKey ? 10 : event.shiftKey ? 0.1 : 1;
    const scale = (max - min) / 240;         // a full range per ~240 px
    const delta = (event.clientX - startX) * scale * speed;
    live = clamp(startValue + delta);
  }

  function end() {
    dragging = false;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    document.body.style.cursor = "";
    if (live !== value) onchange(live);
  }

  function fromSlider(event) {
    live = clamp(Number(event.target.value));
  }

  function commitSlider() {
    if (live !== value) onchange(live);
  }

  function typed(event) {
    const next = clamp(Number(event.target.value));
    live = next;
    if (next !== value) onchange(next);
  }
</script>

<div class="num" class:dragging>
  <span class="label"
        onpointerdown={begin}
        title={`${label} — drag to change (shift = fine, alt = coarse)`}>{label}</span>
  <div class="controls">
    <input type="range" {min} {max} {step} value={live}
           oninput={fromSlider} onchange={commitSlider} aria-label={label} />
    <input class="box" type="number" {min} {max} {step} value={live}
           onchange={typed} aria-label={`${label} value`} />
  </div>
</div>

<style>
  .num { display: grid; grid-template-columns: 88px 1fr; gap: 8px;
         align-items: center; padding: 1px 0; }
  .label { color: #7f8894; font-size: 11px; cursor: ew-resize;
           user-select: none; overflow: hidden; text-overflow: ellipsis;
           border-bottom: 1px dashed #2b3542; }
  .label:hover { color: #cfe0f0; border-color: #4a90d9; }
  .controls { display: grid; grid-template-columns: 1fr 54px; gap: 6px;
              align-items: center; }
  input[type=range] { width: 100%; accent-color: #4a90d9; }
  .box { background: #121821; color: #e6ebf2; border: 1px solid #2b3542;
         border-radius: 4px; padding: 1px 4px; font: inherit; width: 100%;
         text-align: right; font-size: 11px; }
  .dragging .label { color: #9fd0ff; }
</style>
