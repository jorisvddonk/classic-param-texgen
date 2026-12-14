// rock/metal mechanical surface recipe builders.

import { mulberry32 } from "./random";
import { ROCK_THEMES, ROCK_RAMPS } from "./themes";

function rockShade(colour: number[], delta: number): number[] {
  return colour.map((v) => Math.max(0, Math.min(255, Math.round(v + delta))));
}

function rockPaint(fill: any, shape: any = { kind: "whole" }, extra: any = {}) {
  return { paint: { shape, fill, ...extra } };
}

function d1Int(random: () => number, lo: number, hi: number) {
  return lo + Math.floor(random() * (hi - lo + 1));
}

function d1Fine(pal: number[][], random: () => number, id: number, n: number) {
  const [, mid, dark] = pal;
  const cells = [8, 10, 12, 6, 9, 12, 8, 10, 7, 11][n];
  const contrast = 0.7 + (n % 4) * 0.08;
  return [
    rockPaint({ kind: "noise", colour: dark, colour2: mid, cells, contrast }),
    { blur: { radius: 3, passes: 1 } },
    { oxide: { amount: 0.10 + (n % 3) * 0.04, colour: [150, 74, 34],
               scale: 10, seed: id } },
    { relief: { strength: 0.35 + random() * 0.15, angle: d1Int(random, 0, 360) } },
    { tile: { blend: 8 } },
  ];
}

function d1Cobble(pal: number[][], random: () => number, id: number, n: number) {
  const [, mid, dark] = pal;
  const cells = [10, 12, 14, 9, 11, 13, 10, 12, 8, 14][n];
  const blocky = n >= 7;
  return [
    rockPaint({ kind: blocky ? "panels" : "bricks", colour: mid,
              colour2: rockShade(dark, 26), colour3: dark, cells }),
    { erode: { amount: 0.04 + (n % 3) * 0.02, scale: 8, seed: id } },
    { oxide: { amount: 0.10 + (n % 3) * 0.03, colour: [150, 74, 34],
               scale: 9, seed: id } },
    { relief: { strength: 0.5 + random() * 0.15, angle: 45 } },
    { tile: { blend: 8 } },
  ];
}

function d1Crater(pal: number[][], random: () => number, id: number, n: number) {
  const [base, mid, dark] = pal;
  const counts = [4, 8, 12, 16, 20, 24, 6, 10, 14, 18];
  const sizes = [2, 3, 4, 5, 6, 7, 8, 3, 5, 6];
  return [
    rockPaint({ kind: "rock", colour: base, colour2: mid, colour3: dark,
              cells: 8 + n, contrast: 1.0 + (n % 4) * 0.12,
              octaves: 4, roughness: 0.5 }),
    { shots: { count: counts[n], size: sizes[n], colour: dark, rim: mid, seed: id } },
    { grain: { amount: 0.03 + random() * 0.03, seed: id } },
    { relief: { strength: 0.5 + random() * 0.25, angle: d1Int(random, 0, 360) } },
    { tile: { blend: 8 } },
  ];
}

function d1Strata(pal: number[][], random: () => number, id: number, n: number) {
  const [base, mid, dark] = pal;
  const vertical = n === 2 || n === 5 || n === 8;
  const ops: any[] = [
    rockPaint({ kind: "stripes", colour: mid, colour2: dark,
              angle: vertical ? 0 : 90, cells: [2, 3, 4, 5, 6, 7, 8, 9, 10, 4][n] }),
    { erode: { amount: 0.10 + (n % 5) * 0.06, scale: 5 + (n % 5), seed: id } },
    { grain: { amount: 0.03 + random() * 0.03, seed: id } },
    { oxide: { amount: 0.05 + (n % 4) * 0.05, colour: [150, 76, 34],
               scale: 8 + (n % 4), seed: id } },
    { relief: { strength: 0.5 + random() * 0.25, angle: vertical ? 0 : 90 } },
    { tile: { blend: 8 } },
  ];
  if (n === 9) ops.push({ cracks: { amount: 0.2, colour: dark, cells: 9, seed: id } });
  return ops;
}

