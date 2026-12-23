// Mask bitmaps and rectangle decomposition.
//
// The manifest stores masks as rectangles (`shape.kind = "mask"`, `rects`), so
// painting has to convert back to runs: rows are scanned for horizontal runs
// and identical runs are merged downwards. This is the same decomposition used
// by the Python analyser, so a painted mask stays a normal manifest value.

export type Rect = [number, number, number, number];

export function maskToRects(bits: Uint8Array, width: number, height: number): Rect[] {
  const out: Rect[] = [];
  const open = new Map<string, [number, number, number]>();

  for (let y = 0; y < height; y++) {
    const runs: [number, number][] = [];
    let x = 0;
    while (x < width) {
      if (bits[y * width + x]) {
        const start = x;
        while (x < width && bits[y * width + x]) x++;
        runs.push([start, x]);
      } else {
        x++;
      }
    }
    const present = new Set(runs.map(r => `${r[0]},${r[1]}`));
    for (const [key, [x0, x1, y0]] of [...open.entries()]) {
      if (!present.has(key)) {
        out.push([x0, y0, x1, y]);
        open.delete(key);
      }
    }
    for (const [a, b] of runs) {
      const key = `${a},${b}`;
      if (!open.has(key)) open.set(key, [a, b, y]);
    }
  }
  for (const [, [x0, x1, y0]] of open) out.push([x0, y0, x1, height]);
  return out;
}

export function rectsToMask(rects: Rect[], width: number, height: number): Uint8Array {
  const bits = new Uint8Array(width * height);
  for (const [x0, y0, x1, y1] of rects) {
    for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
      const base = y * width;
      for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) bits[base + x] = 1;
    }
  }
  return bits;
}

export function stamp(
  bits: Uint8Array, width: number, height: number,
  cx: number, cy: number, radius: number, value: 0 | 1,
): void {
  const r = Math.max(0.5, radius);
  // Always touch the pixel containing the pointer so a single tap works
  // regardless of where inside the pixel it lands.
  const px = Math.min(width - 1, Math.max(0, Math.floor(cx)));
  const py = Math.min(height - 1, Math.max(0, Math.floor(cy)));
  bits[py * width + px] = value;
  // Disc test against integer pixel centres (pixel (x,y) covers
  // [x, x+1) x [y, y+1), centre (x+0.5, y+0.5)).
  const x0 = Math.max(0, Math.floor(cx - r - 1));
  const x1 = Math.min(width - 1, Math.ceil(cx + r + 1));
  const y0 = Math.max(0, Math.floor(cy - r - 1));
  const y1 = Math.min(height - 1, Math.ceil(cy + r + 1));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy <= r * r) bits[y * width + x] = value;
    }
  }
}

export function line(
  bits: Uint8Array, width: number, height: number,
  x0: number, y0: number, x1: number, y1: number,
  radius: number, value: 0 | 1,
): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)) * 2);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    stamp(bits, width, height, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, radius, value);
  }
}
