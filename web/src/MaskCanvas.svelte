<script>
  // Black/white pixel-exact mask viewer used by the editor's mask preview.
  export let bitmap;       // Uint8Array, 0..255 per pixel
  export let width = 64;
  export let height = 64;
  export let zoom = 1;
  export let cssSize = null;

  let canvas;
  let offscreen;

  function draw() {
    if (!canvas || !bitmap || !width || !height) return;
    if (!offscreen) offscreen = document.createElement("canvas");
    if (offscreen.width !== width) offscreen.width = width;
    if (offscreen.height !== height) offscreen.height = height;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      const value = bitmap[i] > 127 ? 255 : 0;
      data[i * 4] = value;
      data[i * 4 + 1] = value;
      data[i * 4 + 2] = value;
      data[i * 4 + 3] = 255;
    }
    offscreen.getContext("2d").putImageData(
      new ImageData(data, width, height), 0, 0);
    const targetW = width * zoom;
    const targetH = height * zoom;
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(offscreen, 0, 0, canvas.width, canvas.height);
  }

  $: if (canvas && bitmap) draw();
  $: if (width, height) draw();
  $: if (zoom) draw();
</script>

<canvas bind:this={canvas} class="maskview"
        style={cssSize
          ? `width:${cssSize}px;height:${cssSize}px`
          : `width:${width * zoom}px;height:${height * zoom}px`}></canvas>

<style>
  .maskview { display: block; image-rendering: pixelated; background: #000; }
</style>