function d1Fractured(pal: number[][], random: () => number, id: number, n: number) {
  const [base, mid, dark] = pal;
  const cells = [5, 7, 9, 11, 13, 15, 8, 10, 12, 16][n];
  const amount = [0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.30, 0.50, 0.60, 0.80][n];
  const ops: any[] = [
    rockPaint({ kind: "rock", colour: base, colour2: mid, colour3: dark,
              cells: 3 + (n % 4), contrast: 1.3 + (n % 5) * 0.12,
              octaves: 4, roughness: 0.6 }),
    { veins: { amount, colour: n >= 6 ? mid : dark, cells, seed: id } },
    { cracks: { amount: 0.08 + (n % 4) * 0.05, colour: dark,
                cells: 7 + (n % 5), seed: id } },
    { grain: { amount: 0.03 + random() * 0.03, seed: id } },
    { relief: { strength: 0.45 + random() * 0.25, angle: d1Int(random, 0, 360) } },
    { tile: { blend: 8 } },
  ];
  if (n === 9) ops.push({ facet: { cells: 12, strength: 0.5, seed: id } });
  return ops;
}

function d1CrystalRgb(pal: number[][], random: () => number, id: number, n: number) {
  const [base, mid, dark] = pal;
  const cells = [6, 8, 10, 12, 14, 16, 7, 9, 11, 13][n];
  return [
    rockPaint({ kind: "crystal", colour: base, colour2: mid, colour3: dark, cells }),
    { facet: { cells, strength: 0.3 + (n % 5) * 0.14, seed: id } },
    { grain: { amount: 0.02, seed: id } },
    { relief: { strength: 0.35 + random() * 0.25, angle: d1Int(random, 0, 360) } },
    { tile: { blend: 8 } },
  ];
}

function d1Crystal(pal: number[][], random: () => number, id: number, n: number) {
  const cells = 12 + (n % 3);
  return [
    rockPaint({ kind: "crystal", colour: [40, 40, 44], colour2: [190, 190, 200],
              colour3: [10, 10, 12], cells, contrast: 0.6,
              octaves: 2, roughness: 0.4 }),
    { facet: { cells, strength: 0.5, seed: id } },
    { blur: { radius: 2, passes: 1 } },
    { grain: { amount: 0.02, seed: id } },
    { relief: { strength: 0.4, angle: 30 } },
    { tile: { blend: 8 } },
  ];
}

function d1Hull(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  const ops: any[] = [
    rockPaint({ kind: "steel", colour: rockShade(base, -42), colour2: rockShade(base, 30),
              colour3: dark, cells: 3 + (n % 4), contrast: 1.1 }),
    { grain: { amount: 0.02 + random() * 0.02, seed: id } },
    { relief: { strength: 0.3, angle: 90 } },
  ];
  let xs = [0, [32, 24, 40, 28, 36, 30, 26, 34, 38, 28][n], 64];
  let ys = [0, [32, 40, 24, 28, 36, 26, 34, 30, 22, 38][n], 64];
  if (n === 4 || n === 9) {
    xs = [0, 21, 43, 64];
    ys = [0, 21, 43, 64];
  }
  const rows = ys.length - 1, cols = xs.length - 1;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (rows === 2 && cols === 2 && random() < 0.18) continue;
      const x0 = xs[col] + (col ? 1 : 0), x1 = xs[col + 1] - (col < cols - 1 ? 1 : 0);
      const y0 = ys[row] + (row ? 1 : 0), y1 = ys[row + 1] - (row < rows - 1 ? 1 : 0);
      const tone = rockShade(base, [-18, -8, 4, 14, -26][d1Int(random, 0, 4)]);
      let kind = "panels";
      const roll = random();
      if (roll < 0.14) kind = "vent";
      else if (roll < 0.24) kind = "grate";
      ops.push(rockPaint({ kind, colour: rockShade(base, -48), colour2: tone,
                         colour3: dark, cells: Math.max(10, x1 - x0) },
        { kind: "rect", rect: [x0, y0, x1, y1] },
        { border: { width: 1, style: "bevel", colour: rockShade(base, -46),
                    highlight: rockShade(base, 52), shadow: [20, 22, 26] } }));
    }
  }
  if (random() < 0.7) {
    ops.push({ scratches: { count: d1Int(random, 2, 6), length: d1Int(random, 8, 18),
                            colour: rockShade(base, 34), seed: id } });
  }
  if (random() < 0.55) {
    ops.push({ stains: { count: d1Int(random, 1, 3), size: d1Int(random, 8, 14),
                         colour: rockShade(dark, 6), amount: 0.25 + random() * 0.15,
                         seed: id } });
  }
  if (n === 6 || n === 8) {
    ops.push({ oxide: { amount: 0.18, colour: [160, 76, 34], scale: 9, seed: id } });
  }
  ops.push({ tile: { blend: 8 } });
  return ops;
}

