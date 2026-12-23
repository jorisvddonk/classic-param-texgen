// rock/metal mechanical surface recipe builders.

import { mulberry32 } from "./random";
import { ROCK_THEMES, ROCK_RAMPS } from "./themes";
import { ROCK_PALETTE_RGB } from "./rock-palette";
import { metalJungle, metalBrightPanel, metalTechBulkhead, metalBrightConcrete } from "./metal-recipes";

const rockColour = (index: number) => [...ROCK_PALETTE_RGB[index]];
const rockWeighted = (items: [number, number][]): any[] =>
  items.map(([index, weight]) =>
    weight === 1 ? rockColour(index) : { colour: rockColour(index), weight });

function rockShade(colour: number[], delta: number): number[] {
  return colour.map((v) => Math.max(0, Math.min(255, Math.round(v + delta))));
}

function rockPaint(fill: any, shape: any = { kind: "whole" }, extra: any = {}) {
  return { paint: { shape, fill, ...extra } };
}

function d1Int(random: () => number, lo: number, hi: number) {
  return lo + Math.floor(random() * (hi - lo + 1));
}

function d1Fine(id: number, n: number) {
  if (n === 0 || n === 1) { // classic fine_01 / fine_02: streaked fine flat rock twins
    const weights: [number, number][] = n === 0
      ? [[69, 1], [68, 2], [67, 7], [66, 15], [65, 25], [64, 29],
         [63, 26], [62, 17], [60, 10], [59, 4], [58, 1], [57, 1]]
      : [[90, 1], [89, 4], [88, 14], [87, 29], [86, 16], [85, 17],
         [84, 4], [83, 1]];
    return [
      rockPaint({ kind: "mottle", seed: 101, colours: rockWeighted(weights),
                cells: 7, octaves: 3, roughness: 0.55,
                contrast: n === 0 ? 1.8 : 1.65, stretch: 1.9, angle: 90,
                dither: 0.015 }),
      { grain: { amount: 0.015, seed: 1001 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 2) {         // classic fine_03: charcoal rock with cherry flecks
    return [
      rockPaint({ kind: "mottle", seed: 3762056464,
                colours: rockWeighted([[5, 4], [16, 10], [18, 1], [73, 20], [68, 1]]),
                cells: 5, octaves: 3, roughness: 0.55, contrast: 1.5,
                dither: 0.16 }),
      { speckle: { amount: 0.024, scale: 2, light: rockColour(138),
                   dark: rockColour(16), seed: 1004 } },
      { speckle: { amount: 0.008, scale: 2, light: rockColour(213),
                   dark: rockColour(5), seed: 1005 } },
      { grain: { amount: 0.022, seed: 1006 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 3) {         // classic fine_04: blue / dark slate camo patches
    return [
      rockPaint({ kind: "mottle", seed: 996780711,
                colours: rockWeighted([[228, 6], [16, 5], [18, 2], [217, 7], [216, 1]]),
                cells: 8, octaves: 3, roughness: 0.45, contrast: 2.4,
                dither: 0.008 }),
      { grain: { amount: 0.015, seed: 1022 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 4) {         // classic fine_05: vertical bright-band gradient
    return [
      rockPaint({ kind: "profile", stops: [
        [0.0, rockColour(65)], [0.12, rockColour(63)], [0.19, rockColour(61)],
        [0.26, rockColour(59)], [0.32, rockColour(58)], [0.38, rockColour(56)],
        [0.44, rockColour(55)], [0.5, rockColour(54)], [0.56, rockColour(55)],
        [0.62, rockColour(56)], [0.68, rockColour(58)], [0.74, rockColour(59)],
        [0.81, rockColour(61)], [0.88, rockColour(63)], [1.0, rockColour(65)],
      ] }),
      { grain: { amount: 0.006, seed: 1042 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 5) {         // classic fine_06: rust / olive mottled rock face
    return [
      rockPaint({ kind: "rockFace", seed: 1074, cells: 7, scale: 1,
                seam: 0, warp: 0.5, contrast: 1.35, roughness: 0.55,
                jitter: 0.85, crack: 0, facet: 0.25,
                colours: rockWeighted([[3, 1], [31, 2], [5, 2], [73, 1],
                                     [74, 1], [139, 2], [138, 4], [213, 2],
                                     [137, 5], [253, 7], [171, 2], [169, 2]]),
                colour3: rockColour(5) }),
      { erode: { amount: 0.14, scale: 3, seed: 174 } },
      { speckle: { amount: 0.025, scale: 2, light: rockColour(169),
                   dark: rockColour(5), seed: 175 } },
      { grain: { amount: 0.04, seed: 176 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 6) {         // classic fine_07: wavy slate marble
    return [
      rockPaint({ kind: "marble", seed: 1719772101,
                colour: rockColour(67), colour2: rockColour(64),
                colour3: rockColour(18), cells: 4, octaves: 3,
                roughness: 0.6, warp: 1.2 }),
      { grain: { amount: 0.02, seed: 1113 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 7) {         // classic fine_08: pale squiggly cell/maze rock
    return [
      rockPaint({ kind: "cobbles", seed: 1162, cells: 8, seam: 0.10,
                jitter: 0.9, warp: 3.0, contrast: 0.08,
                colours: rockWeighted([[60, 6], [59, 5], [58, 4], [61, 3],
                                     [63, 2], [62, 1], [57, 1]]),
                colour3: rockColour(66) }),
      { soften: { amount: 0.15, passes: 1 } },
      { grain: { amount: 0.015, seed: 1163 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 8) {         // classic fine_09: moss green speckled mottle
    return [
      rockPaint({ kind: "mottle", seed: 2376382633,
                colours: rockWeighted([[1, 1], [2, 2], [33, 1], [150, 1],
                                     [149, 2], [244, 2], [243, 6], [242, 8],
                                     [148, 3], [241, 5], [147, 3], [138, 1]]),
                cells: 5, octaves: 3, roughness: 0.55, contrast: 1.9,
                dither: 0.08 }),
      { speckle: { amount: 0.018, scale: 2, light: rockColour(147),
                   dark: rockColour(244), seed: 1217 } },
      { grain: { amount: 0.03, seed: 1218 } },
      { tile: { blend: 8 } },
    ];
  }
  // classic fine_10: dark olive/brown scoria chunk rock face
  return [
    rockPaint({ kind: "rockFace", seed: 1239, cells: 8, scale: 1,
              seam: 0.09, warp: 0.9, contrast: 2.2, roughness: 0.55,
              jitter: 0.9, crack: 0, facet: 0.9,
              colours: rockWeighted([[140, 2], [131, 1], [229, 1], [180, 1],
                                   [130, 3], [139, 4], [138, 7], [34, 1],
                                   [214, 1], [137, 7], [128, 3], [129, 2]]),
              colour3: rockColour(140) }),
    { erode: { amount: 0.10, scale: 3, seed: 1240 } },
    { speckle: { amount: 0.015, scale: 2, light: rockColour(137),
                 dark: rockColour(140), seed: 1241 } },
    { grain: { amount: 0.03, seed: 1242 } },
    { tile: { blend: 8 } },
  ];
}

function d1Cobble(id: number, n: number) {
  if (n === 0) {         // classic cobble_01: rounded grey cobbles
    return [
      rockPaint({ kind: "cobbles", seed: 1301, cells: 11, seam: 0.16,
                jitter: 0.85, warp: 0.42, contrast: 1.6,
                colours: rockWeighted([[66, 4], [65, 3], [64, 3], [68, 2], [62, 1]]),
                colour3: rockColour(72) }),
      { grain: { amount: 0.03, seed: id } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 1) {         // classic cobble_02: pale mined rock face with rust flecks
    return [
      rockPaint({ kind: "rockFace", seed: 641, cells: 14, scale: 1,
                seam: 0.085, warp: 0.65, contrast: 0.95,
                roughness: 0.55, jitter: 0.85, crack: 0.006, facet: 0.25,
                colours: rockWeighted([[65, 4], [66, 3], [59, 3], [60, 3],
                                     [62, 2], [61, 2], [64, 1], [67, 1], [69, 1]]),
                colour3: rockColour(8) }),
      { erode: { amount: 0.12, scale: 3, seed: id } },
      { speckle: { amount: 0.006, scale: 2, light: [235, 65, 15],
                   dark: rockColour(69), seed: id + 1 } },
      { grain: { amount: 0.05, seed: id + 2 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 2) {         // classic cobble_03: soft worn grey-green cobbles
    return [
      rockPaint({ kind: "cobbles", seed: 701, cells: 15, seam: 0.11,
                jitter: 0.8, warp: 0.85, contrast: 0.72,
                colours: rockWeighted([[65, 4], [66, 3], [64, 3], [24, 2],
                                     [62, 2], [67, 1], [61, 2]]),
                colour3: rockColour(24) }),
      { soften: { amount: 0.5, passes: 1 } },
      { grain: { amount: 0.012, seed: id } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 3) {         // classic cobble_04: red palette twin of cobble_01
    return [
      rockPaint({ kind: "cobbles", seed: 1301, cells: 11, seam: 0.16,
                jitter: 0.85, warp: 0.42, contrast: 1.28,
                colours: rockWeighted([[204, 3], [203, 3], [202, 3],
                                     [201, 2], [200, 2]]),
                colour3: rockColour(132) }),
      { grain: { amount: 0.03, seed: id } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 4) {         // classic cobble_05: red rock with grey marble inclusions
    return [
      rockPaint({ kind: "rockFace", seed: 8300, cells: 10, scale: 1,
                seam: 0.085, warp: 0.65, contrast: 1.0,
                roughness: 0.55, jitter: 0.85, crack: 0, facet: 0.25,
                colours: rockWeighted([[202, 4], [201, 4], [200, 3],
                                     [203, 2], [172, 1], [199, 1]]),
                colours2: rockWeighted([[18, 4], [71, 4], [68, 3],
                                      [16, 2], [14, 2]]),
                split: 0.515, accent: rockColour(137), colour3: rockColour(131) }),
      { oxide: { amount: 0.12, colour: rockColour(138), scale: 7, seed: id } },
      { speckle: { amount: 0.02, scale: 2, light: rockColour(137),
                   dark: rockColour(131), seed: id + 1 } },
      { grain: { amount: 0.04, seed: id + 2 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 5) {         // classic cobble_06: dark olive/brown brickwork
    return [
      rockPaint({ kind: "masonry", seed: 971, cells: 16, scale: 1,
                roughness: 0.08, joint: 1,
                colours: rockWeighted([[139, 7], [138, 2], [131, 1]]),
                colours2: rockWeighted([[213, 5], [172, 2], [173, 2], [131, 2]]),
                split: 0.56, colour3: rockColour(18) }),
      { oxide: { amount: 0.4, colour: rockColour(172), scale: 5, seed: id } },
      { oxide: { amount: 0.25, colour: rockColour(213), scale: 4, seed: id + 1 } },
      { stains: { count: 6, size: 10, colour: rockColour(213),
                  amount: 0.5, seed: id + 2 } },
      { stains: { count: 4, size: 9, colour: rockColour(172),
                  amount: 0.35, seed: id + 3 } },
      { speckle: { amount: 0.14, scale: 2, light: rockColour(137),
                   dark: rockColour(139), seed: id + 4 } },
      { speckle: { amount: 0.08, scale: 2, light: rockColour(172),
                   dark: rockColour(213), seed: id + 5 } },
      { erode: { amount: 0.25, scale: 3, seed: id + 6 } },
      { grain: { amount: 0.06, seed: id + 7 } },
      { relief: { strength: 0.18, angle: 45 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 6) {         // classic cobble_07: irregular dark slate flagstones
    return [
      rockPaint({ kind: "masonry", seed: 1001, cells: 17, scale: 1,
                roughness: 0.9, joint: 2,
                colours: rockWeighted([[41, 5], [77, 4], [31, 3],
                                     [72, 2], [69, 1], [66, 1]]),
                colour3: rockColour(63) }),
      { oxide: { amount: 0.18, colour: rockColour(172), scale: 6, seed: id } },
      { stains: { count: 5, size: 10, colour: [8, 10, 20],
                  amount: 0.4, seed: id + 1 } },
      { stains: { count: 4, size: 9, colour: [16, 16, 44],
                  amount: 0.35, seed: id + 2 } },
      { speckle: { amount: 0.16, scale: 2, light: rockColour(137),
                   dark: rockColour(72), seed: id + 3 } },
      { speckle: { amount: 0.12, scale: 2, light: rockColour(172),
                   dark: rockColour(14), seed: id + 4 } },
      { erode: { amount: 0.22, scale: 3, seed: id + 5 } },
      { grain: { amount: 0.06, seed: id + 6 } },
      { relief: { strength: 0.18, angle: 45 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 7) {         // classic cobble_08: angular grey cobble blocks
    return [
      rockPaint({ kind: "cobbles", seed: 1171, cells: 11, seam: 0.14,
                jitter: 0.9, warp: 0.05, contrast: 1.15,
                colours: rockWeighted([[63, 4], [64, 4], [62, 3],
                                     [65, 2], [61, 2]]),
                colour3: rockColour(8) }),
      { grain: { amount: 0.045, seed: id } },
      { relief: { strength: 0.12, angle: 45 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 8) {         // classic cobble_09: muted maroon cobbles
    return [
      rockPaint({ kind: "cobbles", seed: 1491, cells: 10, seam: 0.16,
                jitter: 0.9, warp: 0.55, contrast: 0.75,
                colours: rockWeighted([[125, 5], [126, 4], [127, 4], [19, 5],
                                     [227, 3], [128, 1], [129, 1]]),
                colour3: rockColour(32) }),
      { grain: { amount: 0.04, seed: id } },
      { tile: { blend: 8 } },
    ];
  }
  // classic cobble_10: moss green cobbles
  return [
    rockPaint({ kind: "cobbles", seed: 2621, cells: 10, seam: 0.14,
              jitter: 0.85, warp: 0.55, contrast: 0.45,
              colours: rockWeighted([[147, 4], [146, 5], [240, 4],
                                   [148, 2], [239, 1], [149, 1]]),
              colour3: rockColour(163) }),
    { grain: { amount: 0.03, seed: id } },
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

function d1Strata(id: number, n: number) {
  if (n === 0) {         // classic strata_01: dark grey horizontal bedded gradient
    return [
      rockPaint({ kind: "profile", stops: [
        [0.0, rockColour(18)], [0.06, rockColour(69)], [0.12, rockColour(68)],
        [0.17, rockColour(67)], [0.22, rockColour(66)], [0.28, rockColour(65)],
        [0.33, rockColour(64)], [0.38, rockColour(63)], [0.43, rockColour(62)],
        [0.46, rockColour(61)], [0.5, rockColour(59)], [0.54, rockColour(60)],
        [0.59, rockColour(61)], [0.64, rockColour(62)], [0.69, rockColour(63)],
        [0.75, rockColour(64)], [0.8, rockColour(65)], [0.86, rockColour(66)],
        [0.91, rockColour(67)], [0.95, rockColour(69)], [1.0, rockColour(18)],
      ] }),
      { grain: { amount: 0.07, seed: 1043 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 1) {         // classic strata_02: dark grey vertically fluted shale
    return [
      rockPaint({ kind: "mottle", seed: 1060, angle: 0, stretch: 2.0,
                cells: 4, octaves: 2, roughness: 0.6, contrast: 1.3,
                dither: 0.22,
                colours: rockWeighted([[5, 1], [74, 2], [3, 1], [73, 4],
                                     [14, 6], [67, 7], [72, 9], [68, 12],
                                     [69, 18], [16, 20], [18, 26]]) }),
      { striate: { amount: 2.5, period: 2, angle: 0, scale: 0.8,
                   contrast: 1.0, seed: 1061 } },
      { grain: { amount: 0.015, seed: 1062 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 2) {         // classic strata_03: cracked grey slab rock with rust flecks
    return [
      rockPaint({ kind: "mottle", seed: 1065, angle: 22, stretch: 1.5,
                cells: 3, octaves: 3, roughness: 0.55, contrast: 2.1,
                dither: 0.05,
                colours: rockWeighted([[18, 2], [16, 1], [63, 1], [64, 2],
                                     [65, 4], [66, 14], [67, 13], [68, 12],
                                     [69, 11], [24, 1], [25, 1], [62, 1]]) }),
      { striate: { amount: 5, period: 22, angle: 25, scale: 1.3,
                   contrast: 1.2, seed: 1066 } },
      { speckle: { amount: 0.004, scale: 2, light: rockColour(169),
                   dark: rockColour(136), seed: 1067 } },
      { grain: { amount: 0.015, seed: 1068 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 3) {         // classic strata_04: rust / blue-grey camo strata patches
    return [
      rockPaint({ kind: "rockFace", seed: 1134, cells: 8, scale: 1,
                seam: 0, warp: 0.8, contrast: 1.15, roughness: 0.55,
                jitter: 0.9, crack: 0, facet: 0,
                colours: rockWeighted([[171, 11], [170, 5], [169, 5],
                                     [212, 4], [172, 3], [173, 2], [204, 3],
                                     [138, 4], [137, 2], [252, 1]]),
                colours2: rockWeighted([[18, 3], [72, 2], [14, 1], [16, 2],
                                      [68, 2], [137, 2]]),
                split: 0.49, accent: rockColour(138), colour3: rockColour(138) }),
      { erode: { amount: 0.05, scale: 3, seed: 1135 } },
      { speckle: { amount: 0.035, scale: 2, light: rockColour(170),
                   dark: rockColour(204), seed: 1136 } },
      { speckle: { amount: 0.02, scale: 2, light: rockColour(137),
                   dark: rockColour(35), seed: 1137 } },
      { grain: { amount: 0.02, seed: 1138 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 4) {         // classic strata_05: dark olive vertical wispy strata
    return [
      rockPaint({ kind: "mottle", seed: 1139, angle: 0, stretch: 2.4,
                cells: 3, octaves: 2, roughness: 0.6, contrast: 1.4,
                dither: 0.2,
                colours: rockWeighted([[130, 1], [34, 1], [35, 1], [139, 1],
                                     [129, 2], [138, 4], [19, 4], [136, 1],
                                     [128, 7], [126, 11], [127, 13], [137, 26]]) }),
      { striate: { amount: 3, period: 2, angle: 0, scale: 0.9,
                   contrast: 1.0, seed: 1140 } },
      { grain: { amount: 0.018, seed: 1141 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 5) {         // classic strata_06: olive vertically fissured strata
    return [
      rockPaint({ kind: "mottle", seed: 1155, angle: 5, stretch: 2.6,
                cells: 5, octaves: 3, roughness: 0.65, contrast: 2.0,
                dither: 0.12,
                colours: rockWeighted([[0, 1], [140, 1], [139, 4], [138, 7],
                                     [180, 2], [131, 2], [179, 5], [137, 13],
                                     [136, 18], [135, 14], [134, 4], [126, 1],
                                     [213, 1]]) }),
      { erode: { amount: 0.1, scale: 3, seed: 1156 } },
      { speckle: { amount: 0.012, scale: 2, light: rockColour(134),
                   dark: rockColour(213), seed: 1157 } },
      { grain: { amount: 0.025, seed: 1158 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 6) {         // classic strata_07: pale fibrous striated strata
    return [
      rockPaint({ kind: "mottle", seed: 1156, angle: 0, stretch: 3.2,
                cells: 5, octaves: 3, roughness: 0.65, contrast: 1.7,
                dither: 0.12,
                colours: rockWeighted([[139, 2], [138, 13], [137, 48],
                                     [136, 118], [135, 136], [134, 57],
                                     [252, 12], [179, 6], [212, 4], [213, 4],
                                     [253, 2], [126, 1], [121, 2], [124, 1],
                                     [169, 1], [167, 1], [168, 1], [131, 1],
                                     [132, 1]]) }),
      { warp: { amount: 3, scale: 4, seed: 1157 } },
      { striate: { amount: 5, period: 5, angle: 0, scale: 0.8,
                   contrast: 1.35, seed: 1158 } },
      { erode: { amount: 0.1, scale: 3, seed: 1159 } },
      { speckle: { amount: 0.012, scale: 2, light: rockColour(252),
                   dark: rockColour(212), seed: 1160 } },
      { grain: { amount: 0.02, seed: 1161 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 7) {         // classic strata_08: blue slate with green mineral seams
    return [
      rockPaint({ kind: "rockFace", seed: 1207, cells: 5, scale: 1,
                seam: 0, warp: 0.9, contrast: 0.35, roughness: 0.55,
                jitter: 0.9, crack: 0, facet: 0,
                colours: rockWeighted([[9, 1], [27, 2], [26, 4], [17, 16],
                                     [22, 15], [20, 3], [218, 1], [217, 1]]),
                colours2: rockWeighted([[24, 4], [62, 4], [61, 4], [63, 4],
                                      [59, 2], [57, 2], [54, 1], [143, 4],
                                      [144, 4], [240, 2], [241, 1]]),
                split: 0.54, accent: rockColour(143), colour3: rockColour(27) }),
      { erode: { amount: 0.05, scale: 3, seed: 1208 } },
      { speckle: { amount: 0.02, scale: 2, light: rockColour(143),
                   dark: rockColour(27), seed: 1209 } },
      { grain: { amount: 0.025, seed: 1210 } },
      { tile: { blend: 8 } },
    ];
  }
  if (n === 8) {         // classic strata_09: smooth dark slate with faint diagonal seam
    return [
      rockPaint({ kind: "mottle", seed: 1223, angle: 55, stretch: 1.4,
                cells: 6, octaves: 2, roughness: 0.55, contrast: 1.4,
                dither: 0.02,
                colours: rockWeighted([[35, 50], [228, 20], [1, 196],
                                     [15, 27], [72, 576], [71, 215],
                                     [227, 1042], [18, 766], [19, 252],
                                     [69, 525], [68, 99], [226, 166],
                                     [67, 108], [225, 10]]) }),
      { striate: { amount: 1.2, period: 26, angle: 65, scale: 1.2,
                   contrast: 1.0, seed: 1224 } },
      { grain: { amount: 0.012, seed: 1225 } },
      { tile: { blend: 8 } },
    ];
  }
  // classic strata_10: yellow-olive ragged horizontal layered strata
  return [
    rockPaint({ kind: "flat", colour: rockColour(177) }),
    rockPaint({ kind: "flat", colour: rockColour(178) },
            { kind: "stripes", rect: [0, 0, 64, 64], spacing: 16,
              thickness: 55, angle: 90 }),
    { warp: { amount: 10, scale: 5, seed: 1265 } },
    { erode: { amount: 0.15, scale: 3, seed: 1266 } },
    { speckle: { amount: 0.006, scale: 2, light: rockColour(176),
                 dark: rockColour(179), seed: 1267 } },
    { grain: { amount: 0.004, seed: 1268 } },
    { tile: { blend: 8 } },
  ];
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

function d1Impact(pal: number[][], random: () => number, id: number, n: number) {
  const [base, mid, dark] = pal;
  const baseFill: any[] = [
    { kind: "concrete", colour: rockShade(base, -10), colour2: rockShade(mid, 8),
      colour3: rockShade(dark, 14), cells: 8 },
    { kind: "steel", colour: rockShade(base, -18), colour2: rockShade(mid, 12),
      colour3: dark, cells: 7 },
    { kind: "concrete", colour: base, colour2: mid, colour3: dark, cells: 9 },
    { kind: "concrete", colour: rockShade(base, -6), colour2: mid,
      colour3: rockShade(dark, 10), cells: 7 },
    { kind: "brushedMetal", colour: rockShade(base, -10), cells: 7,
      contrast: 0.8, seed: id + 3 },
    { kind: "rockFace", seed: id + 5, cells: 9, scale: 1, seam: 0.03,
      warp: 0.6, contrast: 1.0, roughness: 0.55, jitter: 0.85,
      facet: 0.25, colours: [rockShade(base, -12), base, rockShade(mid, 6)],
      colour3: dark },
    { kind: "rust", colour: rockShade(base, -12), colour2: mid,
      colour3: rockShade(dark, 18), cells: 7 },
    { kind: "brushedMetal", colour: rockShade(base, 2), cells: 6,
      contrast: 0.9, seed: id + 11 },
    { kind: "masonry", cells: 12, scale: 1, joint: 1, roughness: 0.12,
      colours: [base, mid], colour3: dark },
    { kind: "concrete", colour: rockShade(base, -18), colour2: rockShade(mid, -4),
      colour3: dark, cells: 6 },
  ];
  const specs: any[] = [
    { count: 4, size: 4.5, colour: dark, rim: rockShade(mid, 18), dirt: rockShade(dark, 12),
      scorch: 0.30, core: 0.85, splat: 0.65, pits: 0.45, cracks: 0.32,
      chipped: 0.25, spread: 2.0, angle: 0 },
    { count: 3, size: 10, colour: rockShade(dark, -4), rim: rockShade(mid, 4),
      dirt: [38, 32, 27], scorch: 0.95, core: 0.22, splat: 0.08, pits: 0.32,
      cracks: 0.06, chipped: 0.08, spread: 2.5, angle: 15 },
    { count: 3, size: 8, colour: rockShade(dark, 8), rim: rockShade(mid, 22),
      dirt: rockShade(dark, 22), scorch: 0.34, core: 0.52, splat: 0.12,
      pits: 0.95, cracks: 0.55, chipped: 0.95, spread: 2.3, angle: -10 },
    { count: 1, size: 14, colour: rockShade(dark, 6), rim: rockShade(mid, 20),
      dirt: rockShade(dark, 26), scorch: 0.82, core: 0.96, splat: 0.55,
      pits: 0.62, cracks: 0.72, chipped: 0.82, spread: 2.05, angle: 35 },
    { count: 2, size: 9, colour: rockShade(dark, -6), rim: rockShade(mid, 8),
      dirt: rockShade(dark, 10), scorch: 0.68, core: 0.80, splat: 0.55,
      pits: 0.50, cracks: 0.40, chipped: 0.55, spread: 2.2, angle: 250 },
    { count: 3, size: 6.5, colour: dark, rim: rockShade(mid, 12),
      dirt: rockShade(dark, 16), scorch: 0.30, core: 0.72, splat: 0.22,
      pits: 0.82, cracks: 0.52, chipped: 0.72, spread: 2.25, angle: 80 },
    { count: 2, size: 10, colour: [35, 18, 10], rim: rockShade(mid, 12),
      dirt: [54, 30, 16], scorch: 0.88, core: 0.45, splat: 0.30, pits: 0.45,
      cracks: 0.35, chipped: 0.32, spread: 2.45, angle: 100 },
    { count: 5, size: 3.5, colour: rockShade(dark, -4), rim: rockShade(mid, 16),
      dirt: rockShade(dark, 18), scorch: 0.42, core: 0.82, splat: 0.25,
      pits: 0.55, cracks: 0.28, chipped: 0.48, spread: 2.15, angle: 0 },
    { count: 3, size: 7.2, colour: rockShade(dark, 4), rim: rockShade(mid, 18),
      dirt: rockShade(dark, 12), scorch: 0.50, core: 0.68, splat: 0.34,
      pits: 0.60, cracks: 0.42, chipped: 0.68, spread: 2.35, angle: 130 },
    { count: 2, size: 11, colour: dark, rim: rockShade(mid, 20),
      dirt: rockShade(dark, 18), scorch: 0.72, core: 0.88, splat: 0.72,
      pits: 0.58, cracks: 0.48, chipped: 0.62, spread: 2.2, angle: 210 },
  ];
  return [
    rockPaint(baseFill[n]),
    { grain: { amount: 0.015 + (n % 4) * 0.004, seed: id + 1 } },
    { impact: { ...specs[n], wrap: true, seed: id + 77 } },
    { tile: { blend: 8 } },
  ];
}

function d1Ops(theme: any, pal: any, random: () => number, id: number, n: number, ramp: number[], ramp2: number[]) {
  let ops: any[];
  switch (theme.recipe) {
    case "cobble": ops = d1Cobble(id, n); break;
    case "crater": ops = d1Crater(pal, random, id, n); break;
    case "strata": ops = d1Strata(id, n); break;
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
    case "fine": ops = d1Fine(id, n); break;
    case "impact": ops = d1Impact(pal, random, id, n); break;
    case "metalJungle": ops = metalJungle(id, n); break;
    case "metalBrightPanel": ops = metalBrightPanel(id, n); break;
    case "metalTechBulkhead": ops = metalTechBulkhead(id, n); break;
    case "metalBrightConcrete": ops = metalBrightConcrete(id, n); break;
    default: ops = d1Fine(id, n); break;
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
      && theme.recipe !== "strata"
      && theme.recipe !== "metalJungle" && theme.recipe !== "metalBrightPanel"
      && theme.recipe !== "metalTechBulkhead" && theme.recipe !== "metalBrightConcrete"
      && theme.recipe !== "impact"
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
      const anyTheme = theme as any;
      const legacy = theme.name === "Jungle Rock";
      const opsId = legacy ? 1810 + n : id;
      const random = mulberry32(0xD1D1D1rock ^ (opsId * 2246822519));
      const pal = anyTheme.palettes
        ? anyTheme.palettes[n % anyTheme.palettes.length] : null;
      const name = anyTheme.names
        ? anyTheme.names[n]
        : `${theme.adjectives[n % theme.adjectives.length]} `
          + `${theme.nouns[Math.floor(n / 5) % 2]}`;
      const rampList = ROCK_RAMPS[theme.name] ?? [[48, 32]];
      const ramp = rampList[n % rampList.length];
      const ramp2 = rampList[(n + 1) % rampList.length];
      const ops = d1Ops(anyTheme, pal, random, opsId, n, ramp, ramp2);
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
      const manifestTheme = legacy ? "Jungle Rock Slabs" : theme.name;
      const manifestSeed = legacy ? `${manifestTheme}-${name}-${opsId}` : `${theme.name}-${name}-${id}`;
      const manifest = {
        canvas: { width: 64, height: 64 },
        name: `${manifestTheme} — ${name}`,
        palette: { file: anyTheme.paletteFile ?? "grey-palette.256", bits: 6 },
        textures: { d1: { frames, seed: manifestSeed, ops,
                          ...(pulse.length ? { animate: pulse } : {}) } },
      };
      const family = ["fine", "cobble", "crater", "strata",
                      "fractured", "metalJungle"].includes(anyTheme.recipe) ? "rock"
        : ["crystal", "crystalRgb"].includes(anyTheme.recipe) ? "crystal"
        : ["alienRock", "alienBloom"].includes(anyTheme.recipe) ? "alien"
        : anyTheme.recipe === "jungleRock" ? "jungle"
        : ["lavaRock", "lavaFlow", "magmaPulse"].includes(anyTheme.recipe) ? "lava"
        : "metal";
      const era = anyTheme.paletteFile ? "Metal" : "Rock";
      const cobbleOgs = ["cobble_01", "cobble_02", "cobble_03", "cobble_04", "cobble_05",
                         "cobble_06", "cobble_07", "cobble_08", "cobble_09", "cobble_10"];
      const fineOgs = ["fine_01", "fine_02", "fine_03", "fine_04", "fine_05",
                       "fine_06", "fine_07", "fine_08", "fine_09", "fine_10"];
      const strataOgs = ["strata_01", "strata_02", "strata_03", "strata_04", "strata_05",
                         "strata_06", "strata_07", "strata_08", "strata_09", "strata_10"];
      const metalJungleOgs = ["jungle_01", "jungle_02", "jungle_03", "jungle_04", "jungle_05",
                           "jungle_06", "jungle_07", "jungle_08", "jungle_09", "jungle_10"];
      const d2PanelOgs = ["panel_01", "panel_02", "panel_03", "panel_04", "panel_05",
                          "panel_06", "panel_07", "panel_08", "panel_09", "panel_10"];
      const d2BulkheadOgs = ["bulkhead_01", "bulkhead_02", "bulkhead_03", "bulkhead_04", "bulkhead_05",
                             "bulkhead_06", "bulkhead_07", "bulkhead_08", "bulkhead_09", "bulkhead_10"];
      const d2ConcreteOgs = ["concrete_01", "concrete_02", "concrete_03", "concrete_04", "concrete_05",
                             "concrete_06", "concrete_07", "concrete_08", "concrete_09", "concrete_10"];
      const description = anyTheme.recipe === "cobble"
        ? `rock · cobble rock · classic ${cobbleOgs[n]}`
        : anyTheme.recipe === "fine"
          ? `rock · fine rock · classic ${fineOgs[n]}`
          : anyTheme.recipe === "strata"
            ? `rock · strata rock · classic ${strataOgs[n]}`
            : anyTheme.recipe === "metalJungle"
              ? `rock · metal jungle · classic ${metalJungleOgs[n]}`
              : anyTheme.recipe === "metalBrightPanel"
                ? `metal · metal panel · classic ${d2PanelOgs[n]}`
                : anyTheme.recipe === "metalTechBulkhead"
                  ? `metal · metal bulkhead · classic ${d2BulkheadOgs[n]}`
                  : anyTheme.recipe === "metalBrightConcrete"
                    ? `metal · metal concrete · classic ${d2ConcreteOgs[n]}`
                    : anyTheme.recipe === "impact"
                      ? `wall · impact rock · ${["shot pocks", "soot scorch", "chipped spall", "blast crater", "dark bulkhead", "pitted rock", "rust blast", "steel pocks", "brick spall", "floor blast debris"][n]}`
                      : `${family} · ${anyTheme.recipe} ${era} surface${frames > 1 ? ` · ${frames}f` : ""}`;
      ideas.push({ id, name, theme: theme.name, description,
        manifest, source: JSON.stringify(manifest, null, 2) });
    }
  });
  return ideas;
}

