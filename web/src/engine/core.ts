// Core drawing primitives, ported 1:1 from the Python modules
// (field.py, shapes.py, fills.py, borders.py, effects.py).
//
// Parity notes: Python rounds with banker's rounding, JS rounds half up, and
// Python integers are arbitrary precision. Both are reproduced explicitly so
// the port is byte-identical, not just visually close.

import type { Border, Fill, Manifest, MaskDef, RGB, Rect, Shape, Transparent, Trim, WeightedColour } from "./types";

export type Tri = [number, number, number];
import { DEMO_SOURCES } from "./demoSource";

// ---------------------------------------------------------------- numeric ----

export function pyRound(value: number): number {
  const floor = Math.floor(value);
  const diff = value - floor;
  if (diff > 0.5) return floor + 1;
  if (diff < 0.5) return floor;
  return floor % 2 === 0 ? floor : floor + 1;   // ties to even, like Python
}

export function clamp(value: number): number {
  if (value < 0) return 0;
  if (value > 255) return 255;
  return pyRound(value);
}

const quiltCache = new Map<string, (Tri | null)[][]>();

/** Block-sequential quilting over the tile dictionary, cached per render. */
function quiltField(fill: any, seed: number, box: number[], table: any): (Tri | null)[][] {
  const size = Math.max(1, fill.patch_size ?? 8);
  const ov = Math.max(0, Math.min(size - 1, fill.patch_overlap ?? 0));
  const stride = Math.max(1, size - ov);
  const indices: number[][] | undefined = fill.patch_indices?.length ? fill.patch_indices : undefined;
  const tiles: Tri[][] | undefined = fill.patches?.length ? fill.patches : undefined;
  const count = indices ? indices.length : (tiles ? tiles.length : 0);
  const weights: number[] = (fill.patch_weights && fill.patch_weights.length)
    ? fill.patch_weights : new Array(count).fill(1);
  const topk = Math.max(1, fill.patch_topk ?? 4);
  const [x0, y0, x1, y1] = box;
  const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
  const first = indices ? indices[0] : tiles![0];
  const key = `${seed}|${x0},${y0},${w},${h}|${size}|${stride}|${topk}|${count}|`
    + `${weights.slice(0, 3).join(",")}|${first.slice(0, 6).join(",")}`;
  const cached = quiltCache.get(key);
  if (cached) return cached;
  const canvas: (Tri | null)[][] = Array.from({ length: h }, () => new Array(w).fill(null));
  const filled: boolean[][] = Array.from({ length: h }, () => new Array(w).fill(false));
  const quota = (fill.patch_quota ?? 0) > 0 && table;
  const ncol = quota ? table.colours.length : 0;
  const tileCounts: number[][] = [];
  const target: number[] = new Array(ncol).fill(0);
  const running: number[] = new Array(ncol).fill(0);
  let placed = 0;
  if (quota) {
    for (let ti = 0; ti < count; ti++) {
      const tile = indices ? indices[ti] : tiles![ti];
      const cc = new Array(ncol).fill(0);
      for (const v of tile) {
        if (indices) cc[v]++;
        else cc[Math.round(table.nearest(v as any))]++;
      }
      tileCounts.push(cc);
    }
    const wsum = weights.reduce((s, v) => s + v, 0) || 1;
    for (let ti = 0; ti < count; ti++) {
      for (let c = 0; c < ncol; c++) target[c] += weights[ti] * tileCounts[ti][c] / (wsum * size * size);
    }
  }
  const coverageError = (counts: number[], total: number): number => {
    if (!total) return 0;
    let e = 0;
    for (let c = 0; c < ncol; c++) e += Math.abs(counts[c] / total - target[c]);
    return e;
  };
  for (let gy = 0; gy + size <= h || gy === 0; gy += stride) {
    for (let gx = 0; gx + size <= w || gx === 0; gx += stride) {
      let masked = 0;
      for (let ly = 0; ly < size && gy + ly < h; ly++) {
        for (let lx = 0; lx < size && gx + lx < w; lx++) {
          if (filled[gy + ly][gx + lx]) masked++;
        }
      }
      let ti: number;
      if (masked === 0) {
        const total = weights.reduce((s, v) => s + v, 0) || 1;
        const pick = hash01(seed + 85, gx, gy) * total;
        let acc = 0;
        ti = count - 1;
        for (let i = 0; i < count; i++) {
          acc += weights[i];
          if (pick < acc) { ti = i; break; }
        }
      } else {
        const scored: [number, number][] = [];
        for (let cand = 0; cand < count; cand++) {
          const tile = indices ? indices[cand] : tiles![cand];
          let ssd = 0;
          for (let ly = 0; ly < size && gy + ly < h; ly++) {
            for (let lx = 0; lx < size && gx + lx < w; lx++) {
              if (!filled[gy + ly][gx + lx]) continue;
              const at = ly * size + lx;
              let tc: ArrayLike<number>;
              if (indices) {
                const idx = at < tile.length ? tile[at] : tile[0];
                tc = table ? table.colours[idx] : [0, 0, 0];
              } else {
                tc = tile[at] ?? tile[0];
              }
              const px = canvas[gy + ly][gx + lx]!;
              ssd += (tc[0]-px[0]) ** 2 + (tc[1]-px[1]) ** 2 + (tc[2]-px[2]) ** 2;
            }
          }
          scored.push([ssd, cand]);
        }
        scored.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        let top = scored.slice(0, topk);
        if (quota) {
          const baseErr = coverageError(running, placed);
          const kept: [number, number][] = [];
          for (const [ssd, ti] of top) {
            const proj = running.map((v, c) => v + tileCounts[ti][c]);
            if (coverageError(proj, placed + size * size) <= baseErr + 1e-9) kept.push([ssd, ti]);
          }
          if (kept.length) top = kept;
        }
        const total = top.reduce((s, [, idx]) => s + weights[idx], 0) || 1;
        const pick = hash01(seed + 85, gx, gy) * total;
        let acc = 0;
        ti = top[0][1];
        for (const [, cand] of top) {
          acc += weights[cand];
          if (pick < acc) { ti = cand; break; }
        }
        const mergeCap = fill.patch_merge ?? 0;
        if (mergeCap > 0) {
          const ranked = top.map(([, c]) => c);
          const order = [ti, ...ranked.filter((c) => c !== ti)];
          for (const cand of order) {
            const tileC = indices ? indices[cand] : tiles![cand];
            let merges = 0;
            for (let ly = 0; ly < size && gy + ly < h; ly++) {
              for (let lx = 0; lx < size && gx + lx < w; lx++) {
                const yy = gy + ly, xx = gx + lx;
                if (filled[yy][xx]) continue;
                const at = ly * size + lx;
                let cc: ArrayLike<number>;
                if (indices) {
                  const idx = at < tileC.length ? tileC[at] : tileC[0];
                  cc = table ? table.colours[idx] : [0, 0, 0];
                } else {
                  cc = tileC[at] ?? tileC[0];
                }
                for (const [ny, nx] of [[yy-1, xx], [yy+1, xx], [yy, xx-1], [yy, xx+1]]) {
                  if (ny >= 0 && ny < h && nx >= 0 && nx < w && filled[ny][nx]) {
                    const px = canvas[ny][nx]!;
                    if (px[0] === cc[0] && px[1] === cc[1] && px[2] === cc[2]) { merges++; break; }
                  }
                }
              }
            }
            if (merges <= mergeCap) { ti = cand; break; }
          }
        }
      }
      const tile = indices ? indices[ti] : tiles![ti];
      for (let ly = 0; ly < size && gy + ly < h; ly++) {
        for (let lx = 0; lx < size && gx + lx < w; lx++) {
          if (filled[gy + ly][gx + lx]) continue;
          const at = ly * size + lx;
          if (indices) {
            const idx = at < tile.length ? tile[at] : tile[0];
            canvas[gy + ly][gx + lx] = table ? table.colours[idx] : [0, 0, 0];
          } else {
            canvas[gy + ly][gx + lx] = tile[at] ?? tile[0];
          }
        }
      }
      for (let ly = 0; ly < size && gy + ly < h; ly++) {
        for (let lx = 0; lx < size && gx + lx < w; lx++) filled[gy + ly][gx + lx] = true;
      }
      if (quota) {
        for (let c = 0; c < ncol; c++) running[c] += tileCounts[ti][c];
        placed += size * size;
      }
    }
  }
  if (quiltCache.size > 8) quiltCache.clear();
  quiltCache.set(key, canvas);
  return canvas;
}

export function luma(rgb: ArrayLike<number>): number {
  return 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
}

/** One subpixel of the supersampled confetti field. */
function confettiSub(palette: Tri[], fill: any, seed: number, xx: number, yy: number,
                     x0: number, y0: number, ss: number): Tri {
  const cell = Math.max(1, fill.cells ?? 1) * ss;
  const gx = Math.floor((xx - x0) / cell);
  const gy = Math.floor((yy - y0) / cell);
  let t: number;
  if (fill.sequence === "r2") {
    t = (((gx * 0.7548776662466927 + gy * 0.5698402909980532 + hash01(seed, 3, 5)
          + hash01(seed + 31, Math.floor(gx / (8 * ss)), Math.floor(gy / (8 * ss)))) % 1) + 1) % 1;
  } else {
    t = hash01(seed + 17, gx, gy);
  }
  let colour = palette[Math.min(palette.length - 1, Math.floor(t * palette.length))];
  const lump = fill.lump ?? 0;
  if (lump > 0 && hash01(seed + 19, gx, gy) < lump) {
    const lumpCell = Math.max(1, fill.lump_cells ?? 8) * ss;
    const warpScale = Math.max(1, lumpCell * (fill.lump_warp ?? 2));
    const wx = (fbm(seed + 43, xx, yy, warpScale, 2, 0.5) - 0.5)
      * (fill.lump_jitter ?? 0) * lumpCell;
    const wy = (fbm(seed + 47, xx, yy, warpScale, 2, 0.5) - 0.5)
      * (fill.lump_jitter ?? 0) * lumpCell;
    const lx = Math.floor((xx - x0 + wx) / lumpCell);
    const ly = Math.floor((yy - y0 + wy) / lumpCell);
    colour = palette[Math.min(palette.length - 1,
      Math.floor(hash01(seed + 23, lx, ly) * palette.length))];
  }
  return colour;
}

const blockTiles = new Map<string, number>();

/** Choose a tile whose overlap matches the already-placed neighbours.
 *
 *  Blocks are processed in raster order, so the overlapping pixels come from
 *  earlier blocks; their colours are read from those blocks' cached tile
 *  choices (the raster field is not yet painted there). */
function seamTile(field: any, seed: number, bx: number, by: number, size: number,
                  stride: number, weights: number[], indices: number[][] | undefined,
                  tiles: RGB[][] | undefined, table: any, topk = 4,
                  greedy = 0): number {
  const key = `${seed}|${bx}|${by}`;
  const cached = blockTiles.get(key);
  if (cached !== undefined) return cached;
  const ov = size - stride;
  const offs: [number, number][] = [];
  for (let ly = 0; ly < size; ly++) {
    for (let lx = 0; lx < size; lx++) {
      if ((by > 0 && ly < ov) || (bx > 0 && lx < ov)) offs.push([ly, lx]);
    }
  }
  if (!offs.length) {
    const choice = Math.floor(hash01(seed + 85, bx, by) * weights.length) % weights.length;
    blockTiles.set(key, choice);
    return choice;
  }
  const canvas: Tri[] = offs.map(([ly, lx]) => {
    let nbx: number, nby: number, ny: number, nx: number;
    if (by > 0 && ly < ov && bx > 0 && lx < ov) { nbx = bx - 1; nby = by - 1; ny = ly + stride; nx = lx + stride; }
    else if (by > 0 && ly < ov) { nbx = bx; nby = by - 1; ny = ly + stride; nx = lx; }
    else { nbx = bx - 1; nby = by; ny = ly; nx = lx + stride; }
    const tiNb = blockTiles.get(`${seed}|${nbx}|${nby}`) ?? 0;
    if (indices) {
      const idx = indices[tiNb][ny * size + nx];
      return table ? table.colours[idx] : [0, 0, 0];
    }
    return tiles![tiNb][ny * size + nx];
  });
  const scored: [number, number][] = [];
  for (let ti = 0; ti < weights.length; ti++) {
    const tile = indices ? indices[ti] : tiles![ti];
    let ssd = 0;
    for (let oi = 0; oi < offs.length; oi++) {
      const [ly, lx] = offs[oi];
      const at = ly * size + lx;
      let tc: ArrayLike<number>;
      if (indices) {
        const idx = at < tile.length ? tile[at] : tile[0];
        tc = table.colours[idx];
      } else {
        tc = tile[at] ?? tile[0];
      }
      const px = canvas[oi];
      ssd += (tc[0]-px[0]) ** 2 + (tc[1]-px[1]) ** 2 + (tc[2]-px[2]) ** 2;
    }
    scored.push([ssd, ti]);
  }
  scored.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const top = scored.slice(0, Math.max(1, topk));
  if (greedy > 0 && top.length > 1 && top[0][0] <= greedy * Math.max(1, top[1][0])) {
    blockTiles.set(key, top[0][1]);
    return top[0][1];
  }
  const total = top.reduce((s, [, ti]) => s + weights[ti], 0) || 1;
  const pick = hash01(seed + 85, bx, by) * total;
  let acc = 0;
  let choice = top[0][1];
  for (const [, ti] of top) {
    acc += weights[ti];
    if (pick < acc) { choice = ti; break; }
  }
  if (blockTiles.size > 8192) blockTiles.clear();
  blockTiles.set(key, choice);
  return choice;
}

/** True when this pixel should be keyed out of the painted layer. */
export function isTransparent(rgb: ArrayLike<number>, spec: Transparent): boolean {
  if (spec.luma != null) {
    const value = luma(rgb);
    if (value >= spec.luma[0] && value <= spec.luma[1]) return true;
  }
  const tolerance = Math.max(0, spec.tolerance ?? 0);
  for (const colour of spec.colours ?? []) {
    if (Math.abs(rgb[0] - colour[0]) <= tolerance
        && Math.abs(rgb[1] - colour[1]) <= tolerance
        && Math.abs(rgb[2] - colour[2]) <= tolerance) return true;
  }
  for (const [low, high] of spec.ranges ?? []) {
    if (rgb[0] >= low[0] && rgb[0] <= high[0]
        && rgb[1] >= low[1] && rgb[1] <= high[1]
        && rgb[2] >= low[2] && rgb[2] <= high[2]) return true;
  }
  return false;
}

export function mix(a: ArrayLike<number>, b: ArrayLike<number>, t: number): Tri {
  return [a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t,
          a[2] + (b[2] - a[2]) * t];
}

/** Stable pseudo-random 0..1; the same integer pipeline as field.rnd. */
export function rnd(seed: number, i: number): number {
  let x = (Math.imul(seed | 0, 1103515245) + Math.imul(i | 0, 2654435761) + 0x9e3779b9) >>> 0;
  x = (x ^ (x >>> 15)) >>> 0;
  x = Math.imul(x, 2246822519) >>> 0;
  x = (x ^ (x >>> 13)) >>> 0;
  return (x & 0xffffff) / 16777215.0;
}

export function seedOf(text: string): number {
  // CRC-32, matching zlib.crc32 over latin-1 bytes.
  let crc = 0xffffffff;
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) & 0xff;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// ----------------------------------------------------------------- palette ----

export class ColourTable {
  colours: Tri[];
  bits: number;
  scale: number;
  private cache = new Map<string, number>();

  constructor(colours: Tri[], bits = 6) {
    this.colours = colours;
    this.bits = bits;
    this.scale = bits ? 255 / ((1 << bits) - 1) : 1;
  }

  nearest(rgb: ArrayLike<number>, exclude = -1): number {
    const r = Math.max(0, Math.min(255, pyRound(rgb[0])));
    const g = Math.max(0, Math.min(255, pyRound(rgb[1])));
    const b = Math.max(0, Math.min(255, pyRound(rgb[2])));
    const key = `${r},${g},${b},${exclude}`;
    const cached = this.cache.get(key);
    if (cached !== undefined) return cached;
    const s = (1 << this.bits) - 1;
    const scale = s / 255;
    const tr = r * scale, tg = g * scale, tb = b * scale;
    let best = Infinity, index = 0;
    for (let i = 0; i < this.colours.length; i++) {
      if (i === exclude) continue;
      const c = this.colours[i];
      const d = (tr - c[0]) ** 2 + (tg - c[1]) ** 2 + (tb - c[2]) ** 2;
      if (d < best) { best = d; index = i; }
    }
    this.cache.set(key, index);
    return index;
  }

  toRgb(index: number): Tri {
    const [r, g, b] = this.colours[index];
    return [Math.min(255, pyRound(r * this.scale)),
            Math.min(255, pyRound(g * this.scale)),
            Math.min(255, pyRound(b * this.scale))];
  }
}

// ------------------------------------------------------------------- field ----

export class Field {
  width: number;
  height: number;
  rgb: Int32Array;          // width*height*3, 0..255
  mask: Uint8Array | null = null;
  /** pixels an effect keys out (1 = transparent) */
  alpha: Uint8Array;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.rgb = new Int32Array(width * height * 3);
    this.alpha = new Uint8Array(width * height);
  }

  private visible(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
    return this.mask === null || this.mask[y * this.width + x] !== 0;
  }

  set(x: number, y: number, colour: ArrayLike<number>): void {
    x = Math.trunc(x); y = Math.trunc(y);
    if (!this.visible(x, y)) return;
    const base = (y * this.width + x) * 3;
    this.rgb[base] = clamp(colour[0]);
    this.rgb[base + 1] = clamp(colour[1]);
    this.rgb[base + 2] = clamp(colour[2]);
  }

  get(x: number, y: number): Tri {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return [0, 0, 0];
    const base = (y * this.width + x) * 3;
    return [this.rgb[base], this.rgb[base + 1], this.rgb[base + 2]];
  }

  add(x: number, y: number, delta: number): void {
    if (!this.visible(x, y)) return;
    const base = (y * this.width + x) * 3;
    this.rgb[base] = clamp(this.rgb[base] + delta);
    this.rgb[base + 1] = clamp(this.rgb[base + 1] + delta);
    this.rgb[base + 2] = clamp(this.rgb[base + 2] + delta);
  }

  rect(x0: number, y0: number, x1: number, y1: number, colour: ArrayLike<number>): void {
    const r = clamp(colour[0]), g = clamp(colour[1]), b = clamp(colour[2]);
    for (let y = Math.max(0, y0); y < Math.min(this.height, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(this.width, x1); x++) {
        const index = y * this.width + x;
        if (this.mask !== null && this.mask[index] === 0) continue;
        const base = index * 3;
        this.rgb[base] = r; this.rgb[base + 1] = g; this.rgb[base + 2] = b;
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, colour: ArrayLike<number>): void {
    x0 = Math.trunc(x0); y0 = Math.trunc(y0); x1 = Math.trunc(x1); y1 = Math.trunc(y1);
    let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, colour);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  disc(cx: number, cy: number, r: number, colour: ArrayLike<number>): void {
    for (let y = Math.trunc(cy - r); y <= Math.trunc(cy + r); y++) {
      for (let x = Math.trunc(cx - r); x <= Math.trunc(cx + r); x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) this.set(x, y, colour);
      }
    }
  }

  withMask<T>(mask: Uint8Array | null, body: () => T): T {
    const previous = this.mask;
    this.mask = mask;
    try { return body(); } finally { this.mask = previous; }
  }
}

// ------------------------------------------------------------------ shapes ----

export function rectMask(width: number, height: number, rect: Rect,
                          corner = 0, radius = 0): Uint8Array {
  const [x0, y0, x1, y1] = rect;
  const mask = new Uint8Array(width * height);
  for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
    const inset = Math.max(corner - (y - y0), corner - (y1 - 1 - y), 0);
    const a = Math.max(0, x0 + inset);
    const b = Math.min(width, x1 - inset);
    if (b <= a) continue;
    const base = y * width;
    for (let x = a; x < b; x++) {
      if (radius) {
        const dx = Math.min(x - x0, x1 - 1 - x);
        const dy = Math.min(y - y0, y1 - 1 - y);
        if (dx < radius && dy < radius) {
          if ((radius - dx) ** 2 + (radius - dy) ** 2 > radius * radius) continue;
        }
      }
      mask[base + x] = 1;
    }
  }
  return mask;
}

export function polyMask(width: number, height: number, points: [number, number][]): Uint8Array {
  const mask = new Uint8Array(width * height);
  if (points.length < 3) return mask;
  const ys = points.map(p => p[1]);
  const xs = points.map(p => p[0]);
  const y0 = Math.max(0, Math.trunc(Math.min(...ys)));
  const y1 = Math.min(height, Math.trunc(Math.max(...ys)) + 1);
  const x0 = Math.max(0, Math.trunc(Math.min(...xs)));
  const x1 = Math.min(width, Math.trunc(Math.max(...xs)) + 1);
  const n = points.length;
  for (let y = y0; y < y1; y++) {
    const base = y * width;
    for (let x = x0; x < x1; x++) {
      let inside = false;
      let j = n - 1;
      for (let i = 0; i < n; i++) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if ((yi > y) !== (yj > y)) {
          if (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
        }
        j = i;
      }
      if (inside) mask[base + x] = 1;
    }
  }
  return mask;
}

export function dilate(mask: Uint8Array, width: number, height: number, steps: number): Uint8Array {
  let out = mask.slice();
  for (let step = 0; step < steps; step++) {
    const src = out.slice();
    for (let y = 1; y < height - 1; y++) {
      const base = y * width;
      for (let x = 1; x < width - 1; x++) {
        if (src[base + x]) continue;
        if (src[base + x - 1] || src[base + x + 1]
            || src[base - width + x] || src[base + width + x]) out[base + x] = 1;
      }
    }
  }
  return out;
}

export function erode(mask: Uint8Array, width: number, height: number, steps: number): Uint8Array {
  let out = mask.slice();
  for (let step = 0; step < steps; step++) {
    const src = out.slice();
    for (let y = 1; y < height - 1; y++) {
      const base = y * width;
      for (let x = 1; x < width - 1; x++) {
        if (!src[base + x]) continue;
        if (!(src[base + x - 1] && src[base + x + 1]
              && src[base - width + x] && src[base + width + x])) out[base + x] = 0;
      }
    }
  }
  return out;
}

// -------------------------------------------------- extended shape family ----

const TAU = 6.283185307179586;

function ellipseInto(mask: Uint8Array, width: number, height: number,
                     rect: Rect): void {
  const [x0, y0, x1, y1] = rect;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const rx = Math.max(0.5, (x1 - x0) / 2), ry = Math.max(0.5, (y1 - y0) / 2);
  for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
    const dy = (y + 0.5 - cy) / ry;
    const base = y * width;
    for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
      const dx = (x + 0.5 - cx) / rx;
      if (dx * dx + dy * dy <= 1) mask[base + x] = 1;
    }
  }
}

function ellipseMask(width: number, height: number, rect: Rect): Uint8Array {
  const mask = new Uint8Array(width * height);
  ellipseInto(mask, width, height, rect);
  return mask;
}

function polyPoints(rect: Rect, count: number, angle = 0, inner = 1,
                    teeth = 0): [number, number][] {
  const [x0, y0, x1, y1] = rect;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const rx = (x1 - x0) / 2, ry = (y1 - y0) / 2;
  const points: [number, number][] = [];
  const total = teeth > 0 ? teeth * 2 : count;
  for (let index = 0; index < Math.max(3, total); index++) {
    const radius = teeth > 0
      ? (index % 2 === 0 ? 1 : Math.max(0.05, inner)) : 1;
    const theta = (angle * Math.PI) / 180 + (TAU * index) / Math.max(1, total);
    points.push([cx + rx * radius * Math.cos(theta),
                 cy + ry * radius * Math.sin(theta)]);
  }
  return points;
}

function ringMask(width: number, height: number, rect: Rect, thickness: number): Uint8Array {
  const outer = ellipseMask(width, height, rect);
  const [x0, y0, x1, y1] = rect;
  const inset = Math.max(0, thickness);
  const hole = inset
    ? ellipseMask(width, height, [x0 + inset, y0 + inset, x1 - inset, y1 - inset])
    : new Uint8Array(width * height);
  const out = new Uint8Array(width * height);
  for (let i = 0; i < out.length; i++) out[i] = outer[i] && !hole[i] ? 1 : 0;
  return out;
}

function frameMask(width: number, height: number, rect: Rect, thickness: number): Uint8Array {
  const [x0, y0, x1, y1] = rect;
  const mask = new Uint8Array(width * height);
  for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
    const base = y * width;
    for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
      if (x < x0 + thickness || x >= x1 - thickness
          || y < y0 + thickness || y >= y1 - thickness) mask[base + x] = 1;
    }
  }
  return mask;
}

function gridMask(width: number, height: number, rect: Rect, spacing: number,
                  thickness: number): Uint8Array {
  const [x0, y0, x1, y1] = rect;
  const step = Math.max(2, spacing);
  const mask = new Uint8Array(width * height);
  for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
    const base = y * width;
    for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
      if ((x - x0) % step < Math.max(1, thickness)
          || (y - y0) % step < Math.max(1, thickness)) mask[base + x] = 1;
    }
  }
  return mask;
}

function stripesMask(width: number, height: number, rect: Rect, spacing: number,
                     thickness: number, angle: number): Uint8Array {
  const [x0, y0, x1, y1] = rect;
  const step = Math.max(2, spacing);
  const cos = Math.cos((angle * Math.PI) / 180);
  const sin = Math.sin((angle * Math.PI) / 180);
  const mask = new Uint8Array(width * height);
  for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
    const base = y * width;
    for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
      const u = x * cos + y * sin;
      let m = u % step;
      if (m < 0) m += step;
      if (m < Math.max(1, thickness)) mask[base + x] = 1;
    }
  }
  return mask;
}

function checkerMask(width: number, height: number, rect: Rect, spacing: number): Uint8Array {
  const [x0, y0, x1, y1] = rect;
  const step = Math.max(2, spacing);
  const mask = new Uint8Array(width * height);
  for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
    const base = y * width;
    for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
      if ((Math.floor((x - x0) / step) + Math.floor((y - y0) / step)) % 2 === 0) {
        mask[base + x] = 1;
      }
    }
  }
  return mask;
}

function crossMask(width: number, height: number, rect: Rect, thickness: number): Uint8Array {
  const [x0, y0, x1, y1] = rect;
  const cx = Math.floor((x0 + x1) / 2), cy = Math.floor((y0 + y1) / 2);
  const armX = Math.max(1, Math.floor((y1 - y0) * Math.max(1, thickness) / 200));
  const armY = Math.max(1, Math.floor((x1 - x0) * Math.max(1, thickness) / 200));
  const mask = new Uint8Array(width * height);
  for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
    const base = y * width;
    for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
      if (Math.abs(x - cx) < armY || Math.abs(y - cy) < armX) mask[base + x] = 1;
    }
  }
  return mask;
}

function archMask(width: number, height: number, rect: Rect): Uint8Array {
  const [x0, y0, x1, y1] = rect;
  const cy = Math.floor((y0 + y1) / 2);
  const top = ellipseMask(width, height, [x0, y0, x1, cy + 1]);
  const mask = new Uint8Array(width * height);
  for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
    const base = y * width;
    for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
      if ((y >= cy && x0 <= x && x < x1) || top[base + x]) mask[base + x] = 1;
    }
  }
  return mask;
}