function d1Pipe(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  return [
    rockPaint({ kind: "pipes", colour: rockShade(base, -50), colour2: rockShade(base, 22),
              colour3: dark, cells: [3, 4, 5, 6, 7, 8, 9, 10, 5, 7][n] }),
    { grain: { amount: 0.02 + random() * 0.02, seed: id } },
    { relief: { strength: 0.4 + random() * 0.2, angle: 90 } },
    { tile: { blend: 8 } },
  ];
}

function d1Louver(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  return [
    rockPaint({ kind: "vent", colour: rockShade(base, -50), colour2: rockShade(base, 24),
              colour3: dark, cells: [8, 16, 8, 4, 16, 8, 4, 16, 8, 16][n] }),
    { rivets: { spacing: [16, 16, 8, 8, 16, 8, 8, 16, 8, 16][n],
                size: 1, colour: rockShade(base, 40), shadow: dark, seed: id } },
  ];
}

function d1Grate(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  return [
    rockPaint({ kind: "grate", colour: rockShade(base, -46), colour2: rockShade(base, 26),
              colour3: [16, 18, 22],
              cells: [8, 16, 8, 4, 16, 8, 4, 16, 8, 16][n] }),
    { rivets: { spacing: [16, 16, 8, 8, 16, 8, 8, 16, 8, 16][n],
                size: 1, colour: rockShade(base, 40), shadow: dark, seed: id } },
  ];
}

function d1Tread(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  return [
    rockPaint({ kind: "diamonds", colour: rockShade(base, -40), colour2: rockShade(base, 26),
              cells: [5, 6, 7, 8, 9, 10, 11, 12, 6, 8][n] }),
    { grain: { amount: 0.02 + random() * 0.02, seed: id } },
    { scratches: { count: d1Int(random, 2, 6), length: d1Int(random, 10, 18),
                   colour: rockShade(base, 34), seed: id } },
    { oxide: { amount: 0.04 + (n % 4) * 0.05, colour: [150, 74, 34],
               scale: 8 + (n % 4), seed: id } },
    { relief: { strength: 0.75 + random() * 0.25, angle: n % 2 ? 135 : 45 } },
    { tile: { blend: 8 } },
  ];
}

function d1Rust(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  return [
    rockPaint({ kind: "rust", colour: rockShade(base, -30), colour2: base,
              colour3: rockShade(dark, 8), cells: [4, 5, 6, 7, 8, 9, 10, 6, 8, 5][n],
              octaves: 4, roughness: 0.6 }),
    { oxide: { amount: 0.15 + (n % 5) * 0.06, colour: [170, 78, 32],
               scale: 8 + (n % 4), seed: id } },
    { shots: { count: [6, 10, 14, 8, 12, 16, 9, 11, 13, 7][n],
               size: 2 + (n % 4), colour: rockShade(dark, -4), rim: base, seed: id } },
    { grain: { amount: 0.03 + random() * 0.03, seed: id } },
    { relief: { strength: 0.5 + random() * 0.25, angle: d1Int(random, 0, 360) } },
    { tile: { blend: 8 } },
  ];
}

