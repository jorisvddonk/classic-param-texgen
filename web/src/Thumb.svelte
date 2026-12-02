<script>
  // Gallery thumbnail. Frame 0 at rest; hovering plays the animation, which
  // is the quickest way to see whether a texture actually moves.
  import TextureCanvas from "./TextureCanvas.svelte";

  export let rendered;
  export let table;
  export let cssSize = 40;
  export let play = false;

  let frame = 0;
  let timer = null;

  function start() {
    if (!rendered || rendered.frames.length < 2) return;
    stop();
    timer = setInterval(() => {
      frame = (frame + 1) % rendered.frames.length;
    }, 160);
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
    frame = 0;
  }

  import { onDestroy } from "svelte";
  $: if (play) start(); else stop();
  onDestroy(stop);
</script>

<div class="thumb">
  <TextureCanvas {rendered} {table} {frame} zoom={1} {cssSize} />
  {#if rendered.frames.length > 1}
    <span class="frames">{rendered.frames.length}</span>
  {/if}
</div>

<style>
  .thumb { position: relative; }
  .frames { position: absolute; right: 2px; bottom: 1px; font-size: 9px;
            color: #9fd0ff; background: #0b0f13cc; padding: 0 3px;
            border-radius: 3px; }
</style>
