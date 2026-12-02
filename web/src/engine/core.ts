// Core drawing primitives, ported 1:1 from the Python modules
// (field.py, shapes.py, fills.py, borders.py, effects.py).
//
// Parity notes: Python rounds with banker's rounding, JS rounds half up, and
// Python integers are arbitrary precision. Both are reproduced explicitly so
// the port is byte-identical, not just visually close.

import type { Border, Fill, Rect, Shape, Trim } from "./types";

export type Tri = [number, number, number];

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

export function luma(rgb: ArrayLike<number>): number {
  return 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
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

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.rgb = new Int32Array(width * height * 3);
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

export function shapeMask(width: number, height: number, shape: Shape): Uint8Array {
  let mask: Uint8Array;
  if (shape.kind === "whole") {
    mask = new Uint8Array(width * height).fill(1);
  } else if (shape.kind === "mask") {
    mask = new Uint8Array(width * height);
    for (const [x0, y0, x1, y1] of shape.rects ?? []) {
      for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
        const base = y * width;
        for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) mask[base + x] = 1;
      }
    }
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

export function plasmaColour(u: number, v: number, t: number, speed: number): number {
  // classic demoscene plasma: summed sines normalised to 0..1
  const phase = t * speed * Math.PI * 2;
  const value = Math.sin(u + phase)
    + Math.sin(v * 1.3 - phase * 0.8)
    + Math.sin((u + v) * 0.7 + phase * 1.4)
    + Math.sin(Math.hypot(u - 4, v - 4) * 1.2 - phase);
  return (value / 4 + 1) / 2;
}

export function paintFill(field: Field, mask: Uint8Array, fill: Fill,
                          box: Rect, seed: number,
                          frame = 0, frames = 1): void {
  const kind = fill.kind ?? "flat";
  if (kind === "none") return;
  if (fill.seed) seed = fill.seed;
  const [x0, y0, x1, y1] = box;
  const w = Math.max(1, x1 - x0);
  const h = Math.max(1, y1 - y0);
  const colour = fill.colour ?? [0, 0, 0];
  const brushed = fill.brushed ?? 0;

  for (let y = Math.max(0, y0); y < Math.min(field.height, y1); y++) {
    const base = y * field.width;
    for (let x = Math.max(0, x0); x < Math.min(field.width, x1); x++) {
      if (!mask[base + x]) continue;
      let rgb: ArrayLike<number>;
      if (kind === "plasma") {
        const t = frames > 1 ? frame / (frames - 1) : 0.5;
        const u = ((x - x0) / w) * Math.PI * 2 * Math.max(0.01, fill.scale ?? 1);
        const v = ((y - y0) / h) * Math.PI * 2 * Math.max(0.01, fill.scale ?? 1);
        rgb = mix(fill.colour ?? [0, 0, 0], fill.colour2 ?? [0, 0, 0],
                  plasmaColour(u, v, t, fill.speed ?? 1));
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
      if (brushed && kind !== "brushed") {
        const jitter = (rnd(seed + x * 7, y * 131) - 0.5) * brushed * 255;
        rgb = [rgb[0] + jitter, rgb[1] + jitter, rgb[2] + jitter];
      }
      field.set(x, y, rgb);
    }
  }
}

// ----------------------------------------------------------------- borders ----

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

export function paintTrim(field: Field, mask: Uint8Array, trims: Trim[]): void {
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
    for (let i = 0; i < total; i++) {
      if (!band[i]) continue;
      const base = i * 3;
      field.rgb[base] = colour[0];
      field.rgb[base + 1] = colour[1];
      field.rgb[base + 2] = colour[2];
    }

    const style = trim.style ?? "none";
    if (style === "none") continue;

    // shade the outermost edge of the band, like paintBorder does: raised
    // lights the top/left, inset lights the bottom/right
    const region = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      region[i] = side === "out" ? (mask[i] || band[i] ? 1 : 0) : mask[i];
    }
    const highlight = trim.highlight ?? [92, 92, 84];
    const shadow = trim.shadow ?? [6, 6, 6];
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
  }
}

// ----------------------------------------------------------------- effects ----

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
