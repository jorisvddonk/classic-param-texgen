// Named-mask post-processing, ported 1:1 from src/texgen/masks.py.
//
// Masks are 0..1 weights, one per pixel. The transparency producer stores
// binary weights; `prepareMask` can invert, dilate and feather them before an
// effect consumes them.

export function prepareMask(values: Float32Array, width: number, height: number,
                            grow = 0, feather = 0,
                            invert = false): Float32Array {
  let out = new Float32Array(width * height);
  for (let i = 0; i < out.length; i++) {
    out[i] = invert ? 1 - values[i] : values[i];
  }
  let radius = Math.max(0, Math.trunc(grow));
  if (radius) {
    const source = out;
    out = new Float32Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let best = 0;
        for (let oy = -radius; oy <= radius; oy++) {
          const yy = Math.min(height - 1, Math.max(0, y + oy));
          for (let ox = -radius; ox <= radius; ox++) {
            const xx = Math.min(width - 1, Math.max(0, x + ox));
            const value = source[yy * width + xx];
            if (value > best) best = value;
          }
        }
        out[y * width + x] = best;
      }
    }
  }
  radius = Math.max(0, Math.trunc(feather));
  if (radius) {
    const source = out;
    out = new Float32Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let total = 0;
        let count = 0;
        for (let oy = -radius; oy <= radius; oy++) {
          const yy = Math.min(height - 1, Math.max(0, y + oy));
          for (let ox = -radius; ox <= radius; ox++) {
            const xx = Math.min(width - 1, Math.max(0, x + ox));
            total += source[yy * width + xx];
            count++;
          }
        }
        out[y * width + x] = total / count;
      }
    }
  }
  return out;
}