function d1BrightPanel(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  const useGrad = n % 2 === 1;
  const ops: any[] = [
    rockPaint(useGrad
      ? { kind: "gradient", colour: rockShade(base, -30), colour2: rockShade(base, 36),
          angle: n % 4 === 1 ? 90 : 135 }
      : { kind: "steel", colour: rockShade(base, -36), colour2: rockShade(base, 34),
          colour3: dark, cells: 3 + (n % 3), contrast: 1.0 }),
    { grain: { amount: 0.012 + random() * 0.01, seed: id } },
    { relief: { strength: 0.22, angle: 90 } },
  ];
  // Big clean bright-grey panels, Doom STARTAN/STARBR-style.
  const layouts = [
    [0, 32, 64], [0, 24, 40, 64], [0, 40, 64], [0, 32, 64], [0, 20, 44, 64],
    [0, 32, 64], [0, 16, 48, 64], [0, 32, 64], [0, 24, 40, 64], [0, 32, 64],
  ];
  const xs = layouts[n];
  const ys = n % 3 === 0 ? [0, 32, 64] : (n % 3 === 1 ? [0, 64] : [0, 24, 40, 64]);
  const rows = ys.length - 1, cols = xs.length - 1;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x0 = xs[col] + (col ? 1 : 0), x1 = xs[col + 1] - (col < cols - 1 ? 1 : 0);
      const y0 = ys[row] + (row ? 1 : 0), y1 = ys[row + 1] - (row < rows - 1 ? 1 : 0);
      const tone = rockShade(base, [-10, 0, 8, 16, -4][d1Int(random, 0, 4)]);
      const kind = useGrad ? (random() < 0.3 ? "gradient" : "panels")
                            : (random() < 0.2 ? "brushed" : "panels");
      const fill: any = kind === "gradient"
        ? { kind: "gradient", colour: rockShade(base, -44), colour2: tone,
            angle: ((row + col + n) % 2 === 0) ? 90 : 0 }
        : { kind, colour: rockShade(base, -40), colour2: tone,
            colour3: dark, cells: Math.max(8, x1 - x0) };
      ops.push(rockPaint(fill,
        { kind: "rect", rect: [x0, y0, x1, y1] },
        { border: { width: 1, style: "bevel", colour: rockShade(base, -34),
                    highlight: rockShade(base, 60), shadow: rockShade(dark, 8) } }));
    }
  }
  if (random() < 0.45) {
    ops.push({ scratches: { count: d1Int(random, 1, 3), length: d1Int(random, 6, 14),
                            colour: rockShade(base, 40), seed: id } });
  }
  ops.push({ tile: { blend: 8 } });
  return ops;
}

function d1TechBulkhead(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  const useGrad = n % 2 === 1;
  const ops: any[] = [
    rockPaint(useGrad
      ? { kind: "gradient", colour: rockShade(base, -34), colour2: rockShade(base, 30),
          angle: 90 }
      : { kind: "brushed", colour: rockShade(base, -32), colour2: rockShade(base, 28),
          colour3: dark, cells: 4 + (n % 3), contrast: 0.9 }),
    { grain: { amount: 0.015 + random() * 0.01, seed: id } },
  ];
  // Horizontal tech ribs like a classic corridor wall. Bands divide 64 for tiling.
  const band = [8, 16, 16, 8, 16, 8, 16, 8, 16, 8][n];
  for (let y = 0; y < 64; y += band) {
    const h = Math.min(band - 1, 64 - y);
    if (h < 4) continue;
    const tone = rockShade(base, (Math.floor(y / band) % 2 === 0) ? 6 : -10);
    const fill: any = useGrad
      ? { kind: "gradient", colour: rockShade(base, -40), colour2: tone, angle: 0 }
      : { kind: "panels", colour: rockShade(base, -44), colour2: tone,
          colour3: dark, cells: 16 };
    ops.push(rockPaint(fill,
      { kind: "rect", rect: [0, y, 64, y + h] },
      { border: { width: 1, style: "bevel", colour: rockShade(base, -30),
                  highlight: rockShade(base, 56), shadow: rockShade(dark, 10) } }));
  }
  // Central inset panel / access plate.
  const inset = [10, 12, 14, 10, 16, 12, 14, 10, 16, 12][n];
  const inner: any = useGrad
    ? { kind: "gradient", colour: rockShade(base, -20), colour2: rockShade(base, 24), angle: 90 }
    : { kind: "steel", colour: rockShade(base, -28), colour2: rockShade(base, 18),
        colour3: dark, cells: 4 };
  ops.push(rockPaint(inner,
    { kind: "rect", rect: [inset, inset, 64 - inset, 64 - inset] },
    { border: { width: 2, style: "bevel", colour: rockShade(base, -38),
                highlight: rockShade(base, 62), shadow: rockShade(dark, 6) } }));
  ops.push({ rivets: { spacing: 16, size: 1, colour: rockShade(base, 50),
                       shadow: dark, seed: id } });
  ops.push({ relief: { strength: 0.28, angle: 90 } });
  ops.push({ tile: { blend: 8 } });
  return ops;
}