function waveplateMask(width: number, height: number, rect: Rect, waves: number,
                       amplitude: number): Uint8Array {
  const [x0, y0, x1, y1] = rect;
  const span = Math.max(1, x1 - x0);
  const mask = new Uint8Array(width * height);
  for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
    const base = y * width;
    for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
      const phase = (TAU * Math.max(1, waves) * (x - x0)) / span;
      const offset = pyRound(amplitude * (0.5 + 0.5 * Math.sin(phase)));
      if (y0 + offset <= y && y < y1 - offset) mask[base + x] = 1;
    }
  }
  return mask;
}

function arrowPoints(rect: Rect, thickness: number,
                     direction: string): [number, number][] {
  const [x0, y0, x1, y1] = rect;
  const w = x1 - x0, h = y1 - y0;
  const shaft = Math.max(1, (Math.min(w, h) * Math.max(1, thickness)) / 200);
  const head = Math.min(w, h) * 0.38;
  if (direction === "left" || direction === "right") {
    const cy = y0 + h / 2;
    if (direction === "right") {
      return [[x0, cy - shaft], [x1 - head, cy - shaft], [x1 - head, y0],
              [x1, cy], [x1 - head, y1], [x1 - head, cy + shaft],
              [x0, cy + shaft]];
    }
    return [[x1, cy - shaft], [x0 + head, cy - shaft], [x0 + head, y0],
            [x0, cy], [x0 + head, y1], [x0 + head, cy + shaft],
            [x1, cy + shaft]];
  }
  const cx = x0 + w / 2;
  if (direction === "down") {
    return [[cx - shaft, y0], [cx - shaft, y1 - head], [x0, y1 - head],
            [cx, y1], [x1, y1 - head], [cx + shaft, y1 - head],
            [cx + shaft, y0]];
  }
  return [[cx - shaft, y1], [cx - shaft, y0 + head], [x0, y0 + head],
          [cx, y0], [x1, y0 + head], [cx + shaft, y0 + head],
          [cx + shaft, y1]];
}

function segmentDistance(px: number, py: number, ax: number, ay: number,
                         bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0
    : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length));
  const qx = ax + t * dx, qy = ay + t * dy;
  return Math.hypot(px - qx, py - qy);
}

function chevronMask(width: number, height: number, rect: Rect, thickness: number,
                     direction: string): Uint8Array {
  const [x0, y0, x1, y1] = rect;
  const cx = (x0 + x1) / 2;
  const down = direction === "down" || direction === "right";
  const ay = down ? y0 : y1;
  const by = down ? y1 : y0;
  const half = Math.max(0.5, thickness / 2);
  const mask = new Uint8Array(width * height);
  for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
    const base = y * width;
    for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
      const px = x + 0.5, py = y + 0.5;
      if (segmentDistance(px, py, x0, ay, cx, by) <= half
          || segmentDistance(px, py, cx, by, x1, ay) <= half) mask[base + x] = 1;
    }
  }
  return mask;
}

function armMask(width: number, height: number, rect: Rect, thickness: number,
                 kind: string): Uint8Array {
  const [x0, y0, x1, y1] = rect;
  const w = x1 - x0, h = y1 - y0;
  const bar = Math.max(1, Math.floor(Math.min(w, h) * Math.max(4, thickness) / 100));
  const mask = new Uint8Array(width * height);
  for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
    const base = y * width;
    for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
      const lx = x - x0, ly = y - y0;
      let hit: boolean;
      if (kind === "tshape") hit = ly < bar || Math.abs(lx - Math.floor(w / 2)) < Math.floor(bar / 2);
      else if (kind === "lshape") hit = lx < bar || ly >= h - bar;
      else if (kind === "ushape") hit = lx < bar || lx >= w - bar || ly >= h - bar;
      else hit = lx < bar || lx >= w - bar || Math.abs(ly - Math.floor(h / 2)) < Math.floor(bar / 2);
      if (hit) mask[base + x] = 1;
    }
  }
  return mask;
}

function halfMask(width: number, height: number, rect: Rect, direction: string,
                  quarter: boolean): Uint8Array {
  const full = ellipseMask(width, height, rect);
  const [x0, y0, x1, y1] = rect;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const mask = new Uint8Array(width * height);
  for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
    const base = y * width;
    for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
      if (!full[base + x]) continue;
      const left = x + 0.5 <= cx;
      const top = y + 0.5 <= cy;
      let keep: boolean;
      if (quarter) {
        if (direction === "up") keep = left && top;
        else if (direction === "right") keep = !left && top;
        else if (direction === "down") keep = left && !top;
        else keep = !left && !top;
      } else {
        if (direction === "up") keep = top;
        else if (direction === "down") keep = !top;
        else if (direction === "left") keep = left;
        else keep = !left;
      }
      if (keep) mask[base + x] = 1;
    }
  }
  return mask;
}

function blobMask(width: number, height: number, rect: Rect, power: number): Uint8Array {
  const [x0, y0, x1, y1] = rect;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const rx = Math.max(0.5, (x1 - x0) / 2), ry = Math.max(0.5, (y1 - y0) / 2);
  const exponent = Math.max(0.12, power);
  const mask = new Uint8Array(width * height);
  for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
    const dy = Math.abs((y + 0.5 - cy) / ry);
    const base = y * width;
    for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
      const dx = Math.abs((x + 0.5 - cx) / rx);
      if (Math.pow(dx, exponent) + Math.pow(dy, exponent) <= 1) mask[base + x] = 1;
    }
  }
  return mask;
}

function extendedShapeMask(width: number, height: number, shape: Shape): Uint8Array | null {
  const rect = shape.rect as Rect;
  switch (shape.kind) {
    case "ellipse": return ellipseMask(width, height, rect);
    case "ring": return ringMask(width, height, rect, shape.thickness ?? 40);
    case "regular":
      return polyMask(width, height,
        polyPoints(rect, Math.max(3, shape.sides ?? 0), shape.angle ?? 0));
    case "star": {
      const teeth = shape.teeth || Math.max(3, shape.sides || 5);
      return polyMask(width, height,
        polyPoints(rect, teeth * 2, shape.angle ?? 0,
                   (shape.depth ?? 45) / 100, teeth));
    }
    case "gear": {
      const teeth = shape.teeth || Math.max(3, shape.sides || 8);
      const gear = polyMask(width, height,
        polyPoints(rect, teeth * 2, shape.angle ?? 0,
                   (shape.depth ?? 45) / 100, teeth));
      const [x0, y0, x1, y1] = rect;
      const cx = Math.floor((x0 + x1) / 2), cy = Math.floor((y0 + y1) / 2);
      const holeR = Math.max(1,
        Math.floor(Math.min(x1 - x0, y1 - y0) * Math.max(5, 100 - (shape.depth ?? 45)) / 400));
      const hole = ellipseMask(width, height,
        [cx - holeR, cy - holeR, cx + holeR, cy + holeR]);
      const out = new Uint8Array(width * height);
      for (let i = 0; i < out.length; i++) out[i] = gear[i] && !hole[i] ? 1 : 0;
      return out;
    }
    case "cross": return crossMask(width, height, rect, shape.thickness ?? 40);
    case "capsule": {
      const [x0, y0, x1, y1] = rect;
      return rectMask(width, height, rect, 0,
        Math.floor(Math.min(x1 - x0, y1 - y0) / 2));
    }
    case "arch": return archMask(width, height, rect);
    case "diamond":
      return polyMask(width, height, polyPoints(rect, 4, (shape.angle ?? 0) - 90));
    case "triangle":
      return polyMask(width, height, polyPoints(rect, 3, (shape.angle ?? 0) - 90));
    case "hexagon":
      return polyMask(width, height, polyPoints(rect, 6, shape.angle ?? 0));
    case "octagon":
      return polyMask(width, height, polyPoints(rect, 8, (shape.angle ?? 0) + 22.5));
    case "frame":
      return frameMask(width, height, rect, Math.max(1, Math.floor((shape.thickness ?? 40) / 4)));
    case "grid":
      return gridMask(width, height, rect, shape.spacing ?? 8,
                      Math.max(1, Math.floor((shape.thickness ?? 40) / 10)));
    case "stripes":
      return stripesMask(width, height, rect, shape.spacing ?? 8,
                         Math.max(1, Math.floor((shape.thickness ?? 40) / 10)),
                         shape.angle ?? 0);
    case "checker":
      return checkerMask(width, height, rect, shape.spacing ?? 8);
    case "waveplate":
      return waveplateMask(width, height, rect, shape.waves ?? 3, shape.amplitude ?? 3);
    case "arrow":
      return polyMask(width, height,
        arrowPoints(rect, shape.thickness ?? 40, shape.direction ?? "right"));
    case "blob": return blobMask(width, height, rect, shape.power ?? 2);
    case "chevron":
      return chevronMask(width, height, rect,
        Math.max(2, Math.floor((shape.thickness ?? 40) / 5)),
        shape.direction ?? "right");
    case "tshape": case "lshape": case "ushape": case "hshape":
      return armMask(width, height, rect, shape.thickness ?? 30, shape.kind);
    case "semicircle":
      return halfMask(width, height, rect, shape.direction ?? "up", false);
    case "quarter":
      return halfMask(width, height, rect, shape.direction ?? "up", true);
    case "pentagon":
      return polyMask(width, height, polyPoints(rect, 5, (shape.angle ?? 0) - 90));
    case "heptagon":
      return polyMask(width, height, polyPoints(rect, 7, (shape.angle ?? 0) - 90));
    case "nonagon":
      return polyMask(width, height, polyPoints(rect, 9, (shape.angle ?? 0) - 90));
    case "decagon":
      return polyMask(width, height, polyPoints(rect, 10, (shape.angle ?? 0) - 90));
    default: return null;
  }
}

function base64ToBytes(text: string): Uint8Array {
  const padded = text + "=".repeat((4 - (text.length % 4)) % 4);
  let binary: string;
  try {
    binary = atob(padded);
  } catch {
    throw new Error("invalid base64 mask bits");
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function decodeMaskBits(bits: string, width: number, height: number): Uint8Array {
  const count = Math.max(0, width * height);
  const needed = Math.floor((count + 7) / 8);
  const raw = base64ToBytes(bits);
  if (raw.length > needed) {
    throw new Error(
      `mask bits: expected at most ${needed} bytes for ${width}x${height}, got ${raw.length}`);
  }
  const mask = new Uint8Array(count);
  for (let index = 0; index < count; index++) {
    const byte = index >> 3;
    if (byte < raw.length && (raw[byte] & (1 << (index & 7)))) mask[index] = 1;
  }
  return mask;
}

export function encodeMaskBits(mask: Uint8Array, width: number, height: number): string {
  const count = Math.max(0, width * height);
  const raw = new Uint8Array(Math.floor((count + 7) / 8));
  for (let index = 0; index < count; index++) {
    if (mask[index]) raw[index >> 3] |= 1 << (index & 7);
  }
  let length = raw.length;
  while (length > 0 && raw[length - 1] === 0) length--;
  return bytesToBase64(raw.subarray(0, length));
}

function overlayMask(dest: Uint8Array, destWidth: number, destHeight: number,
                     src: Uint8Array, srcWidth: number, srcHeight: number): void {
  const limitX = Math.min(destWidth, srcWidth);
  const limitY = Math.min(destHeight, srcHeight);
  for (let y = 0; y < limitY; y++) {
    const destBase = y * destWidth;
    const srcBase = y * srcWidth;
    for (let x = 0; x < limitX; x++) {
      if (src[srcBase + x]) dest[destBase + x] = 1;
    }
  }
}

function circleInto(mask: Uint8Array, width: number, height: number,
                    circle: [number, number, number]): void {
  const [cx, cy, radius] = circle;
  if (!(radius > 0)) return;
  const r2 = radius * radius;
  const x0 = Math.max(0, Math.floor(cx - radius));
  const x1 = Math.min(width, Math.ceil(cx + radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const y1 = Math.min(height, Math.ceil(cy + radius));
  for (let y = y0; y < y1; y++) {
    const dy = (y + 0.5) - cy;
    const base = y * width;
    for (let x = x0; x < x1; x++) {
      const dx = (x + 0.5) - cx;
      if (dx * dx + dy * dy <= r2) mask[base + x] = 1;
    }
  }
}

function fillMaskGeometry(mask: Uint8Array, width: number, height: number,
                          geom: Shape | MaskDef, manifest: Manifest | null,
                          stack: string[]): void {
  for (const [x0, y0, x1, y1] of geom.rects ?? []) {
    for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
      const base = y * width;
      for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) mask[base + x] = 1;
    }
  }
  for (const rect of geom.ellipses ?? []) ellipseInto(mask, width, height, rect);
  for (const circle of geom.circles ?? []) circleInto(mask, width, height, circle);
  if (geom.bits !== null && geom.bits !== undefined) {
    const bw = geom.width || width;
    const bh = geom.height || height;
    const src = decodeMaskBits(geom.bits, bw, bh);
    overlayMask(mask, width, height, src, bw, bh);
  }
  if (geom.ref) {
    if (!manifest) throw new Error("mask reference needs a manifest context");
    const src = namedMaskMask(geom.ref, manifest, stack);
    overlayMask(mask, width, height, src.mask, src.width, src.height);
  }
}

function namedMaskMask(name: string, manifest: Manifest,
                       stack: string[]): { mask: Uint8Array; width: number; height: number } {
  if (stack.includes(name)) {
    throw new Error(`mask reference cycle: ${[...stack, name].join(" -> ")}`);
  }
  const definition = manifest.masks?.[name];
  if (!definition) throw new Error(`unknown mask ${JSON.stringify(name)}`);
  const mw = definition.width || manifest.canvas.width;
  const mh = definition.height || manifest.canvas.height;
  let mask = new Uint8Array(mw * mh);
  fillMaskGeometry(mask, mw, mh, definition, manifest, [...stack, name]);
  const inset = definition.inset ?? 0;
  if (inset > 0) mask = erode(mask, mw, mh, inset);
  return { mask, width: mw, height: mh };
}

export function shapeMask(width: number, height: number, shape: Shape,
                         manifest: Manifest | null = null): Uint8Array {
  let mask: Uint8Array;
  const extended = extendedShapeMask(width, height, shape);
  if (extended !== null) {
    mask = extended;
    const inset = shape.inset ?? 0;
    if (inset > 0) mask = erode(mask, width, height, inset);
    return mask;
  }
  if (shape.kind === "whole") {
    mask = new Uint8Array(width * height).fill(1);
  } else if (shape.kind === "mask") {
    mask = new Uint8Array(width * height);
    fillMaskGeometry(mask, width, height, shape, manifest, []);
  } else if (shape.kind === "polygon") {
    mask = polyMask(width, height, shape.points ?? []);
  } else {
    // chamfer uses corner, round uses radius; ignore the other kind's value
    const corner = shape.kind === "chamfer" ? (shape.corner ?? 0) : 0;
    const radius = shape.kind === "round" ? (shape.radius ?? 0) : 0;
    mask = rectMask(width, height, shape.rect as Rect, corner, radius);
  }
  const inset = shape.inset ?? 0;
  if (inset > 0) mask = erode(mask, width, height, inset);
  return mask;
}

export function bbox(mask: Uint8Array, width: number, height: number): Rect {
  let x0 = width, y0 = height, x1 = 0, y1 = 0;
  for (let y = 0; y < height; y++) {
    const base = y * width;
    for (let x = 0; x < width; x++) {
      if (!mask[base + x]) continue;
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x + 1 > x1) x1 = x + 1;
      if (y + 1 > y1) y1 = y + 1;
    }
  }
  if (x1 <= x0) return [0, 0, 0, 0];
  return [x0, y0, x1, y1];
}

// ------------------------------------------------------------------- fills ----

export function profileColour(stops: [number, Tri][], y: number, height: number): Tri {
  if (!stops.length) return [0, 0, 0];
  const position = y / Math.max(1, height);
  if (position <= stops[0][0]) return stops[0][1];
  for (let i = 0; i + 1 < stops.length; i++) {
    const [p0, c0] = stops[i];
    const [p1, c1] = stops[i + 1];
    if (position <= p1) {
      const f = (position - p0) / Math.max(1e-6, p1 - p0);
      return mix(c0, c1, f);
    }
  }
  return stops[stops.length - 1][1];
}

export function plasmaColour(u: number, v: number, t: number, speed: number,
                             terms = 15, freqX = 1, freqY = 1.3,
                             extraPhase = 0): number {
  const wave = t * speed * Math.PI * 2 + extraPhase;
  let value = 0, count = 0;
  if (terms & 1) { value += Math.sin(u * freqX + wave); count++; }
  if (terms & 2) { value += Math.sin(v * freqY - wave * 0.8); count++; }
  if (terms & 4) { value += Math.sin((u + v) * 0.7 + wave * 1.4); count++; }
  if (terms & 8) { value += Math.sin(Math.hypot(u - 4, v - 4) * 1.2 - wave); count++; }
  return count === 0 ? 0.5 : (value / count + 1) / 2;
}

function noise2(seed: number, x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = rnd(seed + ix * 374761, iy * 668265);
  const b = rnd(seed + (ix + 1) * 374761, iy * 668265);
  const c = rnd(seed + ix * 374761, (iy + 1) * 668265);
  const d = rnd(seed + (ix + 1) * 374761, (iy + 1) * 668265);
  return (a + (b - a) * sx)
    + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
}

function fbm(seed: number, x: number, y: number, scale: number,
             octaves: number, roughness: number): number {
  let total = 0, amplitude = 1, norm = 0, frequency = 1;
  for (let i = 0; i < Math.max(1, octaves); i++) {
    total += noise2(seed, (x / scale) * frequency,
                    (y / scale) * frequency) * amplitude;
    norm += amplitude;
    amplitude *= Math.max(0.05, Math.min(0.95, roughness));
    frequency *= 2;
  }
  return total / Math.max(1e-6, norm);
}

function noise2Periodic(seed: number, x: number, y: number,
                        periodX: number, periodY: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const px = Math.max(1, periodX), py = Math.max(1, periodY);
  const at = (a: number, b: number): number =>
    rnd(seed + positiveMod(a, px) * 374761,
        positiveMod(b, py) * 668265);
  const a = at(ix, iy);
  const b = at(ix + 1, iy);
  const c = at(ix, iy + 1);
  const d = at(ix + 1, iy + 1);
  return (a + (b - a) * sx)
    + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
}

function fbmPeriodic(seed: number, x: number, y: number, w: number, h: number,
                     scale: number, octaves: number, roughness: number): number {
  const periodsX = Math.max(1, pyRound(w / Math.max(1e-6, scale)));
  const periodsY = Math.max(1, pyRound(h / Math.max(1e-6, scale)));
  let total = 0, amplitude = 1, norm = 0, frequency = 1;
  for (let i = 0; i < Math.max(1, octaves); i++) {
    const nx = Math.max(1, pyRound(periodsX * frequency));
    const ny = Math.max(1, pyRound(periodsY * frequency));
    const u = (x / Math.max(1e-6, w)) * nx;
    const v = (y / Math.max(1e-6, h)) * ny;
    total += noise2Periodic(seed, u, v, nx, ny) * amplitude;
    norm += amplitude;
    amplitude *= Math.max(0.05, Math.min(0.95, roughness));
    frequency *= 2;
  }
  return total / Math.max(1e-6, norm);
}

function voronoi(seed: number, x: number, y: number, scale: number): [number, number, number] {
  const gx = Math.floor(x / scale), gy = Math.floor(y / scale);
  let best = 1e9, second = 1e9, bestId = 0;
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = gx + ox, cy = gy + oy;
      const px = (cx + rnd(seed + cx * 31, cy * 17 + 3)) * scale;
      const py = (cy + rnd(seed + cx * 17, cy * 31 + 7)) * scale;
      const d = Math.hypot(x - px, y - py);
      if (d < best) { second = best; best = d; bestId = cx * 92821 + cy * 68917; }
      else if (d < second) second = d;
    }
  }
  return [best, second, bestId];
}

function positiveMod(value: number, step: number): number {
  return value - Math.floor(value / step) * step;
}

function hash01(seed: number, a: number, b = 0): number {
  return rnd(seed + a * 7919, b * 104729);
}

function rampColour(ramp: any, colour: ArrayLike<number>, table: any): RGB {
  const start = Math.max(0, Math.min(255, ramp.start ?? 0));
  const length = Math.max(1, Math.min(256 - start, ramp.length ?? 16));
  let t = Math.max(0, Math.min(1, (0.299 * colour[0] + 0.587 * colour[1]
    + 0.114 * colour[2]) / 255));
  const first = table.toRgb(start);
  const last = table.toRgb(start + length - 1);
  const lf = 0.299 * first[0] + 0.587 * first[1] + 0.114 * first[2];
  const ll = 0.299 * last[0] + 0.587 * last[1] + 0.114 * last[2];
  if (lf >= ll) t = 1 - t;
  if (ramp.reverse) t = 1 - t;
  const index = start + pyRound(t * (length - 1));
  const c = table.toRgb(Math.max(0, Math.min(255, index)));
  return [c[0], c[1], c[2]];
}

