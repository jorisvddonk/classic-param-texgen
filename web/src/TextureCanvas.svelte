<script>
  import { onMount } from "svelte";
  import { frameRgba } from "./engine/index";

  export let rendered;      // engine Rendered
  export let table;         // ColourTable
  export let frame = 0;
  export let zoom = 1;
  export let cssSize = null;

  let canvas;
  let offscreen;

  function draw() {
    if (!canvas || !rendered || !table) return;
    const w = rendered.width, h = rendered.height;
    const f = Math.min(frame, rendered.frames.length - 1);
    if (!offscreen) {
      offscreen = document.createElement("canvas");
    }
    if (offscreen.width !== w || offscreen.height !== h) {
      offscreen.width = w; offscreen.height = h;
    }
    if (canvas.width !== w * zoom || canvas.height !== h * zoom) {
      canvas.width = w * zoom; canvas.height = h * zoom;
    }
    const octx = offscreen.getContext("2d");
    octx.putImageData(new ImageData(frameRgba(rendered, table, f), w, h), 0, 0);
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(offscreen, 0, 0, canvas.width, canvas.height);
  }

  $: if (canvas && rendered && table) draw();
  $: if (frame !== undefined) draw();
  $: if (zoom) draw();
  onMount(draw);
</script>

<canvas bind:this={canvas} class="tex"
        style={cssSize ? `width:${cssSize}px;height:${cssSize}px` : ""}></canvas>

<style>
  .tex { image-rendering: pixelated; display: block; }
</style>