function d1SteelRib(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  const vertical = n % 2 === 0;
  const useGrad = n % 3 === 1;
  const cells = [4, 8, 8, 4, 8, 8, 4, 8, 4, 8][n];
  const ops: any[] = [
    rockPaint(useGrad
      ? { kind: "gradient", colour: rockShade(base, -30), colour2: rockShade(base, 32),
          angle: vertical ? 90 : 0 }
      : { kind: "stripes", colour: rockShade(base, -18), colour2: rockShade(base, 26),
          colour3: dark, angle: vertical ? 0 : 90, cells }),
  ];
  // For gradient versions, add rib structure on top so it still reads as a ribbed wall.
  if (useGrad) {
    const step = 64 / cells;
    for (let i = 0; i < cells; i++) {
      if (i % 2 !== 0) continue;
      const a = Math.round(i * step);
      const b = Math.round((i + 1) * step);
      const rect = vertical ? [0, a, 64, b] : [a, 0, b, 64];
      ops.push(rockPaint({ kind: "panels", colour: rockShade(base, -34), colour2: rockShade(base, 10),
                         colour3: dark, cells: 8 },
        { kind: "rect", rect }));
    }
  }
  ops.push({ grain: { amount: 0.018 + random() * 0.012, seed: id } });
  ops.push({ bevel: { width: 2, depth: 0.35 + (n % 3) * 0.08 } });
  // Cross seams to break up the ribs (positions divide 64 for clean tiling).
  const seams = [0, 32, 64];
  for (let i = 1; i < seams.length - 1; i++) {
    const p0 = seams[i];
    if (vertical) {
      ops.push(rockPaint({ kind: "flat", colour: rockShade(dark, 6) },
        { kind: "rect", rect: [0, p0 - 1, 64, p0 + 1] }));
      ops.push(rockPaint({ kind: "flat", colour: rockShade(base, 44) },
        { kind: "rect", rect: [0, p0 - 1, 64, p0] }));
    } else {
      ops.push(rockPaint({ kind: "flat", colour: rockShade(dark, 6) },
        { kind: "rect", rect: [p0 - 1, 0, p0 + 1, 64] }));
      ops.push(rockPaint({ kind: "flat", colour: rockShade(base, 44) },
        { kind: "rect", rect: [p0 - 1, 0, p0, 64] }));
    }
  }
  ops.push({ rivets: { spacing: 16, size: 1,
                       colour: rockShade(base, 48), shadow: dark, seed: id } });
  ops.push({ relief: { strength: 0.35, angle: vertical ? 0 : 90 } });
  ops.push({ tile: { blend: 8 } });
  return ops;
}

function d1BrightConcrete(pal: number[][], random: () => number, id: number, n: number) {
  const base = pal[0], dark = pal[pal.length - 1];
  const useGrad = n % 2 === 1;
  const ops: any[] = [
    rockPaint(useGrad
      ? { kind: "gradient", colour: rockShade(base, -20), colour2: rockShade(base, 22),
          angle: n % 4 === 1 ? 90 : 0 }
      : { kind: "concrete", colour: rockShade(base, -18), colour2: rockShade(base, 22),
          colour3: dark, cells: 6 + (n % 4), contrast: 0.9 }),
    { grain: { amount: 0.04 + random() * 0.02, seed: id } },
    { speckle: { amount: 0.08 + (n % 3) * 0.02, colour: rockShade(base, -28), seed: id } },
  ];
  if (n % 3 === 0) {
    ops.push({ cracks: { amount: 0.10 + (n % 4) * 0.03, colour: rockShade(dark, 10),
                         cells: 8 + (n % 3), seed: id } });
  } else {
    ops.push({ stains: { count: 2 + (n % 3), size: 10 + (n % 3) * 2,
                         colour: rockShade(dark, 12), amount: 0.16 + (n % 3) * 0.04, seed: id } });
  }
  if (n % 4 === 0) {
    ops.push({ erode: { amount: 0.08, scale: 6, seed: id } });
  }
  ops.push({ relief: { strength: 0.16 + (n % 3) * 0.05, angle: d1Int(random, 0, 360) } });
  ops.push({ tile: { blend: 8 } });
  return ops;
}