export function paintFill(field: Field, mask: Uint8Array, fill: Fill,
                          box: Rect, seed: number,
                          frame = 0, frames = 1, table?: any): void {
  const kind = fill.kind ?? "flat";
  if (kind === "none") return;
  if (fill.seed) seed = fill.seed;
  const [x0, y0, x1, y1] = box;
  const w = Math.max(1, x1 - x0);
  const h = Math.max(1, y1 - y0);
  const colour = fill.colour ?? [0, 0, 0];
  const colour2 = fill.colour2 ?? [0, 0, 0];
  const colour3 = fill.colour3 ?? [0, 0, 0];
  const brushed = fill.brushed ?? 0;
  const progress = frames > 1 ? frame / (frames - 1) : 0.5;
  const pulseSpan = Math.max(1, Math.max(field.width, field.height));
  const pulseAngle = ((fill.angle ?? 0) * Math.PI) / 180;
  const pulseSx = Math.cos(pulseAngle), pulseSy = Math.sin(pulseAngle);
  const pulsePhase = (fill.speed ?? 1) * frame / Math.max(1, frames);
  const pulseLevel = fill.levels?.length
    ? fill.levels[frame % fill.levels.length] : 1;

  for (let y = Math.max(0, y0); y < Math.min(field.height, y1); y++) {
    const base = y * field.width;
    for (let x = Math.max(0, x0); x < Math.min(field.width, x1); x++) {
      if (!mask[base + x]) continue;
      let rgb: ArrayLike<number>;
      if (kind === "nebula") {
        const span = Math.max(w, h);
        const baseScale = Math.max(2, span / Math.max(1, fill.cells ?? 8)
          * Math.max(0.1, fill.scale ?? 1));
        const px = x + (fill.offset_x ?? 0) - x0;
        const py = y + (fill.offset_y ?? 0) - y0;
        const warpScale = baseScale * 1.7;
        const wx = (fbm(seed + 71, px, py, warpScale, 3, 0.55) - 0.5)
          * (fill.warp ?? 0.35) * baseScale;
        const wy = (fbm(seed + 73, px, py, warpScale, 3, 0.55) - 0.5)
          * (fill.warp ?? 0.35) * baseScale;
        let n = fbm(seed + 77, px + wx, py + wy, baseScale,
                    fill.octaves ?? 3, fill.roughness ?? 0.5);
        n = Math.max(0, Math.min(1, (n - 0.5) * (fill.contrast ?? 1.6) + 0.5));
        const haze = n * n * (3 - 2 * n);
        const c1 = mix(colour, colour2, haze);
        const split = fill.split ?? 0.5;
        if (n > split) {
          const core = (n - split) / Math.max(1e-6, 1 - split);
          rgb = mix(c1, colour3, Math.min(1, core * core * 1.4));
        } else {
          rgb = c1;
        }
      } else if (kind === "plasma") {
        const t = frames > 1 ? frame / (frames - 1) : 0.5;
        const u = ((x - x0) / w) * Math.PI * 2 * Math.max(0.01, fill.scale ?? 1);
        const v = ((y - y0) / h) * Math.PI * 2 * Math.max(0.01, fill.scale ?? 1);
        rgb = mix(fill.colour ?? [0, 0, 0], fill.colour2 ?? [0, 0, 0],
                  plasmaColour(u, v, t, fill.speed ?? 1, fill.terms ?? 15,
                               fill.freq_x ?? 1, fill.freq_y ?? 1.3,
                               fill.phase ?? 0));
      } else if (kind === "panels") {
        const cell = Math.max(4, fill.cells ?? 8);
        const px = x + (fill.offset_x ?? 0), py = y + (fill.offset_y ?? 0);
        const row = Math.floor(py / cell);
        const shift = row % 2 ? Math.floor(cell / 2) : 0;
        const col = Math.floor((px + shift) / cell);
        const lx = (px + shift) % cell, ly = py % cell;
        const shade = rnd(seed + col * 13, row * 29);
        rgb = mix(colour, colour2, 0.22 + shade * 0.72);
        if (lx < 1 || ly < 1) rgb = mix(rgb, colour3, 0.8);
        else if (lx < 2 || ly < 2) rgb = mix(rgb, colour2, 0.4);
        if ((lx - 2) ** 2 + (ly - 2) ** 2 <= 1.5) rgb = mix(rgb, colour2, 0.85);
        else if ((lx - (cell - 3)) ** 2 + (ly - (cell - 3)) ** 2 <= 1.5) rgb = mix(rgb, colour3, 0.6);
      } else if (kind === "vent") {
        const cell = Math.max(4, fill.cells ?? 8);
        const px = x + (fill.offset_x ?? 0), py = y + (fill.offset_y ?? 0);
        const band = py % cell;
        if (band < cell * 0.58) {
          const f = 0.35 + 0.4 * (1 - band / (cell * 0.58));
          rgb = mix(colour, colour2, f);
          if (band < 1) rgb = mix(rgb, colour2, 0.6);
          else if (band > cell * 0.45) rgb = mix(rgb, colour3, 0.45);
        } else rgb = mix(colour3, colour, 0.35);
        if (px % Math.max(cell * 2, 8) < 2) rgb = mix(rgb, colour3, 0.7);
      } else if (kind === "pipes") {
        const cell = Math.max(4, fill.cells ?? 8);
        const px = x + (fill.offset_x ?? 0), py = y + (fill.offset_y ?? 0);
        const period = cell * 2;
        const local = px % period;
        if (local < cell) {
          const f = local / Math.max(1, cell - 1);
          const shade = Math.sin(f * Math.PI);
          rgb = mix(colour, colour2, 0.18 + shade * 0.8);
          if (f > 0.25 && f < 0.4) rgb = mix(rgb, colour3, 0.55);
          else if (f > 0.82) rgb = mix(rgb, colour3, 0.6);
        } else rgb = mix(colour3, colour, 0.3);
        if (py % Math.max(cell * 3, 10) < 2) rgb = mix(rgb, colour2, 0.55);
      } else if (kind === "grate") {
        const cell = Math.max(4, fill.cells ?? 8);
        const px = x + (fill.offset_x ?? 0), py = y + (fill.offset_y ?? 0);
        const lx = px % cell, ly = py % cell;
        if (lx < 2 || ly < 2) {
          rgb = mix(colour, colour2, 0.55);
          if (lx === 0 || ly === 0) rgb = mix(rgb, colour2, 0.75);
        } else rgb = mix(colour3, colour, 0.25);
      } else if (kind === "hexPlate") {
        const cell = Math.max(4, fill.cells ?? 8);
        const px = x + (fill.offset_x ?? 0), py = y + (fill.offset_y ?? 0);
        const row = Math.floor(py / cell);
        const offset = row % 2 ? Math.floor(cell / 2) : 0;
        const col = Math.floor((px + offset) / cell);
        const cx = col * cell - offset + cell / 2;
        const cy = row * cell + cell / 2;
        const radius = Math.hypot(px + 0.5 - cx, py + 0.5 - cy);
        const shade = rnd(seed + col * 11, row * 23);
        rgb = mix(colour, colour2, 0.2 + shade * 0.75);
        if (radius > cell * 0.43) rgb = mix(rgb, colour3, 0.8);
        else if (radius > cell * 0.35) rgb = mix(rgb, colour2, 0.35);
        if (radius < 1.8) rgb = mix(rgb, colour2, 0.8);
      } else if (kind === "concrete") {
        const px = x + (fill.offset_x ?? 0), py = y + (fill.offset_y ?? 0);
        const n = fbm(seed + 81, px, py, Math.max(2, fill.cells ?? 8),
                      fill.octaves ?? 3, fill.roughness ?? 0.5);
        rgb = mix(colour, colour2, Math.max(0, Math.min(1, n * (fill.contrast ?? 1.6))));
        const pores = fbm(seed + 83, px, py, Math.max(2, fill.cells ?? 8) * 1.9, 2, 0.6);
        if (pores > 0.72) rgb = mix(rgb, colour3, 0.7);
        else if (pores < 0.16) rgb = mix(rgb, colour2, 0.35);
        const cracks = fbm(seed + 85, px, py, Math.max(2, fill.cells ?? 8) * 3.1, 2, 0.55);
        if (Math.abs(cracks - 0.5) < 0.025) rgb = mix(rgb, colour3, 0.75);
      } else if (kind === "steel") {
        const px = x + (fill.offset_x ?? 0), py = y + (fill.offset_y ?? 0);
        const grain = fbm(seed + 87, px, py, Math.max(1, fill.cells ?? 8), 3, 0.5);
        const streak = 0.5 + 0.5 * Math.sin((py + grain * 5) * 0.75);
        rgb = mix(colour, colour2, 0.18 + streak * 0.58 + grain * 0.18);
        if (rnd(seed + px * 13, py * 29) > 0.965) rgb = mix(rgb, colour3, 0.65);
      } else if (kind === "paletteBands") {
        const cell = Math.max(2, fill.cells ?? 8);
        const offset = Math.trunc(progress * (fill.speed ?? 1) * cell * 4);
        const band = Math.floor((x + (fill.offset_x ?? 0) + y
          + (fill.offset_y ?? 0) + offset) / cell) % 3;
        rgb = [colour, colour2, fill.colour3 ?? [0, 0, 0]][band];
      } else if (kind === "colorPulse") {
        const pulse = 0.5 + 0.5 * Math.sin(progress * (fill.speed ?? 1) * TAU
          + (fill.phase ?? 0));
        rgb = mix(colour, colour2, pulse);
      } else if (kind === "pulseWave") {
        const waves = Math.max(0.01, fill.waves ?? 1);
        let projection: number;
        if (fill.scan === "quadrant") {
          const dx = x + 0.5 < field.width / 2 ? 1 : -1;
          const dy = y + 0.5 < field.height / 2 ? -1 : 1;
          projection = ((x + 0.5) * dx + (y + 0.5) * dy) / pulseSpan;
        } else {
          projection = ((x + 0.5) * pulseSx + (y + 0.5) * pulseSy) / pulseSpan;
        }
        const wave = 0.5 + 0.5 * Math.sin(
          TAU * (projection * waves - pulsePhase) + (fill.phase ?? 0));
        const shade = 0.3 + 0.7 * wave;
        const wave2 = wave * wave;
        const hot = wave2 * wave2 * (fill.peak ?? 0.85);
        rgb = [shade * colour[0] * pulseLevel + hot * colour2[0],
               shade * colour[1] * pulseLevel + hot * colour2[1],
               shade * colour[2] * pulseLevel + hot * colour2[2]];
      } else if (kind === "scanner") {
        const bg = colour3;
        const dim = colour;
        const bright = colour2;
        const orbCells = Math.max(2, fill.cells ?? 8);
        const ry = orbCells * 0.5;
        const rx = Math.max(1, ry * Math.max(0.2, fill.aspect ?? 1));
        const trailLen = Math.max(0, fill.trail ?? 0);
        const lx = x - x0;
        const ly = y - y0;
        const dy = ly - Math.max(0, h - 1) * 0.5;
        const levels = fill.levels ?? [];
        const lv = levels.length ? levels[frame % levels.length] : null;
        const motion = fill.motion ?? "wrap";
        const core = Math.min(0.95, Math.max(0, fill.core ?? 0.35));
        const falloff = Math.max(0, fill.falloff ?? 0.68);
        const power = Math.max(0.2, fill.power ?? 1.4);
        let direction = 1;
        let dx = 0;
        let behind = 0;
        if (motion === "mirror") {
          const tile = Math.max(2, (fill.tile ?? 0) > 0 ? fill.tile! : w);
          const shift = lv !== null ? lv * tile
            : (((fill.offset_x ?? 0) + frame * (fill.speed ?? 1)) % tile
               + tile) % tile;
          const rel = Math.min(lx, (w - 1) - lx);
          const u = ((rel - shift) % tile + tile) % tile;
          const headU = tile * 2 / 3;
          dx = u - headU;
          behind = -dx;
        } else {
          let cx: number;
          if (lv !== null) {
            cx = lv * w;
            const prevLv = levels[((frame - 1) % levels.length
              + levels.length) % levels.length];
            if (motion === "wrap") {
              const delta = ((lv - prevLv) % 1 + 1) % 1;
              direction = delta < 0.5 ? 1 : -1;
            } else {
              const diff = lv - prevLv;
              direction = diff > 0 ? 1 : (diff < 0 ? -1 : 1);
            }
          } else if (motion === "bounce") {
            const span = Math.max(1, w - 1);
            const period = 2 * span;
            const bouncePos = (pos: number): number => {
              const m = ((pos % period) + period) % period;
              return m <= span ? m : period - m;
            };
            cx = bouncePos((fill.offset_x ?? 0)
              + frame * (fill.speed ?? 1));
            const prevCx = bouncePos((fill.offset_x ?? 0)
              + (frame - 1) * (fill.speed ?? 1));
            direction = cx >= prevCx ? 1 : -1;
          } else {
            const spd = fill.speed ?? 1;
            cx = ((((fill.offset_x ?? 0) + frame * spd) % w) + w) % w;
            direction = spd >= 0 ? 1 : -1;
          }
          dx = lx - cx;
          behind = (cx - lx) * direction;
          if (motion === "wrap") behind = ((behind % w) + w) % w;
        }
        const orbValue = (r: number): number => {
          if (r >= 1) return 0;
          if (r <= core) return 1;
          const q = (r - core) / Math.max(1e-6, 1 - core);
          return Math.max(0, 1 - falloff * q ** power);
        };
        const rr = Math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2);
        let v = orbValue(rr);
        const echoStep = Math.max(0, fill.echo_step ?? 0);
        const echoLevels = fill.echo_levels ?? [];
        if (echoLevels.length && echoStep > 0 && motion !== "mirror") {
          for (let k = 0; k < echoLevels.length; k++) {
            const edx = (echoStep * (k + 1) - behind) * direction;
            const er = Math.sqrt((edx / rx) ** 2 + (dy / ry) ** 2);
            const ev = orbValue(er) * echoLevels[k];
            if (ev > v) v = ev;
          }
        }
        if (trailLen > 0 && behind >= 0 && behind <= trailLen) {
          const far = behind - (trailLen - ry);
          const halfy = far > 0
            ? Math.sqrt(Math.max(0, ry * ry - far * far)) : ry;
          if (Math.abs(dy) <= halfy) {
            const fade = 1 - 0.55 * (behind / Math.max(1e-6, trailLen));
            const bx = Math.floor(behind / 2);
            const by = Math.floor((dy + ry) / 2);
            const jitter = rnd(seed + 211 + bx * 17, by * 23 + 5);
            const shade = 0.72 + (jitter - 0.5) * 0.28;
            const edgeFade = halfy <= 0 ? 1
              : Math.max(0, 1 - 0.35 * (Math.abs(dy) / halfy) ** 2);
            const vt = 0.50 * fade * shade * edgeFade;
            if (vt > v) v = vt;
          }
        }
        if (v <= 0) rgb = bg;
        else if (v <= 0.55) rgb = mix(bg, dim, v / 0.55);
        else rgb = mix(dim, bright, Math.min(1, (v - 0.55) / 0.45));
      } else if (kind === "mosaicShift") {
        const cell = Math.max(2, fill.cells ?? 8);
        const sx = x + (fill.offset_x ?? 0)
          + Math.trunc(progress * (fill.speed ?? 1) * cell * 2);
        const sy = y + (fill.offset_y ?? 0)
          - Math.trunc(progress * (fill.speed ?? 1) * cell * 2);
        const pick = Math.trunc(fbm(seed + 71, Math.floor(sx / cell),
          Math.floor(sy / cell), 1, 1, 0.5) * 3) % 3;
        rgb = [colour, colour2, fill.colour3 ?? [0, 0, 0]][pick];
      } else if (kind === "hatchFlow") {
        const cell = Math.max(2, fill.cells ?? 8);
        const band = Math.floor((x + (fill.offset_x ?? 0) + y
          + (fill.offset_y ?? 0)
          + Math.trunc(progress * (fill.speed ?? 1) * 24)) / cell) % 3;
        rgb = [colour, colour2, fill.colour3 ?? [0, 0, 0]][band];
      } else if (kind === "dotWave") {
        const cell = Math.max(2, fill.cells ?? 8);
        const dx = ((x + (fill.offset_x ?? 0) - x0) % cell + cell) % cell - cell / 2;
        const dy = ((y + (fill.offset_y ?? 0) - y0) % cell + cell) % cell - cell / 2;
        const phase = 0.5 + 0.5 * Math.sin((x + (fill.offset_x ?? 0)
          + y + (fill.offset_y ?? 0)) * 0.2
          + progress * (fill.speed ?? 1) * TAU);
        const radius = cell * (0.12 + phase * 0.32);
        rgb = dx * dx + dy * dy <= radius * radius ? colour2 : colour;
      } else if (kind === "paletteNoise") {
        const n = fbm(seed + 73, x + (fill.offset_x ?? 0)
                      + progress * (fill.speed ?? 1) * 20,
                      y + (fill.offset_y ?? 0),
                      Math.max(2, fill.cells ?? 8), fill.octaves ?? 3,
                      fill.roughness ?? 0.5);
        const pick = n < 0.36 ? 0 : n < 0.66 ? 1 : 2;
        rgb = [colour, colour2, fill.colour3 ?? [0, 0, 0]][pick];
      } else if (kind === "damage") {
        const n = fbm(seed + 61, x, y, Math.max(1, fill.cells ?? 8),
                      fill.octaves ?? 3, fill.roughness ?? 0.5);
        let damaged = mix(colour, colour2, n);
        const pits = fbm(seed + 67, x, y, Math.max(1, fill.cells ?? 8) * 1.8,
                         fill.octaves ?? 3, fill.roughness ?? 0.5);
        if (pits > 0.62) damaged = mix(damaged, fill.colour3 ?? [0, 0, 0], 0.85);
        else if (pits > 0.55) damaged = mix(damaged, colour2, 0.55);
        rgb = damaged;
      } else if (kind === "planet") {
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        const rx = Math.max(1, w / 2), ry = Math.max(1, h / 2);
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        const rr = nx * nx + ny * ny;
        if (rr >= 1) continue;
        const nz = Math.sqrt(Math.max(0, 1 - rr));
        const lon = Math.atan2(nx, nz);
        const lat = Math.asin(Math.max(-1, Math.min(1, ny)));
        const sx = (lon / Math.PI + 0.5) * 64;
        const sy = (lat / (Math.PI / 2) + 1) * 32;
        const cells = Math.max(2, (fill.cells ?? 8)
          * Math.max(0.1, fill.scale ?? 1) * 4);
        const sea = Math.max(0, Math.min(1, fill.split ?? 0.5));
        const accent = fill.accent
          && Math.max(fill.accent[0], fill.accent[1], fill.accent[2]) > 0
          ? fill.accent : [220, 232, 238];
        const field = fbm(seed + 101, sx, sy, cells, fill.octaves ?? 3,
                          fill.roughness ?? 0.5);
        const detail = fbm(seed + 103, sx + 11, sy - 7,
                           Math.max(2, cells * 0.5), fill.octaves ?? 3,
                           fill.roughness ?? 0.5);
        const coast = (field - sea) * Math.max(0.5, fill.contrast ?? 1.6) + detail * 0.08;
        let surface: ArrayLike<number>;
        if ((fill.ice ?? true) && Math.abs(ny) > 0.72 + 0.08 * detail) {
          surface = accent;
        } else if (coast > 0) {
          const landT = Math.max(0, Math.min(1, 0.5 + detail * 1.4 + coast * 0.8));
          surface = mix(fill.colour2 ?? [0, 0, 0], fill.colour3 ?? [0, 0, 0], landT);
        } else {
          const seaT = Math.max(0, Math.min(1, 0.35 - coast * 1.7));
          const c = fill.colour ?? [0, 0, 0];
          surface = mix(c, mix(c, fill.colour3 ?? [0, 0, 0], 0.18), seaT);
        }
        const cloud = Math.max(0, Math.min(1, fill.cloud ?? 0));
        if (cloud > 0) {
          const cw = fbm(seed + 107, sx * 1.25 + 19, sy * 1.25 - 13,
                         Math.max(2, cells * 0.7), 3, 0.55);
          const cover = Math.max(0, Math.min(1, (cw - (0.62 - 0.36 * cloud))
                                        * (2 + 1.5 * cloud)));
          surface = mix(surface, accent, cover * cloud);
        }
        const lx = -0.46, ly = -0.50, lz = 0.73;
        const length = Math.sqrt(lx * lx + ly * ly + lz * lz);
        const diff = Math.max(0, (nx * lx + ny * ly + nz * lz) / length);
        const shade = 0.13 + 0.87 * Math.pow(diff, 0.78) + 0.10 * (1 - nz);
        surface = [surface[0] * shade, surface[1] * shade, surface[2] * shade];
        const edge = Math.pow(Math.max(0, 1 - nz), 2);
        const limb = cloud > 0.2 ? [70, 140, 210] : colour;
        rgb = mix(surface, limb, edge * 0.45);
      } else if (kind === "rock") {
        const scale = Math.max(1, fill.cells ?? 8);
        let n = fbm(seed, x, y, scale, fill.octaves ?? 3,
                    fill.roughness ?? 0.5);
        n = Math.max(0, Math.min(1, (n - 0.5) * (fill.contrast ?? 1.6) + 0.5));
        rgb = mix(colour, colour2, n);
        const crack = Math.abs(fbm(seed + 31, x, y,
          scale * (fill.rock_crack_scale ?? 2.2),
          fill.octaves ?? 3, fill.roughness ?? 0.5) - 0.5);
        const crackAmount = fill.rock_crack_amount ?? 0.85;
        const crackLimit = fill.rock_crack ?? 0.035;
        if (crack < crackLimit * 0.52) {
          rgb = mix(rgb, fill.colour3 ?? [0, 0, 0], crackAmount);
        } else if (crack < crackLimit) {
          rgb = mix(rgb, fill.colour3 ?? [0, 0, 0], crackAmount * 0.45);
        }
        if (n > 0.82) rgb = mix(rgb, fill.colour3 ?? [0, 0, 0], 0.35);
        const relief = fill.rock_relief ?? 0;
        if (relief) {
          const hx = fbm(seed, x + 1, y, scale, fill.octaves ?? 3,
                         fill.roughness ?? 0.5)
            - fbm(seed, x - 1, y, scale, fill.octaves ?? 3,
                  fill.roughness ?? 0.5);
          const hy = fbm(seed, x, y + 1, scale, fill.octaves ?? 3,
                         fill.roughness ?? 0.5)
            - fbm(seed, x, y - 1, scale, fill.octaves ?? 3,
                  fill.roughness ?? 0.5);
          const shade = Math.max(0.35, Math.min(1.35,
            0.86 - (hx * 6.5 + hy * 5.2) * relief));
          rgb = [rgb[0] * shade, rgb[1] * shade, rgb[2] * shade];
        }
      } else if (kind === "cobbles") {
        const cell = Math.max(3, Math.max(2, fill.cells ?? 8)
          * Math.max(0.25, fill.scale ?? 1));
        const entries: Tri[] = [];
        const entries2: Tri[] = [];
        const expandEntries = (list: (RGB | WeightedColour)[] | undefined,
                               out: Tri[]) => {
          for (const entry of list ?? []) {
            if (Array.isArray(entry)) out.push(entry);
            else {
              const weight = Math.max(1, Math.round(entry.weight ?? 1));
              for (let k = 0; k < weight; k++) out.push(entry.colour);
            }
          }
        };
        expandEntries(fill.colours, entries);
        if (!entries.length) entries.push([...colour], [...colour2]);
        expandEntries(fill.colours2, entries2);
        const wrap = Boolean(fill.wrap);
        let nx = 1, ny = 1, cellX = cell, cellY = cell;
        let px: number, py: number;
        if (wrap) {
          nx = Math.max(1, pyRound(w / cell));
          ny = Math.max(1, pyRound(h / cell));
          cellX = w / nx;
          cellY = h / ny;
          px = positiveMod(x + (fill.offset_x ?? 0) - x0, w);
          py = positiveMod(y + (fill.offset_y ?? 0) - y0, h);
        } else {
          px = x + (fill.offset_x ?? 0) - x0;
          py = y + (fill.offset_y ?? 0) - y0;
        }
        const rough = fill.roughness ?? 0.5;
        const jitter = Math.max(0, Math.min(1, fill.jitter ?? 0.9));
        const wscale = Math.max(2, cell * 1.8);
        const wx = (wrap ? fbmPeriodic(seed + 301, px, py, w, h, wscale, 2, rough)
          : fbm(seed + 301, px, py, wscale, 2, rough)) - 0.5;
        const wy = (wrap ? fbmPeriodic(seed + 303, px, py, w, h, wscale, 2, rough)
          : fbm(seed + 303, px, py, wscale, 2, rough)) - 0.5;
        let fx = px + wx * cell * (fill.warp ?? 0.35);
        let fy = py + wy * cell * (fill.warp ?? 0.35);
        if (wrap) {
          fx = positiveMod(fx, w);
          fy = positiveMod(fy, h);
        }
        const gx = Math.floor(fx / cellX), gy = Math.floor(fy / cellY);
        let best = 1e9, second = 1e9;
        let bx = 0, by = 0, bcx = 0, bcy = 0;
        let bdx = 0, bdy = 0;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const cx = gx + ox, cy = gy + oy;
            const cxw = wrap ? positiveMod(cx, nx) : cx;
            const cyw = wrap ? positiveMod(cy, ny) : cy;
            const jx = hash01(seed + 101, cxw, cyw);
            const jy = hash01(seed + 103, cxw, cyw);
            const spx = (cxw + 0.5 + (jx - 0.5) * jitter) * cellX;
            const spy = (cyw + 0.5 + (jy - 0.5) * jitter) * cellY;
            let dx = fx - spx, dy = fy - spy;
            if (wrap) {
              if (dx > w * 0.5) dx -= w;
              else if (dx < -w * 0.5) dx += w;
              if (dy > h * 0.5) dy -= h;
              else if (dy < -h * 0.5) dy += h;
            }
            const d2 = dx * dx + dy * dy;
            if (d2 < best) {
              second = best;
              best = d2;
              bx = spx;
              by = spy;
              bcx = cxw;
              bcy = cyw;
              bdx = dx;
              bdy = dy;
            } else if (d2 < second) {
              second = d2;
            }
          }
        }
        const edge = Math.sqrt(second) - Math.sqrt(best);
        const sn = wrap
          ? fbmPeriodic(seed + 307, px, py, w, h, Math.max(2, cell * 0.9), 2, rough)
          : fbm(seed + 307, px, py, Math.max(2, cell * 0.9), 2, rough);
        const seam = Math.max(1, cell * Math.max(0, fill.seam ?? 0.18))
          * (0.78 + 0.44 * sn);
        const hx = wrap ? positiveMod(Math.trunc(px), w) : px;
        const hy = wrap ? positiveMod(Math.trunc(py), h) : py;
        if (edge <= seam) {
          const v = 0.85 + 0.3 * hash01(seed + 311, hx, hy);
          rgb = [colour3[0] * v, colour3[1] * v, colour3[2] * v];
        } else {
          let active = entries;
          if (entries2.length) {
            const region = wrap
              ? fbmPeriodic(seed + 71, positiveMod(bx, w), positiveMod(by, h),
                            w, h, Math.max(2, cell * 3.2), 2, 0.5)
              : fbm(seed + 71, bx, by, Math.max(2, cell * 3.2), 2, 0.5);
            if (region > (fill.split ?? 0.5)) active = entries2;
          }
          const sh = hash01(seed + 313, bcx, bcy);
          const stone = active[Math.floor(sh * active.length) % active.length];
          const h2 = hash01(seed + 317, bcx, bcy);
          const tone = 0.85 + 0.34 * h2;
          let light = wrap
            ? -(bdx + bdy) * 0.7071067811865476
            : ((bx - fx) + (by - fy)) * 0.7071067811865476;
          light = Math.max(-1.2, Math.min(1.2,
            light / Math.max(1, cell * 0.85)));
          const rim = Math.min(1, Math.max(0,
            (edge - seam) / Math.max(0.8, cell * 0.3)));
          let shade = (1 + (fill.contrast ?? 1.6) * 0.35 * light)
            * (0.72 + 0.28 * rim);
          shade += (hash01(seed + 331, hx, hy) - 0.5) * 0.1;
          rgb = [stone[0] * tone * shade, stone[1] * tone * shade,
                 stone[2] * tone * shade];
        }
      } else if (kind === "masonry") {
        const cell = Math.max(4, Math.trunc(Math.max(2, fill.cells ?? 8)
          * Math.max(0.25, fill.scale ?? 1)));
        const brickW = Math.max(4, pyRound(cell * Math.max(0.25, fill.aspect ?? 1)));
        const rough = Math.max(0, Math.min(1, fill.roughness ?? 0.5));
        const joint = Math.max(1, Math.min(fill.joint ?? 1,
          Math.max(1, Math.floor(cell / 2))));
        const entries: Tri[] = [];
        const entries2: Tri[] = [];
        const expandEntries = (list: (RGB | WeightedColour)[] | undefined,
                               out: Tri[]) => {
          for (const entry of list ?? []) {
            if (Array.isArray(entry)) out.push(entry);
            else {
              const weight = Math.max(1, Math.round(entry.weight ?? 1));
              for (let k = 0; k < weight; k++) out.push(entry.colour);
            }
          }
        };
        expandEntries(fill.colours, entries);
        if (!entries.length) entries.push([...colour], [...colour2]);
        expandEntries(fill.colours2, entries2);
        const px = x + (fill.offset_x ?? 0) - x0;
        const py = y + (fill.offset_y ?? 0) - y0;
        let row = 0, ystart = 0;
        for (;;) {
          let rh: number;
          if (rough <= 0.001) rh = cell;
          else {
            const h = hash01(seed + 501, row, 0);
            rh = Math.max(4, pyRound(cell * (1 + (h - 0.5) * rough * 0.7)));
          }
          if (py < ystart + rh) break;
          ystart += rh;
          row++;
        }
        const ly = py - ystart;
        const roff = rough <= 0.001
          ? (row % 2 ? Math.floor(brickW / 2) : 0)
          : Math.trunc(hash01(seed + 503, row, 1)
            * brickW * (0.4 + rough * 0.8));
        const xa = px + roff;
        let col = 0, xstart = 0;
        for (;;) {
          let bw: number;
          if (rough <= 0.001) bw = brickW;
          else {
            const h = hash01(seed + 509, row * 131 + col, 7);
            bw = Math.max(4, pyRound(brickW * (1 + (h - 0.5) * rough * 1.1)));
          }
          if (xa < xstart + bw) break;
          xstart += bw;
          col++;
        }
        const lx = xa - xstart;
        if (ly < joint || lx < joint) {
          const v = 0.9 + 0.2 * hash01(seed + 531, px, py);
          rgb = [colour3[0] * v, colour3[1] * v, colour3[2] * v];
        } else {
          const bid = row * 131 + col;
          const h = hash01(seed + 521, bid, 3);
          const stone = entries[Math.floor(h * entries.length) % entries.length];
          const tone = 0.86 + 0.28 * hash01(seed + 523, bid, 5);
          rgb = [stone[0] * tone, stone[1] * tone, stone[2] * tone];
          if (entries2.length) {
            const region = fbm(seed + 541, px, py,
                               Math.max(2, cell * 0.65), 2, 0.5);
            if (region > (fill.split ?? 0.5)) {
              const h2 = hash01(seed + 547, bid, 9);
              const alt = entries2[Math.floor(h2 * entries2.length) % entries2.length];
              const f = Math.min(1, (region - (fill.split ?? 0.5))
                / Math.max(0.01, 1 - (fill.split ?? 0.5))) * 0.85;
              rgb = [rgb[0] + (alt[0] - rgb[0]) * f,
                     rgb[1] + (alt[1] - rgb[1]) * f,
                     rgb[2] + (alt[2] - rgb[2]) * f];
            }
          }
        }
      } else if (kind === "rockFace") {
        const cell = Math.max(4, Math.max(2, fill.cells ?? 8)
          * Math.max(0.25, fill.scale ?? 1));
        const rough = Math.max(0, Math.min(1, fill.roughness ?? 0.5));
        const jitter = Math.max(0, Math.min(1, fill.jitter ?? 0.9));
        const contrast = fill.contrast ?? 1.6;
        const entries: Tri[] = [];
        const entries2: Tri[] = [];
        const expandEntries = (list: (RGB | WeightedColour)[] | undefined,
                               out: Tri[]) => {
          for (const entry of list ?? []) {
            if (Array.isArray(entry)) out.push(entry);
            else {
              const weight = Math.max(1, Math.round(entry.weight ?? 1));
              for (let k = 0; k < weight; k++) out.push(entry.colour);
            }
          }
        };
        expandEntries(fill.colours, entries);
        if (!entries.length) entries.push([...colour], [...colour2]);
        entries.sort((a, b) => luma(a) - luma(b));
        expandEntries(fill.colours2, entries2);
        entries2.sort((a, b) => luma(a) - luma(b));
        const px = x + (fill.offset_x ?? 0) - x0;
        const py = y + (fill.offset_y ?? 0) - y0;
        const ws = Math.max(2, cell * 1.6);
        let wx = fbm(seed + 401, px, py, ws, 3, rough) - 0.5;
        let wy = fbm(seed + 403, px, py, ws, 3, rough) - 0.5;
        wx += (fbm(seed + 405, px, py, Math.max(2, cell * 0.45), 2, 0.5) - 0.5) * 0.35;
        wy += (fbm(seed + 406, px, py, Math.max(2, cell * 0.45), 2, 0.5) - 0.5) * 0.35;
        const fx = px + wx * cell * (fill.warp ?? 0.35);
        const fy = py + wy * cell * (fill.warp ?? 0.35);
        const gx = Math.floor(fx / cell), gy = Math.floor(fy / cell);
        let best = 1e9, second = 1e9;
        let bx = 0, by = 0, bcx = 0, bcy = 0;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const cx = gx + ox, cy = gy + oy;
            const jx = hash01(seed + 101, cx, cy);
            const jy = hash01(seed + 103, cx, cy);
            const spx = (cx + 0.5 + (jx - 0.5) * jitter) * cell;
            const spy = (cy + 0.5 + (jy - 0.5) * jitter) * cell;
            const dx = fx - spx, dy = fy - spy;
            const d2 = dx * dx + dy * dy;
            if (d2 < best) {
              second = best;
              best = d2;
              bx = spx;
              by = spy;
              bcx = cx;
              bcy = cy;
            } else if (d2 < second) {
              second = d2;
            }
          }
        }
        const edge = Math.sqrt(second) - Math.sqrt(best);
        const sn = fbm(seed + 407, px, py, Math.max(2, cell * 0.8), 3, rough);
        const seam = cell * Math.max(0, fill.seam ?? 0.18)
          * Math.max(0, sn * 2.4 - 0.72);
        const crackW = Math.max(0, fill.crack ?? 0);
        let crack = 1;
        if (crackW > 0) {
          crack = Math.abs(fbm(seed + 411, px, py,
                               Math.max(2, cell * 1.1), 3, rough) - 0.5);
        }
        const inCrack = (seam > 0.55 && edge <= seam)
          || (crackW > 0 && crack < crackW);
        if (inCrack) {
          const v = 0.68 + 0.38 * hash01(seed + 311, px, py);
          rgb = [colour3[0] * v, colour3[1] * v, colour3[2] * v];
        } else {
          let active = entries;
          let accentF = 0;
          if (entries2.length) {
            let region = fbm(seed + 71, px, py,
                             Math.max(2, cell * 3), 2, 0.5);
            region += (fbm(seed + 73, px, py,
                           Math.max(2, cell * 0.7), 2, 0.5) - 0.5) * 0.3;
            const sp = fill.split ?? 0.5;
            if (region > sp) active = entries2;
            const band = 0.06;
            const accent = fill.accent ?? [0, 0, 0];
            if (Math.max(accent[0], accent[1], accent[2]) > 0
                && Math.abs(region - sp) < band) {
              accentF = (1 - Math.abs(region - sp) / band) * 0.75;
            }
          }
          const ms = Math.max(2, cell * 0.95);
          const n = fbm(seed + 421, px, py, ms, 3, rough);
          const n2 = fbm(seed + 423, px, py,
                         Math.max(2, cell * 0.35), 2, 0.5);
          let nn = 0.7 * n + 0.3 * n2;
          nn = Math.max(0, Math.min(1, 0.5 + (nn - 0.5) * contrast));
          let stone: Tri = active[Math.floor(nn * active.length) % active.length];
          if (accentF > 0) {
            const accent = fill.accent ?? [0, 0, 0];
            stone = [stone[0] + (accent[0] - stone[0]) * accentF,
                     stone[1] + (accent[1] - stone[1]) * accentF,
                     stone[2] + (accent[2] - stone[2]) * accentF];
          }
          const hs = Math.max(2, cell * 0.75);
          const hl = fbm(seed + 431, px - 1, py, hs, 4, rough);
          const hr = fbm(seed + 431, px + 1, py, hs, 4, rough);
          const hu = fbm(seed + 431, px, py - 1, hs, 4, rough);
          const hd = fbm(seed + 431, px, py + 1, hs, 4, rough);
          const hs2 = Math.max(2, cell * 0.3);
          const h2l = fbm(seed + 437, px - 1, py, hs2, 2, 0.5);
          const h2r = fbm(seed + 437, px + 1, py, hs2, 2, 0.5);
          const h2u = fbm(seed + 437, px, py - 1, hs2, 2, 0.5);
          const h2d = fbm(seed + 437, px, py + 1, hs2, 2, 0.5);
          const slope = (((hl - hr) + (hu - hd)) * 4.5
            + ((h2l - h2r) + (h2u - h2d)) * 2.0);
          const light = Math.max(-1.2, Math.min(1.2, slope));
          let shade = 1 + contrast * 0.34 * light;
          const facet = Math.max(0, Math.min(1, fill.facet ?? 0));
          if (facet > 0) {
            let cl = ((bx - fx) + (by - fy)) * 0.7071067811865476;
            cl = Math.max(-1.2, Math.min(1.2, cl / Math.max(1, cell * 0.85)));
            const ft = 0.84 + 0.32 * hash01(seed + 451, bcx, bcy);
            const fshade = ft * (1 + contrast * 0.22 * cl);
            shade = shade * (1 - facet) + fshade * facet;
          }
          if (seam > 0.2) {
            const soft = Math.min(1, Math.max(0,
              (edge - seam) / Math.max(0.8, cell * 0.22)));
            shade *= 0.78 + 0.22 * soft;
          }
          if (crackW > 0) {
            const soft = Math.min(1, Math.max(0,
              (crack - crackW) / Math.max(0.01, crackW * 1.6)));
            shade *= 0.82 + 0.18 * soft;
          }
          rgb = [stone[0] * shade, stone[1] * shade, stone[2] * shade];
        }
      } else if (kind === "lava") {
        const phase = progress * (fill.speed ?? 1) * TAU;
        const warp = fbm(seed + 5, x, y, Math.max(1, fill.cells ?? 8) * 2,
                         fill.octaves ?? 3, fill.roughness ?? 0.5)
          * (fill.warp ?? 0.35) * 10;
        const u = x / Math.max(1, fill.cells ?? 8) + warp;
        const v = y / Math.max(1, fill.cells ?? 8) - warp * 0.7;
        let n = (Math.sin(u + phase) + Math.sin(v * 1.4 - phase * 0.8)
          + Math.sin((u + v) * 0.7 + phase * 1.5)) / 3;
        n = Math.max(0, Math.min(1, (n + 1) / 2));
        rgb = mix(colour, colour2, Math.pow(n, 1.4));
        if (n > 0.72) rgb = mix(rgb, fill.colour3 ?? [0, 0, 0],
          Math.min(1, (n - 0.72) * 3.2));
      } else if (kind === "magma") {
        const n = fbm(seed + 9, x, y, Math.max(1, fill.cells ?? 8),
                      fill.octaves ?? 3, fill.roughness ?? 0.5);
        const crust = Math.max(0, Math.min(1, (n - 0.5) * (fill.contrast ?? 1.6) + 0.5));
        rgb = mix(colour, colour2, crust * 0.55);
        const crack = Math.abs(fbm(seed + 19, x, y,
          Math.max(1, fill.cells ?? 8) * 3, fill.octaves ?? 3,
          fill.roughness ?? 0.5) - 0.5);
        if (crack < 0.028 + 0.006 * Math.sin(progress * (fill.speed ?? 1) * TAU)) {
          rgb = mix(fill.colour3 ?? [0, 0, 0], colour2, 0.35 + 0.65 * crust);
        }
      } else if (kind === "ice") {
        const [d1, d2, cid] = voronoi(seed + 3, x, y, Math.max(2, fill.cells ?? 8));
        const facet = rnd(seed + 23, cid);
        rgb = mix(colour, colour2, 0.25 + facet * 0.65);
        const edge = d2 - d1;
        if (edge < 0.8) rgb = mix(rgb, fill.colour3 ?? [0, 0, 0], 0.8 - edge * 0.7);
      } else if (kind === "crystal") {
        const [d1, d2, cid] = voronoi(seed + 7, x, y, Math.max(2, fill.cells ?? 8));
        const facet = rnd(seed + 41, cid);
        const band = 0.5 + 0.5 * Math.sin(facet * 24 + (x + y) * 0.08);
        rgb = mix(colour, colour2, 0.2 + band * 0.75);
        if (d2 - d1 < 0.9) rgb = mix(rgb, fill.colour3 ?? [0, 0, 0], 0.85);
      } else if (kind === "metal") {
        const grain = fbm(seed + 13, x, y, Math.max(1, fill.cells ?? 8),
                          fill.octaves ?? 3, fill.roughness ?? 0.5);
        const streak = 0.5 + 0.5 * Math.sin((y + grain * 12) * 0.9);
        const f = streak * 0.65 + grain * 0.35;
        rgb = mix(colour, colour2, f);
        if (grain > 0.78) rgb = mix(rgb, fill.colour3 ?? [0, 0, 0], 0.35);
      } else if (kind === "brushedMetal") {
        // Brushed metal: anisotropic fBm streaks
        // stretched along the brush direction, a column tone bias, broad
        // cloudy bands and a subtle row dither.
        const angle = ((fill.angle ?? 0) * Math.PI) / 180;
        const ca = Math.cos(angle), sa = Math.sin(angle);
        const px = x + (fill.offset_x ?? 0) - x0;
        const py = y + (fill.offset_y ?? 0) - y0;
        const u = px * ca + py * sa;
        const v = -px * sa + py * ca;
        const cells = Math.max(1, fill.cells ?? 8);
        const scale = Math.max(1, cells * 0.125);
        const stretch = Math.max(2, cells * 1.9);
        const column = fbm(seed + 11, u, 0, scale, 3, 0.55);
        const wave = fbm(seed + 23, u, v / stretch, scale, 3, 0.55);
        const band = fbm(seed + 37, u / (cells * 3), v / (cells * 2), 1, 2, 0.5);
        let f = 0.40 * column + 0.30 * wave + 0.35 * band;
        const dither = noise2(seed + 303, u, v / Math.max(2, cells * 1.5));
        f += ((Math.floor(v) & 1) ? 0.15 : -0.15) * (dither - 0.5) * 2;
        f += (hash01(seed + 404, Math.floor(u), Math.floor(v)) - 0.5) * 0.04;
        const t = Math.max(0, Math.min(1,
          0.5 + (f - 0.53) * (fill.contrast ?? 1.6)));
        const factor = 0.80 + 0.40 * t;
        rgb = [colour[0] * factor, colour[1] * factor, colour[2] * factor];
      } else if (kind === "rust") {
        const grain = fbm(seed + 17, x, y, Math.max(1, fill.cells ?? 8),
                          fill.octaves ?? 3, fill.roughness ?? 0.5);
        const streak = 0.5 + 0.5 * Math.sin((y + grain * 9) * 0.8);
        let rustColour = mix(colour, colour2, streak * 0.55 + grain * 0.25);
        const patch = fbm(seed + 29, x, y, Math.max(1, fill.cells ?? 8) * 1.7,
                          fill.octaves ?? 3, fill.roughness ?? 0.5);
        if (patch > 0.58) rustColour = mix(rustColour, fill.colour3 ?? [0, 0, 0],
          Math.min(1, (patch - 0.58) * 2.4));
        rgb = rustColour;
      } else if (kind === "sand") {
        const n = fbm(seed + 37, x, y, Math.max(1, fill.cells ?? 8),
                      fill.octaves ?? 3, fill.roughness ?? 0.5);
        const ridge = 0.5 + 0.5 * Math.sin((x * 0.08 + n * 8) * 3);
        const f = 0.35 + n * 0.5 + ridge * 0.15;
        rgb = mix(colour, colour2, Math.max(0, Math.min(1, f)));
      } else if (kind === "marble") {
        const n = fbm(seed + 43, x, y, Math.max(1, fill.cells ?? 8),
                      fill.octaves ?? 3, fill.roughness ?? 0.5);
        const warp = fbm(seed + 47, x * 0.5, y * 0.5,
                         Math.max(1, fill.cells ?? 8), fill.octaves ?? 3,
                         fill.roughness ?? 0.5) * 12;
        const vein = Math.abs(Math.sin((x + y * 0.45 + warp) * 0.12 + n * 4));
        rgb = mix(colour, colour2, Math.pow(vein, 3));
        if (vein < 0.10) rgb = mix(rgb, fill.colour3 ?? [0, 0, 0], 0.8);
      } else if (kind === "water") {
        const phase = progress * (fill.speed ?? 1) * TAU;
        const u = x / Math.max(1, fill.cells ?? 8);
        const v = y / Math.max(1, fill.cells ?? 8);
        const n = (Math.sin(u * 2.2 + phase) + Math.sin(v * 2.7 - phase * 0.8)
          + Math.sin((u + v) * 1.7 + phase * 1.3)) / 3;
        const f = 0.5 + 0.5 * n;
        rgb = mix(colour, colour2, f);
        if (Math.abs(n) > 0.72) rgb = mix(rgb, fill.colour3 ?? [0, 0, 0], 0.55);
      } else if (kind === "checker") {
        const cell = Math.max(1, fill.cells ?? 8);
        rgb = (Math.floor((x + (fill.offset_x ?? 0) - x0) / cell)
          + Math.floor((y + (fill.offset_y ?? 0) - y0) / cell)) % 2
          ? colour2 : colour;
      } else if (kind === "stripes") {
        const angle = fill.angle ?? 0;
        const cos = Math.cos((angle * Math.PI) / 180);
        const sin = Math.sin((angle * Math.PI) / 180);
        const u = (x + (fill.offset_x ?? 0) - x0) * cos
          + (y + (fill.offset_y ?? 0) - y0) * sin;
        const step = Math.max(1, fill.cells ?? 8);
        rgb = Math.floor(u / step) % 2 ? colour2 : colour;
      } else if (kind === "lattice") {
        const nx = Math.max(2, fill.cells ?? 3);
        const ny = Math.max(2, Math.round(nx * h / Math.max(1, w)));
        const u = ((x + (fill.offset_x ?? 0) - x0) / Math.max(1, w)) * nx;
        const v = ((y + (fill.offset_y ?? 0) - y0) / Math.max(1, h)) * ny;
        let d1 = Math.abs((u + v) % 1);
        d1 = Math.min(d1, 1 - d1);
        let d2 = Math.abs((u - v) % 1);
        d2 = Math.min(d2, 1 - d2);
        const thickness = Math.max(0.006, (fill.scale ?? 1) * nx * 0.70710678 / Math.max(1, w));
        rgb = Math.min(d1, d2) < thickness ? colour2 : colour;
      } else if (kind === "confetti") {
        let palette: Tri[] = [];
        const expandEntries = (entries: (RGB | WeightedColour)[] | undefined): Tri[] => {
          const out: Tri[] = [];
          for (const entry of entries ?? []) {
            if (Array.isArray(entry)) {
              out.push(entry);
            } else {
              const weight = Math.max(1, Math.round(entry.weight ?? 1));
              for (let k = 0; k < weight; k++) out.push(entry.colour);
            }
          }
          return out;
        };
        palette = expandEntries(fill.colours);
        if (!palette.length) palette.push(colour, colour2, fill.colour3 ?? [0, 0, 0]);
        if (fill.colours2 && fill.colours2.length) {
          // spatially varying palette: a coarse field picks the region
          const region = fbm(seed + 71, x, y, Math.max(2, 8 * (fill.scale ?? 1)), 2, 0.5);
          if (region > (fill.split ?? 0.5)) {
            const second = expandEntries(fill.colours2);
            if (second.length) palette = second;
          }
        }
        const cell = Math.max(1, fill.cells ?? 8);
        const gx = Math.floor((x + (fill.offset_x ?? 0) - x0) / cell);
        const gy = Math.floor((y + (fill.offset_y ?? 0) - y0) / cell);
        const t = fill.sequence === "r2"
          ? (((gx * 0.7548776662466927 + gy * 0.5698402909980532 + hash01(seed, 3, 5)
               + hash01(seed + 31, Math.floor(gx / 8), Math.floor(gy / 8))) % 1) + 1) % 1
          : hash01(seed + 17, gx, gy);
        let pick = Math.floor(t * palette.length) % palette.length;
        let chosen = palette[pick];
        const lump = fill.lump ?? 0;
        if (lump > 0 && hash01(seed + 19, gx, gy) < lump) {
          const lumpCell = Math.max(1, fill.lump_cells ?? 8);
          // smooth domain warp bends the cell borders into organic blobs
          const warpScale = Math.max(1, lumpCell * (fill.lump_warp ?? 2));
          const wx = (fbm(seed + 43, x, y, warpScale, 2, 0.5) - 0.5)
            * (fill.lump_jitter ?? 0) * lumpCell;
          const wy = (fbm(seed + 47, x, y, warpScale, 2, 0.5) - 0.5)
            * (fill.lump_jitter ?? 0) * lumpCell;
          const lx = Math.floor((x + (fill.offset_x ?? 0) - x0 + wx) / lumpCell);
          const ly = Math.floor((y + (fill.offset_y ?? 0) - y0 + wy) / lumpCell);
          pick = Math.floor(hash01(seed + 23, lx, ly) * palette.length)
            % palette.length;
          chosen = palette[pick];
        }
        const lump2 = fill.lump2 ?? 0;
        if (lump2 > 0 && hash01(seed + 37, gx, gy) < lump2) {
          const lumpCell = Math.max(1, fill.lump2_cells ?? 6);
          const warpScale = Math.max(1, lumpCell * (fill.lump2_warp ?? 2));
          const wx = (fbm(seed + 43, x, y, warpScale, 2, 0.5) - 0.5)
            * (fill.lump_jitter ?? 0) * lumpCell;
          const wy = (fbm(seed + 47, x, y, warpScale, 2, 0.5) - 0.5)
            * (fill.lump_jitter ?? 0) * lumpCell;
          const lx = Math.floor((x + (fill.offset_x ?? 0) - x0 + wx) / lumpCell);
          const ly = Math.floor((y + (fill.offset_y ?? 0) - y0 + wy) / lumpCell);
          pick = Math.floor(hash01(seed + 41, lx, ly) * palette.length)
            % palette.length;
          chosen = palette[pick];
        }
        const markov = fill.markov ?? 0;
        if (markov > 0 && hash01(seed + 67, x, y) < markov) {
          // Markov persistence: copy an already-painted neighbour, which keeps
          // the marginal distribution but grows clusters
          if (x > 0) chosen = field.get(x - 1, y);
          else if (y > 0) chosen = field.get(x, y - 1);
        }
        if (fill.transition?.length && fill.transition_colours?.length) {
          // measured first-order colour chain in raster order
          const k = fill.transition_colours.length;
          const nearest = (c: Tri): number => {
            let best = 1 << 30, bi = 0;
            for (let ci = 0; ci < k; ci++) {
              const cc = fill.transition_colours![ci];
              const dd = (c[0]-cc[0])**2 + (c[1]-cc[1])**2 + (c[2]-cc[2])**2;
              if (dd < best) { best = dd; bi = ci; }
            }
            return bi;
          };
          const left = x > 0 ? field.get(x - 1, y) : null;
          const top = y > 0 ? field.get(x, y - 1) : null;
          let row: number[] | null = null;
          if (left && top) {
            const i1 = nearest(left), i2 = nearest(top);
            row = fill.transition[i1].map((v, j) => (v + fill.transition[i2][j]) * 0.5);
          } else if (left) {
            row = fill.transition[nearest(left)];
          } else if (top) {
            row = fill.transition[nearest(top)];
          }
          if (row) {
            const u = hash01(seed + 71, x, y);
            let acc = 0, pick = k - 1;
            for (let j = 0; j < k; j++) {
              acc += row[j];
              if (u < acc) { pick = j; break; }
            }
            chosen = fill.transition_colours[pick];
          }
        }
        const ss = Math.max(1, Math.round(fill.supersample ?? 1));
        if (ss > 1) {
          let ar = 0, ag = 0, ab = 0;
          for (let sy = 0; sy < ss; sy++) {
            for (let sx = 0; sx < ss; sx++) {
              const sc = confettiSub(palette, fill, seed, x * ss + sx, y * ss + sy,
                                     x0 * ss, y0 * ss, ss);
              ar += sc[0];
              ag += sc[1];
              ab += sc[2];
            }
          }
          rgb = [ar / (ss * ss), ag / (ss * ss), ab / (ss * ss)];
        } else {
          rgb = chosen;
        }
      } else if (kind === "mottle") {
        const palette: Tri[] = [];
        for (const entry of fill.colours ?? []) {
          if (Array.isArray(entry)) {
            palette.push(entry);
          } else {
            const weight = Math.max(1, Math.round(entry.weight ?? 1));
            for (let k = 0; k < weight; k++) palette.push(entry.colour);
          }
        }
        if (!palette.length) palette.push(colour, colour2, fill.colour3 ?? [0, 0, 0]);
        const ang = ((fill.angle ?? 0) * Math.PI) / 180;
        const stretch = Math.max(0.05, fill.stretch ?? 1);
        const u = (x * Math.cos(ang) + y * Math.sin(ang)) * stretch;
        const v = (-x * Math.sin(ang) + y * Math.cos(ang)) / stretch;
        let n = fbm(seed + 53, u, v, Math.max(1, fill.cells ?? 8),
                    fill.octaves ?? 3, fill.roughness ?? 0.5);
        n = Math.min(1, Math.max(0, 0.5 + (n - 0.5) * (fill.contrast ?? 1.6)));
        const families = fill.families ?? 0;
        if (families > 1 && palette.length) {
          // palette families at the coarse scale, a high-pass field picks the
          // exact colour inside the chosen family
          const ordered = [...palette].sort((a, b) => luma(a) - luma(b));
          const per = ordered.length / families;
          const fi = Math.min(families - 1, Math.floor(n * families));
          const fam = ordered.slice(Math.floor(fi * per), Math.floor((fi + 1) * per));
          let n2 = fbm(seed + 57, u, v, Math.max(1, (fill.cells ?? 8) * 0.5),
                       fill.octaves ?? 3, fill.roughness ?? 0.5);
          n2 = Math.min(1, Math.max(0, 0.5 + (n2 - 0.5) * (fill.contrast ?? 1.6)));
          rgb = fam[Math.min(fam.length - 1, Math.floor(n2 * fam.length))];
        } else {
          rgb = palette[Math.min(palette.length - 1, Math.floor(n * palette.length))];
        }
        if ((fill.dither ?? 0) > 0 && hash01(seed + 59, x, y) < (fill.dither ?? 0)) {
          rgb = palette[Math.min(palette.length - 1,
            Math.floor(hash01(seed + 61, x, y) * palette.length))];
        }
      } else if (kind === "blobs") {
        // stamp discs on a jittered grid, then dither their edges
        const palette: Tri[] = [];
        for (const entry of fill.colours ?? []) {
          if (Array.isArray(entry)) {
            palette.push(entry);
          } else {
            const weight = Math.max(1, Math.round(entry.weight ?? 1));
            for (let k = 0; k < weight; k++) palette.push(entry.colour);
          }
        }
        if (!palette.length) palette.push(colour, colour2, fill.colour3 ?? [0, 0, 0]);
        const cell = Math.max(2, fill.cells ?? 8);
        const gx0 = Math.floor(x / cell);
        const gy0 = Math.floor(y / cell);
        let bestD = 1e9;
        let bestR = 1;
        let bestCol: Tri | null = null;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const cx = gx0 + ox + 128;
            const cy = gy0 + oy + 128;
            const px = (gx0 + ox + hash01(seed + 101, cx, cy)) * cell;
            const py = (gy0 + oy + hash01(seed + 103, cx, cy)) * cell;
            const radius = (0.35 + 0.65 * hash01(seed + 107, cx, cy)) * cell * (fill.scale ?? 1);
            const d = Math.sqrt((x - px) ** 2 + (y - py) ** 2);
            if (d < radius && d < bestD) {
              bestD = d;
              bestR = radius;
              bestCol = palette[Math.min(palette.length - 1,
                Math.floor(hash01(seed + 109, cx, cy) * palette.length))];
            }
          }
        }
        if (bestCol) {
          rgb = bestCol;
          let speckle = fill.blend ?? 0;
          if (bestD > bestR * 0.7) speckle = Math.max(speckle, fill.dither ?? 0);
          if (speckle > 0 && hash01(seed + 113, x, y) < speckle) {
            rgb = palette[Math.min(palette.length - 1,
              Math.floor(hash01(seed + 61, x, y) * palette.length))];
          }
        } else if (fill.coverage) {
          rgb = [255, 0, 255];
        } else {
          rgb = palette[Math.min(palette.length - 1,
            Math.floor(hash01(seed + 61, x, y) * palette.length))];
        }
      } else if (kind === "patchdict") {
        // tile a dictionary of small patches across the canvas
        const size = Math.max(1, fill.patch_size ?? 8);
        const tiles = fill.patches ?? [];
        const indices = fill.patch_indices ?? [];
        const count = tiles.length || indices.length;
        if (count) {
          const overlap = Math.max(0, Math.min(size - 1, fill.patch_overlap ?? 0));
          const stride = Math.max(1, size - overlap);
          const blocksX = field.width > size ? Math.floor((field.width - size) / stride) + 1 : 1;
          const blocksY = field.height > size ? Math.floor((field.height - size) / stride) + 1 : 1;
          // a pixel belongs to the earliest block that covers it, so the first
          // block paints its full extent and later ones keep overlaps
          const px_ = x + (fill.offset_x ?? 0) - x0;
          const py_ = y + (fill.offset_y ?? 0) - y0;
          const bx = Math.min(px_ >= size ? Math.max(0, Math.floor((px_ - size) / stride) + 1) : 0, blocksX - 1);
          const by = Math.min(py_ >= size ? Math.max(0, Math.floor((py_ - size) / stride) + 1) : 0, blocksY - 1);
          const weights = (fill.patch_weights && fill.patch_weights.length)
            ? fill.patch_weights : new Array(count).fill(1);
          let ti: number;
          if (overlap > 0) {
            ti = seamTile(field, seed, bx, by, size, stride, weights,
                          indices.length ? indices : undefined,
                          tiles.length ? tiles : undefined, table,
                          fill.patch_topk ?? 4, fill.patch_greedy ?? 0);
          } else {
            const total = weights.reduce((s, w) => s + w, 0) || 1;
            const pick = Math.floor(hash01(seed + 83, bx, by) * total);
            let acc = 0;
            ti = count - 1;
            for (let i = 0; i < weights.length; i++) {
              acc += weights[i];
              if (pick < acc) { ti = i; break; }
            }
          }
          const lx = ((x + (fill.offset_x ?? 0) - x0 - bx * stride) % size + size) % size;
          const ly = ((y + (fill.offset_y ?? 0) - y0 - by * stride) % size + size) % size;
          if (overlap > 0 && ((bx > 0 && lx < overlap) || (by > 0 && ly < overlap))) {
            // keep the pixels placed by earlier blocks
            rgb = field.get(x, y);
            // fall through to the end of this branch
          } else {
          const at = ly * size + lx;
          if (indices.length) {
            const tileIdx = indices[ti];
            const idx = at < tileIdx.length ? tileIdx[at] : tileIdx[0];
            rgb = table ? table.colours[idx] : colour;
          } else {
            const tile = tiles[ti];
            rgb = at < tile.length ? tile[at] : tile[0];
          }
          }
        } else {
          rgb = colour;
        }
      } else if (kind === "quilt") {
        const canvas = quiltField(fill, seed, [x0, y0, x1, y1], table);
        rgb = canvas[y - y0]?.[x - x0] ?? colour;
      } else if (kind === "streaks") {
        const angle = ((fill.angle ?? 0) * Math.PI) / 180;
        const u = (x + (fill.offset_x ?? 0) - x0) * Math.cos(angle)
          + (y + (fill.offset_y ?? 0) - y0) * Math.sin(angle);
        const period = Math.max(2, fill.cells ?? 8);
        const wobble = fbm(seed + 91, x, y, Math.max(2, period * 0.5), 2,
                           fill.roughness ?? 0.5) - 0.5;
        let t = 0.5 + 0.5 * Math.sin(
          (u + wobble * period * Math.max(0, fill.scale ?? 0)) / period * TAU);
        t = Math.pow(t, Math.max(0.2, fill.contrast ?? 1.0));
        rgb = mix(colour, colour2, t);
      } else if (kind === "hazard") {
        const ax = Math.max(2, Math.trunc(w / 64) * 2);
        const ay = Math.max(2, Math.trunc(h / 64) * 2);
        const u = ((x + (fill.offset_x ?? 0) - x0) / Math.max(1, w)) * ax
          + ((y + (fill.offset_y ?? 0) - y0) / Math.max(1, h)) * ay;
        const bands = Math.max(1, fill.cells ?? 3);
        const duty = Math.min(0.95, Math.max(0.05, fill.duty ?? 0.5));
        rgb = (u * bands) % 1 < duty ? colour2 : colour;
      } else if (kind === "dots") {
        const cell = Math.max(2, fill.cells ?? 8);
        const dx = positiveMod(x - x0 + 0.5, cell) - cell / 2;
        const dy = positiveMod(y - y0 + 0.5, cell) - cell / 2;
        const radius = cell * (0.18 + 0.22 * (1 - (y - y0) / h));
        rgb = dx * dx + dy * dy <= radius * radius ? colour2 : colour;
      } else if (kind === "grid") {
        const cell = Math.max(2, fill.cells ?? 8);
        const line = Math.max(1, Math.floor(cell / 4));
        rgb = ((x - x0) % cell < line || (y - y0) % cell < line) ? colour2 : colour;
      } else if (kind === "rings") {
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        const radius = Math.hypot(x - cx, y - cy) / Math.max(1, Math.min(w, h) / 2);
        const wave = 0.5 + 0.5 * Math.sin(radius * Math.max(1, fill.cells ?? 8) * Math.PI
          - progress * (fill.speed ?? 1) * TAU);
        rgb = mix(colour, colour2, wave);
      } else if (kind === "radial") {
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        const radius = Math.min(1, Math.hypot(x - cx, y - cy)
          / Math.max(1, Math.hypot(w, h) / 2));
        rgb = mix(colour, colour2, radius * Math.max(0.01, fill.scale ?? 1));
      } else if (kind === "lens") {
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        const rx = Math.max(1, w / 2), ry = Math.max(1, h / 2);
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        const rad = Math.hypot(dx, dy);
        const t1 = Math.pow(Math.max(0, Math.min(1, rad / 0.46)), 1.4);
        const t2 = Math.pow(Math.max(0, Math.min(1, (rad - 0.40) / 0.60)), 1.4);
        let col = mix(fill.colour ?? [0, 0, 0], colour2, t1);
        col = mix(col, colour3, t2);
        const cells = Math.max(1, Math.min(16, Math.trunc(fill.cells ?? 8)));
        const depth = Math.max(0, Math.min(1, (fill.contrast ?? 1.6) * 0.30));
        const wd = 0.026;
        if (cells > 1) {
          for (let k = 0; k < cells; k++) {
            const rr = 0.27 + 0.62 * k / (cells - 1);
            const d = Math.abs(rad - rr);
            if (d < wd) {
              const f = 1.0 - depth * (1.0 - d / wd);
              col = [col[0] * f, col[1] * f, col[2] * f];
            } else if (d < wd + 0.022) {
              col = mix(col, colour2, 0.18 * (1.0 - (d - wd) / 0.022));
            }
          }
        }
        if (rad > 0.68 && rad < 0.95) {
          const ang = Math.atan2(dy, dx);
          const tick = Math.abs(positiveMod(ang / (2 * Math.PI) * 32 + 0.5, 1) - 0.5);
          if (tick < 0.055) col = [col[0] * 0.55, col[1] * 0.55, col[2] * 0.55];
        }
        const acc = fill.accent ?? [0, 0, 0];
        const hl: Tri = Math.max(acc[0], acc[1], acc[2]) > 0 ? acc : [255, 224, 190];
        const a = (fill.angle ?? 0) * Math.PI / 180;
        const ca = Math.cos(a), sa = Math.sin(a);
        let ux = dx + 0.29, uy = dy + 0.33;
        let hx = ux * ca - uy * sa, hy = ux * sa + uy * ca;
        const refl = Math.exp(-((hx / 0.40) ** 2 + (hy / 0.145) ** 2));
        if (rad < 0.94) col = mix(col, hl, Math.min(1, refl * 0.82));
        ux = dx - 0.29; uy = dy - 0.34;
        hx = ux * ca - uy * sa; hy = ux * sa + uy * ca;
        const refl2 = Math.exp(-((hx / 0.21) ** 2 + (hy / 0.095) ** 2));
        if (rad < 0.78) col = mix(col, hl, refl2 * 0.25);
        rgb = col;
      } else if (kind === "swirl") {
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        const dx = x - cx, dy = y - cy;
        const radius = Math.hypot(dx, dy) / Math.max(1, Math.min(w, h) / 2);
        const angle = Math.atan2(dy, dx) + radius * Math.max(1, fill.cells ?? 8) * 0.35;
        const wave = 0.5 + 0.5 * Math.sin(angle * 3 + radius * 7
          + progress * (fill.speed ?? 1) * TAU);
        rgb = mix(colour, colour2, wave);
      } else if (kind === "noise") {
        const cell = Math.max(1, fill.cells ?? 8);
        const gx = Math.floor((x - x0) / cell), gy = Math.floor((y - y0) / cell);
        let n = hash01(seed, gx, gy) * 0.6
          + hash01(seed + 17, gx * 3 + 1, gy * 5 + 2) * 0.4;
        n = Math.min(1, Math.max(0, (n - 0.5) * (fill.contrast ?? 1.6) + 0.5));
        rgb = mix(colour, colour2, n);
      } else if (kind === "scanlines") {
        const cell = Math.max(2, fill.cells ?? 8);
        const band = (y - y0) % cell < Math.max(1, Math.floor(cell / 2)) ? 0 : 1;
        const f = (x - x0) / w;
        rgb = mix(colour, colour2, (band === 0 ? 0.2 : 0.7) + f * 0.1);
      } else if (kind === "carbon") {
        const cell = Math.max(2, fill.cells ?? 8);
        const a = Math.floor((x - x0) / cell) + Math.floor((y - y0) / cell);
        const b = Math.floor((x - x0 - y + y0) / cell);
        rgb = (a + b) % 2 ? colour2 : colour;
      } else if (kind === "hex") {
        const cell = Math.max(3, fill.cells ?? 8);
        const row = Math.floor((y - y0) / cell);
        const offset = row % 2 ? Math.floor(cell / 2) : 0;
        const col = Math.floor((x - x0 + offset) / cell);
        const cx = x0 + col * cell - offset + cell / 2;
        const cy = y0 + row * cell + cell / 2;
        const radius = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        rgb = radius > cell * 0.36 ? colour2 : colour;
      } else if (kind === "bricks") {
        const cell = Math.max(2, fill.cells ?? 8);
        const row = Math.floor((y - y0) / cell);
        const offset = row % 2 ? Math.floor(cell / 2) : 0;
        const mort = ((x - x0 + offset) % (cell * 2) < 1 || (y - y0) % cell < 1);
        rgb = mort ? colour2 : colour;
      } else if (kind === "gradient") {
        const angle = fill.angle ?? 0;
        const u = ((x - x0) / w) * Math.cos((angle * Math.PI) / 180)
          + ((y - y0) / h) * Math.sin((angle * Math.PI) / 180);
        const v = Math.min(1, Math.max(0, (u + 1) / 2));
        rgb = mix(colour, colour2, v * Math.max(0.01, fill.scale ?? 1));
      } else if (kind === "diamonds") {
        const cell = Math.max(2, fill.cells ?? 8);
        const dx = Math.abs((x - x0) % cell - cell / 2);
        const dy = Math.abs((y - y0) % cell - cell / 2);
        rgb = dx + dy < cell * 0.5 ? colour2 : colour;
      } else if (kind === "waves") {
        const phase = progress * (fill.speed ?? 1) * TAU;
        const u = (x - x0) / w * Math.PI * 2 * Math.max(1, fill.cells ?? 8);
        const v = (y - y0) / h * Math.PI * 2;
        rgb = mix(colour, colour2, 0.5 + 0.5 * Math.sin(u + v + phase));
      } else if (kind === "voronoi") {
        const cell = Math.max(3, fill.cells ?? 8);
        const gx = Math.floor((x - x0) / cell), gy = Math.floor((y - y0) / cell);
        let best = 1e9, bestId = 0;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const px = x0 + (gx + ox) * cell + hash01(seed, gx + ox, gy + oy) * cell;
            const py = y0 + (gy + oy) * cell + hash01(seed + 3, gx + ox, gy + oy) * cell;
            const d = (x - px) ** 2 + (y - py) ** 2;
            if (d < best) { best = d; bestId = (gx + ox) * 31 + (gy + oy) * 17; }
          }
        }
        rgb = mix(colour, colour2, hash01(seed + 9, bestId, 1));
      } else if (kind === "circuit") {
        const cell = Math.max(2, fill.cells ?? 8);
        const gx = Math.floor((x - x0) / cell), gy = Math.floor((y - y0) / cell);
        const trace = hash01(seed, gx, gy);
        const onLine = (x - x0) % cell < 1 || (y - y0) % cell < 1;
        const spark = trace > 0.86 && ((x - x0) % cell < 3 || (y - y0) % cell < 3);
        rgb = onLine || spark ? colour2 : colour;
      } else if (kind === "halftone") {
        const cell = Math.max(2, fill.cells ?? 8);
        const dx = Math.abs((x - x0) % cell - cell / 2);
        const dy = Math.abs((y - y0) % cell - cell / 2);
        const radius = cell * (0.10 + 0.40 * (1 - (y - y0) / h));
        rgb = dx * dx + dy * dy <= radius * radius ? colour2 : colour;
      } else if (kind === "camo") {
        const cell = Math.max(1, fill.cells ?? 8);
        const gx = Math.floor((x - x0) / cell), gy = Math.floor((y - y0) / cell);
        const n = hash01(seed, gx, gy) * 0.55
          + hash01(seed + 5, gx * 2, gy * 3) * 0.30
          + hash01(seed + 11, gx * 5, gy * 7) * 0.15;
        rgb = mix(colour, colour2, n > 0.58 ? 1 : 0);
      } else if (kind === "hologram") {
        const cell = Math.max(2, fill.cells ?? 8);
        const scan = (y - y0) % cell < Math.max(1, Math.floor(cell / 2)) ? 0.25 : 0.5;
        const shimmer = 0.5 + 0.5 * Math.sin(
          (x - x0) / w * 12 + (y - y0) / h * 5
          + progress * (fill.speed ?? 1) * TAU);
        rgb = mix(colour, colour2, Math.min(1, scan + shimmer * 0.35));
      } else if (kind === "profile") {
        rgb = profileColour(fill.stops ?? [], y, field.height);
      } else if (kind === "brushed") {
        let f = 0.8 + 0.34 * (1 - (y - y0) / h);
        f *= 0.94 + 0.12 * (1 - (x - x0) / w);
        f += (rnd(seed + x * 3, y * 29) - 0.5) * (brushed || 0.1);
        rgb = [colour[0] * f, colour[1] * f, colour[2] * f];
      } else {
        rgb = colour;
      }
      if (fill.pulse) {
        // Breathe only the hot/bright pixels; dark crust and rock detail
        // stay put so the surface pulses instead of the whole tile flashing.
        const lum = Math.max(0, Math.min(1,
          (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255));
        const pulseSpeed = 0.5 + (fill.speed ?? 1) * 0.25;
        const wave = 0.5 + 0.5 * Math.sin(
          progress * pulseSpeed * TAU + (fill.phase ?? 0));
        rgb = mix(rgb, colour2, (fill.pulse ?? 0) * wave * lum * lum);
      }
      if (fill.mode === "palette" && fill.palette && table) {
        let ramp: any = fill.palette;
        if (fill.palette2) {
          const maskN = fbm(seed + 991, x, y,
                            Math.max(2, fill.cells ?? 8) * 2, 2, 0.5);
          if (maskN > (fill.split ?? 0.5)) ramp = fill.palette2;
        }
        rgb = rampColour(ramp, rgb, table);
      }
      if (brushed && kind !== "brushed") {
        const jitter = (rnd(seed + x * 7, y * 131) - 0.5) * brushed * 255;
        rgb = [rgb[0] + jitter, rgb[1] + jitter, rgb[2] + jitter];
      }
      if (fill.light_angle !== undefined && fill.light_angle !== null) {
        const nx = (x + 0.5 - (x0 + x1) / 2) / Math.max(1, w / 2);
        const ny = (y + 0.5 - (y0 + y1) / 2) / Math.max(1, h / 2);
        const la = fill.light_angle * Math.PI / 180;
        const lit = (fill.light_ambient ?? 0.34)
          + (fill.light_strength ?? 0.74)
            * Math.max(0, nx * Math.cos(la) + ny * Math.sin(la));
        rgb = [rgb[0] * lit, rgb[1] * lit, rgb[2] * lit];
      }
      field.set(x, y, rgb);
    }
  }
}

