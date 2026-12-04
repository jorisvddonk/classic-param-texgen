// Named-mask post-processing, ported 1:1 from src/texgen/masks.py.
//
// Masks are 0..1 weights, one per pixel. The transparency producer stores
// binary weights; `prepareMask` can dilate and feather them and blend separate
// inside/outside weights before an effect consumes them.

function growMask(values: Float32Array, width: number, height: number,
                  radius: number): Float32Array {
  if (radius <= 0) return new Float32Array(values);
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let best = 0;
      for (let oy = -radius; oy <= radius; oy++) {
        const yy = Math.min(height - 1, Math.max(0, y + oy));
        for (let ox = -radius; ox <= radius; ox++) {
          const xx = Math.min(width - 1, Math.max(0, x + ox));
          const value = values[yy * width + xx];
          if (value > best) best = value;
        }
      }
      out[y * width + x] = best;
    }
  }
  return out;
}

function featherMask(values: Float32Array, width: number, height: number,
                     radius: number): Float32Array {
  if (radius <= 0) return new Float32Array(values);
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let total = 0;
      let count = 0;
      for (let oy = -radius; oy <= radius; oy++) {
        const yy = Math.min(height - 1, Math.max(0, y + oy));
        for (let ox = -radius; ox <= radius; ox++) {
          const xx = Math.min(width - 1, Math.max(0, x + ox));
          total += values[yy * width + xx];
          count++;
        }
      }
      out[y * width + x] = total / count;
    }
  }
  return out;
}

export function prepareMask(values: Float32Array, width: number, height: number,
                            grow = 0, feather = 0,
                            infill = 1, outfill = 0): Float32Array {
  // Gate on the original mask boundary so infill can never write into
  // the outfill side (or vice versa). Grow/feather only shape the falloff
  // within each side.
  const hard = new Uint8Array(width * height);
  for (let i = 0; i < hard.length; i++) hard[i] = values[i] > 0.5 ? 1 : 0;
  const grown = growMask(values, width, height,
                         Math.max(0, Math.trunc(grow)));
  const soft = featherMask(grown, width, height,
                           Math.max(0, Math.trunc(feather)));
  const inside = Math.max(0, infill);
  const outside = Math.max(0, outfill);
  const out = new Float32Array(width * height);
  for (let i = 0; i < out.length; i++) {
    out[i] = hard[i]
      ? inside * soft[i]
      : outside * (1 - soft[i]);
  }
  return out;
}