function d1LavaRock(pal: number[][], random: () => number, id: number, n: number) {
  const [base, mid, hot] = pal;
  return [
    rockPaint({ kind: "rock", colour: base, colour2: mid, colour3: [12, 8, 7],
              cells: 6 + (n % 4), contrast: 1.3 + (n % 4) * 0.12,
              octaves: 4, roughness: 0.6 }),
    { veins: { amount: 0.35 + (n % 5) * 0.08, colour: hot, cells: 7 + n, seed: id } },
    { glow: { radius: 2, amount: 0.45 + (n % 3) * 0.12, colour: hot } },
    { cracks: { amount: 0.08 + (n % 4) * 0.04, colour: [10, 6, 5],
                cells: 8 + (n % 4), seed: id } },
    { relief: { strength: 0.3 + random() * 0.2, angle: d1Int(random, 0, 360) } },
    { tile: { blend: 6 } },
  ];
}

function d1LavaFlow(pal: number[][], random: () => number, id: number, n: number) {
  const [, , hot] = pal;
  return [
    rockPaint({ kind: "damage", colour: [24, 4, 0], colour2: [166, 89, 12],
              colour3: hot, cells: 24 + (n % 4) * 2,
              contrast: 0.65 + (n % 3) * 0.05, octaves: 2, roughness: 0.33 }),
    { blur: { radius: 4, passes: 1 } },
    { warp: { amount: 5 + (n % 3), scale: 13, seed: id } },
    { tile: { blend: 8 } },
  ];
}

function d1MagmaPulse(pal: number[][], random: () => number, id: number, n: number) {
  const [, , hot] = pal;
  return [
    rockPaint({ kind: "damage", colour: [24, 4, 0], colour2: [166, 89, 12],
              colour3: hot, cells: 14 + (n % 4) * 2,
              contrast: 0.75 + (n % 3) * 0.05, octaves: 2, roughness: 0.4 }),
    { blur: { radius: 3, passes: 1 } },
    { warp: { amount: 3 + (n % 3), scale: 10, seed: id } },
    { tile: { blend: 8 } },
  ];
}

function d1AlienRock(pal: number[][], random: () => number, id: number, n: number) {
  const [base, mid] = pal;
  const glow = [255, 77, 255];
  return [
    rockPaint({ kind: "rock", colour: base, colour2: mid, colour3: [12, 6, 16],
              cells: 7 + (n % 4), contrast: 1.2 + (n % 3) * 0.12,
              octaves: 3, roughness: 0.55 }),
    { veins: { amount: 0.30 + (n % 4) * 0.07, colour: glow,
               cells: 8 + n, seed: id } },
    { name: "glow", glow: { radius: 3, amount: 0.50 + (n % 3) * 0.10, colour: glow } },
    { name: "bg", tint: { colour: glow, amount: 0.10 + (n % 3) * 0.03 } },
    { cracks: { amount: 0.10, colour: [10, 4, 12], cells: 9, seed: id } },
    { relief: { strength: 0.35 + random() * 0.15, angle: d1Int(random, 0, 360) } },
    { tile: { blend: 8 } },
  ];
}

function d1JungleRock(pal: number[][], random: () => number, id: number, n: number) {
  const [base, mid] = pal;
  const glow = [190, 243, 190];
  return [
    rockPaint({ kind: "rock", colour: base, colour2: mid, colour3: [8, 12, 6],
              cells: 7 + (n % 4), contrast: 1.15 + (n % 3) * 0.12,
              octaves: 3, roughness: 0.55 }),
    { veins: { amount: 0.28 + (n % 4) * 0.07, colour: glow,
               cells: 8 + n, seed: id } },
    { name: "glow", glow: { radius: 3, amount: 0.45 + (n % 3) * 0.10, colour: glow } },
    { name: "bg", tint: { colour: glow, amount: 0.10 + (n % 3) * 0.03 } },
    { cracks: { amount: 0.10, colour: [6, 10, 4], cells: 9, seed: id } },
    { relief: { strength: 0.35 + random() * 0.15, angle: d1Int(random, 0, 360) } },
    { tile: { blend: 8 } },
  ];
}