// ----------------------------------------------------------------- borders ----

function paintBorderExtended(field: Field, mask: Uint8Array, outer: Uint8Array,
                            border: Border, box: Rect): void {
  const style = border.style ?? "raised";
  const width = Math.max(0, border.width ?? 2);
  const colour = border.colour ?? [26, 26, 24];
  const highlight = border.highlight ?? [92, 92, 84];
  const shadow = border.shadow ?? [6, 6, 6];
  let clip = border.clip;
  if (!clip) {
    const [x0, y0, x1, y1] = box;
    clip = [x0 - width - 1, y0 - width - 1, x1 + width + 1, y1 + width + 1];
  }
  const w = field.width, h = field.height;
  for (let y = 0; y < h; y++) {
    const base = y * w;
    for (let x = 0; x < w; x++) {
      const index = base + x;
      if (mask[index] || !outer[index]) continue;
      if (x < clip[0] || x >= clip[2] || y < clip[1] || y >= clip[3]) continue;
      const up = y === 0 || !outer[index - w];
      const left = x === 0 || !outer[index - 1];
      const down = y === h - 1 || !outer[index + w];
      const right = x === w - 1 || !outer[index + 1];
      const inner = (y > 0 && mask[index - w] !== 0)
        || (x > 0 && mask[index - 1] !== 0)
        || (y < h - 1 && mask[index + w] !== 0)
        || (x < w - 1 && mask[index + 1] !== 0);
      const edge = up || left || down || right;
      let rgb: ArrayLike<number> = colour;
      if (style === "bevel") {
        if (up || left) rgb = highlight;
        else if (down || right) rgb = shadow;
        else rgb = mix(colour, highlight, 0.25);
      } else if (style === "groove") {
        if (up || left) rgb = shadow;
        else if (down || right) rgb = highlight;
        else rgb = mix(colour, shadow, 0.3);
      } else if (style === "ridge") {
        if (edge) rgb = highlight;
      } else if (style === "outline") {
        if (!edge) continue;
        rgb = highlight;
      } else if (style === "double") {
        if (edge) rgb = highlight;
        else if (inner) rgb = colour;
        else continue;
      } else if (style === "dashed") {
        if (Math.floor((x + y) / 2) % 3 === 0) continue;
      } else if (style === "dotted") {
        if (!(x % 3 === 0 && y % 3 === 0)) continue;
        rgb = highlight;
      } else if (style === "glow") {
        rgb = mix(highlight, colour, inner ? 0.5 : 0.15);
      } else if (style === "gradient") {
        const f = (y - clip[1]) / Math.max(1, clip[3] - clip[1]);
        rgb = mix(colour, highlight, f);
      } else if (style === "notch") {
        if (x % 8 < 2 && y % 8 < 2) continue;
        if (up || left) rgb = highlight;
      }
      field.set(x, y, rgb);
    }
  }
}

