// Content generators, ported 1:1 from src/texgen/content/__init__.py.

import { Field, clamp, luma, mix, rnd, plasmaColour, type Tri } from "./core";
import type { Content, Rect } from "./types";

const FONT: Record<string, string> = {
  A: "01110 10001 10001 11111 10001 10001 10001",
  B: "11110 10001 10001 11110 10001 10001 11110",
  C: "01110 10001 10000 10000 10000 10001 01110",
  D: "11110 10001 10001 10001 10001 10001 11110",
  E: "11111 10000 10000 11110 10000 10000 11111",
  F: "11111 10000 10000 11110 10000 10000 10000",
  G: "01110 10001 10000 10111 10001 10001 01111",
  H: "10001 10001 10001 11111 10001 10001 10001",
  I: "11111 00100 00100 00100 00100 00100 11111",
  J: "00111 00010 00010 00010 00010 10010 01100",
  K: "10001 10010 10100 11000 10100 10010 10001",
  L: "10000 10000 10000 10000 10000 10000 11111",
  M: "10001 11011 10101 10101 10001 10001 10001",
  N: "10001 11001 10101 10011 10001 10001 10001",
  O: "01110 10001 10001 10001 10001 10001 01110",
  P: "11110 10001 10001 11110 10000 10000 10000",
  Q: "01110 10001 10001 10001 10101 10010 01101",
  R: "11110 10001 10001 11110 10100 10010 10001",
  S: "01111 10000 10000 01110 00001 00001 11110",
  T: "11111 00100 00100 00100 00100 00100 00100",
  U: "10001 10001 10001 10001 10001 10001 01110",
  V: "10001 10001 10001 10001 10001 01010 00100",
  W: "10001 10001 10001 10101 10101 11011 10001",
  X: "10001 10001 01010 00100 01010 10001 10001",
  Y: "10001 10001 01010 00100 00100 00100 00100",
  Z: "11111 00001 00010 00100 01000 10000 11111",
  "0": "01110 10001 10011 10101 11001 10001 01110",
  "1": "00100 01100 00100 00100 00100 00100 01110",
  "2": "01110 10001 00001 00010 00100 01000 11111",
  "3": "11111 00010 00100 00010 00001 10001 01110",
  "4": "00010 00110 01010 10010 11111 00010 00010",
  "5": "11111 10000 11110 00001 00001 10001 01110",
  "6": "00110 01000 10000 11110 10001 10001 01110",
  "7": "11111 00001 00010 00100 01000 01000 01000",
  "8": "01110 10001 10001 01110 10001 10001 01110",
  "9": "01110 10001 10001 01111 00001 00010 01100",
  "-": "00000 00000 00000 11111 00000 00000 00000",
  ":": "00000 01100 01100 00000 01100 01100 00000",
  "!": "00100 00100 00100 00100 00100 00000 00100",
  ".": "00000 00000 00000 00000 00000 01100 01100",
  " ": "00000 00000 00000 00000 00000 00000 00000",
};

export function text(field: Field, x: number, y: number, value: string,
                     rgb: Tri, scale = 1, clip: Rect | null = null,
                     advance = 6): number {
  let cursor = x;
  const shade: Tri = [rgb[0] * 0.15, rgb[1] * 0.15, rgb[2] * 0.15];
  for (const ch of value.toUpperCase()) {
    const rows = (FONT[ch] ?? FONT[" "]).split(" ");
    const visible = (px: number, py: number) =>
      !clip || (px >= clip[0] && px < clip[2] && py >= clip[1] && py < clip[3]);
    for (let gy = 0; gy < rows.length; gy++) {
      const row = rows[gy];
      for (let gx = 0; gx < row.length; gx++) {
        if (row[gx] !== "1") continue;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const px = cursor + gx * scale + sx;
            const py = y + gy * scale + sy;
            if (!visible(px, py)) continue;
            field.set(px + 1, py + 1, shade);
          }
        }
      }
    }
    for (let gy = 0; gy < rows.length; gy++) {
      const row = rows[gy];
      for (let gx = 0; gx < row.length; gx++) {
        if (row[gx] !== "1") continue;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const px = cursor + gx * scale + sx;
            const py = y + gy * scale + sy;
            if (!visible(px, py)) continue;
            field.set(px, py, rgb);
          }
        }
      }
    }
    cursor += advance * scale;
  }
  return cursor - x;
}