function d1AlienBloom(pal: number[][], random: () => number, id: number, n: number) {
  const [base, mid] = pal;
  const glow = [255, 77, 255];
  return [
    rockPaint({ kind: "rock", colour: base, colour2: mid, colour3: [12, 6, 16],
              cells: 8 + (n % 4), contrast: 1.2 + (n % 3) * 0.12,
              octaves: 3, roughness: 0.55 }),
    { veins: { amount: 1.00 + (n % 3) * 0.10, colour: glow,
               cells: 9 + n, seed: id } },
    { veins: { amount: 0.65 + (n % 3) * 0.08, colour: glow,
               cells: 11 + n, seed: id + 1 } },
    { name: "glow", glow: { radius: 4, amount: 0.65 + (n % 3) * 0.10, colour: glow } },
    { name: "bg", tint: { colour: glow, amount: 0.10 + (n % 3) * 0.03 } },
    { cracks: { amount: 0.10, colour: [10, 4, 12], cells: 9, seed: id } },
    { relief: { strength: 0.35 + random() * 0.15, angle: d1Int(random, 0, 360) } },
    { tile: { blend: 8 } },
  ];
}

function d1Ops(theme: any, pal: number[][], random: () => number, id: number, n: number, ramp: number[], ramp2: number[]) {
  let ops: any[];
  switch (theme.recipe) {
    case "cobble": ops = d1Cobble(pal, random, id, n); break;
    case "crater": ops = d1Crater(pal, random, id, n); break;
    case "strata": ops = d1Strata(pal, random, id, n); break;
    case "fractured": ops = d1Fractured(pal, random, id, n); break;
    case "crystal": ops = d1Crystal(pal, random, id, n); break;
    case "crystalRgb": ops = d1CrystalRgb(pal, random, id, n); break;
    case "hull": ops = d1Hull(pal, random, id, n); break;
    case "pipe": ops = d1Pipe(pal, random, id, n); break;
    case "louver": ops = d1Louver(pal, random, id, n); break;
    case "grate": ops = d1Grate(pal, random, id, n); break;
    case "tread": ops = d1Tread(pal, random, id, n); break;
    case "rust": ops = d1Rust(pal, random, id, n); break;
    case "brightPanel": ops = d1BrightPanel(pal, random, id, n); break;
    case "techBulkhead": ops = d1TechBulkhead(pal, random, id, n); break;
    case "steelRib": ops = d1SteelRib(pal, random, id, n); break;
    case "brightConcrete": ops = d1BrightConcrete(pal, random, id, n); break;
    case "lavaRock": ops = d1LavaRock(pal, random, id, n); break;
    case "alienRock": ops = d1AlienRock(pal, random, id, n); break;
    case "alienBloom": ops = d1AlienBloom(pal, random, id, n); break;
    case "jungleRock": ops = d1JungleRock(pal, random, id, n); break;
    case "lavaFlow": ops = d1LavaFlow(pal, random, id, n); break;
    case "magmaPulse": ops = d1MagmaPulse(pal, random, id, n); break;
    default: ops = d1Fine(pal, random, id, n); break;
  }
  // The palette itself supplies the tonal depth: map the generated field
  // onto the real rock ramp instead of dithering RGB.
  const firstFill = ops[0]?.paint?.fill;
  if (theme.recipe === "crystal" && firstFill) {
    firstFill.mode = "palette";
    firstFill.palette = { start: ramp[0], length: ramp[1] };
    firstFill.palette2 = { start: ramp2[0], length: ramp2[1] };
    firstFill.split = 0.5;
  } else if (theme.recipe !== "crystalRgb" && theme.recipe !== "fractured"
      && theme.recipe !== "crater" && theme.recipe !== "lavaRock"
      && theme.recipe !== "fine" && theme.recipe !== "cobble"
      && theme.recipe !== "alienRock" && theme.recipe !== "alienBloom"
      && theme.recipe !== "jungleRock" && theme.recipe !== "grate"
      && theme.recipe !== "louver") {
    // crystalRgb, fractured and crater are deliberately RGB-leading: quantise the
    // fill directly, exactly as commit 929f18c did, so their multi-hue
    // shading survives.
    ops.push({ paletteRamp: { start: ramp[0], length: ramp[1] } });
  }
  if (theme.recipe === "lavaFlow" || theme.recipe === "magmaPulse"
      || theme.recipe === "lavaRock") {
    ops.push({ paletteShift: { start: ramp[0], length: ramp[1], step: 1,
      speed: theme.recipe === "lavaFlow" ? 0.8 + (n % 3) * 0.1
        : theme.recipe === "lavaRock" ? 0.7 + (n % 3) * 0.1
        : theme.recipe === "alienRock" ? 0.6 + (n % 3) * 0.1
        : theme.recipe === "alienBloom" ? 0.7 + (n % 3) * 0.1
        : theme.recipe === "jungleRock" ? 0.55 + (n % 3) * 0.1 : 1.0,
      direction: 1, mode: "reflect" } });
  }
  return ops;
}