export function paintBorder(field: Field, mask: Uint8Array, border: Border, box: Rect): void {
  const width = Math.max(0, border.width ?? 2);
  const style = border.style ?? "raised";
  if (width === 0 || style === "none") return;
  const outer = dilate(mask, field.width, field.height, width);
  const colour = border.colour ?? [26, 26, 24];
  const highlight = border.highlight ?? [92, 92, 84];
  const shadow = border.shadow ?? [6, 6, 6];
  let clip = border.clip;
  if (!clip) {
    const [x0, y0, x1, y1] = box;
    clip = [x0 - width - 1, y0 - width - 1, x1 + width + 1, y1 + width + 1];
  }
  const inside = (x: number, y: number) =>
    x >= clip![0] && x < clip![2] && y >= clip![1] && y < clip![3];
  const w = field.width, h = field.height;

  if (style !== "raised" && style !== "inset") {
    paintBorderExtended(field, mask, outer, border, box);
    return;
  }

  for (let y = 0; y < h; y++) {
    const base = y * w;
    for (let x = 0; x < w; x++) {
      if (mask[base + x] || !outer[base + x]) continue;
      if (!inside(x, y)) continue;
      field.set(x, y, colour);
    }
  }
  for (let y = 0; y < h; y++) {
    const base = y * w;
    for (let x = 0; x < w; x++) {
      if (mask[base + x] || !outer[base + x]) continue;
      if (!inside(x, y)) continue;
      const up = y === 0 ? true : !outer[base - w];
      const left = x === 0 ? true : !outer[base - 1];
      const down = y === h - 1 ? true : !outer[base + w];
      const right = x === w - 1 ? true : !outer[base + 1];
      if (style === "inset") {
        if (up || left) field.set(x, y, shadow);
        else if (down || right) field.set(x, y, highlight);
      } else {
        if (up || left) field.set(x, y, highlight);
        else if (down || right) field.set(x, y, shadow);
      }
    }
  }
}

// ------------------------------------------------------------------- trims ----

/** Distance to the nearest seed pixel, capped at `limit`; -1 = unreachable. */
export function trimDistances(mask: Uint8Array, width: number, height: number,
                              fromInside: boolean, limit: number): Int32Array {
  const total = width * height;
  const dist = new Int32Array(total).fill(-1);
  const queue = new Int32Array(total);
  let head = 0, tail = 0;
  for (let i = 0; i < total; i++) {
    if ((mask[i] !== 0) === fromInside) {
      dist[i] = 0;
      queue[tail++] = i;
    }
  }
  while (head < tail) {
    const index = queue[head++];
    const current = dist[index];
    if (current >= limit) continue;
    const x = index % width;
    let neighbour: number;
    if (x > 0) {
      neighbour = index - 1;
      if (dist[neighbour] < 0) { dist[neighbour] = current + 1; queue[tail++] = neighbour; }
    }
    if (x + 1 < width) {
      neighbour = index + 1;
      if (dist[neighbour] < 0) { dist[neighbour] = current + 1; queue[tail++] = neighbour; }
    }
    if (index >= width) {
      neighbour = index - width;
      if (dist[neighbour] < 0) { dist[neighbour] = current + 1; queue[tail++] = neighbour; }
    }
    if (index + width < total) {
      neighbour = index + width;
      if (dist[neighbour] < 0) { dist[neighbour] = current + 1; queue[tail++] = neighbour; }
    }
  }
  return dist;
}

export function paintTrim(field: Field, mask: Uint8Array, trims: Trim[],
                          frame = 0, frames = 1): void {
  const width = field.width, height = field.height, total = width * height;
  for (const trim of trims) {
    const side = trim.side ?? "in";
    const size = Math.max(0, Math.trunc(trim.size ?? 2));
    if (size === 0) continue;
    const dist = trimDistances(mask, width, height, side === "out", size);
    const band = new Uint8Array(total);
    const wanted = side === "out" ? 0 : 1;
    let any = false;
    for (let i = 0; i < total; i++) {
      if (mask[i] === wanted && dist[i] > 0 && dist[i] <= size) {
        band[i] = 1;
        any = true;
      }
    }
    if (!any) continue;

    const colour = trim.colour ?? [0, 0, 0];
    const style = trim.style ?? "none";
    const region = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      region[i] = side === "out" ? (mask[i] || band[i] ? 1 : 0) : mask[i];
    }
    const highlight = trim.highlight ?? [92, 92, 84];
    const shadow = trim.shadow ?? [6, 6, 6];

    if (style === "none" || style === "raised" || style === "inset") {
      for (let i = 0; i < total; i++) {
        if (!band[i]) continue;
        const at = i * 3;
        field.rgb[at] = colour[0];
        field.rgb[at + 1] = colour[1];
        field.rgb[at + 2] = colour[2];
      }
      if (style === "none") continue;
      for (let y = 0; y < height; y++) {
        const base = y * width;
        for (let x = 0; x < width; x++) {
          const index = base + x;
          if (!band[index]) continue;
          const up = y === 0 || !region[index - width];
          const left = x === 0 || !region[index - 1];
          const down = y === height - 1 || !region[index + width];
          const right = x === width - 1 || !region[index + 1];
          let rgb: ArrayLike<number> | null = null;
          if (style === "inset") {
            if (up || left) rgb = shadow;
            else if (down || right) rgb = highlight;
          } else {
            if (up || left) rgb = highlight;
            else if (down || right) rgb = shadow;
          }
          if (!rgb) continue;
          const at = index * 3;
          field.rgb[at] = rgb[0];
          field.rgb[at + 1] = rgb[1];
          field.rgb[at + 2] = rgb[2];
        }
      }
      continue;
    }

    // extended styles paint in one pass so they can skip band pixels
    for (let y = 0; y < height; y++) {
      const base = y * width;
      for (let x = 0; x < width; x++) {
        const index = base + x;
        if (!band[index]) continue;
        const up = y === 0 || !region[index - width];
        const left = x === 0 || !region[index - 1];
        const down = y === height - 1 || !region[index + width];
        const right = x === width - 1 || !region[index + 1];
        const edge = up || left || down || right;
        const distance = dist[index];
        let rgb: ArrayLike<number> = colour;
        let paint = true;
        if (style === "bevel") {
          if (up || left) rgb = highlight;
          else if (down || right) rgb = shadow;
          else rgb = mix(colour, highlight, 0.25);
        } else if (style === "groove") {
          if (up || left) rgb = shadow;
          else if (down || right) rgb = highlight;
          else rgb = mix(colour, shadow, 0.3);
        } else if (style === "ridge") {
          rgb = edge ? highlight : colour;
        } else if (style === "outline") {
          paint = edge;
          rgb = highlight;
        } else if (style === "double") {
          paint = distance === 1 || distance === size;
          rgb = distance === 1 ? highlight : colour;
        } else if (style === "dashed") {
          paint = Math.floor((x + y) / 2) % 3 !== 0;
        } else if (style === "dotted") {
          paint = (x + y) % 4 === 0;
          rgb = highlight;
        } else if (style === "glow") {
          rgb = mix(highlight, colour, 0.15 + 0.65 * distance / Math.max(1, size));
        } else if (style === "gradient") {
          rgb = mix(colour, highlight, distance / Math.max(1, size));
        } else if (style === "pulse") {
          const on = (frame + distance + Math.floor(x / 2)) % 2 === 0;
          rgb = on ? highlight : colour;
        }
        if (!paint) continue;
        const at = index * 3;
        field.rgb[at] = rgb[0];
        field.rgb[at + 1] = rgb[1];
        field.rgb[at + 2] = rgb[2];
      }
    }
  }
}

// ----------------------------------------------------------------- effects ----

function boxBlur(field: Field, radius: number, passes: number,
                  mask: Float32Array | null = null): void {
  const r = Math.max(0, radius);
  if (r === 0) return;
  const w = field.width, h = field.height;
  let weights: Float32Array | null = mask ? new Float32Array(mask) : null;
  for (let pass = 0; pass < Math.max(1, passes); pass++) {
    const src = new Int32Array(field.rgb);
    const srcWeights = weights ? new Float32Array(weights) : null;
    if (srcWeights) {
      for (let i = 0; i < srcWeights.length; i++) {
        srcWeights[i] = Math.max(0, Math.min(1, srcWeights[i]));
      }
    }
    const nextWeights = srcWeights ? new Float32Array(srcWeights.length) : null;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let r0 = 0, g0 = 0, b0 = 0, weightSum = 0, count = 0;
        for (let oy = -r; oy <= r; oy++) {
          const yy = Math.min(h - 1, Math.max(0, y + oy));
          for (let ox = -r; ox <= r; ox++) {
            const xx = Math.min(w - 1, Math.max(0, x + ox));
            const index = yy * w + xx;
            const at = index * 3;
            r0 += src[at]; g0 += src[at + 1]; b0 += src[at + 2];
            if (srcWeights) weightSum += srcWeights[index];
            count++;
          }
        }
        const at = (y * w + x) * 3;
        const br = Math.floor(r0 / count);
        const bg = Math.floor(g0 / count);
        const bb = Math.floor(b0 / count);
        if (!srcWeights) {
          field.rgb[at] = br;
          field.rgb[at + 1] = bg;
          field.rgb[at + 2] = bb;
          continue;
        }
        const weight = weightSum / count;
        nextWeights![y * w + x] = weight;
        if (weight <= 0) {
          field.rgb[at] = src[at];
          field.rgb[at + 1] = src[at + 1];
          field.rgb[at + 2] = src[at + 2];
        } else if (weight >= 1) {
          field.rgb[at] = br;
          field.rgb[at + 1] = bg;
          field.rgb[at + 2] = bb;
        } else {
          field.rgb[at] = clamp(src[at] + (br - src[at]) * weight);
          field.rgb[at + 1] = clamp(src[at + 1] + (bg - src[at + 1]) * weight);
          field.rgb[at + 2] = clamp(src[at + 2] + (bb - src[at + 2]) * weight);
        }
      }
    }
    weights = nextWeights;
  }
}

export function sharpen(field: Field, amount = 0.6): void {
  const src = new Int32Array(field.rgb);
  const w = field.width, h = field.height;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const own = (y * w + x) * 3;
      let r0 = 0, g0 = 0, b0 = 0, count = 0;
      for (let oy = -1; oy <= 1; oy++) {
        const yy = Math.min(h - 1, Math.max(0, y + oy));
        for (let ox = -1; ox <= 1; ox++) {
          if (ox === 0 && oy === 0) continue;
          const xx = Math.min(w - 1, Math.max(0, x + ox));
          const at = (yy * w + xx) * 3;
          r0 += src[at]; g0 += src[at + 1]; b0 += src[at + 2];
          count++;
        }
      }
      field.rgb[own] = clamp(src[own] + (src[own] - r0 / count) * amount);
      field.rgb[own + 1] = clamp(src[own + 1] + (src[own + 1] - g0 / count) * amount);
      field.rgb[own + 2] = clamp(src[own + 2] + (src[own + 2] - b0 / count) * amount);
    }
  }
}

export function tint(field: Field, colour: Tri, amount: number): void {
  const a = Math.max(0, Math.min(1, amount));
  for (let i = 0; i < field.rgb.length; i += 3) {
    field.rgb[i] = clamp(field.rgb[i] + (colour[0] - field.rgb[i]) * a);
    field.rgb[i + 1] = clamp(field.rgb[i + 1] + (colour[1] - field.rgb[i + 1]) * a);
    field.rgb[i + 2] = clamp(field.rgb[i + 2] + (colour[2] - field.rgb[i + 2]) * a);
  }
}

export function duotone(field: Field, colour: Tri, colour2: Tri): void {
  for (let i = 0; i < field.rgb.length; i += 3) {
    const f = Math.max(0, Math.min(1,
      luma([field.rgb[i], field.rgb[i + 1], field.rgb[i + 2]]) / 255));
    field.rgb[i] = clamp(colour[0] + (colour2[0] - colour[0]) * f);
    field.rgb[i + 1] = clamp(colour[1] + (colour2[1] - colour[1]) * f);
    field.rgb[i + 2] = clamp(colour[2] + (colour2[2] - colour[2]) * f);
  }
}

export function contrast(field: Field, amount: number): void {
  const factor = 1 + amount;
  for (let i = 0; i < field.rgb.length; i++) {
    field.rgb[i] = clamp(128 + (field.rgb[i] - 128) * factor);
  }
}