export function textCentre(field: Field, cx: number, y: number, value: string,
                           rgb: Tri, scale = 1, clip: Rect | null = null,
                           advance = 6): void {
  const width = value.length * advance * scale - scale;
  text(field, Math.trunc(cx - width / 2), y, value, rgb, scale, clip, advance);
}

export function glyphs(field: Field, x0: number, y0: number, cols: number,
                       rows: number, cw: number, ch: number, rgb: Tri,
                       seed: number, scroll = 0, sparse = 0): void {
  const dim = mix(rgb, [0, 0, 0], 0.55) as Tri;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const key = seed * 977 + row * 131 + col * 17;
      if (rnd(key, 3) < sparse) continue;
      const gx = x0 + col * cw + (cw ? scroll % cw : 0);
      const gy = y0 + row * ch;
      const strokes = 3 + Math.trunc(rnd(key, 1) * 2);
      for (let s = 0; s < strokes; s++) {
        const lx = Math.trunc(rnd(key, s * 7 + 2) * Math.max(1, cw - 3));
        const ly = Math.trunc(rnd(key, s * 7 + 3) * Math.max(1, ch - 2));
        const length = 1 + Math.trunc(rnd(key, s * 7 + 4) * 2);
        for (let i = 0; i < length; i++) {
          field.set(gx + lx + i, gy + ly,
                    rnd(key, s * 7 + i) > 0.35 ? rgb : dim);
        }
        if (rnd(key, s * 7 + 5) > 0.6) field.set(gx + lx, gy + ly + 1, dim);
      }
    }
  }
}

export function bars(field: Field, x0: number, y0: number, x1: number, y1: number,
                     rgb: Tri, seed: number, phase: number): void {
  const n = Math.max(4, Math.trunc((x1 - x0) / 4));
  const slot = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const height = 0.22 + 0.68 * Math.abs(Math.sin(i * 1.9 + phase * 4 + (seed % 13)));
    const top = Math.trunc(y1 - (y1 - y0) * height);
    const bx0 = Math.trunc(x0 + i * slot);
    const bx1 = Math.max(bx0 + 1, Math.trunc(x0 + (i + 1) * slot) - 1);
    field.rect(bx0, top, bx1, y1, rgb);
    field.rect(bx0, top, bx1, top + 1, mix(rgb, [255, 255, 255], 0.55) as Tri);
  }
}

export function noise(field: Field, box: Rect, seed: number, amount: number): void {
  if (amount <= 0) return;
  const levels: Tri[] = [[6, 6, 8], [16, 17, 19], [28, 29, 31], [40, 41, 43]];
  const [x0, y0, x1, y1] = box;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      if (rnd(seed + x * 13, y * 7) < amount) {
        field.set(x, y, levels[Math.trunc(rnd(seed + y, x) * 3.99)]);
      }
    }
  }
}

export function fire(field: Field, box: Rect, seed: number, phase: number): void {
  const [x0, y0, x1, y1] = box;
  for (let x = x0; x < x1; x++) {
    const u = (x - x0) / Math.max(1, x1 - x0);
    const height = 0.25 + 0.7 * (0.5 + 0.5 * Math.sin(u * 11 + phase * 7 + (seed % 5)))
      * (0.6 + 0.4 * rnd(seed, x));
    const top = Math.trunc(y1 - (y1 - y0) * height);
    for (let y = top; y < y1; y++) {
      const f = (y - top) / Math.max(1, y1 - top);
      const rgb = f < 0.25
        ? mix([255, 232, 150], [255, 120, 20], f / 0.25)
        : mix([255, 120, 20], [120, 12, 6], (f - 0.25) / 0.75);
      field.set(x, y, rgb);
    }
  }
}

