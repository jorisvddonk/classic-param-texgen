// Content generators, ported 1:1 from src/texgen/content/__init__.py.

import { Field, clamp, decodeMaskBits, luma, mix, rnd, plasmaColour, type Tri } from "./core";
import type { Content, FontDef, Rect } from "./types";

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

export function bitmapText(field: Field, x0: number, y0: number,
                          x1: number, y1: number, lines: string[],
                          font: FontDef, ink: Tri, scale = 1,
                          gap = 2, valign: "center" | "top" = "center",
                          shadow = true): void {
  const widths = font.widths ?? [];
  const height = Math.max(1, font.height ?? 7);
  const spacing = Math.max(0, font.spacing ?? 1);
  const sheetW = widths.reduce((a, b) => a + b, 0);
  const sheet = decodeMaskBits(font.bits ?? "", Math.max(1, sheetW), height);
  const offsets: number[] = [];
  let cursor = 0;
  for (const w of widths) { offsets.push(cursor); cursor += Math.max(0, w); }
  const s = Math.max(1, Math.trunc(scale));
  const lineGap = Math.max(0, Math.trunc(gap)) * s;
  const lineH = height * s;
  const blockH = lines.length ? lines.length * lineH + Math.max(0, lines.length - 1) * lineGap : 0;
  let y = valign === "top" ? y0 : y0 + Math.trunc((y1 - y0 - blockH) / 2);
  const shade: Tri = [ink[0] * 0.15, ink[1] * 0.15, ink[2] * 0.15];
  for (const line of lines) {
    const codes: [number, number][] = [];
    let lineW = 0;
    for (const ch of line) {
      const index = ch.charCodeAt(0) - (font.first_char ?? 32);
      if (index >= 0 && index < widths.length && widths[index] > 0) {
        codes.push([index, widths[index]]);
        lineW += (widths[index] + spacing) * s;
      }
    }
    let x = x0 + Math.trunc((x1 - x0 - lineW) / 2);
    for (const [index, gw] of codes) {
      const ox = offsets[index];
      if (shadow) {
        for (let gy = 0; gy < height; gy++) {
          for (let gx = 0; gx < gw; gx++) {
            if (!sheet[gy * sheetW + ox + gx]) continue;
            for (let sy = 0; sy < s; sy++) {
              for (let sx = 0; sx < s; sx++) {
                field.set(x + gx * s + sx + 1, y + gy * s + sy + 1, shade);
              }
            }
          }
        }
      }
      for (let gy = 0; gy < height; gy++) {
        for (let gx = 0; gx < gw; gx++) {
          if (!sheet[gy * sheetW + ox + gx]) continue;
          for (let sy = 0; sy < s; sy++) {
            for (let sx = 0; sx < s; sx++) {
              field.set(x + gx * s + sx, y + gy * s + sy, ink);
            }
          }
        }
      }
      x += (gw + spacing) * s;
    }
    y += lineH + lineGap;
  }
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
                             frame: number, frames: number, seed: number,
                             fonts: Record<string, FontDef> = {}): void {
  const kind = content.kind ?? "none";
  if (kind === "none") return;
  const [x0, y0, x1, y1] = box;
  const w = Math.max(1, x1 - x0);
  const h = Math.max(1, y1 - y0);
  const t = frames > 1 ? frame / (frames - 1) : 0.5;
  const speed = Math.max(0, content.speed ?? 1);
  const ink: Tri = content.ink ?? [200, 200, 200];
  const ink2: Tri = content.ink2 ?? [40, 190, 70];
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;

  switch (kind) {
    case "plasma": {
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const u = ((x - x0) / w) * 6.28 * Math.max(0.01, content.scale ?? 1);
          const v = ((y - y0) / h) * 6.28 * Math.max(0.01, content.scale ?? 1);
          field.set(x, y, mix(ink, ink2,
            plasmaColour(u, v, t, content.speed ?? 1, content.terms ?? 15,
                         content.freq_x ?? 1, content.freq_y ?? 1.3,
                         content.phase ?? 0)));
        }
      }
      return;
    }
    case "text": {
      if (content.font) {
        if (content.plate ?? true) field.rect(x0, y0, x1, y1, [10, 10, 9]);
        const font = fonts[content.font];
        if (!font) throw new Error(`unknown font ${JSON.stringify(content.font)}`);
        bitmapText(field, x0, y0, x1, y1, content.lines ?? [], font, ink,
                   content.text_scale ?? 1, content.text_gap ?? 2,
                   content.valign ?? "center", content.shadow ?? true);
        if (content.decay) {
          noise(field, box, seed + frame * 91,
                Math.max(0, Math.min(1, (t - 0.45) / 0.45)));
        }
        return;
      }
      if (content.plate ?? true) field.rect(x0, y0, x1, y1, [10, 10, 9]);
      const lines = content.lines ?? [];
      let y = content.valign === "top"
        ? y0 : y0 + Math.trunc((h - lines.length * 9) / 2);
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
    case "rain": {
      field.rect(x0, y0, x1, y1, [5, 7, 10]);
      const dim = mix(ink, [0, 0, 0], 0.62);
      for (let col = x0 + 2; col < x1; col += 6) {
        const phase = (t * speed * (0.6 + rnd(seed, col) * 1.4)
          + rnd(seed, col + 1)) % 1;
        const head = y0 + Math.trunc(phase * (h + 10)) - 5;
        for (let k = 0; k < 7; k++) {
          const y = head - k * 3;
          if (y >= y0 && y < y1) field.set(col, y, k === 0 ? ink : dim);
        }
      }
      return;
    }
    case "warp": {
      field.rect(x0, y0, x1, y1, [4, 6, 12]);
      const maxr = Math.min(w, h) * 0.55;
      const dim = mix(ink, [0, 0, 0], 0.62);
      for (let i = 0; i < 80; i++) {
        const a = 6.283185307179586 * rnd(seed, i);
        const r = ((rnd(seed, i + 100) + t * speed * (0.3 + rnd(seed, i + 200)))
          * maxr) % maxr;
        for (let k = 0; k < 3; k++) {
          const rr = r - k * 2;
          if (rr > 0) {
            field.set(Math.trunc(cx + Math.cos(a) * rr),
                      Math.trunc(cy + Math.sin(a) * rr), k === 0 ? ink : dim);
          }
        }
      }
      return;
    }
    case "orbit": {
      field.rect(x0, y0, x1, y1, [6, 8, 10]);
      for (let i = 0; i < 7; i++) {
        const a = t * 6.283185307179586 * speed + i * 6.283185307179586 / 7;
        const radius = Math.min(w, h) * (0.12 + 0.18 * ((i % 3) + 1) / 3);
        field.disc(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius,
          i % 2 ? 1.8 : 2.6, i % 2 ? ink : ink2);
      }
      return;
    }
    case "pulse": {
      field.rect(x0, y0, x1, y1, [6, 8, 10]);
      for (let i = 0; i < 3; i++) {
        const phase = (t * speed + i / 3) % 1;
        const radius = phase * Math.min(w, h) * 0.55;
        for (let a = 0; a < 360; a += 8) {
          field.set(Math.trunc(cx + Math.cos((a * Math.PI) / 180) * radius),
                    Math.trunc(cy + Math.sin((a * Math.PI) / 180) * radius),
                    mix(ink2, ink, (i / 3 + phase) % 1));
        }
      }
      return;
    }
    case "heartbeat": {
      field.rect(x0, y0, x1, y1, [6, 8, 10]);
      for (let x = x0; x < x1; x++) {
        const u = ((x - x0) / w + t * speed) % 1;
        let v: number;
        if (u < 0.02) v = -0.35;
        else if (u < 0.06) v = 0.15;
        else if (u < 0.09) v = -0.55;
        else if (u < 0.12) v = 0.30;
        else v = 0.02 * Math.sin(u * 100);
        const y = Math.trunc(cy - v * h);
        field.set(x, y, ink);
        field.set(x, y + 1, ink2);
      }
      return;
    }
    case "equalizer": {
      field.rect(x0, y0, x1, y1, [6, 8, 10]);
      const n = Math.max(4, content.rows ?? 9);
      const slot = w / n;
      for (let i = 0; i < n; i++) {
        const level = 0.18 + 0.72 * Math.abs(Math.sin(i * 1.7 + t * speed * 4 + seed % 5));
        const top = Math.trunc(y1 - level * h);
        const bx0 = Math.trunc(x0 + i * slot);
        const bx1 = Math.max(bx0 + 1, Math.trunc(x0 + (i + 1) * slot) - 1);
        field.rect(bx0, top, bx1, y1, ink);
        field.rect(bx0, top, bx1, top + 2, ink2);
      }
      return;
    }
    case "matrix": {
      field.rect(x0, y0, x1, y1, [4, 8, 6]);
      const dim = mix(ink, [0, 0, 0], 0.62);
      for (let col = x0 + 1; col < x1; col += 5) {
        const head = y0 + Math.trunc(((t * speed * 0.8 + rnd(seed, col)) * (h + 20)) % (h + 20)) - 10;
        for (let k = 0; k < 12; k++) {
          const y = head - k * 4;
          if (y >= y0 && y < y1) field.set(col, y, k < 2 ? ink : dim);
        }
      }
      return;
    }
    case "tunnel": {
      field.rect(x0, y0, x1, y1, [6, 8, 12]);
      for (let i = 0; i < 5; i++) {
        const phase = (t * speed + i / 5) % 1;
        const inset = Math.trunc(phase * Math.min(w, h) * 0.45);
        const col = mix(ink2, ink, phase);
        field.rect(x0 + inset, y0 + inset, x1 - inset, y0 + inset + 1, col);
        field.rect(x0 + inset, y1 - inset - 1, x1 - inset, y1 - inset, col);
        field.rect(x0 + inset, y0 + inset, x0 + inset + 1, y1 - inset, col);
        field.rect(x1 - inset - 1, y0 + inset, x1 - inset, y1 - inset, col);
      }
      return;
    }
    case "ripple": {
      field.rect(x0, y0, x1, y1, [6, 8, 10]);
      for (let i = 0; i < 6; i++) {
        const phase = (t * speed + i / 6) % 1;
        const radius = phase * Math.min(w, h) * 0.6;
        const col = mix(ink, ink2, 1 - phase);
        for (let a = 0; a < 360; a += 10) {
          field.set(Math.trunc(cx + Math.cos((a * Math.PI) / 180) * radius),
                    Math.trunc(cy + Math.sin((a * Math.PI) / 180) * radius), col);
        }
      }
      return;
    }
    case "sparkle": {
      field.rect(x0, y0, x1, y1, [6, 8, 10]);
      const dim = mix(ink, [0, 0, 0], 0.62);
      for (let i = 0; i < 60; i++) {
        const px = x0 + Math.trunc(rnd(seed, i) * w);
        const py = y0 + Math.trunc(rnd(seed, i + 100) * h);
        const spark = 0.5 + 0.5 * Math.sin(t * 6.283185307179586 * 2 + i * 1.3);
        if (spark > 0.78) field.disc(px, py, 0.8, ink);
        else if (spark > 0.52) field.set(px, py, dim);
      }
      return;
    }
    case "comet": {
      field.rect(x0, y0, x1, y1, [5, 7, 12]);
      const phase = (t * speed) % 1;
      const hx = x0 + Math.trunc(phase * w);
      const hy = Math.trunc(cy + Math.sin(phase * 6.283185307179586) * h * 0.2);
      for (let k = 0; k < 12; k++) {
        field.set(hx - k * 2, hy - Math.trunc(k / 3), mix(ink2, ink, k / 12));
      }
      field.disc(hx, hy, 1.8, ink2);
      return;
    }
    case "bounce": {
      field.rect(x0, y0, x1, y1, [6, 8, 10]);
      const px = x0 + Math.trunc((t * speed % 1) * w);
      const py = y1 - Math.trunc(Math.abs(Math.sin(t * speed * 6.283185307179586 * 2)) * h * 0.8) - 2;
      for (let k = 0; k < 6; k++) field.set(px - k * 2, py, mix(ink2, ink, k / 6));
      field.disc(px, py, 2, ink);
      return;
    }
    case "spin": {
      field.rect(x0, y0, x1, y1, [6, 8, 10]);
      const radius = Math.min(w, h) * 0.5;
      for (let i = 0; i < 10; i++) {
        const a = t * 6.283185307179586 * speed + i * 6.283185307179586 / 10;
        field.line(Math.trunc(cx), Math.trunc(cy),
          Math.trunc(cx + Math.cos(a) * radius),
          Math.trunc(cy + Math.sin(a) * radius), i % 2 ? ink : ink2);
      }
      field.disc(cx, cy, 2.4, ink2);
      return;
    }
    case "marquee": {
      field.rect(x0, y0, x1, y1, [6, 8, 10]);
      const message = (content.lines ?? []).length ? content.lines!.join(" ") : "TEXGEN LIVE";
      const width = message.length * 6;
      const offset = Math.trunc((t * speed % 1) * width);
      text(field, x0 - offset, Math.trunc(cy) - 3, message, ink, 1, box);
      text(field, x0 - offset + width, Math.trunc(cy) - 3, message, ink, 1, box);
      return;
    }
    case "glitch": {
      field.rect(x0, y0, x1, y1, [5, 7, 10]);
      for (let band = y0; band < y1; band += 4) {
        const shift = Math.trunc((rnd(seed + band, frame) - 0.5) * w * 0.3);
        field.rect(x0, band, x1, Math.min(y1, band + 2),
          mix(ink, ink2, rnd(seed + band, frame + 1)));
        for (let k = x0; k < x1; k += 7) {
          if (rnd(seed + band + k, frame) > 0.55) {
            field.rect(k + shift, band, k + shift + 3, Math.min(y1, band + 2), ink);
          }
        }
      }
      return;
    }
    case "vortex": {
      field.rect(x0, y0, x1, y1, [5, 7, 12]);
      for (let i = 0; i < 100; i++) {
        const a = i * 0.25 + t * 6.283185307179586 * speed;
        const r = i / 100 * Math.min(w, h) * 0.55;
        field.set(Math.trunc(cx + Math.cos(a) * r),
                  Math.trunc(cy + Math.sin(a) * r), mix(ink, ink2, i / 100));
      }
      return;
    }
    case "wavebars": {
      field.rect(x0, y0, x1, y1, [6, 8, 10]);
      const rows = Math.max(2, content.rows ?? 5);
      for (let r = 0; r < rows; r++) {
        const base = y0 + Math.trunc((r + 0.5) * h / rows);
        for (let x = x0; x < x1; x++) {
          const y = base + Math.trunc(Math.sin((x - x0) / w * 6.283185307179586 * 2
            + t * 6.283185307179586 * speed + r) * h / rows * 0.22);
          field.set(x, y, r % 2 === 0 ? ink : ink2);
        }
      }
      return;
    }
    case "waterfall": {
      field.rect(x0, y0, x1, y1, [5, 7, 10]);
      const dim = mix(ink, [0, 0, 0], 0.62);
      for (let x = x0; x < x1; x += 2) {
        const phase = (rnd(seed, x) + t * speed) % 1;
        for (let k = 0; k < 8; k++) {
          const y = y0 + Math.trunc((phase * h + k * 3) % h);
          field.set(x, y, k < 2 ? ink : dim);
        }
      }
      return;
    }
    case "radar": {
      field.rect(x0, y0, x1, y1, [4, 8, 6]);
      const dim = mix(ink, [0, 0, 0], 0.62);
      for (const ring of [0.2, 0.35, 0.5]) {
        const radius = Math.min(w, h) * ring;
        for (let a = 0; a < 360; a += 15) {
          field.set(Math.trunc(cx + Math.cos((a * Math.PI) / 180) * radius),
                    Math.trunc(cy + Math.sin((a * Math.PI) / 180) * radius), dim);
        }
      }
      const angle = t * 6.283185307179586 * speed;
      for (let k = 0; k < 12; k++) {
        const a = angle - k * 0.06;
        field.line(Math.trunc(cx), Math.trunc(cy),
          Math.trunc(cx + Math.cos(a) * Math.min(w, h) * 0.5),
          Math.trunc(cy + Math.sin(a) * Math.min(w, h) * 0.5),
          mix(ink2, ink, k / 12));
      }
      for (let i = 0; i < 6; i++) {
        field.disc(cx + (rnd(seed, i) - 0.5) * w * 0.8,
                   cy + (rnd(seed, i + 10) - 0.5) * h * 0.8, 0.8, ink2);
      }
      return;
    }
    case "fireflies": {
      field.rect(x0, y0, x1, y1, [4, 6, 8]);
      for (let i = 0; i < 14; i++) {
        const px = x0 + ((Math.trunc((rnd(seed, i) + 0.25 * Math.sin(t * 6.283185307179586 + i)) * w) % w) + w) % w;
        const py = y0 + ((Math.trunc((rnd(seed, i + 20) + 0.25 * Math.cos(t * 6.283185307179586 + i)) * h) % h) + h) % h;
        field.disc(px, py, 0.9, i % 2 ? ink : ink2);
      }
      return;
    }
    case "terminal": {
      field.rect(x0, y0, x1, y1, [5, 7, 9]);
      const shown = (content.lines ?? []).length ? content.lines! : ["READY"];
      shown.slice(0, 8).forEach((line, i) =>
        text(field, x0 + 2, y0 + 3 + i * 9, line, ink, 1, box));
      if (frame % 2 === 0) {
        const cursorY = y0 + 3 + Math.min(7, shown.length) * 9;
        field.rect(x0 + 2, cursorY, x0 + 5, cursorY + 5, ink2);
      }
      return;
    }
    case "dashboard": {
      field.rect(x0, y0, x1, y1, [6, 8, 12]);
      const dim = mix(ink, [0, 0, 0], 0.62);
      for (let i = 0; i < 4; i++) {
        const bx = x0 + 2 + (i % 2) * Math.trunc(w / 2);
        const by = y0 + 2 + Math.trunc(i / 2) * Math.trunc(h / 2);
        const bw = Math.trunc(w / 2) - 4, bh = Math.trunc(h / 2) - 4;
        field.rect(bx, by, bx + bw, by + 1, dim);
        field.rect(bx, by, bx + 1, by + bh, dim);
        const level = 0.25 + 0.65 * rnd(seed, i);
        field.rect(bx + 2, by + bh - Math.trunc(level * (bh - 3)), bx + bw - 2, by + bh - 1, ink2);
        text(field, bx + 3, by + 2, String(Math.trunc(level * 99)), ink, 1, box);
      }
      return;
    }
    case "map": {
      field.rect(x0, y0, x1, y1, [5, 8, 10]);
      const dim = mix(ink, [0, 0, 0], 0.62);
      for (let gx = x0; gx < x1; gx += 8) field.rect(gx, y0, gx + 1, y1, dim);
      for (let gy = y0; gy < y1; gy += 8) field.rect(x0, gy, x1, gy + 1, dim);
      for (let i = 0; i < 9; i++) {
        const bx = x0 + Math.trunc(rnd(seed, i) * (w - 6));
        const by = y0 + Math.trunc(rnd(seed, i + 10) * (h - 6));
        field.rect(bx, by, bx + 5, by + 4, i % 2 ? ink : ink2);
      }
      const mx = x0 + Math.trunc((0.5 + 0.18 * Math.sin(t * 6.283185307179586 * speed)) * w);
      const my = y0 + Math.trunc((0.5 + 0.18 * Math.cos(t * 6.283185307179586 * speed)) * h);
      field.disc(mx, my, 2.2, ink2);
      return;
    }
    case "menu": {
      field.rect(x0, y0, x1, y1, [6, 8, 11]);
      const items = (content.lines ?? []).length ? content.lines! : ["START", "LOAD", "OPTIONS", "QUIT"];
      const selected = Math.trunc(t * speed * items.length) % items.length;
      items.slice(0, 8).forEach((item, i) => {
        const y = y0 + 3 + i * 9;
        if (i === selected) field.rect(x0 + 1, y - 1, x1 - 1, y + 7, ink2);
        text(field, x0 + 3, y, item, ink, 1, box);
      });
      return;
    }
    case "login": {
      field.rect(x0, y0, x1, y1, [6, 8, 12]);
      const dim = mix(ink, [0, 0, 0], 0.62);
      text(field, x0 + 3, y0 + 3, "USER", ink2, 1, box);
      field.rect(x0 + 3, y0 + 12, x1 - 3, y0 + 20, dim);
      text(field, x0 + 5, y0 + 14, "ADMIN", ink, 1, box);
      text(field, x0 + 3, y0 + 25, "PASS", ink2, 1, box);
      field.rect(x0 + 3, y0 + 34, x1 - 3, y0 + 42, dim);
      for (let i = 0; i < 4; i++) field.disc(x0 + 6 + i * 3, y0 + 38, 0.8, ink);
      field.rect(x0 + 3, y1 - 12, x1 - 3, y1 - 5, ink2);
      text(field, x0 + 9, y1 - 10, "LOGIN", ink, 1, box);
      return;
    }
    case "barcode": {
      field.rect(x0, y0, x1, y1, [8, 10, 12]);
      let cursor = x0 + 2;
      let i = 0;
      while (cursor < x1 - 2) {
        const width = 1 + Math.trunc(rnd(seed, i) * 3);
        if (rnd(seed, i + 50) > 0.35) field.rect(cursor, y0 + 6, cursor + width, y1 - 6, ink);
        cursor += width + 1;
        i++;
      }
      return;
    }
    case "gauge": {
      field.rect(x0, y0, x1, y1, [6, 8, 11]);
      const dim = mix(ink, [0, 0, 0], 0.62);
      const radius = Math.min(w, h) * 0.4;
      const gx = cx, gy = y1 - Math.max(3, h * 0.14);
      for (let a = 180; a <= 360; a += 6) {
        field.set(Math.trunc(gx + Math.cos((a * Math.PI) / 180) * radius),
                  Math.trunc(gy + Math.sin((a * Math.PI) / 180) * radius), dim);
      }
      const angle = Math.PI + (0.1 + 0.8 * Math.abs(Math.sin(t * speed * 3))) * Math.PI;
      field.line(Math.trunc(gx), Math.trunc(gy),
        Math.trunc(gx + Math.cos(angle) * radius * 0.85),
        Math.trunc(gy + Math.sin(angle) * radius * 0.85), ink);
      field.disc(gx, gy, 1.8, ink2);
      text(field, x0 + 3, y0 + 3, String(Math.trunc(Math.abs(Math.sin(t * speed * 3)) * 99)), ink2, 1, box);
      return;
    }
    case "score": {
      field.rect(x0, y0, x1, y1, [6, 8, 11]);
      const value = (content.lines ?? []).length ? content.lines![0] : "1337";
      textCentre(field, Math.trunc(cx), Math.trunc(cy) - 6, value, ink2, 2, box);
      textCentre(field, Math.trunc(cx), y1 - 12, "SCORE", ink, 1, box);
      return;
    }
    case "compass": {
      field.rect(x0, y0, x1, y1, [5, 8, 10]);
      const dim = mix(ink, [0, 0, 0], 0.62);
      const radius = Math.min(w, h) * 0.42;
      for (let a = 0; a < 360; a += 10) {
        field.set(Math.trunc(cx + Math.cos((a * Math.PI) / 180) * radius),
                  Math.trunc(cy + Math.sin((a * Math.PI) / 180) * radius), dim);
      }
      field.rect(Math.trunc(cx - radius), Math.trunc(cy), Math.trunc(cx + radius) + 1, Math.trunc(cy) + 1, dim);
      field.rect(Math.trunc(cx), Math.trunc(cy - radius), Math.trunc(cx) + 1, Math.trunc(cy + radius) + 1, dim);
      const angle = t * 6.283185307179586 * speed;
      field.line(Math.trunc(cx), Math.trunc(cy),
        Math.trunc(cx + Math.cos(angle) * radius * 0.85),
        Math.trunc(cy + Math.sin(angle) * radius * 0.85), ink2);
      field.disc(cx, cy, 1.8, ink);
      return;
    }
    case "scope": {
      field.rect(x0, y0, x1, y1, [4, 7, 8]);
      const dim = mix(ink, [0, 0, 0], 0.62);
      for (let gx = x0; gx < x1; gx += 8) field.rect(gx, y0, gx + 1, y1, dim);
      for (let gy = y0; gy < y1; gy += 8) field.rect(x0, gy, x1, gy + 1, dim);
      for (let x = x0; x < x1; x++) {
        const y = cy + Math.sin((x - x0) / w * 6.283185307179586 * 3
          + t * speed * 6.283185307179586) * h * 0.3;
        field.set(x, Math.trunc(y), ink);
        field.set(x, Math.trunc(y) + 1, ink2);
      }
      return;
    }
    case "telemetry": {
      field.rect(x0, y0, x1, y1, [5, 8, 8]);
      for (let col = 0; col < 3; col++) {
        for (let row = 0; row < 6; row++) {
          const value = Math.trunc(rnd(seed + col, row + frame) * 99);
          text(field, x0 + 2 + col * Math.trunc(w / 3), y0 + 3 + row * 8,
            String(value).padStart(2, "0"), col !== 1 ? ink : ink2, 1, box);
        }
      }
      return;
    }
    case "mail": {
      field.rect(x0, y0, x1, y1, [7, 9, 12]);
      const dim = mix(ink, [0, 0, 0], 0.62);
      field.rect(x0, y0, x1, y0 + 9, dim);
      text(field, x0 + 3, y0 + 2, (content.lines ?? []).length ? content.lines![0] : "INBOX", ink2, 1, box);
      for (let i = 0; i < 5; i++) {
        field.rect(x0 + 3, y0 + 14 + i * 6,
          x0 + 3 + Math.trunc(rnd(seed, i) * (w - 10)), y0 + 16 + i * 6, ink);
      }
      return;
    }
    case "chat": {
      field.rect(x0, y0, x1, y1, [7, 9, 12]);
      const dim = mix(ink, [0, 0, 0], 0.62);
      for (let i = 0; i < 5; i++) {
        const left = i % 2 === 0;
        const bx = left ? x0 + 3 : x1 - 3 - Math.trunc(w / 2);
        const by = y0 + 3 + i * 10;
        field.rect(bx, by, bx + Math.trunc(w / 2), by + 7, dim);
        field.rect(bx + 1, by + 1,
          bx + 1 + Math.trunc(rnd(seed, i) * (Math.trunc(w / 2) - 4)),
          by + 3, left ? ink : ink2);
      }
      return;
    }
    case "sheet": {
      field.rect(x0, y0, x1, y1, [8, 10, 10]);
      const dim = mix(ink, [0, 0, 0], 0.62);
      const cell = Math.max(4, Math.trunc(w / 8));
      for (let gx = x0; gx < x1; gx += cell) field.rect(gx, y0, gx + 1, y1, dim);
      for (let gy = y0; gy < y1; gy += Math.trunc(cell / 2)) field.rect(x0, gy, x1, gy + 1, dim);
      for (let i = 0; i < 10; i++) {
        const bx = x0 + (Math.trunc(rnd(seed, i) * 7) + 1) * cell;
        const by = y0 + (Math.trunc(rnd(seed, i + 9) * 9) + 1) * Math.trunc(cell / 2);
        field.rect(bx + 1, by + 1, bx + cell - 1, by + Math.trunc(cell / 2) - 1, ink2);
      }
      return;
    }
    case "media": {
      field.rect(x0, y0, x1, y1, [6, 8, 12]);
      const dim = mix(ink, [0, 0, 0], 0.62);
      text(field, x0 + 4, Math.trunc(cy) - 6, ">", ink2, 2, box);
      field.rect(x0 + 3, y1 - 12, x1 - 3, y1 - 9, dim);
      field.rect(x0 + 3, y1 - 12,
        x0 + 3 + Math.trunc((0.2 + 0.6 * Math.abs(Math.sin(t * speed * 2))) * (w - 6)),
        y1 - 9, ink2);
      for (let i = 0; i < 16; i++) {
        const level = 0.2 + 0.7 * Math.abs(Math.sin(i * 1.3 + t * speed * 4));
        const bx = x0 + 3 + Math.trunc(i * (w - 6) / 16);
        field.rect(bx, y1 - 9 - Math.trunc(level * 8), bx + 2, y1 - 9, ink);
      }
      return;
    }
    case "settings": {
      field.rect(x0, y0, x1, y1, [6, 8, 11]);
      const dim = mix(ink, [0, 0, 0], 0.62);
      const labels = ["AUDIO", "VIDEO", "INPUT", "NET"];
      for (let i = 0; i < 4; i++) {
        const y = y0 + 4 + i * 10;
        text(field, x0 + 3, y, labels[i], ink, 1, box);
        const on = i % 2 === 0;
        field.rect(x1 - 18, y, x1 - 5, y + 6, on ? ink2 : dim);
        field.disc(on ? x1 - 9 : x1 - 14, y + 3, 2.2, ink);
      }
      return;
    }
    case "status": {
      field.rect(x0, y0, x1, y1, [5, 8, 9]);
      const dim = mix(ink, [0, 0, 0], 0.62);
      const labels = ["POWER", "LINK", "CORE", "ARM"];
      for (let i = 0; i < 4; i++) {
        const y = y0 + 4 + i * 10;
        const on = rnd(seed, i + frame) > 0.3;
        field.disc(x0 + 5, y + 2, 2, on ? ink2 : dim);
        text(field, x0 + 10, y, labels[i], ink, 1, box);
      }
      return;
    }
    case "countdown": {
      field.rect(x0, y0, x1, y1, [6, 8, 12]);
      const value = (content.lines ?? []).length ? content.lines![0]
        : String(Math.max(0, 9 - Math.trunc(t * speed * 10)));
      textCentre(field, Math.trunc(cx), Math.trunc(cy) - 9, value, ink2, 3, box);
      textCentre(field, Math.trunc(cx), y1 - 11, "T-MINUS", ink, 1, box);
      return;
    }
    case "progress": {
      field.rect(x0, y0, x1, y1, [6, 8, 11]);
      const dim = mix(ink, [0, 0, 0], 0.62);
      const labels = ["CPU", "MEM", "DSK"];
      for (let i = 0; i < 3; i++) {
        const y = y0 + 5 + i * 11;
        text(field, x0 + 2, y - 1, labels[i], ink, 1, box);
        field.rect(x0 + 16, y, x1 - 3, y + 4, dim);
        const level = 0.15 + 0.8 * Math.abs(Math.sin(seed + i + t * speed * 3));
        field.rect(x0 + 16, y, x0 + 16 + Math.trunc(level * (w - 20)), y + 4, ink2);
      }
      return;
    }
    case "keypad": {
      field.rect(x0, y0, x1, y1, [7, 9, 12]);
      const dim = mix(ink, [0, 0, 0], 0.62);
      const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];
      keys.forEach((key, i) => {
        const col = i % 3, row = Math.trunc(i / 3);
        const bx = x0 + 2 + col * Math.trunc(w / 3);
        const by = y0 + 2 + row * Math.trunc(h / 4);
        field.rect(bx, by, bx + Math.trunc(w / 3) - 2, by + Math.trunc(h / 4) - 2, dim);
        text(field, bx + 3, by + 2, key, ink, 1, box);
      });
      return;
    }
    case "paletteBars": {
      field.rect(x0, y0, x1, y1, [8, 10, 14]);
      const width = Math.max(2, Math.trunc(w / 9));
      const offset = Math.trunc(t * speed * 20);
      for (let x = x0; x < x1; x++) {
        const band = Math.floor((x - x0 + offset) / width) % 3;
        field.rect(x, y0, x + 1, y1, [ink, ink2, mix(ink, ink2, 0.5)][band]);
      }
      return;
    }
    case "paletteChase": {
      field.rect(x0, y0, x1, y1, [5, 8, 10]);
      const n = 28;
      for (let i = 0; i < n; i++) {
        const along = Math.trunc(((i / n + t * speed) % 1) * (2 * (w + h)));
        let px: number, py: number;
        if (along < w) { px = x0 + along; py = y0 + 2; }
        else if (along < w + h) { px = x1 - 2; py = y0 + (along - w); }
        else if (along < 2 * w + h) { px = x1 - (along - w - h); py = y1 - 2; }
        else { px = x0 + 2; py = y1 - (along - 2 * w - h); }
        const col = [ink, ink2, mix(ink, ink2, 0.5)][(i + Math.trunc(t * speed * 12)) % 3];
        field.disc(px, py, 1.8, col);
      }
      return;
    }
    case "colorRings": {
      field.rect(x0, y0, x1, y1, [6, 8, 12]);
      const phase = Math.trunc(t * speed * 14);
      for (let r = 2; r < Math.trunc(Math.min(w, h) / 2); r += 3) {
        const col = Math.floor((r + phase) / 3) % 2 === 0 ? ink : ink2;
        for (let a = 0; a < 360; a += 12) {
          field.set(Math.trunc(cx + Math.cos((a * Math.PI) / 180) * r),
                    Math.trunc(cy + Math.sin((a * Math.PI) / 180) * r), col);
        }
      }
      return;
    }
    case "shiftGrid": {
      field.rect(x0, y0, x1, y1, [6, 8, 12]);
      const cell = 8;
      const phase = Math.trunc(t * speed * 8);
      for (let gy = y0; gy < y1; gy += cell) {
        for (let gx = x0; gx < x1; gx += cell) {
          const idx = (Math.floor(gx / cell) + Math.floor(gy / cell) + phase) % 3;
          field.rect(gx + 1, gy + 1, Math.min(x1, gx + cell - 1),
                     Math.min(y1, gy + cell - 1),
                     [ink, ink2, mix(ink, ink2, 0.5)][idx]);
        }
      }
      return;
    }
    case "hueSpiral": {
      field.rect(x0, y0, x1, y1, [6, 8, 12]);
      const phase = t * speed * 6.283185307179586;
      for (let i = 0; i < 140; i++) {
        const a = i * 0.22 + phase;
        const r = i / 140 * Math.min(w, h) * 0.55;
        field.disc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0.9,
                   [ink, ink2, mix(ink, ink2, 0.5)][i % 3]);
      }
      return;
    }
    case "paletteWipe": {
      field.rect(x0, y0, x1, y1, [6, 8, 12]);
      const phase = Math.trunc(t * speed * w);
      for (let x = x0; x < x1; x++) {
        const band = Math.floor((x - x0 + phase) / Math.max(2, Math.trunc(w / 8))) % 3;
        field.rect(x, y0, x + 1, y1, [ink, ink2, mix(ink, ink2, 0.5)][band]);
      }
      return;
    }
    case "chevronWipe": {
      field.rect(x0, y0, x1, y1, [5, 8, 12]);
      for (let k = 0; k < 7; k++) {
        const x = x0 + Math.trunc(((t * speed + k / 7) % 1) * (w + 20)) - 10;
        field.line(x, y0, x + 24, Math.trunc(cy), ink);
        field.line(x + 24, Math.trunc(cy), x, y1, ink2);
      }
      return;
    }
    case "groundLights": {
      field.rect(x0, y0, x1, y1, [4, 8, 10]);
      for (let i = 0; i < 9; i++) {
        const phase = (t * speed + i / 9) % 1;
        const y = y1 - Math.trunc(phase * h);
        const spread = 0.08 + phase * 0.38;
        for (const side of [-1, 1]) {
          field.disc(cx + side * w * spread, y, 1.7, i % 2 ? ink : ink2);
        }
      }
      return;
    }
    case "dangerStrobe": {
      field.rect(x0, y0, x1, y1, [18, 4, 4]);
      const phase = Math.trunc(t * speed * 4) % 2;
      for (let y = y0; y < y1; y += 8) {
        if ((Math.trunc(y / 8) + phase) % 2 === 0) {
          field.rect(x0, y, x1, y + 4, phase ? ink : ink2);
        }
      }
      textCentre(field, Math.trunc(cx), Math.trunc(cy) - 3, "DANGER", ink2, 1, box);
      return;
    }
    case "exitArrow": {
      field.rect(x0, y0, x1, y1, [4, 10, 8]);
      const pulse = Math.trunc(2 + 2 * Math.abs(Math.sin(t * speed * Math.PI)));
      const tip = x1 - 8;
      for (let offset = 0; offset < pulse * 3; offset += 3) {
        const yy = Math.trunc(cy) + offset - pulse;
        field.line(x0 + 8, yy, tip - 10, yy, ink);
        field.line(tip - 10, yy - 8, tip, yy, ink2);
        field.line(tip, yy, tip - 10, yy + 8, ink2);
      }
      textCentre(field, Math.trunc(cx), y1 - 12, "EXIT", ink2, 1, box);
      return;
    }
    case "runway": {
      field.rect(x0, y0, x1, y1, [5, 8, 10]);
      const scroll = Math.trunc(t * speed * 48) % 12;
      for (let i = -1; i < Math.trunc(h / 12) + 2; i++) {
        const y = y0 + i * 12 + scroll;
        if (y >= y0 && y < y1) field.rect(Math.trunc(cx) - 1, y, Math.trunc(cx) + 2, Math.min(y1, y + 6), ink);
      }
      for (let i = -1; i < Math.trunc(h / 12) + 2; i++) {
        const y = y0 + i * 12 + scroll;
        for (const side of [-1, 1]) field.disc(cx + side * w * 0.3, y, 1.2, ink2);
      }
      return;
    }
    case "beacon": {
      field.rect(x0, y0, x1, y1, [4, 6, 12]);
      const angle = t * speed * 6.283185307179586;
      for (let k = 0; k < 4; k++) {
        const a = angle - k * 0.05;
        field.line(Math.trunc(cx), Math.trunc(cy),
          Math.trunc(cx + Math.cos(a) * w * 0.55),
          Math.trunc(cy + Math.sin(a) * h * 0.55), mix(ink2, ink, k / 4));
      }
      field.disc(cx, cy, 2.6, ink);
      return;
    }
    case "chaseLights": {
      field.rect(x0, y0, x1, y1, [4, 8, 10]);
      const n = 24;
      for (let i = 0; i < n; i++) {
        const phase = (i / n + t * speed) % 1;
        const along = Math.trunc(phase * (2 * (w + h)));
        let px: number, py: number;
        if (along < w) { px = x0 + along; py = y0 + 2; }
        else if (along < w + h) { px = x1 - 2; py = y0 + (along - w); }
        else if (along < 2 * w + h) { px = x1 - (along - w - h); py = y1 - 2; }
        else { px = x0 + 2; py = y1 - (along - 2 * w - h); }
        field.disc(px, py, 1.4, along % 12 < 6 ? ink : ink2);
      }
      return;
    }
    case "warningTriangles": {
      field.rect(x0, y0, x1, y1, [20, 12, 2]);
      const scroll = Math.trunc(t * speed * 34);
      for (let i = 0; i < 5; i++) {
        const x = x0 + ((i * 18 - scroll) % (w + 18) + (w + 18)) % (w + 18) - 9;
        field.line(x, y0 + 4, x + 8, y0 + 20, ink);
        field.line(x + 8, y0 + 20, x + 16, y0 + 4, ink);
        field.line(x + 16, y0 + 4, x, y0 + 4, ink2);
      }
      for (let y = y0 + 28; y < y1; y += 8) field.rect(x0, y, x1, y + 2, ink2);
      return;
    }
    case "ladderLights": {
      field.rect(x0, y0, x1, y1, [4, 6, 10]);
      const n = Math.max(4, content.rows ?? 8);
      for (let i = 0; i < n; i++) {
        const y = y0 + Math.trunc((i + 0.5) * h / n);
        const on = Math.abs(Math.sin(i * 0.9 + t * speed * 4));
        const col = on > 0.55 ? ink : ink2;
        field.rect(x0 + 4, y, x1 - 4, y + 2, col);
        field.disc(x0 + 4, y + 1, 1.2, col);
        field.disc(x1 - 5, y + 1, 1.2, col);
      }
      return;
    }
    case "hazardTape": {
      field.rect(x0, y0, x1, y1, [24, 18, 4]);
      const offset = Math.trunc(t * speed * 32);
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          if ((x + y + offset) % 12 < 6) field.set(x, y, ink);
        }
      }
      return;
    }
    case "scanGate": {
      field.rect(x0, y0, x1, y1, [4, 8, 10]);
      const y = y0 + Math.trunc((t * speed % 1) * h);
      field.rect(x0, y, x1, y + 2, ink);
      field.rect(x0, Math.max(y0, y - 4), x1, y, ink2);
      field.rect(x0, y + 2, x1, Math.min(y1, y + 5), ink2);
      return;
    }
    case "laneMarkers": {
      field.rect(x0, y0, x1, y1, [6, 8, 10]);
      const scroll = Math.trunc(t * speed * 28) % 14;
      for (const lane of [0.33, 0.66]) {
        const x = x0 + Math.trunc(w * lane);
        for (let i = -1; i < Math.trunc(h / 14) + 2; i++) {
          const y = y0 + i * 14 + scroll;
          if (y >= y0 && y < y1) field.rect(x, y, x + 2, Math.min(y1, y + 7), ink);
        }
      }
      return;
    }
    case "siren": {
      const phase = Math.trunc(t * speed * 4) % 2;
      field.rect(x0, y0, Math.trunc(cx), y1, phase ? ink : [16, 4, 6]);
      field.rect(Math.trunc(cx), y0, x1, y1, phase ? ink2 : [4, 8, 20]);
      textCentre(field, Math.trunc(cx), Math.trunc(cy) - 3, "ALERT", phase ? ink2 : ink, 1, box);
      return;
    }
    case "lockOn": {
      field.rect(x0, y0, x1, y1, [4, 8, 10]);
      const pulse = Math.trunc(t * speed * 2) % 2;
      const inset = 4 + pulse * 3;
      const size = 10;
      for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const px = sx > 0 ? x0 + inset : x1 - inset;
        const py = sy > 0 ? y0 + inset : y1 - inset;
        field.line(px, py, px + sx * size, py, ink2);
        field.line(px, py, px, py + sy * size, ink2);
      }
      field.disc(cx, cy, 2, ink);
      return;
    }
    case "trafficLights": {
      field.rect(x0, y0, x1, y1, [5, 6, 8]);
      const cycle = Math.trunc(t * speed * 3) % 3;
      const colours: Tri[] = [[60, 6, 6], [60, 48, 4], [6, 48, 10]];
      for (let i = 0; i < 3; i++) {
        const x = x0 + Math.trunc((i + 0.5) * w / 3);
        field.disc(x, cy, 4, i === cycle ? [200, 20, 16] : colours[i]);
      }
      return;
    }
    case "edgeChase": {
      field.rect(x0, y0, x1, y1, [4, 8, 10]);
      const n = 32;
      for (let i = 0; i < n; i++) {
        const along = Math.trunc(((i / n + t * speed) % 1) * (2 * (w + h)));
        let px: number, py: number;
        if (along < w) { px = x0 + along; py = y0 + 1; }
        else if (along < w + h) { px = x1 - 1; py = y0 + (along - w); }
        else if (along < 2 * w + h) { px = x1 - (along - w - h); py = y1 - 1; }
        else { px = x0 + 1; py = y1 - (along - 2 * w - h); }
        field.disc(px, py, 1.2, i % 3 ? ink : ink2);
      }
      return;
    }
    case "pulseGrid": {
      field.rect(x0, y0, x1, y1, [4, 7, 10]);
      const cell = 8;
      for (let gy = y0; gy < y1; gy += cell) {
        for (let gx = x0; gx < x1; gx += cell) {
          const phase = (((gx - x0 + gy - y0) / (w + h)) * 3 + t * speed) % 1;
          if (phase < 0.28) field.rect(gx, gy, Math.min(x1, gx + cell - 1), Math.min(y1, gy + cell - 1), ink);
          else if (phase < 0.42) field.rect(gx, gy, Math.min(x1, gx + cell - 1), Math.min(y1, gy + cell - 1), ink2);
        }
      }
      return;
    }
    case "threshold": {
      field.rect(x0, y0, x1, y1, [4, 8, 10]);
      const pulse = 0.5 + 0.5 * Math.sin(t * speed * 6.283185307179586);
      const thick = 2 + Math.trunc(pulse * 3);
      field.rect(x0 + 2, y0, x0 + 2 + thick, y1, ink);
      field.rect(x1 - 2 - thick, y0, x1 - 2, y1, ink);
      field.rect(x0, y0 + 2, x1, y0 + 2 + thick, ink2);
      textCentre(field, Math.trunc(cx), Math.trunc(cy), "THRESHOLD", ink, 1, box);
      return;
    }
    case "bulletLights": {
      field.rect(x0, y0, x1, y1, [4, 7, 10]);
      for (let row = 0; row < 3; row++) {
        const y = y0 + Math.trunc((row + 0.5) * h / 3);
        for (let i = 0; i < 10; i++) {
          const phase = ((i / 10 - t * speed * (1 + row * 0.2)) % 1 + 1) % 1;
          const x = x0 + Math.trunc(phase * w);
          field.rect(x, y, x + 3, y + 2, row !== 1 ? ink : ink2);
        }
      }
      return;
    }
    case "landingStrip": {
      field.rect(x0, y0, x1, y1, [5, 8, 10]);
      const scroll = Math.trunc(t * speed * 40) % 10;
      for (let i = -1; i < Math.trunc(h / 10) + 2; i++) {
        const y = y0 + i * 10 + scroll;
        if (y >= y0 && y < y1) field.rect(Math.trunc(cx) - 1, y, Math.trunc(cx) + 2, Math.min(y1, y + 5), ink);
      }
      for (const side of [-1, 1]) {
        const x = Math.trunc(cx + side * w * 0.34);
        for (let i = 0; i < h; i += 8) field.disc(x, y0 + i, 1, ink2);
      }
      return;
    }
    case "ticker": {
      field.rect(x0, y0, x1, y1, [6, 8, 10]);
      let message = (content.lines ?? []).length ? content.lines!.join(" ") : "TEXGEN TICKER";
      message = message.toUpperCase() + "   ";
      const width = message.length * 6;
      const offset = Math.trunc((t * speed % 1) * width);
      text(field, x0 - offset, Math.trunc(cy) - 3, message, ink, 1, box);
      text(field, x0 - offset + width, Math.trunc(cy) - 3, message, ink, 1, box);
      return;
    }
    default:
      return;
  }
}

export { clamp, luma };