export function emboss(field: Field, strength = 0.8): void {
  const src = new Int32Array(field.rgb);
  const w = field.width, h = field.height;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const at = (y * w + x) * 3;
      const left = (y * w + Math.max(0, x - 1)) * 3;
      const right = (y * w + Math.min(w - 1, x + 1)) * 3;
      const up = (Math.max(0, y - 1) * w + x) * 3;
      const down = (Math.min(h - 1, y + 1) * w + x) * 3;
      const l = (i: number) => luma([src[i], src[i + 1], src[i + 2]]);
      const delta = ((l(left) + l(up)) - (l(right) + l(down))) * strength;
      field.rgb[at] = clamp(src[at] + delta);
      field.rgb[at + 1] = clamp(src[at + 1] + delta);
      field.rgb[at + 2] = clamp(src[at + 2] + delta);
    }
  }
}

export function edges(field: Field, threshold = 28, colour: Tri = [220, 240, 255]): void {
  const src = new Int32Array(field.rgb);
  const w = field.width, h = field.height;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const at = (y * w + x) * 3;
      const here = luma([src[at], src[at + 1], src[at + 2]]);
      const li = (y * w + Math.max(0, x - 1)) * 3;
      const ui = (Math.max(0, y - 1) * w + x) * 3;
      const left = luma([src[li], src[li + 1], src[li + 2]]);
      const up = luma([src[ui], src[ui + 1], src[ui + 2]]);
      if (Math.abs(here - left) + Math.abs(here - up) >= threshold) {
        field.rgb[at] = colour[0];
        field.rgb[at + 1] = colour[1];
        field.rgb[at + 2] = colour[2];
      }
    }
  }
}

export function dither(field: Field, levels = 4): void {
  const n = Math.max(2, levels);
  const bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  const step = 255 / (n - 1);
  for (let y = 0; y < field.height; y++) {
    for (let x = 0; x < field.width; x++) {
      const shift = (bayer[y % 4][x % 4] / 16 - 0.5) * step;
      const at = (y * field.width + x) * 3;
      for (let c = 0; c < 3; c++) {
        field.rgb[at + c] = clamp(pyRound((field.rgb[at + c] + shift) / step) * step);
      }
    }
  }
}

export function vignette(field: Field, amount = 0.55, colour: Tri = [0, 0, 0]): void {
  const cx = field.width / 2, cy = field.height / 2;
  const maxd = Math.max(1, Math.hypot(cx, cy));
  for (let y = 0; y < field.height; y++) {
    for (let x = 0; x < field.width; x++) {
      const d = Math.hypot(x - cx, y - cy) / maxd;
      const f = Math.max(0, 1 - amount * d * d);
      const at = (y * field.width + x) * 3;
      for (let c = 0; c < 3; c++) {
        field.rgb[at + c] = clamp(field.rgb[at + c] * f + colour[c] * (1 - f));
      }
    }
  }
}

export function shade(field: Field, amount = 0.55, falloff = 0.62,
                      power = 1.4, colour: Tri = [0, 0, 0],
                      edge: "top" | "bottom" = "top"): void {
  const a = Math.max(0, Math.min(1, amount));
  const span = Math.max(1e-6, falloff);
  const p = Math.max(0.01, power);
  const h = Math.max(1, field.height);
  for (let y = 0; y < field.height; y++) {
    const u = edge === "top" ? y / h : 1 - y / h;
    const f = Math.max(0, 1 - Math.min(1, u / span) ** p) * a;
    if (f <= 0) continue;
    const base = y * field.width;
    for (let x = 0; x < field.width; x++) {
      const at = (base + x) * 3;
      for (let c = 0; c < 3; c++) {
        field.rgb[at + c] = clamp(field.rgb[at + c]
          + (colour[c] - field.rgb[at + c]) * f);
      }
    }
  }
}

export function glow(field: Field, radius = 2, amount = 0.5, colour: Tri = [120, 180, 255],
                     mask: Float32Array | null = null,
                     threshold = 110, falloff = 145): void {
  const r = Math.max(1, radius);
  const cut = threshold;
  const range = Math.max(1e-6, falloff);
  const src = new Int32Array(field.rgb);
  const w = field.width, h = field.height;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let total = 0, count = 0;
      for (let oy = -r; oy <= r; oy++) {
        const yy = Math.min(h - 1, Math.max(0, y + oy));
        for (let ox = -r; ox <= r; ox++) {
          const xx = Math.min(w - 1, Math.max(0, x + ox));
          const at = (yy * w + xx) * 3;
          total += Math.max(0, luma([src[at], src[at + 1], src[at + 2]]) - cut);
          count++;
        }
      }
      let strength = total / count / range * amount;
      if (mask) strength *= mask[y * w + x];
      if (strength > 0) {
        const at = (y * w + x) * 3;
        field.rgb[at] = clamp(src[at] + colour[0] * strength);
        field.rgb[at + 1] = clamp(src[at + 1] + colour[1] * strength);
        field.rgb[at + 2] = clamp(src[at + 2] + colour[2] * strength);
      }
    }
  }
}

export function warpEffect(field: Field, amount = 4, scale = 10, seed = 0): void {
  const w = field.width, h = field.height;
  const src = new Int32Array(field.rgb);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (fbm(seed, x, y, Math.max(1, scale), 3, 0.5) - 0.5) * amount * 2;
      const dy = (fbm(seed + 17, x, y, Math.max(1, scale), 3, 0.5) - 0.5) * amount * 2;
      const sx = Math.min(w - 1, Math.max(0, Math.trunc(x + dx)));
      const sy = Math.min(h - 1, Math.max(0, Math.trunc(y + dy)));
      const at = (y * w + x) * 3;
      const from = (sy * w + sx) * 3;
      field.rgb[at] = src[from];
      field.rgb[at + 1] = src[from + 1];
      field.rgb[at + 2] = src[from + 2];
    }
  }
}

const sourceCache = new Map<string, Uint8Array>();

/** Register a source bitmap for the `source` op (used by the Node CLI). */
export function registerSource(key: string, bytes: Uint8Array): void {
  sourceCache.set(key, bytes);
}

export function softenEffect(field: Field, amount = 0.5, passes = 1): void {
  const w = field.width, h = field.height;
  const a = Math.max(0, Math.min(1, amount));
  for (let pass = 0; pass < Math.max(1, passes); pass++) {
    const src = new Int32Array(field.rgb);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let r = 0, g = 0, b = 0, count = 0;
        const neighbours = [[y - 1, x], [y + 1, x], [y, x - 1], [y, x + 1]];
        for (const [ny, nx] of neighbours) {
          if (ny < 0 || ny >= h || nx < 0 || nx >= w) continue;
          const at = (ny * w + nx) * 3;
          r += src[at]; g += src[at + 1]; b += src[at + 2]; count++;
        }
        if (!count) continue;
        const at = (y * w + x) * 3;
        field.rgb[at] = clamp(src[at] + (r / count - src[at]) * a);
        field.rgb[at + 1] = clamp(src[at + 1] + (g / count - src[at + 1]) * a);
        field.rgb[at + 2] = clamp(src[at + 2] + (b / count - src[at + 2]) * a);
      }
    }
  }
}

export function sourceEffect(field: Field, spec: any, table: any): void {
  const key = String(spec.file);
  let raw = sourceCache.get(key);
  if (!raw) {
    const encoded = DEMO_SOURCES[key];
    if (!encoded) throw new Error(`source not found: ${key}`);
    const bin = atob(encoded);
    raw = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
    sourceCache.set(key, raw);
  }
  const sw = Math.max(1, spec.width | 0), sh = Math.max(1, spec.height | 0);
  const ox = spec.offset_x ?? 0, oy = spec.offset_y ?? 0;
  const w = field.width, h = field.height;
  for (let sy = 0; sy < sh; sy++) {
    for (let sx = 0; sx < sw; sx++) {
      const at = sy * sw + sx;
      if (at >= raw.length) break;
      let tx = sx + ox, ty = sy + oy;
      if (spec.wrap) { tx %= w; ty %= h; }
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
      const [r, g, b] = table.toRgb(raw[at]);
      const dst = (ty * w + tx) * 3;
      if (spec.blend === "screen") {
        field.rgb[dst] = clamp(255 - (255 - field.rgb[dst]) * (255 - r) / 255);
        field.rgb[dst + 1] = clamp(255 - (255 - field.rgb[dst + 1]) * (255 - g) / 255);
        field.rgb[dst + 2] = clamp(255 - (255 - field.rgb[dst + 2]) * (255 - b) / 255);
      } else {
        field.rgb[dst] = r; field.rgb[dst + 1] = g; field.rgb[dst + 2] = b;
      }
    }
  }
}

export function striateEffect(field: Field, amount = 10, period = 8,
                              angle = 0, scale = 0.4, contrast = 1,
                              seed = 0): void {
  const w = field.width, h = field.height;
  const rad = (angle * Math.PI) / 180;
  const ca = Math.cos(rad), sa = Math.sin(rad);
  const span = Math.max(2, period);
  const shaped = Math.max(0.2, contrast);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x * ca + y * sa;
      const wobble = fbm(seed + 91, x, y, Math.max(2, span * 0.5), 2, 0.55) - 0.5;
      let value = Math.sin((u + wobble * span * Math.max(0, scale))
                           / span * TAU);
      value = Math.pow(0.5 + 0.5 * value, shaped) * 2 - 1;
      const delta = value * amount;
      if (delta) {
        const at = (y * w + x) * 3;
        field.rgb[at] = clamp(field.rgb[at] + delta);
        field.rgb[at + 1] = clamp(field.rgb[at + 1] + delta);
        field.rgb[at + 2] = clamp(field.rgb[at + 2] + delta);
      }
    }
  }
}

export function raysEffect(field: Field, spec: any): void {
  const w = field.width, h = field.height;
  const origin = spec.origin ?? [w / 2, h / 2];
  const ox = origin[0], oy = origin[1];
  const core = new Float32Array(w * h);
  const glow = new Float32Array(w * h);
  const radius = Math.max(0.5, spec.glow_radius ?? 3.5);
  const colour: Tri = spec.colour ?? [244, 44, 24];
  const glowCol: Tri = spec.glow ?? [178, 22, 12];
  const glowAmount = spec.glow_amount ?? 0.6;
  const seed = spec.seed ?? 0;
  const stamp = (x0: number, y0: number, x1: number, y1: number,
                 s0: number, s1: number, width: number) => {
    const pad = radius + width + 1;
    const bx0 = Math.max(0, Math.floor(Math.min(x0, x1) - pad));
    const bx1 = Math.min(w - 1, Math.ceil(Math.max(x0, x1) + pad));
    const by0 = Math.max(0, Math.floor(Math.min(y0, y1) - pad));
    const by1 = Math.min(h - 1, Math.ceil(Math.max(y0, y1) + pad));
    const dx = x1 - x0, dy = y1 - y0;
    const seg2 = dx * dx + dy * dy;
    if (seg2 < 1e-9) return;
    for (let py = by0; py <= by1; py++) {
      for (let px = bx0; px <= bx1; px++) {
        let t = ((px - x0) * dx + (py - y0) * dy) / seg2;
        t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(px - (x0 + dx * t), py - (y0 + dy * t));
        const strength = s0 + (s1 - s0) * t;
        const idx = py * w + px;
        if (d <= width + 0.55) {
          const v = strength * Math.max(0, 1 - d / (width + 0.55));
          if (v > core[idx]) core[idx] = v;
        }
        if (d < radius) {
          const g = strength * (1 - d / radius) ** 2 * glowAmount;
          if (g > glow[idx]) glow[idx] = g;
        }
      }
    }
  };
  const count = Math.max(0, spec.count ?? 16);
  const start = spec.start ?? 0;
  const lengthBase = spec.length ?? 110;
  const jitter = spec.jitter ?? 0.22;
  const branch = spec.branch ?? 0.5;
  const falloff = Math.max(0, spec.falloff ?? 0.3);
  const width = spec.width ?? 1;
  for (let i = 0; i < count; i++) {
    const ang = 2 * Math.PI * (i + (rnd(seed, i * 17 + 1) - 0.5) * 2 * jitter)
      / Math.max(1, count);
    const length = lengthBase * (0.55 + 0.45 * rnd(seed, i * 17 + 2));
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const sx0 = ox + start * ca, sy0 = oy + start * sa;
    const ex = ox + (start + length) * ca, ey = oy + (start + length) * sa;
    stamp(sx0, sy0, ex, ey, 1, falloff, width);
    if (rnd(seed, i * 17 + 5) < branch) {
      const frac = 0.28 + 0.34 * rnd(seed, i * 17 + 6);
      const bx = ox + (start + length * frac) * ca;
      const by = oy + (start + length * frac) * sa;
      const side = rnd(seed, i * 17 + 7) < 0.5 ? 1 : -1;
      const ba = ang + side * (0.5 + 0.45 * rnd(seed, i * 17 + 8));
      const blen = length * (0.24 + 0.30 * rnd(seed, i * 17 + 9));
      const sMid = 1 - (1 - falloff) * frac;
      const sEnd = Math.max(0, falloff * 0.85);
      stamp(bx, by, bx + blen * Math.cos(ba), by + blen * Math.sin(ba),
            sMid, sEnd, width * 0.85);
    }
    for (let py = Math.max(0, Math.floor(ey - 3));
         py <= Math.min(h - 1, Math.ceil(ey + 3)); py++) {
      for (let px = Math.max(0, Math.floor(ex - 3));
           px <= Math.min(w - 1, Math.ceil(ex + 3)); px++) {
        const d = Math.hypot(px - ex, py - ey);
        const idx = py * w + px;
        if (d <= 1.6) {
          const v = 0.55 * (1 - d / 1.8);
          if (v > core[idx]) core[idx] = v;
        }
        if (d < radius) {
          const g = 0.55 * (1 - d / radius) ** 2 * glowAmount;
          if (g > glow[idx]) glow[idx] = g;
        }
      }
    }
  }
  for (let i = 0; i < w * h; i++) {
    const at = i * 3;
    const g = glow[i];
    if (g > 0) {
      field.rgb[at] = clamp(field.rgb[at] + glowCol[0] * g);
      field.rgb[at + 1] = clamp(field.rgb[at + 1] + glowCol[1] * g);
      field.rgb[at + 2] = clamp(field.rgb[at + 2] + glowCol[2] * g);
    }
    const v = core[i];
    if (v > 0) {
      const f = Math.max(0, Math.min(1, v));
      field.rgb[at] = clamp(field.rgb[at] + (colour[0] - field.rgb[at]) * f);
      field.rgb[at + 1] = clamp(field.rgb[at + 1] + (colour[1] - field.rgb[at + 1]) * f);
      field.rgb[at + 2] = clamp(field.rgb[at + 2] + (colour[2] - field.rgb[at + 2]) * f);
    }
  }
}

export function scanlinesEffect(field: Field, spec: any): void {
  const amount = Math.max(0, Math.min(1, spec.amount ?? 0.14));
  const period = Math.max(2, Math.trunc(spec.period ?? 2));
  const offset = Math.trunc(spec.offset ?? 0);
  const colour: Tri = spec.colour ?? [0, 0, 0];
  for (let y = 0; y < field.height; y++) {
    if (((y - offset) % period + period) % period !== 0) continue;
    const base = y * field.width;
    for (let x = 0; x < field.width; x++) {
      const at = (base + x) * 3;
      for (let c = 0; c < 3; c++) {
        field.rgb[at + c] = clamp(field.rgb[at + c]
          + (colour[c] - field.rgb[at + c]) * amount);
      }
    }
  }
}

export function glitchEffect(field: Field, spec: any): void {
  const w = field.width, h = field.height;
  const origin = spec.origin ?? [w / 2, h / 2];
  const ox = origin[0], oy = origin[1];
  const radius = Math.max(0, spec.radius ?? 0);
  const source = new Float32Array(field.rgb);
  for (const band of spec.bands ?? []) {
    const y0 = Math.max(0, Math.min(h - 1, Math.trunc(band.y)));
    const y1 = Math.max(y0 + 1,
      Math.min(h, Math.trunc(band.y) + Math.max(1, Math.trunc(band.height ?? 2))));
    const shift = Math.trunc(band.shift ?? 3);
    for (let y = y0; y < y1; y++) {
      const base = y * w;
      for (let x = 0; x < w; x++) {
        let sx: number;
        if (radius > 0) {
          if (Math.hypot(x + 0.5 - ox, y + 0.5 - oy) > radius) continue;
          sx = x + shift;
          if (Math.hypot(sx + 0.5 - ox, y + 0.5 - oy) > radius) continue;
        } else {
          sx = ((x + shift) % w + w) % w;
        }
        if (sx >= 0 && sx < w) {
          const dst = (base + x) * 3, src = (base + sx) * 3;
          field.rgb[dst] = source[src];
          field.rgb[dst + 1] = source[src + 1];
          field.rgb[dst + 2] = source[src + 2];
        }
      }
    }
    const top = y0 * w;
    const amount = Math.max(0, Math.min(1, spec.highlight_amount ?? 0.35));
    const hi: Tri = spec.highlight ?? [100, 20, 14];
    for (let x = 0; x < w; x++) {
      const at = (top + x) * 3;
      for (let c = 0; c < 3; c++) {
        field.rgb[at + c] = clamp(field.rgb[at + c] + hi[c] * amount);
      }
    }
  }
}

export function shadowEffect(field: Field, spec: any, mask: Uint8Array): void {
  const w = field.width, h = field.height;
  const distance = Math.max(1, Math.trunc(spec.distance ?? 7));
  const amount = Math.max(0, Math.min(1, spec.amount ?? 0.42));
  if (amount <= 0) return;
  const colour: Tri = spec.colour ?? [0, 0, 0];
  const inf = distance + 1;
  const dist = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) dist[i] = mask[i] ? 0 : inf;
  const root2 = 1.4142135623730951;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (dist[i] === 0) continue;
      let d = dist[i];
      if (x > 0) d = Math.min(d, dist[i - 1] + 1);
      if (y > 0) {
        d = Math.min(d, dist[i - w] + 1);
        if (x > 0) d = Math.min(d, dist[i - w - 1] + root2);
        if (x < w - 1) d = Math.min(d, dist[i - w + 1] + root2);
      }
      dist[i] = d;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (dist[i] === 0) continue;
      let d = dist[i];
      if (x < w - 1) d = Math.min(d, dist[i + 1] + 1);
      if (y < h - 1) {
        d = Math.min(d, dist[i + w] + 1);
        if (x < w - 1) d = Math.min(d, dist[i + w + 1] + root2);
        if (x > 0) d = Math.min(d, dist[i + w - 1] + root2);
      }
      dist[i] = d;
    }
  }
  for (let i = 0; i < w * h; i++) {
    const d = dist[i];
    if (d <= 0 || d >= distance) continue;
    const f = amount * (1 - d / distance);
    const at = i * 3;
    for (let c = 0; c < 3; c++) {
      field.rgb[at + c] = clamp(field.rgb[at + c]
        + (colour[c] - field.rgb[at + c]) * f);
    }
  }
}

export function featherEffect(field: Field, spec: any, mask: Uint8Array): void {
  const w = field.width, h = field.height;
  const radius = Math.max(0, Math.trunc(spec.radius ?? 1));
  const band = Math.max(1, Math.trunc(spec.width ?? 3));
  const amount = Math.max(0, Math.min(1, spec.amount ?? 0.65));
  if (radius === 0 || amount <= 0) return;
  const root2 = 1.4142135623730951;
  const inf = band + 1;
  const chamfer = (zeros: Uint8Array): Float32Array => {
    const dist = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) dist[i] = zeros[i] ? 0 : inf;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (dist[i] === 0) continue;
        let d = dist[i];
        if (x > 0) d = Math.min(d, dist[i - 1] + 1);
        if (y > 0) {
          d = Math.min(d, dist[i - w] + 1);
          if (x > 0) d = Math.min(d, dist[i - w - 1] + root2);
          if (x < w - 1) d = Math.min(d, dist[i - w + 1] + root2);
        }
        dist[i] = d;
      }
    }
    for (let y = h - 1; y >= 0; y--) {
      for (let x = w - 1; x >= 0; x--) {
        const i = y * w + x;
        if (dist[i] === 0) continue;
        let d = dist[i];
        if (x < w - 1) d = Math.min(d, dist[i + 1] + 1);
        if (y < h - 1) {
          d = Math.min(d, dist[i + w] + 1);
          if (x < w - 1) d = Math.min(d, dist[i + w + 1] + root2);
          if (x > 0) d = Math.min(d, dist[i + w - 1] + root2);
        }
        dist[i] = d;
      }
    }
    return dist;
  };
  const inside = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) inside[i] = mask[i] ? 1 : 0;
  const distOut = chamfer(inside);
  const inverted = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) inverted[i] = inside[i] ? 0 : 1;
  const distIn = chamfer(inverted);
  const source = new Float32Array(field.rgb);
  const blurred = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sr = 0, sg = 0, sb = 0, count = 0;
      for (let oy = -radius; oy <= radius; oy++) {
        const yy = Math.min(h - 1, Math.max(0, y + oy));
        for (let ox = -radius; ox <= radius; ox++) {
          const xx = Math.min(w - 1, Math.max(0, x + ox));
          const at = (yy * w + xx) * 3;
          sr += source[at]; sg += source[at + 1]; sb += source[at + 2];
          count++;
        }
      }
      const dst = (y * w + x) * 3;
      blurred[dst] = Math.floor(sr / count);
      blurred[dst + 1] = Math.floor(sg / count);
      blurred[dst + 2] = Math.floor(sb / count);
    }
  }
  for (let i = 0; i < w * h; i++) {
    const d = inside[i] ? distIn[i] : distOut[i];
    if (d <= 0 || d > band) continue;
    const f = amount * Math.max(0, 1 - (d - 1) / (band + 1));
    const at = i * 3;
    for (let c = 0; c < 3; c++) {
      field.rgb[at + c] = clamp(source[at + c]
        + (blurred[at + c] - source[at + c]) * f);
    }
  }
}

export function starfieldEffect(field: Field, spec: any): void {
  const w = field.width, h = field.height;
  const count = Math.max(0, Math.trunc(spec.count ?? 400));
  const dim: Tri = spec.dim ?? [78, 88, 110];
  const mid: Tri = spec.mid ?? [165, 180, 215];
  const bright: Tri = spec.bright ?? [255, 255, 255];
  const warm: Tri = spec.warm ?? [255, 225, 185];
  const dimShare = Math.max(0, Math.min(1, spec.dim_share ?? 0.72));
  const midShare = Math.max(0, Math.min(1, spec.mid_share ?? 0.25));
  const warmShare = Math.max(0, Math.min(1, spec.warm_share ?? 0.30));
  const flareShare = Math.max(0, Math.min(1, spec.flare_share ?? 0.20));
  const seed = spec.seed ?? 0;
  for (let i = 0; i < count; i++) {
    const x = Math.min(w - 1, Math.max(0,
      Math.floor(rnd(seed, i * 7 + 1) * w)));
    const y = Math.min(h - 1, Math.max(0,
      Math.floor(rnd(seed, i * 7 + 2) * h)));
    const roll = rnd(seed, i * 7 + 3);
    const index = y * w + x;
    if (roll < dimShare) {
      field.rgb[index * 3] = dim[0];
      field.rgb[index * 3 + 1] = dim[1];
      field.rgb[index * 3 + 2] = dim[2];
    } else if (roll < dimShare + midShare) {
      field.rgb[index * 3] = mid[0];
      field.rgb[index * 3 + 1] = mid[1];
      field.rgb[index * 3 + 2] = mid[2];
    } else {
      const colour = rnd(seed, i * 7 + 4) < warmShare ? warm : bright;
      field.rgb[index * 3] = colour[0];
      field.rgb[index * 3 + 1] = colour[1];
      field.rgb[index * 3 + 2] = colour[2];
      const dirs: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let d = 0; d < 4; d++) {
        if (rnd(seed, i * 31 + 11 + d) < flareShare) {
          const nx = x + dirs[d][0], ny = y + dirs[d][1];
          if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
            const at = (ny * w + nx) * 3;
            field.rgb[at] = mid[0];
            field.rgb[at + 1] = mid[1];
            field.rgb[at + 2] = mid[2];
          }
        }
      }
    }
  }
}

export function bezelEffect(field: Field, spec: any): void {
  const w = field.width, h = field.height;
  const strength = spec.strength ?? 0.14;
  const edge = Math.max(0, Math.trunc(spec.edge ?? 2));
  const edge2 = edge * 2;
  const highlight = spec.highlight ?? 0.16;
  const highlight2 = spec.highlight2 ?? 0.07;
  const shadow = spec.shadow ?? 0.08;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let light = 1 + strength * (0.5 - (0.7 * x / w + 0.3 * y / h));
      if (x < edge || y < edge) light += highlight;
      else if (x < edge2 || y < edge2) light += highlight2;
      if (x >= w - edge || y >= h - edge) light -= shadow;
      const at = (y * w + x) * 3;
      field.rgb[at] = clamp(field.rgb[at] * light);
      field.rgb[at + 1] = clamp(field.rgb[at + 1] * light);
      field.rgb[at + 2] = clamp(field.rgb[at + 2] * light);
    }
  }
}

export function reliefEffect(field: Field, strength = 1, angle = 45): void {
  const w = field.width, h = field.height;
  const src = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) {
    src[i] = luma([field.rgb[i * 3], field.rgb[i * 3 + 1], field.rgb[i * 3 + 2]]);
  }
  const dx = Math.cos((angle * Math.PI) / 180);
  const dy = Math.sin((angle * Math.PI) / 180);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const left = src[y * w + Math.max(0, x - 1)];
      const right = src[y * w + Math.min(w - 1, x + 1)];
      const up = src[Math.max(0, y - 1) * w + x];
      const down = src[Math.min(h - 1, y + 1) * w + x];
      const delta = ((right - left) * dx + (down - up) * dy) * strength;
      const at = (y * w + x) * 3;
      field.rgb[at] = clamp(field.rgb[at] + delta);
      field.rgb[at + 1] = clamp(field.rgb[at + 1] + delta);
      field.rgb[at + 2] = clamp(field.rgb[at + 2] + delta);
    }
  }
}

export function cracksEffect(field: Field, amount = 0.8, colour: Tri = [4, 4, 4],
                              cells = 8, seed = 0): void {
  const w = field.width, h = field.height;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [d1, d2] = voronoi(seed, x, y, Math.max(2, cells));
      if (d2 - d1 < Math.max(0.2, amount * 2.2)) {
        const at = (y * w + x) * 3;
        field.rgb[at] = clamp(field.rgb[at] + (colour[0] - field.rgb[at]) * 0.8);
        field.rgb[at + 1] = clamp(field.rgb[at + 1] + (colour[1] - field.rgb[at + 1]) * 0.8);
        field.rgb[at + 2] = clamp(field.rgb[at + 2] + (colour[2] - field.rgb[at + 2]) * 0.8);
      }
    }
  }
}

export function veinsEffect(field: Field, amount = 0.8,
                            colour: Tri = [240, 220, 140], cells = 8, seed = 0): void {
  const w = field.width, h = field.height;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [d1, d2] = voronoi(seed, x, y, Math.max(2, cells));
      if (d2 - d1 < Math.max(0.2, amount * 2.2)) {
        const f = 0.55 + 0.45 * Math.max(0, 1 - (d2 - d1));
        const at = (y * w + x) * 3;
        field.rgb[at] = clamp(field.rgb[at] + (colour[0] - field.rgb[at]) * f);
        field.rgb[at + 1] = clamp(field.rgb[at + 1] + (colour[1] - field.rgb[at + 1]) * f);
        field.rgb[at + 2] = clamp(field.rgb[at + 2] + (colour[2] - field.rgb[at + 2]) * f);
      }
    }
  }
}

export function erodeEffect(field: Field, amount = 0.35, scale = 7, seed = 0): void {
  const w = field.width, h = field.height;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const delta = (fbm(seed, x, y, Math.max(1, scale), 3, 0.55) - 0.5) * amount * 255;
      const at = (y * w + x) * 3;
      field.rgb[at] = clamp(field.rgb[at] + delta);
      field.rgb[at + 1] = clamp(field.rgb[at + 1] + delta);
      field.rgb[at + 2] = clamp(field.rgb[at + 2] + delta);
    }
  }
}