export function waveform(field: Field, box: Rect, rgb: Tri, seed: number,
                         phase: number): void {
  const [x0, y0, x1, y1] = box;
  const mid = (y0 + y1) / 2;
  const amp = (y1 - y0) / 2 - 1;
  let previous: [number, number] | null = null;
  for (let x = x0; x < x1; x++) {
    const u = (x - x0) / Math.max(1, x1 - x0);
    const value = (Math.sin(u * 9 + phase * 6 + (seed % 7)) * 0.5
      + Math.sin(u * 21 - phase * 9) * 0.3
      + Math.sin(u * 4 + phase * 3) * 0.2);
    const y = Math.trunc(mid + value * amp);
    if (previous) {
      field.line(previous[0], previous[1], x, y, rgb);
      if (Math.abs(y - previous[1]) > 2) {
        for (let yy = Math.min(y, previous[1]); yy < Math.max(y, previous[1]); yy++) {
          field.set(x, yy, rgb);
        }
      }
    }
    field.set(x, y, mix(rgb, [255, 255, 255], 0.35) as Tri);
    previous = [x, y];
  }
}

export function paintContent(field: Field, content: Content, box: Rect,
                             frame: number, frames: number, seed: number): void {
  const kind = content.kind ?? "none";
  if (kind === "none") return;
  const [x0, y0, x1, y1] = box;
  const w = Math.max(1, x1 - x0);
  const h = Math.max(1, y1 - y0);
  const t = frames > 1 ? frame / (frames - 1) : 0.5;
  const speed = Math.max(0, content.speed ?? 1);
  const ink: Tri = content.ink ?? [200, 200, 200];
  const ink2: Tri = content.ink2 ?? [40, 190, 70];

  switch (kind) {
    case "plasma": {
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const u = ((x - x0) / w) * Math.PI * 2 * Math.max(0.01, content.scale ?? 1);
          const v = ((y - y0) / h) * Math.PI * 2 * Math.max(0.01, content.scale ?? 1);
          field.set(x, y, mix(ink, ink2,
            plasmaColour(u, v, t, content.speed ?? 1)));
        }
      }
      return;
    }
    case "text": {
      field.rect(x0, y0, x1, y1, [10, 10, 9]);
      const lines = content.lines ?? [];
      let y = y0 + Math.trunc((h - lines.length * 9) / 2);
      for (const line of lines) {
        const advance = line.length * 6 - 1 <= w ? 6 : 5;
        textCentre(field, Math.trunc((x0 + x1) / 2), y, line, ink, 1, box, advance);
        y += 9;
      }
      if (content.decay) {
        noise(field, box, seed + frame * 91,
              Math.max(0, Math.min(1, (t - 0.45) / 0.45)));
      }
      return;
    }
    case "glyphs": {
      field.rect(x0, y0, x1, y1, [7, 8, 9]);
      const rows = content.rows ?? Math.max(1, Math.trunc((h - 4) / 8));
      glyphs(field, x0 + 2, y0 + 3, Math.max(1, Math.trunc((w - 4) / 6)), rows, 6,
             Math.max(6, Math.trunc(h / Math.max(1, rows))), ink, seed,
             Math.trunc((t * w) / 3 * speed));
      return;
    }
    case "wave": {
      field.rect(x0, y0, x1, y1, [7, 8, 9]);
      waveform(field, [x0 + 2, y0 + 3, x1 - 2, y1 - 7], ink, seed, t * speed);
      glyphs(field, x0 + 2, y1 - 8, Math.max(1, Math.trunc(w / 6)), 1, 6, 7,
             ink2, seed + 3, Math.trunc(t * 6 * speed));
      return;
    }
    case "bars": {
      field.rect(x0, y0, x1, y1, [7, 8, 9]);
      const inset = Math.max(2, Math.trunc(w * 0.22));
      bars(field, x0 + inset, y0 + Math.trunc(h * 0.38), x1 - inset,
           y0 + Math.trunc(h * 0.74), ink, seed, t);
      return;
    }
    case "chart": {
      field.rect(x0, y0, x1, y1, [7, 8, 9]);
      const top = y0 + Math.trunc(h * 0.62);
      bars(field, x0 + 3, y0 + Math.trunc(h * 0.38), x0 + Math.trunc(w * 0.6),
           top, ink, seed, t);
      const dx = x0 + Math.trunc(w * 0.72);
      const dy = y0 + Math.trunc(h * 0.34);
      const bulb = mix(ink, [255, 255, 255], 0.35) as Tri;
      field.disc(dx, dy, 2.4, bulb);
      field.disc(dx, dy - 1, 1.2, mix(bulb, [255, 255, 255], 0.6) as Tri);
      field.rect(dx - 1, dy + 2, dx + 1, dy + 7, mix(ink, [0, 0, 0], 0.35) as Tri);
      glyphs(field, x0 + 2, top + 3, Math.max(1, Math.trunc((w - 4) / 6)),
             Math.max(1, Math.trunc((y1 - top - 4) / 7)), 6, 7, ink2, seed + 5,
             Math.trunc(t * 6));
      return;
    }
    case "keys": {
      field.rect(x0, y0, x1, y1, [26, 8, 8]);
      const rows = 2;
      const keyH = Math.max(4, Math.trunc(h / rows) - 1);
      for (let row = 0; row < rows; row++) {
        const y = y0 + row * (keyH + 1);
        for (let col = 0; col < Math.max(1, Math.trunc(w / 6)); col++) {
          const x = x0 + 1 + col * 6;
          field.rect(x, y, x + 4, Math.min(y1, y + keyH), [86, 16, 12]);
          field.rect(x, y, x + 4, Math.min(y1, y + 2), [150, 30, 20]);
        }
      }
      return;
    }
    case "fire": {
      field.rect(x0, y0, x1, y1, [34, 6, 6]);
      glyphs(field, x0 + 2, y0 + 2, Math.max(1, Math.trunc(w / 6)),
             Math.max(1, Math.trunc(h / 10)), 6, 7, [230, 40, 30], seed,
             Math.trunc(t * 6), 0.3);
      fire(field, [x0, Math.max(y0, y1 - Math.trunc(h / 2)), x1, y1], seed, t * 2);
      return;
    }
    case "static": {
      noise(field, box, seed + frame * 37, 0.55);
      return;
    }
    case "broken": {
      field.rect(x0, y0, x1, y1, [8, 8, 9]);
      glyphs(field, x0 + 2, y0 + 2, Math.max(1, Math.trunc(w / 6)),
             Math.max(1, Math.trunc(h / 9)), 6, 8, ink, seed, 0, 0.6);
      noise(field, box, seed, 0.1);
      const hot: Tri = [255, 240, 180];
      for (let k = 0; k < 3; k++) {
        let px = x0 + rnd(seed, k * 11 + 1) * w;
        let py = y0 + rnd(seed, k * 11 + 2) * h;
        let angle = rnd(seed, k * 11 + 3) * Math.PI;
        for (let step = 0; step < Math.trunc(w * 0.8); step++) {
          angle += (rnd(seed, k * 100 + step) - 0.5) * 0.8;
          const nx = px + Math.cos(angle) * 1.4;
          const ny = py + Math.sin(angle) * 1.4;
          if (!(nx >= x0 && nx < x1 && ny >= y0 && ny < y1)) break;
          field.line(Math.trunc(px), Math.trunc(py), Math.trunc(nx), Math.trunc(ny),
                     [24, 22, 18]);
          field.set(Math.trunc(nx), Math.trunc(ny), hot);
          px = nx; py = ny;
        }
      }
      for (let i = 0; i < 10; i++) {
        const a = 2 * Math.PI * (rnd(seed, i * 3) + t * 2);
        const r0 = Math.min(w, h) * (0.1 + 0.2 * rnd(seed, i * 3 + 1));
        const r1 = Math.min(w, h) * (0.35 + 0.3 * rnd(seed, i * 3 + 2));
        field.line(Math.trunc((x0 + x1) / 2 + Math.cos(a) * r0),
                   Math.trunc((y0 + y1) / 2 + Math.sin(a) * r0),
                   Math.trunc((x0 + x1) / 2 + Math.cos(a) * r1),
                   Math.trunc((y0 + y1) / 2 + Math.sin(a) * r1),
                   [250, 220, 120]);
      }
      field.disc((x0 + x1) / 2, (y0 + y1) / 2, 1.6, hot);
      return;
    }
    case "crest": {
      field.rect(x0, y0, x1, y1, [10, 11, 12]);
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const r = Math.min(w, h) * 0.36;
      field.disc(cx, cy, r + 2, [150, 152, 140]);
      field.disc(cx, cy, r, [26, 28, 30]);
      textCentre(field, Math.trunc(cx), Math.trunc(cy) - 7, "--", ink, 2, box);
      return;
    }
    case "window": {
      field.rect(x0, y0, x1, y1, [8, 10, 18]);
      const cx = (x0 + x1) / 2;
      for (let y = y0; y < y1; y++) {
        const band = 0.75 + 0.25 * Math.sin(y * 0.35 - t * 8);
        for (let x = x0; x < x1; x++) {
          const f = (1 - 0.55 * ((x - cx) / Math.max(1, w / 2)) ** 2) * band;
          field.set(x, y, mix([20, 30, 60], [120, 140, 165], f));
        }
      }
      return;
    }
    case "camera": {
      for (let y = y0; y < y1; y++) {
        const f = 1 - (y - y0) / Math.max(1, h);
        field.rect(x0, y, x1, y + 1, mix([8, 2, 4], [26, 4, 4], f * 0.8));
      }
      for (let y = y0; y < y1; y += 3) field.rect(x0, y, x1, y + 1, [5, 1, 2]);
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 + 1;
      const angle = t * 2 * Math.PI;
      const hull: Tri = [96, 20, 22], hullHi: Tri = [150, 44, 40];
      const body = w * (0.16 + 0.2 * Math.abs(Math.cos(angle)));
      const ry = h * 0.3;
      for (let y = Math.trunc(cy - ry); y <= Math.trunc(cy + ry); y++) {
        const f = (y - (cy - ry)) / Math.max(1, 2 * ry);
        const half = body * Math.sqrt(Math.max(0, 1 - (2 * f - 1) ** 2));
        field.rect(Math.trunc(cx - half), y, Math.trunc(cx + half), y + 1, hull);
        field.rect(Math.trunc(cx - half), y, Math.trunc(cx - half) + 2, y + 1, hullHi);
      }
      for (let y = Math.trunc(cy - ry - h * 0.18); y < Math.trunc(cy - ry); y++) {
        const f = (y - (cy - ry - h * 0.18)) / Math.max(1, h * 0.18);
        const half = (w * 0.1) * Math.sqrt(Math.max(0, 1 - (1 - f) ** 2));
        field.rect(Math.trunc(cx - half), y, Math.trunc(cx + half), y + 1, hullHi);
      }
      for (const side of [-1, 1]) {
        const px = cx + side * body;
        field.disc(px, cy + 3, 2.4, [44, 8, 9]);
        field.disc(px, cy + 3, 1.2, [240, 190, 120]);
      }
      const ex = 3 * Math.cos(angle);
      for (const side of [-1, 1]) {
        field.disc(cx + ex + side * 2.5, cy + 1, 1.4, [250, 230, 180]);
      }
      return;
    }
    default:
      return;
  }
}

export { clamp, luma };