export function buildRockIdeas(startId: number): any[] {
  const ideas: any[] = [];
  ROCK_THEMES.forEach((theme, themeIndex) => {
    for (let n = 0; n < 10; n++) {
      const id = startId + themeIndex * 10 + n;
      const random = mulberry32(0xD1D1D1rock ^ (id * 2246822519));
      const anyTheme = theme as any;
      const pal = anyTheme.palettes[n % anyTheme.palettes.length];
      const name = `${theme.adjectives[n % 5]} ${theme.nouns[Math.floor(n / 5) % 2]}`;
      const rampList = ROCK_RAMPS[theme.name] ?? [[48, 32]];
      const ramp = rampList[n % rampList.length];
      const ramp2 = rampList[(n + 1) % rampList.length];
      const ops = d1Ops(anyTheme, pal, random, id, n, ramp, ramp2);
      const frames = anyTheme.frames > 1 ? anyTheme.frames - (n % 3) * 2 : 1;
      const pulse = ["alienRock", "alienBloom", "jungleRock"].includes(anyTheme.recipe)
        ? [
            { path: "ops.glow.glow.amount", from: anyTheme.recipe === "alienBloom" ? 0.5 : 0.3,
              to: anyTheme.recipe === "alienBloom" ? 1.1 : 0.8,
              duration: frames, ease: "sine", pingpong: true },
            { path: "ops.bg.tint.amount", from: 0.05,
              to: anyTheme.recipe === "alienBloom" ? 0.24 : 0.18,
              duration: frames, ease: "sine", pingpong: true },
          ]
        : [];
      const manifest = {
        canvas: { width: 64, height: 64 },
        name: `${theme.name} — ${name}`,
        palette: { file: anyTheme.paletteFile ?? "grey-palette.256", bits: 6 },
        textures: { d1: { frames, seed: `${theme.name}-${name}-${id}`, ops,
                          ...(pulse.length ? { animate: pulse } : {}) } },
      };
      const family = ["fine", "cobble", "crater", "strata",
                      "fractured"].includes(anyTheme.recipe) ? "rock"
        : ["crystal", "crystalRgb"].includes(anyTheme.recipe) ? "crystal"
        : ["alienRock", "alienBloom"].includes(anyTheme.recipe) ? "alien"
        : anyTheme.recipe === "jungleRock" ? "jungle"
        : ["lavaRock", "lavaFlow", "magmaPulse"].includes(anyTheme.recipe) ? "lava"
        : "metal";
      const era = anyTheme.paletteFile ? "Metal" : "Rock";
      ideas.push({ id, name, theme: theme.name,
        description: `${family} · ${anyTheme.recipe} ${era} surface${frames > 1 ? ` · ${frames}f` : ""}`,
        manifest, source: JSON.stringify(manifest, null, 2) });
    }
  });
  return ideas;
}