export function oxideEffect(field: Field, amount = 0.5,
                            colour: Tri = [150, 70, 30], scale = 8, seed = 0): void {
  const w = field.width, h = field.height;
  const threshold = 1 - Math.max(0.01, amount);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(seed, x, y, Math.max(1, scale), 3, 0.6);
      if (n > threshold) {
        const f = Math.min(1, (n - threshold) / Math.max(0.01, amount)) * 0.9;
        const at = (y * w + x) * 3;
        field.rgb[at] = clamp(field.rgb[at] + (colour[0] - field.rgb[at]) * f);
        field.rgb[at + 1] = clamp(field.rgb[at + 1] + (colour[1] - field.rgb[at + 1]) * f);
        field.rgb[at + 2] = clamp(field.rgb[at + 2] + (colour[2] - field.rgb[at + 2]) * f);
      }
    }
  }
}

export function speckleEffect(field: Field, amount = 0.12,
                              light: Tri = [220, 220, 210],
                              dark: Tri = [8, 8, 8], seed = 0): void {
  const w = field.width, h = field.height;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const r = rnd(seed + x * 13, y * 29);
      if (r >= amount) continue;
      const colour = rnd(seed + 7, x * 31 + y * 17) < 0.55 ? dark : light;
      const at = (y * w + x) * 3;
      field.rgb[at] = clamp(field.rgb[at] + (colour[0] - field.rgb[at]) * 0.8);
      field.rgb[at + 1] = clamp(field.rgb[at + 1] + (colour[1] - field.rgb[at + 1]) * 0.8);
      field.rgb[at + 2] = clamp(field.rgb[at + 2] + (colour[2] - field.rgb[at + 2]) * 0.8);
    }
  }
}

export function facetEffect(field: Field, cells = 9, strength = 0.6, seed = 0): void {
  const w = field.width, h = field.height;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [d1, d2, cid] = voronoi(seed, x, y, Math.max(2, cells));
      let shade = (rnd(seed + 3, cid) - 0.5) * strength * 120;
      if (d2 - d1 < 0.7) shade -= strength * 35;
      const at = (y * w + x) * 3;
      field.rgb[at] = clamp(field.rgb[at] + shade);
      field.rgb[at + 1] = clamp(field.rgb[at + 1] + shade);
      field.rgb[at + 2] = clamp(field.rgb[at + 2] + shade);
    }
  }
}

export function shotsEffect(field: Field, count = 6, size = 5,
                            colour: Tri = [6, 4, 3],
                            rim: Tri = [220, 210, 190], seed = 0): void {
  const w = field.width, h = field.height;
  for (let i = 0; i < Math.max(0, count); i++) {
    const cx = Math.trunc(rnd(seed, i * 11 + 1) * w);
    const cy = Math.trunc(rnd(seed, i * 11 + 2) * h);
    const radius = Math.max(1, size * (0.45 + rnd(seed, i * 11 + 3) * 0.9));
    const reach = Math.trunc(radius + 2);
    for (let y = Math.max(0, cy - reach); y < Math.min(h, cy + reach + 1); y++) {
      for (let x = Math.max(0, cx - reach); x < Math.min(w, cx + reach + 1); x++) {
        const d = Math.hypot(x - cx, y - cy);
        const at = (y * w + x) * 3;
        if (d <= radius) {
          const f = 0.85 * (1 - d / radius) + 0.15;
          field.rgb[at] = clamp(field.rgb[at] + (colour[0] - field.rgb[at]) * f);
          field.rgb[at + 1] = clamp(field.rgb[at + 1] + (colour[1] - field.rgb[at + 1]) * f);
          field.rgb[at + 2] = clamp(field.rgb[at + 2] + (colour[2] - field.rgb[at + 2]) * f);
        } else if (d <= radius + 1.6) {
          field.rgb[at] = clamp(field.rgb[at] + (rim[0] - field.rgb[at]) * 0.6);
          field.rgb[at + 1] = clamp(field.rgb[at + 1] + (rim[1] - field.rgb[at + 1]) * 0.6);
          field.rgb[at + 2] = clamp(field.rgb[at + 2] + (rim[2] - field.rgb[at + 2]) * 0.6);
        }
      }
    }
    for (let k = 0; k < 3; k++) {
      const a = rnd(seed + i, k * 7 + 4) * Math.PI * 2;
      const length = radius * (1.2 + rnd(seed + i, k * 7 + 5));
      const edge = Math.min(0.65, 0.2 + fbm(seed + i, k, 0, 4, 2, 0.5));
      field.line(cx, cy, Math.trunc(cx + Math.cos(a) * length),
                 Math.trunc(cy + Math.sin(a) * length), mix(colour, rim, edge));
    }
  }
}

export function impactEffect(field: Field, count = 3, size = 8,
                              colour: Tri = [10, 8, 7],
                              rim: Tri = [205, 195, 175],
                              dirt: Tri = [42, 34, 28],
                              scorch = 0.55, core = 0.85, splat = 0.5,
                              pits = 0.35, cracks = 0.3, chipped = 0.55,
                              spread = 2.2, angle = 0, wrap = true,
                              seed = 0,
                              origin: [number, number] | null = null): void {
  const w = field.width, h = field.height;
  const smoothstep = (edge0: number, edge1: number, x: number): number => {
    let t = (x - edge0) / Math.max(1e-9, edge1 - edge0);
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
  };
  const wrapDelta = (v: number, n: number): number => {
    if (!wrap) return v;
    if (v > n * 0.5) v -= n;
    else if (v < -n * 0.5) v += n;
    return v;
  };
  const shiftX = origin ? Math.trunc(origin[0]) - Math.trunc(rnd(seed, 1) * w) : 0;
  const shiftY = origin ? Math.trunc(origin[1]) - Math.trunc(rnd(seed, 2) * h) : 0;
  for (let i = 0; i < Math.max(0, count); i++) {
    const cx = Math.trunc(rnd(seed, i * 29 + 1) * w) + shiftX;
    const cy = Math.trunc(rnd(seed, i * 29 + 2) * h) + shiftY;
    const radius = Math.max(2, size * (0.65 + 0.65 * rnd(seed, i * 29 + 3)));
    const ang = (angle * Math.PI) / 180 + (rnd(seed, i * 29 + 4) - 0.5) * 0.5;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const elong = 1 + 0.55 * rnd(seed, i * 29 + 5);
    const reach = Math.trunc(Math.ceil(radius * Math.max(1.5, spread) * 1.35)) + 2;

    const nrays = Math.max(0, Math.trunc(Math.floor(0.5 + splat * 6)));
    const rays: [number, number, number, number][] = [];
    for (let k = 0; k < nrays; k++) {
      const ra = rnd(seed + i * 97, k * 7 + 1) * Math.PI * 2;
      const ln = radius * (1 + rnd(seed + i * 97, k * 7 + 2) * spread * 0.55);
      const wd = 0.8 + rnd(seed + i * 97, k * 7 + 3) * 1.7;
      rays.push([Math.cos(ra), Math.sin(ra), ln, wd]);
    }
    const ncracks = Math.max(0, Math.trunc(Math.floor(0.5 + cracks * 4)));
    const crackRays: [number, number, number, number][] = [];
    for (let k = 0; k < ncracks; k++) {
      const ra = rnd(seed + i * 101, k * 7 + 1) * Math.PI * 2;
      const ln = radius * (1 + rnd(seed + i * 101, k * 7 + 2));
      const wd = 0.45 + rnd(seed + i * 101, k * 7 + 3) * 0.45;
      crackRays.push([Math.cos(ra), Math.sin(ra), ln, wd]);
    }
    const npits = Math.max(0, Math.trunc(Math.floor(0.5 + pits * 9)));
    const pitList: [number, number, number, number][] = [];
    for (let k = 0; k < npits; k++) {
      const pa = rnd(seed + i * 103, k * 7 + 1) * Math.PI * 2;
      const pd = radius * (0.3 + Math.sqrt(rnd(seed + i * 103, k * 7 + 2)) * spread * 0.65);
      const pr = 0.5 + rnd(seed + i * 103, k * 7 + 3) * 0.9;
      const pdark = 0.45 + rnd(seed + i * 103, k * 7 + 4) * 0.45;
      pitList.push([cx + Math.cos(pa) * pd, cy + Math.sin(pa) * pd, pr, pdark]);
    }
    const ndrops = Math.max(0, Math.trunc(Math.floor(0.5 + splat * 9)));
    const dropList: [number, number, number][] = [];
    for (let k = 0; k < ndrops; k++) {
      const da = rnd(seed + i * 107, k * 7 + 1) * Math.PI * 2;
      const dd = radius * (0.9 + Math.sqrt(rnd(seed + i * 107, k * 7 + 2)) * spread * 0.9);
      const dr = 0.4 + rnd(seed + i * 107, k * 7 + 3) * 0.95;
      dropList.push([cx + Math.cos(da) * dd, cy + Math.sin(da) * dd, dr]);
    }
    const coreSeed = seed + i * 151;
    const haloSeed = seed + i * 157;
    for (let oy = -reach; oy <= reach; oy++) {
      const yy = cy + oy;
      let py: number;
      if (wrap) py = ((yy % h) + h) % h;
      else if (yy < 0 || yy >= h) continue;
      else py = yy;
      const dy0 = oy;
      for (let ox = -reach; ox <= reach; ox++) {
        const xx = cx + ox;
        let px: number;
        if (wrap) px = ((xx % w) + w) % w;
        else if (xx < 0 || xx >= w) continue;
        else px = xx;
        const dx0 = ox;
        const rotu = (dx0 * ca + dy0 * sa) / elong;
        const rotv = -dx0 * sa + dy0 * ca;
        const r = Math.sqrt(rotu * rotu + rotv * rotv) / radius;
        if (r > Math.max(1.5, spread) * 1.3) continue;
        const nHalo = fbm(haloSeed, rotu, rotv, Math.max(2, radius * 0.85), 3, 0.55);
        const nCore = fbm(coreSeed, rotu, rotv, Math.max(1.6, radius * 0.48), 3, 0.55);
        const nDet = fbm(coreSeed + 19, dx0, dy0, Math.max(1.6, radius * 0.3), 2, 0.5);
        const idx = (py * w + px) * 3;
        let pr0 = field.rgb[idx], pg0 = field.rgb[idx + 1], pb0 = field.rgb[idx + 2];
        const mixTo = (target: Tri, f: number): void => {
          f = Math.max(0, Math.min(1, f));
          pr0 += (target[0] - pr0) * f;
          pg0 += (target[1] - pg0) * f;
          pb0 += (target[2] - pb0) * f;
        };
        if (scorch > 0) {
          const hd = r / Math.max(0.5, spread) + (nHalo - 0.5) * 0.55;
          if (hd < 1) {
            const fh = Math.pow(1 - hd, 1.55) * scorch * (0.5 + 0.7 * nDet);
            mixTo(dirt, Math.min(0.74, fh));
          }
        }
        if (splat > 0) {
          for (const [rx, ry, ln, wd] of rays) {
            const along = dx0 * rx + dy0 * ry;
            if (0.45 * radius <= along && along <= ln) {
              const wob = (nDet - 0.5) * 1.2 * Math.min(1, along / radius);
              const perp = Math.abs(-dx0 * ry + dy0 * rx + wob);
              const half = wd * (0.25 + 0.75 * (1 - along / ln)) * (0.65 + 0.6 * nDet);
              if (perp < half) {
                mixTo(colour, Math.min(0.72, splat * (0.25 + 0.45 * (1 - along / ln))));
              }
            }
          }
          for (const [dcx, dcy, dr] of dropList) {
            const ddx = wrapDelta(xx - dcx, w);
            const ddy = wrapDelta(yy - dcy, h);
            const dd = Math.sqrt(ddx * ddx + ddy * ddy);
            if (dd < dr) mixTo(colour, 0.12 + 0.6 * (1 - dd / dr));
          }
        }
        if (pits > 0) {
          for (const [pcx, pcy, pr, pdark] of pitList) {
            const ddx = wrapDelta(xx - pcx, w);
            const ddy = wrapDelta(yy - pcy, h);
            const dd = Math.sqrt(ddx * ddx + ddy * ddy);
            if (dd < pr) {
              mixTo(nDet > 0.45 ? colour : dirt,
                    Math.min(0.68, (1 - dd / pr) * pdark * (0.55 + 0.5 * nDet)));
            }
          }
        }
        const coreD = r + (nCore - 0.5) * 0.75;
        if (core > 0 && coreD < 0.66) {
          const fc = (1 - smoothstep(0.15, 0.66, coreD)) * core;
          mixTo(colour, Math.min(0.93, fc * (0.82 + 0.3 * nCore)));
        }
        if (chipped > 0) {
          const ring = Math.abs(coreD - 0.63);
          if (ring < 0.28) {
            const fr = (1 - smoothstep(0, 0.28, ring)) * chipped * smoothstep(0.22, 0.62, nDet);
            if (fr > 0.01) mixTo(rim, Math.min(0.78, fr * 0.92));
          }
        }
        if (cracks > 0) {
          for (const [rx, ry, ln, wd] of crackRays) {
            const along = dx0 * rx + dy0 * ry;
            if (0.42 * radius < along && along < ln) {
              const wobble = (nHalo - 0.5) * 2.5 * Math.min(1, along / radius);
              const perp = Math.abs(-dx0 * ry + dy0 * rx + wobble);
              const half = wd * (1 - 0.78 * along / ln);
              if (perp < half) {
                mixTo(colour, Math.min(0.48, 0.5 * (1 - 0.65 * along / ln)));
              }
            }
          }
        }
        field.rgb[idx] = clamp(pr0);
        field.rgb[idx + 1] = clamp(pg0);
        field.rgb[idx + 2] = clamp(pb0);
      }
    }
  }
}

export function scratchesEffect(field: Field, count = 12, length = 16,
                                 colour: Tri = [220, 220, 210], seed = 0): void {
  const w = field.width, h = field.height;
  for (let i = 0; i < Math.max(0, count); i++) {
    const x0 = Math.trunc(rnd(seed, i * 13 + 1) * w);
    const y0 = Math.trunc(rnd(seed, i * 13 + 2) * h);
    const a = rnd(seed, i * 13 + 3) * Math.PI * 2;
    const len = Math.max(2, length * (0.4 + rnd(seed, i * 13 + 4)));
    field.line(x0, y0, Math.trunc(x0 + Math.cos(a) * len),
               Math.trunc(y0 + Math.sin(a) * len), colour);
  }
}

export function stainsEffect(field: Field, count = 4, size = 12,
                             colour: Tri = [80, 10, 12], amount = 0.6,
                             seed = 0): void {
  const w = field.width, h = field.height;
  for (let i = 0; i < Math.max(0, count); i++) {
    const cx = Math.trunc(rnd(seed, i * 17 + 1) * w);
    const cy = Math.trunc(rnd(seed, i * 17 + 2) * h);
    const radius = Math.max(2, size * (0.5 + rnd(seed, i * 17 + 3)));
    const reach = Math.trunc(radius + 2);
    for (let y = Math.max(0, cy - reach); y < Math.min(h, cy + reach + 1); y++) {
      for (let x = Math.max(0, cx - reach); x < Math.min(w, cx + reach + 1); x++) {
        const d = Math.hypot(x - cx, y - cy) / radius;
        if (d > 1.2) continue;
        const n = fbm(seed + i, x, y, 4, 3, 0.55);
        if (d < 0.75 + n * 0.35) {
          const f = amount * Math.max(0, 1 - d);
          const at = (y * w + x) * 3;
          field.rgb[at] = clamp(field.rgb[at] + (colour[0] - field.rgb[at]) * f);
          field.rgb[at + 1] = clamp(field.rgb[at + 1] + (colour[1] - field.rgb[at + 1]) * f);
          field.rgb[at + 2] = clamp(field.rgb[at + 2] + (colour[2] - field.rgb[at + 2]) * f);
        }
      }
    }
  }
}

function smoothstep(t: number): number {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

function quietCut(source: Int32Array, w: number, h: number, axis: number, blend: number): number {
  const n = axis === 0 ? w : h;
  let best = 1, bestCost = Infinity;
  const candidates: number[] = [];
  for (let i = 1; i <= Math.min(blend, n - 1); i++) candidates.push(i);
  for (let i = Math.max(1, n - blend); i < n; i++) candidates.push(i);
  for (const i of candidates) {
    let cost = 0;
    if (axis === 0) {
      for (let y = 0; y < h; y++) {
        const a = (y * w + i - 1) * 3, b = (y * w + i) * 3;
        cost += Math.abs(source[a] - source[b])
          + Math.abs(source[a + 1] - source[b + 1])
          + Math.abs(source[a + 2] - source[b + 2]);
      }
    } else {
      for (let x = 0; x < w; x++) {
        const a = ((i - 1) * w + x) * 3, b = (i * w + x) * 3;
        cost += Math.abs(source[a] - source[b])
          + Math.abs(source[a + 1] - source[b + 1])
          + Math.abs(source[a + 2] - source[b + 2]);
      }
    }
    if (cost < bestCost) { bestCost = cost; best = i; }
  }
  return best;
}

function adjacentCost(source: Int32Array, w: number, h: number,
                      axis: number, i: number): number {
  let total = 0, count = 0;
  if (axis === 0) {
    for (let y = 0; y < h; y += 2) {
      const a = (y * w + i - 1) * 3, b = (y * w + i) * 3;
      total += Math.abs(source[a] - source[b])
        + Math.abs(source[a + 1] - source[b + 1])
        + Math.abs(source[a + 2] - source[b + 2]);
      count += 3;
    }
  } else {
    for (let x = 0; x < w; x += 2) {
      const a = ((i - 1) * w + x) * 3, b = (i * w + x) * 3;
      total += Math.abs(source[a] - source[b])
        + Math.abs(source[a + 1] - source[b + 1])
        + Math.abs(source[a + 2] - source[b + 2]);
      count += 3;
    }
  }
  return total / Math.max(1, count);
}

function alreadyTiles(source: Int32Array, w: number, h: number): boolean {
  let total = 0, count = 0;
  for (let y = 0; y < h; y += 2) {
    const a = (y * w + w - 1) * 3, b = (y * w) * 3;
    total += Math.abs(source[a] - source[b])
      + Math.abs(source[a + 1] - source[b + 1])
      + Math.abs(source[a + 2] - source[b + 2]);
    count += 3;
  }
  const wrapX = total / Math.max(1, count);
  total = 0; count = 0;
  for (let x = 0; x < w; x += 2) {
    const a = ((h - 1) * w + x) * 3, b = x * 3;
    total += Math.abs(source[a] - source[b])
      + Math.abs(source[a + 1] - source[b + 1])
      + Math.abs(source[a + 2] - source[b + 2]);
    count += 3;
  }
  const wrapY = total / Math.max(1, count);
  const diffs: number[] = [];
  const stepx = Math.max(1, Math.trunc(w / 64));
  for (let i = 1; i < w; i += stepx) diffs.push(adjacentCost(source, w, h, 0, i));
  const stepy = Math.max(1, Math.trunc(h / 64));
  for (let i = 1; i < h; i += stepy) diffs.push(adjacentCost(source, w, h, 1, i));
  diffs.sort((a, b) => a - b);
  const high = diffs.length
    ? diffs[Math.min(diffs.length - 1, Math.trunc(diffs.length * 0.9))] : 0;
  const localX = Math.max(adjacentCost(source, w, h, 0, 1),
                          adjacentCost(source, w, h, 0, w - 1));
  const localY = Math.max(adjacentCost(source, w, h, 1, 1),
                          adjacentCost(source, w, h, 1, h - 1));
  return wrapX <= Math.max(high, localX) * 1.1 + 2
    && wrapY <= Math.max(high, localY) * 1.1 + 2;
}

export function tileEffect(field: Field, blendIn = 8,
                           cut?: [number, number],
                           force = false): [number, number] {
  const w = field.width, h = field.height;
  const blend = Math.max(1, Math.min(blendIn, Math.trunc(w / 2), Math.trunc(h / 2)));
  const source = new Int32Array(field.rgb);
  if (cut && cut[0] === 0 && cut[1] === 0) return [0, 0];
  if (!cut && !force && alreadyTiles(source, w, h)) return [0, 0];
  const ox = cut ? Math.max(1, Math.min(w - 1, cut[0])) : quietCut(source, w, h, 0, blend);
  const oy = cut ? Math.max(1, Math.min(h - 1, cut[1])) : quietCut(source, w, h, 1, blend);
  for (let y = 0; y < h; y++) {
    const my = y < blend ? smoothstep(y / blend)
      : y >= h - blend ? smoothstep((h - 1 - y) / blend) : 1;
    for (let x = 0; x < w; x++) {
      const mx = x < blend ? smoothstep(x / blend)
        : x >= w - blend ? smoothstep((w - 1 - x) / blend) : 1;
      const m = mx * my;
      if (m >= 0.999) continue;
      const at = (y * w + x) * 3;
      const st = (((y + oy) % h) * w + ((x + ox) % w)) * 3;
      for (let c = 0; c < 3; c++) {
        field.rgb[at + c] = clamp(source[at + c] * m + source[st + c] * (1 - m));
      }
    }
  }
  return [ox, oy];
}

export function paletteRampEffect(field: Field, spec: any, table: any): void {
  const start = Math.max(0, Math.min(255, spec.start ?? 0));
  const length = Math.max(1, Math.min(256 - start, spec.length ?? 16));
  const colours: Tri[] = [];
  for (let i = 0; i < length; i++) {
    const c = table.toRgb(start + i);
    colours.push([c[0], c[1], c[2]]);
  }
  const lums = colours.map((c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]);
  const brightFirst = lums[0] >= lums[lums.length - 1];
  const n = field.width * field.height;
  const source = new Float64Array(n);
  let low = Infinity, high = -Infinity;
  for (let i = 0; i < n; i++) {
    const at = i * 3;
    const l = 0.299 * field.rgb[at] + 0.587 * field.rgb[at + 1] + 0.114 * field.rgb[at + 2];
    source[i] = l;
    if (l < low) low = l;
    if (l > high) high = l;
  }
  if (!(spec.normalize ?? true)) { low = 0; high = 255; }
  const span = Math.max(1e-6, high - low);
  for (let i = 0; i < n; i++) {
    let t = Math.max(0, Math.min(1, (source[i] - low) / span));
    if (!brightFirst) t = 1 - t;
    if (spec.reverse) t = 1 - t;
    const c = colours[Math.max(0, Math.min(length - 1, pyRound(t * (length - 1))))];
    const at = i * 3;
    field.rgb[at] = c[0];
    field.rgb[at + 1] = c[1];
    field.rgb[at + 2] = c[2];
  }
}

export function paletteShiftIndices(indices: Uint8Array, spec: any,
                                    frame: number, width: number,
                                    height: number): void {
  const start = Math.max(0, Math.min(255, spec.start ?? 0));
  const length = Math.max(1, Math.min(256 - start, spec.length ?? 256));
  let shift = Math.trunc(frame * (spec.speed ?? 1) * (spec.step ?? 1)
    * (spec.direction ?? 1));
  const mode = spec.mode ?? "cycle";
  const period = Math.max(1, 2 * (length - 1));
  if (mode === "reflect" || mode === "pingpong") {
    shift = ((shift % period) + period) % period;
  } else {
    shift = ((shift % length) + length) % length;
  }
  const rects = spec.rects?.length ? spec.rects : [[0, 0, width, height]];
  for (const [x0, y0, x1, y1] of rects) {
    for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
      const base = y * width;
      for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
        const index = indices[base + x];
        if (index < start || index >= start + length) continue;
        if (mode === "reflect") {
          let pos = ((index - start + shift) % period + period) % period;
          if (pos >= length) pos = period - pos;
          indices[base + x] = start + pos;
        } else {
          indices[base + x] = start + ((((index - start + shift) % length) + length) % length);
        }
      }
    }
  }
}

export function rivetsEffect(field: Field, spacing = 12, size = 2,
                             colour: Tri = [150, 150, 145],
                             shadow: Tri = [20, 20, 22], seed = 0): void {
  const w = field.width, h = field.height;
  const step = Math.max(4, spacing), radius = Math.max(1, size);
  for (let y = Math.floor(step / 2); y < h; y += step) {
    for (let x = Math.floor(step / 2); x < w; x += step) {
      for (let oy = -radius; oy <= radius; oy++) {
        for (let ox = -radius; ox <= radius; ox++) {
          if (ox * ox + oy * oy > radius * radius) continue;
          const px = x + ox, py = y + oy;
          if (px < 0 || py < 0 || px >= w || py >= h) continue;
          const target = ox + oy < 0 ? colour : ox + oy > 0 ? shadow : colour;
          const at = (py * w + px) * 3;
          field.rgb[at] = clamp(field.rgb[at] + (target[0] - field.rgb[at]) * 0.75);
          field.rgb[at + 1] = clamp(field.rgb[at + 1] + (target[1] - field.rgb[at + 1]) * 0.75);
          field.rgb[at + 2] = clamp(field.rgb[at + 2] + (target[2] - field.rgb[at + 2]) * 0.75);
        }
      }
    }
  }
}

export function greebleEffect(field: Field, count = 18, size = 5,
                              colour: Tri = [90, 90, 88],
                              highlight: Tri = [190, 190, 180], seed = 0): void {
  const w = field.width, h = field.height;
  for (let i = 0; i < Math.max(0, count); i++) {
    const x = Math.trunc(rnd(seed, i * 19 + 1) * w);
    const y = Math.trunc(rnd(seed, i * 19 + 2) * h);
    const bw = Math.max(1, Math.trunc(size * (0.4 + rnd(seed, i * 19 + 3))));
    const bh = Math.max(1, Math.trunc(size * (0.4 + rnd(seed, i * 19 + 4))));
    for (let py = Math.max(0, y); py < Math.min(h, y + bh); py++) {
      for (let px = Math.max(0, x); px < Math.min(w, x + bw); px++) {
        const edge = px === x || py === y;
        const target = edge ? highlight : colour;
        const at = (py * w + px) * 3;
        field.rgb[at] = clamp(field.rgb[at] + (target[0] - field.rgb[at]) * 0.7);
        field.rgb[at + 1] = clamp(field.rgb[at + 1] + (target[1] - field.rgb[at + 1]) * 0.7);
        field.rgb[at + 2] = clamp(field.rgb[at + 2] + (target[2] - field.rgb[at + 2]) * 0.7);
      }
    }
  }
}

export function blurEffect(field: Field, radius = 1, passes = 1,
                            mask: Float32Array | null = null): void {
  boxBlur(field, radius, passes, mask);
}

const BEVEL_TILES_PROFILE_A: [number, number][] = [
  [-5, 1.19], [-4, 1.36], [-3, 1.37], [-2, 1.29], [-1, 0.36],
  [0, 0.19], [1, 0.78], [2, 0.74], [3, 0.81], [4, 0.81], [5, 0.76],
];
const BEVEL_TILES_PROFILE_B: [number, number][] = [
  [-4, 0.82], [-3, 0.60], [-2, 0.60], [-1, 0.60],
  [0, 0.19], [1, 0.22], [2, 1.38], [3, 1.38], [4, 1.38], [5, 1.21],
];

export function bevelTilesEffect(field: Field, period = 32, offsetA = 16,
                                 offsetB = 15, base = 54,
                                 strength = 1,
                                 weights: Float32Array | null = null): void {
  const p = Math.max(1, Math.trunc(period));
  const lutA = new Array<number>(p).fill(1);
  const lutB = new Array<number>(p).fill(1);
  for (const [distance, multiplier] of BEVEL_TILES_PROFILE_A) {
    lutA[((distance % p) + p) % p] = multiplier;
  }
  for (const [distance, multiplier] of BEVEL_TILES_PROFILE_B) {
    lutB[((distance % p) + p) % p] = multiplier;
  }
  const b = Math.max(0, Math.min(254, base));
  const lightScale = b < 255 ? b / (255 - b) : 0;
  const w = field.width, h = field.height;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (weights !== null && weights[idx] <= 0) continue;
      let ia = (x - y - offsetA) % p;
      if (ia < 0) ia += p;
      let ib = (x + y - offsetB) % p;
      if (ib < 0) ib += p;
      const f = lutA[ia] * lutB[ib];
      const px = field.get(x, y);
      if (f < 1) {
        let alpha = Math.max(0, Math.min(1, (1 - f) * strength));
        if (weights !== null) {
          alpha *= Math.max(0, Math.min(1, weights[idx]));
        }
        field.set(x, y, [px[0] * (1 - alpha), px[1] * (1 - alpha),
                         px[2] * (1 - alpha)]);
      } else {
        let alpha = Math.max(0, Math.min(1,
          (f - 1) * lightScale * strength));
        if (weights !== null) {
          alpha *= Math.max(0, Math.min(1, weights[idx]));
        }
        field.set(x, y, [px[0] + (255 - px[0]) * alpha,
                         px[1] + (255 - px[1]) * alpha,
                         px[2] + (255 - px[2]) * alpha]);
      }
    }
  }
}

export function bloodEffect(field: Field, count = 1, size = 7,
                            colour: Tri = [160, 8, 0],
                            bright: Tri = [200, 8, 0],
                            dark: Tri = [92, 0, 0],
                            edge: Tri = [86, 32, 26],
                            spread = 2.4, splat = 0.8, droplets = 0.8,
                            angle = 0, wrap = true, seed = 0,
                            origin: [number, number] | null = null): void {
  const w = field.width, h = field.height;
  const smoothstep = (edge0: number, edge1: number, x: number): number => {
    const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-9, edge1 - edge0)));
    return t * t * (3 - 2 * t);
  };
  const wrapDelta = (v: number, n: number): number => {
    if (!wrap) return v;
    if (v > n * 0.5) return v - n;
    if (v < -n * 0.5) return v + n;
    return v;
  };
  const shiftX = origin ? Math.trunc(origin[0]) - Math.trunc(rnd(seed, 1) * w) : 0;
  const shiftY = origin ? Math.trunc(origin[1]) - Math.trunc(rnd(seed, 2) * h) : 0;
  for (let i = 0; i < Math.max(0, count); i++) {
    const cx = Math.trunc(rnd(seed, i * 29 + 1) * w) + shiftX;
    const cy = Math.trunc(rnd(seed, i * 29 + 2) * h) + shiftY;
    const radius = Math.max(2.0, size * (0.65 + 0.65 * rnd(seed, i * 29 + 3)));
    const ang = angle * Math.PI / 180 + (rnd(seed, i * 29 + 4) - 0.5) * 0.5;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const elong = 1.0 + 0.55 * rnd(seed, i * 29 + 5);
    const reach = Math.ceil(radius * Math.max(1.5, spread) * 1.35) + 2;
    const nrays = Math.max(0, Math.floor(0.5 + splat * 5));
    const rays: [number, number, number, number][] = [];
    for (let k = 0; k < nrays; k++) {
      const ra = rnd(seed + i * 91, k * 7 + 1) * Math.PI * 2;
      const ln = radius * (1.0 + rnd(seed + i * 91, k * 7 + 2) * spread * 0.55);
      const wd = 0.7 + rnd(seed + i * 91, k * 7 + 3) * 1.5;
      rays.push([Math.cos(ra), Math.sin(ra), ln, wd]);
    }
    const ndrops = Math.max(0, Math.floor(0.5 + droplets * 10));
    const drops: [number, number, number][] = [];
    for (let k = 0; k < ndrops; k++) {
      const da = rnd(seed + i * 97, k * 7 + 1) * Math.PI * 2;
      const dd = radius * (0.9 + Math.sqrt(rnd(seed + i * 97, k * 7 + 2))
        * spread * 0.9);
      const dr = 0.4 + rnd(seed + i * 97, k * 7 + 3) * 1.1;
      drops.push([cx + Math.cos(da) * dd, cy + Math.sin(da) * dd, dr]);
    }
    const coreSeed = seed + i * 151;
    const detailSeed = coreSeed + 19;
    for (let oy = -reach; oy <= reach; oy++) {
      const yy = cy + oy;
      let py: number;
      if (wrap) py = ((yy % h) + h) % h;
      else if (yy < 0 || yy >= h) continue;
      else py = yy;
      const dy0 = oy;
      for (let ox = -reach; ox <= reach; ox++) {
        const xx = cx + ox;
        let px_: number;
        if (wrap) px_ = ((xx % w) + w) % w;
        else if (xx < 0 || xx >= w) continue;
        else px_ = xx;
        const dx0 = ox;
        const rotu = (dx0 * ca + dy0 * sa) / elong;
        const rotv = -dx0 * sa + dy0 * ca;
        const r = Math.hypot(rotu, rotv) / radius;
        if (r > Math.max(1.5, spread) * 1.3) continue;
        const nCore = fbm(coreSeed, rotu, rotv, Math.max(1.6, radius * 0.5), 3, 0.55);
        const nDet = fbm(detailSeed, dx0, dy0, Math.max(1.5, radius * 0.3), 2, 0.5);
        const idx = py * w + px_;
        const out = field.get(px_, py);
        const mixTo = (target: Tri, f: number): void => {
          f = Math.max(0, Math.min(1, f));
          for (let c = 0; c < 3; c++) out[c] += (target[c] - out[c]) * f;
        };
        const coreD = r + (nCore - 0.5) * 0.9;
        if (coreD < 0.74) {
          const f = (1.0 - smoothstep(0.18, 0.74, coreD)) * 0.95;
          let target: Tri;
          if (nDet < 0.42) target = dark;
          else if (nDet < 0.68) target = colour;
          else target = bright;
          mixTo(target, Math.min(0.95, f * (0.75 + 0.35 * nCore)));
        }
        const ring = Math.abs(coreD - 0.76);
        if (ring < 0.20) {
          const fr = (1.0 - smoothstep(0.0, 0.20, ring)) * 0.35;
          mixTo(edge, fr);
        }
        for (const [rx, ry, ln, wd] of rays) {
          const along = dx0 * rx + dy0 * ry;
          if (0.3 * radius <= along && along <= ln) {
            const wob = (nDet - 0.5) * 1.2 * Math.min(1.0, along / radius);
            const perp = Math.abs(-dx0 * ry + dy0 * rx + wob);
            const half = wd * (0.25 + 0.75 * (1.0 - along / ln)) * (0.6 + 0.6 * nDet);
            if (perp < half) {
              const target = nDet > 0.55 ? bright : colour;
              mixTo(target, Math.min(0.88, splat
                * (0.35 + 0.5 * (1.0 - along / ln))));
            }
          }
        }
        for (const [dcx, dcy, dr] of drops) {
          const ddx = wrapDelta(xx - dcx, w);
          const ddy = wrapDelta(yy - dcy, h);
          const dd = Math.hypot(ddx, ddy);
          if (dd < dr) {
            const target = nDet > 0.6 ? bright : colour;
            mixTo(target, Math.min(0.92, 0.5 + 0.5 * (1.0 - dd / dr)));
          }
        }
        void idx;
        field.set(px_, py, out);
      }
    }
  }
}

export function gridTilesEffect(field: Field, periodX = 64, periodY = 32,
                                 offsetX = 34, offsetY = 19,
                                 grooveX = 3, grooveY = 4,
                                 strength = 1): void {
  const px = Math.max(1, Math.trunc(periodX));
  const py = Math.max(1, Math.trunc(periodY));
  const tileX = Math.max(1, px - Math.max(0, Math.min(px - 1,
    Math.trunc(grooveX))));
  const tileY = Math.max(1, py - Math.max(0, Math.min(py - 1,
    Math.trunc(grooveY))));
  const w = field.width, h = field.height;
  for (let y = 0; y < h; y++) {
    let v = (y - offsetY) % py;
    if (v < 0) v += py;
    for (let x = 0; x < w; x++) {
      let u = (x - offsetX) % px;
      if (u < 0) u += px;
      let white = false;
      let alpha = 0;
      if (u >= tileX || v >= tileY) {
        alpha = 0.82;
      } else {
        const inner = (v < 1 && u <= tileX - 1 - v)
          || (u < 1 && v <= tileY - 1 - u);
        const outer = (v < 3 && u <= tileX - 1 - v)
          || (u < 3 && v <= tileY - 1 - u);
        if (inner) {
          white = true;
          alpha = 0.27;
        } else if (outer) {
          white = true;
          alpha = 0.13;
        } else if (u >= tileX - 3 || v >= tileY - 3) {
          alpha = 0.40;
        } else if (u >= tileX - 5 || v >= tileY - 5) {
          alpha = 0.18;
        }
      }
      if (alpha <= 0) continue;
      alpha = Math.max(0, Math.min(1, alpha * strength));
      const p = field.get(x, y);
      if (white) {
        field.set(x, y, [p[0] + (255 - p[0]) * alpha,
                         p[1] + (255 - p[1]) * alpha,
                         p[2] + (255 - p[2]) * alpha]);
      } else {
        field.set(x, y, [p[0] * (1 - alpha), p[1] * (1 - alpha),
                         p[2] * (1 - alpha)]);
      }
    }
  }
}

export function hexTilesEffect(field: Field, periodX = 24, periodY = 16,
                                offsetX = 0, offsetY = 0, groove = 0.6,
                                inner = 1.8, outer = 2.9,
                                strength = 1, highlight = 1,
                                shadow = 1): void {
  const px = Math.max(1, Math.trunc(periodX));
  const py = Math.max(1, Math.trunc(periodY));
  const ox = offsetX;
  const oy = offsetY;
  const grooveR = Math.max(0, groove);
  const innerR = Math.max(grooveR, inner);
  const outerR = Math.max(innerR, outer);
  const scale = Math.max(0, Math.min(1, strength));
  const lightFactor = Math.max(0, highlight);
  const shadowFactor = Math.max(0, shadow);
  const points: [number, number, number, number][] = [
    [8, 0, 16, 8], [16, 8, 8, 16], [8, 16, 0, 8],
    [0, 8, 8, 0], [16, 8, 24, 8],
  ];
  const base = points.map(([ax, ay, bx, by]) => {
    const abx = bx - ax, aby = by - ay;
    return [ax, ay, abx, aby,
            1.0 / Math.max(1e-12, abx * abx + aby * aby)] as const;
  });
  const w = field.width, h = field.height;
  for (let y = 0; y < h; y++) {
    const cj = Math.floor((y - oy) / py);
    for (let x = 0; x < w; x++) {
      const ci = Math.floor((x - ox) / px);
      let best = 1e30;
      let vx = 0, vy = 0;
      for (const di of [-1, 0, 1]) {
        const cellX = ox + (ci + di) * px + 0.5;
        for (const dj of [-1, 0, 1]) {
          const cellY = oy + (cj + dj) * py;
          for (const [ax, ay, abx, aby, inv] of base) {
            const sx = cellX + ax;
            const sy = cellY + ay;
            let t = ((x - sx) * abx + (y - sy) * aby) * inv;
            if (t < 0) t = 0;
            else if (t > 1) t = 1;
            const ex = sx + t * abx - x;
            const ey = sy + t * aby - y;
            const d2 = ex * ex + ey * ey;
            if (d2 < best) {
              best = d2;
              vx = ex;
              vy = ey;
            }
          }
        }
      }
      const d = Math.sqrt(best);
      const lit = -(0.5 * vx + vy) > 0;
      let white = false;
      let alpha = 0;
      if (d < grooveR) {
        alpha = 0.82;
      } else if (lit) {
        white = true;
        if (d < innerR) alpha = 0.27 * lightFactor;
        else if (d < outerR) alpha = 0.13 * lightFactor;
      } else {
        if (d < innerR) alpha = 0.40 * shadowFactor;
        else if (d < outerR) alpha = 0.18 * shadowFactor;
      }
      if (alpha <= 0) continue;
      alpha = Math.max(0, Math.min(1, alpha * scale));
      const idx = y * w + x;
      const p = field.get(x, y);
      if (white) {
        field.set(x, y, [p[0] + (255 - p[0]) * alpha,
                         p[1] + (255 - p[1]) * alpha,
                         p[2] + (255 - p[2]) * alpha]);
      } else {
        field.set(x, y, [p[0] * (1 - alpha), p[1] * (1 - alpha),
                         p[2] * (1 - alpha)]);
      }
      void idx;
    }
  }
}

export function bevel(field: Field, strength = 0.06, limit = 10, gap = 110): void {
  const source = field.rgb.slice();
  const w = field.width;
  for (let y = 1; y < field.height; y++) {
    for (let x = 1; x < w; x++) {
      const index = (y * w + x) * 3;
      const here = [source[index], source[index + 1], source[index + 2]];
      let delta = 0;
      for (const offset of [(-w) * 3, -3]) {
        const neighbour = [source[index + offset], source[index + offset + 1],
                           source[index + offset + 2]];
        if (neighbour[0] === here[0] && neighbour[1] === here[1]
            && neighbour[2] === here[2]) continue;
        const difference = luma(neighbour) - luma(here);
        if (Math.abs(difference) > gap) continue;
        delta += difference * strength;
      }
      if (delta) field.add(x, y, Math.max(-limit, Math.min(limit, delta)));
    }
  }
}

export function guideLines(field: Field, shade: number, shadeDark: number,
                           segments: [number, number, number, number][]): void {
  for (const [rawX0, rawY0, rawX1, rawY1] of segments) {
    let x0 = pyRound(rawX0), y0 = pyRound(rawY0);
    let x1 = pyRound(rawX1), y1 = pyRound(rawY1);
    let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      const rgb = field.get(x0, y0);
      const local = luma(rgb) >= 120 ? shade : shadeDark;
      field.set(x0, y0, [rgb[0] + local, rgb[1] + local, rgb[2] + local]);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
}

export function grain(field: Field, amount: number, cleanAbove: number, seed: number): void {
  if (amount <= 0) return;
  const scale = amount * 255;
  for (let y = 0; y < field.height; y++) {
    for (let x = 0; x < field.width; x++) {
      if (luma(field.get(x, y)) > cleanAbove) continue;
      const n = (rnd(seed + x * 7, y * 131) - 0.5) * scale;
      if (n) field.add(x, y, n);
    }
  }
}


// ------------------------------------------------------------ sprite FX ----

const FX_TAU = 6.283185307179586;
const FX_EXPLOSION_COLOURS: Tri[] = [
  [40, 4, 8], [150, 20, 8], [230, 100, 20], [255, 200, 60], [255, 245, 205],
];
const FX_SPARK_COLOURS: Tri[] = [
  [255, 97, 4], [255, 200, 60], [255, 255, 240],
];

function fxSmooth(a: number, b: number, x: number): number {
  if (b === a) return x < a ? 0 : 1;
  const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

function fxJitter(x: number, y: number, frame: number): number {
  const v = Math.sin(x * 12.9898 + y * 78.233 + frame * 37.719) * 43758.5453;
  return (v - Math.floor(v)) - 0.5;
}

function fxRamp(colours: RGB[] | undefined, fallback: Tri[]): Tri[] {
  const source = colours && colours.length ? colours : fallback;
  return source.map(c => [clamp(c[0]), clamp(c[1]), clamp(c[2])] as Tri);
}

function fxPut(field: Field, index: number, colour: Tri): void {
  const at = index * 3;
  field.rgb[at] = colour[0];
  field.rgb[at + 1] = colour[1];
  field.rgb[at + 2] = colour[2];
}

function fxFireball(field: Field, spec: any, frame: number, frames: number,
                    seed: number): void {
  const ramp = fxRamp(spec.colours, FX_EXPLOSION_COLOURS);
  const n = ramp.length;
  const w = field.width, h = field.height;
  const cx = w / 2, cy = h / 2;
  const rmax = Math.min(w, h) * (spec.radius ?? 0.50);
  const t = frames > 1 ? frame / (frames - 1) : 0.5;
  const grow = 0.24 + 0.76 * (1 - Math.pow(1 - Math.min(1, t / 0.62), 2.1));
  const tail = frames <= 5 ? 0.78 : 0.87;
  const shrink = 1 - tail * fxSmooth(0.38, 1, t);
  const rscale = grow * shrink * (spec.scale ?? 1.0);
  const spread = 0.05 + 0.95 * (1 - Math.pow(1 - Math.min(1, t / 0.92), 1.9));
  const cool = (1 - 0.82 * fxSmooth(0.34, 1, t)) * (spec.cooling ?? 1.0);
  const base = (seed + (spec.seed ?? 0)) >>> 0;
  const parts: [number, number, number, number][] = [];
  const count = Math.max(0, Math.trunc(spec.particles ?? 36));
  for (let k = 0; k < count; k++) {
    let ang = FX_TAU * rnd(base + 11, k * 7 + 1);
    const radf = (0.12 + 0.74 * rnd(base + 13, k * 7 + 2)) * spread;
    const sizef = (0.15 + 0.19 * rnd(base + 17, k * 7 + 3)) * rscale;
    const phase = FX_TAU * rnd(base + 19, k * 7 + 4);
    const weight = 0.7 + 0.3 * rnd(base + 23, k * 7 + 5);
    ang += 0.16 * t + 0.04 * Math.sin(t * 4 + phase);
    const px = cx + Math.cos(ang) * rmax * radf;
    const py = cy + Math.sin(ang) * rmax * radf;
    parts.push([px, py, Math.max(0.75, rmax * sizef), weight]);
  }
  const centerR = rmax * (0.50 * rscale) * (1 - fxSmooth(0.48, 0.78, t));
  if (centerR > 0.5) parts.push([cx, cy, centerR, 1.15]);
  const dc = Math.max(0, Math.trunc(spec.debris ?? 24));
  if (t > 0.05 && dc) {
    for (let k = 0; k < dc; k++) {
      const ang = FX_TAU * k / dc + 0.27
        + (rnd(base + 31, k * 7 + 1) - 0.5) * 0.70;
      const dist = rmax * (0.35 + 0.85 * spread)
        * (0.70 + 0.55 * rnd(base + 37, k * 7 + 2));
      const sizef = Math.max(0.65, rmax * (
        0.016 + 0.020 * rnd(base + 41, k * 7 + 3)));
      const ht = 0.35 + 0.35 * rnd(base + 43, k * 7 + 4);
      parts.push([cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist,
                  sizef, ht]);
    }
  }
  const values = new Float64Array(w * h);
  for (const [px, py, pr, ht] of parts) {
    const reach = Math.ceil(pr) + 1;
    const x0 = Math.max(0, Math.floor(px) - reach);
    const x1 = Math.min(w - 1, Math.floor(px) + reach);
    const y0 = Math.max(0, Math.floor(py) - reach);
    const y1 = Math.min(h - 1, Math.floor(py) + reach);
    if (x0 > x1 || y0 > y1) continue;
    const inv = 1 / (pr * pr);
    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - py;
      const dy2 = dy * dy;
      const row = y * w;
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - px;
        const q = (dx * dx + dy2) * inv;
        if (q < 1) values[row + x] += ht * (1 - q) * (1 - q * 0.35);
      }
    }
  }
  const alpha = new Uint8Array(w * h).fill(1);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const f = values[row + x];
      if (f <= 0) continue;
      const nv = (Math.sin(x * 0.31 + y * 0.17 + frame * 0.9)
        + Math.sin(x * 0.13 - y * 0.29 - frame * 0.5 + 1.7)
        + Math.sin(x * 0.47 + y * 0.41 + frame * 1.3 + 0.4)) / 3;
      const f2 = f * (1 + 0.34 * nv);
      if (f2 < 0.14) continue;
      const heat = Math.pow(f2, 0.72) * cool;
      let pos = heat * 2.8 - 0.22 + nv * 0.55 * (1 - cool * 0.4);
      pos = Math.max(0, Math.min(n - 1, pos));
      const jv = fxJitter(x, y, frame);
      const idx = Math.max(0, Math.min(n - 1,
        Math.floor(pos + 0.5 + jv * 0.45)));
      fxPut(field, row + x, ramp[idx]);
      alpha[row + x] = 0;
    }
  }
  field.alpha = alpha;
}

function fxRing(field: Field, spec: any, frame: number, frames: number,
                seed: number): void {
  const ramp = fxRamp(spec.colours, FX_EXPLOSION_COLOURS);
  const n = ramp.length;
  const w = field.width, h = field.height;
  const cx = w / 2, cy = h / 2;
  const rmax = Math.min(w, h) * (spec.radius ?? 0.50);
  const t = frames > 1 ? frame / (frames - 1) : 0.5;
  const ringR = rmax * (0.06 + 0.94 * Math.pow(t, spec.curve ?? 1.30));
  const tenv = (0.45 + 0.55 * fxSmooth(0.05, 0.50, t))
    * (1 - 0.50 * fxSmooth(0.48, 1, t));
  const thickness = Math.max(1, rmax * (spec.thickness ?? 0.30) * tenv);
  const fade = 1 - (spec.fade ?? 0.30) * fxSmooth(0.48, 1, t);
  const cool = 1 - 0.50 * t;
  const base = (seed + (spec.seed ?? 0)) >>> 0;
  const alpha = new Uint8Array(w * h).fill(1);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      let val = 0;
      const d = Math.abs(r - ringR) / thickness;
      if (d < 1) {
        const band = 1 - d * d;
        const seg = 0.6 + 0.4 * Math.sin(ang * 5 + t * 2.2);
        let brk = 0.72 + 0.28 * Math.sin(ang * 3 - t * 4 + 0.8);
        if (t > 0.55) brk *= Math.max(0, 1 - (t - 0.55) / 0.45 * 0.55);
        val = Math.max(val, band * brk * seg * fade);
      }
      if (t < 0.28) {
        const core = rmax * 0.17 * (1 - t / 0.28);
        if (core > 0.4) {
          const cd = r / core;
          if (cd < 1) val = Math.max(val, (1 - cd * cd) * 1.5);
        }
      }
      if (val <= 0.16) continue;
      const nv = (Math.sin(x * 0.33 + y * 0.21 + frame * 1.1)
        + Math.sin(x * 0.17 - y * 0.41 - frame * 0.7)) / 2;
      let pos = (val * 1.4 + 0.15) * cool * n - 1 + nv * 0.6;
      pos = Math.max(0, Math.min(n - 1, pos));
      const jv = fxJitter(x, y, frame);
      const idx = Math.max(0, Math.min(n - 1,
        Math.floor(pos + 0.5 + jv * 0.4)));
      fxPut(field, row + x, ramp[idx]);
      alpha[row + x] = 0;
    }
  }
  const dc = Math.max(0, Math.trunc(spec.debris ?? 24));
  if (t >= 0.15 && dc) {
    for (let k = 0; k < dc; k++) {
      const ang = FX_TAU * k / dc
        + (rnd(base + 51, k * 5 + 1) - 0.5) * 0.6;
      const dist = rmax * (0.15 + 0.95 * t)
        * (0.70 + 0.45 * rnd(base + 53, k * 5 + 2));
      const sx = cx + Math.cos(ang) * dist;
      const sy = cy + Math.sin(ang) * dist;
      const sr = 0.7 + 0.8 * rnd(base + 57, k * 5 + 3);
      const yStart = Math.max(0, Math.floor(sy - sr - 1));
      const yStop = Math.min(h, Math.floor(sy + sr + 1) + 2);
      const xStart = Math.max(0, Math.floor(sx - sr - 1));
      const xStop = Math.min(w, Math.floor(sx + sr + 1) + 2);
      for (let y = yStart; y < yStop; y++) {
        for (let x = xStart; x < xStop; x++) {
          const d = Math.hypot(x + 0.5 - sx, y + 0.5 - sy);
          if (d <= sr) {
            const idx = Math.max(0, Math.min(n - 1, Math.trunc(
              (1 - d / sr) * (n * 0.5) + n * 0.25 * (0.4 + 0.6 * t))));
            fxPut(field, y * w + x, ramp[idx]);
            alpha[y * w + x] = 0;
          }
        }
      }
    }
  }
  field.alpha = alpha;
}

export function explosionEffect(field: Field, spec: any, frame: number,
                                frames: number, seed: number): void {
  if ((spec.kind ?? "fireball") === "ring") fxRing(field, spec, frame, frames, seed);
  else fxFireball(field, spec, frame, frames, seed);
}

export function sparkEffect(field: Field, spec: any, frame: number,
                            frames: number, seed: number): void {
  const ramp = fxRamp(spec.colours, FX_SPARK_COLOURS);
  const n = ramp.length;
  const w = field.width, h = field.height;
  const cx = w / 2, cy = h / 2;
  const rad = Math.min(w, h);
  const t = frames > 1 ? frame / (frames - 1) : 0.5;
  const base = (seed + (spec.seed ?? 0)) >>> 0;
  const keys = (spec.style ?? "pulse") === "flash"
    ? [0.52, 0.98, 0.31] : [0.55, 0.82, 1.0, 0.80, 0.55];
  const fi = t * (keys.length - 1);
  const j = Math.floor(fi);
  const ft = fi - j;
  const env = keys[j] * (1 - ft) + keys[Math.min(keys.length - 1, j + 1)] * ft;
  const coreR = rad * (spec.core ?? 0.072) * (0.72 + 0.28 * env);
  const rayLen = rad * (spec.radius ?? 0.40) * (0.45 + 0.55 * env);
  const rays = Math.max(1, Math.trunc(spec.rays ?? 10));
  const raysData: [number, number, number][] = [];
  for (let k = 0; k < rays; k++) {
    const ang = FX_TAU * k / rays + 0.18 * t
      + (rnd(base + 31, k * 5 + 1) - 0.5) * 0.16;
    const lf = 0.65 + 0.35 * rnd(base + 37, k * 5 + 2);
    const wf = 0.8 + 0.5 * rnd(base + 41, k * 5 + 3);
    raysData.push([ang, lf, wf]);
  }
  const alpha = new Uint8Array(w * h).fill(1);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      let val = 0;
      const coreEff = coreR * (0.70 + 0.38 * Math.abs(Math.cos(
        ang * (rays * 0.5) + 0.35 + 0.22 * Math.sin(t * FX_TAU + 1.2))));
      if (r < coreEff) {
        const q = r / coreEff;
        val = Math.max(val, (1 - q * q) * 1.18);
      }
      for (const [ra, lf, wf] of raysData) {
        const m = (((ang - ra + Math.PI) % FX_TAU) + FX_TAU) % FX_TAU;
        const da = Math.abs(m - Math.PI);
        const lm = rayLen * lf;
        if (r > lm || r < 1) continue;
        const halfw = (0.035 + 0.075 * (1 - r / lm)) * wf + 0.015;
        if (da < halfw) {
          const s = (1 - da / halfw) * Math.pow(1 - r / lm, 0.60);
          val = Math.max(val, s * 1.25 * env);
        }
      }
      if (val <= 0.22) continue;
      let pos = val * 0.85 * n + 0.15;
      const jv = fxJitter(x, y, frame);
      pos = Math.max(0, Math.min(n - 1, pos + jv * 0.45));
      const idx = Math.max(0, Math.min(n - 1, Math.floor(pos + 0.5)));
      fxPut(field, row + x, ramp[idx]);
      alpha[row + x] = 0;
    }
  }
  field.alpha = alpha;
}
