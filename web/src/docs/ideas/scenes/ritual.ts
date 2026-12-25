import {
  S, P, shape, box, C, fill, edge, band, glass, mask,
  ledRow, dots, grainOp, glowOp, paletteCycle, term,
} from "./kit";
import type { Scene, RGB } from "./kit";

const night: RGB = [12, 4, 0];
const bg: RGB = [20, 4, 8];
const deep: RGB = [40, 4, 8];
const darkRed: RGB = [85, 0, 0];
const blood: RGB = [113, 4, 4];
const bloodHi: RGB = [150, 12, 0];
const red: RGB = [190, 4, 0];
const hot: RGB = [243, 8, 0];
const coral: RGB = [255, 97, 81];
const bone: RGB = [215, 198, 190];
const boneHi: RGB = [239, 223, 215];
const boneDark: RGB = [150, 130, 121];
const stone: RGB = [53, 45, 57];
const stoneHi: RGB = [113, 109, 105];
const iron: RGB = [77, 81, 85];
const ironHi: RGB = [146, 150, 154];
const flame: RGB = [251, 239, 105];
const fire: RGB = [255, 178, 73];
const ember: RGB = [255, 97, 4];
const violet: RGB = [73, 49, 93];

const candle = (x: number, y: number, w: number, h: number, wax: RGB = bone) => [
  box(x, y, w, h, wax, {
    border: edge(night, boneHi, "bevel", 1),
    trim: [band("in", 1, blood, bloodHi, night, "ridge")],
  }),
  mask([[x + 1, y - 2, x + 2, y]], boneDark),
  P(shape("diamond", x + (w >> 1) - 2, y - 6, 4, 5), flatC(flame),
    { border: edge(ember, flame, "glow", 1) }),
];
const flatC = (c: RGB) => ({ kind: "flat", colour: c });
const moonAt = (x: number, y: number, d: number, c: RGB = coral) =>
  P(shape("round", x, y, d, d, { radius: Math.floor(d / 2) }),
    fill("radial", c, darkRed, { contrast: 1.3 }),
    { border: edge(bg, red, "bevel", 2) });

export function ritualScenes(): Scene[] {
  return [
    S("Blood Moon Altar", "stone altar beneath a huge blood moon · candles and chalice · 6f", 6, [
      box(0, 0, 64, 64, night), dots([[5, 6], [58, 5], [7, 22], [55, 19], [3, 36], [60, 34], [11, 12], [50, 29]], boneDark, 1), moonAt(14, 4, 36),
      mask([[22, 12, 28, 14], [34, 20, 42, 24], [20, 25, 26, 30], [38, 10, 44, 12]], darkRed),
      P({ kind: "polygon", points: [[0, 42], [10, 37], [22, 41], [36, 34], [50, 40], [64, 36], [64, 64], [0, 64]] }, fill("noise", stone, night, { cells: 4, contrast: 1.2 }), { border: edge(night, stoneHi, "bevel", 1) }),
      box(12, 39, 40, 5, stoneHi, { border: edge(night, boneDark, "raised", 2) }),
      box(16, 44, 32, 11, stone, { border: edge(night, stoneHi, "raised", 2), trim: [band("in", 1, blood, coral, night, "ridge")], }),
      mask([[20, 47, 22, 51], [26, 47, 28, 51], [36, 47, 38, 51], [42, 47, 44, 51]], blood),
      P(shape("round", 27, 29, 10, 9, { radius: 4 }), flatC(bone), { border: edge(night, boneHi, "raised", 2), trim: [band("in", 1, blood, coral, night, "ridge")] }), box(31, 38, 2, 4, boneDark),
      P(shape("ellipse", 25, 41, 14, 4), flatC(boneDark), { border: edge(night, boneHi, "bevel", 1) }), P(shape("ellipse", 29, 30, 6, 3), flatC(hot)), ...candle(17, 30, 4, 9), ...candle(43, 30, 4, 9),
      glowOp(3, 0.28, red), paletteCycle([[14, 4, 50, 40]], 0.4, "pingpong"), grainOp(0.02),
    ]),
    S("Crimson Grimoire", "open spell book on a stone desk · runes, quill and candle · 5f", 5, [
      box(0, 0, 64, 64, bg), box(0, 48, 64, 16, stone, { border: edge(night, stoneHi, "groove", 2) }), mask([[4, 53, 60, 54], [4, 57, 60, 58]], night),
      P({ kind: "polygon", points: [[5, 29], [31, 24], [31, 49], [5, 54]] }, fill("gradient", boneHi, boneDark, { angle: 90 }), { border: edge(night, boneHi, "raised", 2) }),
      P({ kind: "polygon", points: [[33, 24], [59, 29], [59, 54], [33, 49]] }, fill("gradient", boneHi, boneDark, { angle: 90 }), { border: edge(night, boneHi, "raised", 2) }),
      box(31, 23, 2, 27, blood, { border: edge(night, coral, "bevel", 1) }), mask([[9, 32, 27, 34], [9, 37, 24, 39], [9, 42, 26, 44], [37, 33, 55, 35], [37, 38, 52, 40], [37, 43, 54, 45]], blood),
      P(shape("ring", 13, 30, 14, 14, { thickness: 2 }), red, { border: edge(night, coral, "bevel", 1) }), P(shape("star", 16, 33, 8, 8, { teeth: 5, depth: 45 }), hot),
      mask([[34, 50, 38, 60], [37, 50, 40, 58]], red),
      P({ kind: "polygon", points: [[44, 19], [52, 8], [57, 12], [49, 22]] }, fill("gradient", boneHi, boneDark, { angle: 30 }), { border: edge(night, boneHi, "bevel", 1) }), box(55, 22, 2, 7, boneDark),
      ...candle(52, 26, 4, 15), paletteCycle([[14, 30, 30, 44]], 0.5, "pingpong"), glowOp(2, 0.26, red),
    ]),
    S("Summoning Circle", "top-down stone floor · rings, star and vortex at the centre · 6f", 6, [
      box(0, 0, 64, 64, stone, { border: edge(night, stoneHi, "groove", 3) }), mask([[2, 16, 62, 17], [2, 32, 62, 33], [2, 48, 62, 49], [16, 2, 17, 62], [32, 2, 33, 62], [48, 2, 49, 62]], night),
      P(shape("round", 4, 4, 56, 56, { radius: 26 }), fill("radial", deep, night, { contrast: 1.3 }), { border: edge(night, bloodHi, "bevel", 2) }),
      P(shape("ring", 7, 7, 50, 50, { thickness: 2 }), blood, { border: edge(night, coral, "glow", 1) }), P(shape("ring", 13, 13, 38, 38, { thickness: 2 }), red, { border: edge(night, hot, "glow", 1) }),
      P(shape("star", 15, 14, 34, 34, { teeth: 5, depth: 52 }), blood, { border: edge(night, coral, "raised", 2) }),
      P(shape("round", 21, 21, 22, 22, { radius: 10 }), night, { border: edge(night, red, "raised", 2) }),
      term(24, 24, 16, 16, "vortex", hot, flame, { speed: 1.1 }, { shape: shape("round", 24, 24, 16, 16, { radius: 7 }), bg: [20, 4, 8], lo: night, hi: red }),
      ...[[9, 9], [48, 9], [9, 48], [48, 48]].map(([x, y]) => P(shape("round", x, y, 7, 7, { radius: 3 }), flatC(bone), { border: edge(night, boneHi, "raised", 2) })),
      ...[[12, 11], [51, 11], [12, 50], [51, 50]].map(([x, y]) => P(shape("diamond", x, y, 4, 4), flatC(flame), { border: edge(ember, flame, "glow", 1) })),
      dots([[8, 25], [54, 25], [8, 38], [54, 38], [25, 8], [38, 8], [25, 54], [38, 54]], boneDark, 2), glowOp(3, 0.3, red), paletteCycle([[24, 24, 40, 40]], 0.45, "pingpong"),
    ]),
    S("Blood Chalice", "ornate silver chalice filled with rippling crimson · stone cloth · 6f", 6, [
      box(0, 0, 64, 64, night), P(shape("round", 16, 2, 32, 32, { radius: 15 }), fill("radial", darkRed, night, { contrast: 1.2 }), { border: edge(night, blood, "bevel", 2) }),
      box(0, 46, 64, 18, deep, { border: edge(night, blood, "groove", 2) }), mask([[4, 52, 60, 54], [4, 57, 60, 59]], night), box(10, 46, 44, 4, stone, { border: edge(night, stoneHi, "raised", 2) }),
      P(shape("ellipse", 15, 49, 34, 7), flatC(stoneHi), { border: edge(night, boneDark, "raised", 2) }),
      P(shape("round", 18, 22, 28, 22, { radius: 11 }), fill("gradient", boneHi, boneDark, { angle: 90 }), { border: edge(night, boneHi, "raised", 3), trim: [band("in", 1, bone, bloodHi, night, "ridge")] }),
      term(21, 16, 22, 11, "ripple", hot, coral, { speed: 0.9 }, { shape: shape("ellipse", 20, 17, 24, 10), bg: [20, 4, 8], lo: night, hi: stoneHi }),
      box(29, 41, 6, 11, fill("gradient", boneHi, boneDark, { angle: 0 }), { border: edge(night, boneHi, "bevel", 2) }), P(shape("diamond", 30, 43, 4, 5), flatC(hot), { border: edge(night, coral, "glow", 1) }),
      P(shape("ellipse", 19, 48, 26, 6), fill("gradient", boneHi, boneDark, { angle: 90 }), { border: edge(night, boneHi, "raised", 2) }),
      P(shape("ring", 10, 28, 12, 12, { thickness: 2 }), boneDark, { border: edge(night, boneHi, "bevel", 1) }),
      P(shape("ring", 42, 28, 12, 12, { thickness: 2 }), boneDark, { border: edge(night, boneHi, "bevel", 1) }), mask([[22, 33, 25, 37], [28, 37, 31, 40], [34, 32, 37, 36], [40, 37, 42, 41]], red),
      dots([[22, 13], [41, 12], [31, 9]], fire, 2), glowOp(3, 0.28, red),
    ]),
    S("Skull Idol", "carved skull on a stone plinth · third-eye gem and candle pair · 6f", 6, [
      box(0, 0, 64, 64, night), P(shape("round", 8, 5, 48, 48, { radius: 23 }), fill("radial", darkRed, night, { contrast: 1.3 }), { border: edge(night, blood, "bevel", 2) }),
      box(10, 48, 44, 13, stone, { border: edge(night, stoneHi, "raised", 3), trim: [band("in", 2, deep, coral, night, "ridge")], }), box(14, 44, 36, 5, stoneHi, { border: edge(night, boneDark, "raised", 2) }),
      mask([[16, 52, 20, 55], [24, 52, 28, 55], [36, 52, 40, 55], [44, 52, 48, 55]], blood), box(22, 35, 20, 10, bone, { border: edge(night, boneHi, "raised", 2) }),
      mask([[26, 36, 28, 43], [31, 36, 33, 43], [36, 36, 38, 43]], night),
      P(shape("round", 15, 10, 34, 29, { radius: 12 }), flatC(bone), { border: edge(night, boneHi, "raised", 3), trim: [band("in", 1, bone, boneDark, night, "ridge")] }),
      P(shape("round", 21, 20, 9, 10, { radius: 4 }), night, { border: edge(night, boneDark, "bevel", 1) }),
      P(shape("round", 34, 20, 9, 10, { radius: 4 }), night, { border: edge(night, boneDark, "bevel", 1) }), dots([[25, 25], [38, 25]], hot, 2), P(shape("triangle", 29, 28, 6, 6), night),
      P(shape("diamond", 29, 12, 6, 7), flatC(hot), { border: edge(night, flame, "glow", 2) }), mask([[18, 35, 21, 39], [24, 37, 26, 40], [39, 35, 42, 39], [36, 37, 39, 40]], boneDark),
      ...candle(8, 38, 4, 10), ...candle(52, 38, 4, 10), glowOp(3, 0.3, red), paletteCycle([[29, 12, 35, 19]], 0.5, "pingpong"), grainOp(0.02),
    ]),
    S("Candle Choir", "five dripping candles in a stone alcove · watching flames · 6f", 6, [
      box(0, 0, 64, 64, night),
      P(shape("arch", 5, 3, 54, 55), fill("bricks", stone, night, { cells: 4, contrast: 1.2 }), { border: edge(night, stoneHi, "raised", 3), trim: [band("in", 2, deep, bloodHi, night, "groove")] }),
      P(shape("arch", 11, 9, 42, 44), fill("radial", deep, night, { contrast: 1.3 }), { border: edge(night, stoneHi, "inset", 2) }), box(7, 49, 50, 6, stoneHi, { border: edge(night, boneDark, "raised", 2) }),
      ...candle(13, 34, 6, 15, bone), ...candle(23, 20, 6, 29, boneHi), ...candle(33, 38, 4, 11, boneDark), ...candle(39, 27, 6, 22, bone), ...candle(49, 32, 6, 17, boneHi),
      mask([[14, 35, 16, 42], [24, 22, 26, 34], [40, 29, 42, 43], [50, 34, 52, 41]], boneDark), mask([[23, 24, 25, 30], [39, 31, 41, 38], [49, 36, 51, 40]], boneHi),
      dots([[17, 17], [29, 9], [36, 27], [44, 17], [54, 24]], fire, 1), paletteCycle([[13, 14, 55, 44]], 0.45, "pingpong"), glowOp(3, 0.3, fire),
    ]),
    S("Blood Moon Window", "arched gothic window framing a crimson moon · tracery and sill · 6f", 6, [
      box(0, 0, 64, 64, stone, { border: edge(night, stoneHi, "groove", 3) }), mask([[4, 10, 12, 12], [52, 14, 60, 16], [4, 50, 10, 52], [54, 48, 60, 50]], night),
      P(shape("arch", 10, 3, 44, 54), flatC(night), { border: edge(night, stoneHi, "raised", 3), trim: [band("in", 2, deep, bloodHi, night, "ridge")] }),
      term(13, 8, 38, 44, "sparkle", bone, coral, { speed: 0.6 }, { shape: shape("arch", 13, 8, 38, 44), bg: [12, 4, 8], noBorder: true }),
      P(shape("round", 20, 15, 24, 24, { radius: 12 }), fill("radial", coral, darkRed, { contrast: 1.3 }), { border: edge(bg, red, "bevel", 2), clip: shape("arch", 13, 8, 38, 44) }),
      mask([[23, 21, 29, 23], [34, 26, 41, 30], [25, 31, 31, 35]], darkRed, { clip: shape("arch", 13, 8, 38, 44) }),
      P({ kind: "polygon", points: [[13, 46], [22, 40], [30, 44], [38, 38], [46, 43], [51, 40], [51, 52], [13, 52]] }, fill("noise", night, stone, { cells: 4, contrast: 1.1 }), { clip: shape("arch", 13, 8, 38, 44) }),
      box(31, 8, 3, 42, stone, { border: edge(night, stoneHi, "raised", 1) }), box(13, 26, 38, 3, stone, { border: edge(night, stoneHi, "raised", 1) }),
      mask([[17, 16, 20, 19], [42, 16, 45, 19], [29, 12, 35, 15]], stoneHi), box(7, 55, 50, 5, stoneHi, { border: edge(night, boneDark, "raised", 2) }), ...candle(11, 44, 4, 11), ...candle(49, 44, 4, 11),
      glowOp(3, 0.28, red), paletteCycle([[20, 15, 44, 39]], 0.4, "pingpong"),
    ]),
    S("Occult Sigil Emblem", "vintage ritual poster · starburst seal, watching eye and banner · 6f", 6, [
      box(0, 0, 64, 64, deep), box(3, 3, 58, 58, night, { border: edge(night, bone, "raised", 3), trim: [band("in", 2, bone, bloodHi, night, "dashed")], }),
      P(shape("star", 12, 4, 40, 40, { teeth: 12, depth: 38 }), fill("gradient", bloodHi, darkRed, { angle: 45 }), { border: edge(night, coral, "bevel", 1) }),
      P(shape("ring", 16, 8, 32, 32, { thickness: 2 }), coral, { border: edge(night, hot, "glow", 1) }), P(shape("triangle", 21, 12, 22, 20), flatC(deep), { border: edge(night, bone, "raised", 2) }),
      P(shape("ellipse", 24, 19, 16, 9), flatC(boneHi), { border: edge(night, red, "bevel", 1) }), P(shape("round", 29, 20, 7, 7, { radius: 3 }), flatC(hot), { border: edge(night, flame, "glow", 1) }),
      P(shape("round", 31, 22, 3, 3, { radius: 1 }), night), mask([[22, 12, 25, 14], [29, 9, 33, 11], [42, 14, 44, 17]], flame), P(shape("star", 26, 30, 8, 8, { teeth: 5, depth: 45 }), flatC(flame)),
      dots([[24, 13], [31, 10], [40, 13]], flame, 1), box(9, 43, 46, 12, stone, { border: edge(night, bone, "raised", 2), trim: [band("in", 1, blood, coral, night, "ridge")], }),
      term(11, 45, 42, 8, "text", boneHi, coral, { lines: ["THE VEIL"] }, { bw: 0, bg: stone }), dots([[8, 9], [55, 9], [8, 39], [55, 39], [11, 25], [52, 25]], bone, 2),
      P(shape("diamond", 4, 47, 3, 5), flatC(coral)), P(shape("diamond", 57, 47, 3, 5), flatC(coral)), paletteCycle([[12, 4, 52, 44]], 0.4, "pingpong"), glowOp(2, 0.24, red),
    ]),
    S("Hooded Cultist", "cloaked figure before a red eclipse · glowing eyes and lantern · 6f", 6, [
      box(0, 0, 64, 64, night), P(shape("round", 14, 2, 36, 36, { radius: 17 }), fill("radial", darkRed, night, { contrast: 1.3 }), { border: edge(night, blood, "bevel", 2) }),
      P(shape("round", 22, 10, 20, 20, { radius: 9 }), flatC(coral), { border: edge(night, hot, "glow", 2) }), box(0, 56, 64, 8, deep, { border: edge(night, blood, "groove", 1) }),
      P({ kind: "polygon", points: [[32, 17], [21, 25], [12, 59], [52, 59], [43, 25]] },
        fill("gradient", violet, stone, { angle: 90 }),
        { border: edge(night, stoneHi, "raised", 2), trim: [band("in", 2, deep, coral, night, "ridge")] }),
      P(shape("round", 20, 7, 24, 26, { radius: 10 }), fill("gradient", violet, stone, { angle: 90 }), { border: edge(night, boneDark, "raised", 2) }),
      P(shape("round", 25, 14, 14, 14, { radius: 6 }), night, { border: edge(night, violet, "inset", 2) }), dots([[28, 20], [35, 20]], hot, 2), mask([[27, 19, 30, 22], [34, 19, 37, 22]], coral),
      mask([[32, 3, 34, 10]], boneDark), mask([[16, 46, 22, 48], [42, 46, 48, 48], [24, 52, 40, 54]], blood),
      box(44, 36, 10, 12, iron, { border: edge(night, ironHi, "raised", 2), trim: [band("in", 1, deep, fire, night, "ridge")], }),
      P(shape("diamond", 47, 39, 4, 5), flatC(flame), { border: edge(ember, flame, "glow", 1) }), mask([[40, 29, 46, 31], [44, 31, 46, 37]], ironHi), mask([[20, 38, 26, 40]], boneDark), glowOp(3, 0.26, red),
      paletteCycle([[22, 10, 42, 30]], 0.45, "pingpong"),
    ]),
    S("Ritual Dagger", "ceremonial blade driven into a rune altar · ribbon and blood pool · 6f", 6, [
      box(0, 0, 64, 64, night), P(shape("round", 8, 4, 48, 40, { radius: 20 }), fill("radial", deep, night, { contrast: 1.2 }), { border: edge(night, bloodHi, "bevel", 2) }),
      box(8, 44, 48, 16, stone, { border: edge(night, stoneHi, "raised", 3), trim: [band("in", 2, deep, coral, night, "ridge")], }), box(12, 40, 40, 5, stoneHi, { border: edge(night, boneDark, "raised", 2) }),
      mask([[14, 50, 18, 54], [22, 50, 26, 54], [38, 50, 42, 54], [46, 50, 50, 54]], blood),
      P(shape("ellipse", 21, 43, 24, 7), fill("radial", coral, darkRed, { contrast: 1.2 }), { border: edge(night, hot, "bevel", 1) }),
      P({ kind: "polygon", points: [[28, 9], [36, 9], [34, 37], [32, 45], [30, 37]] }, fill("gradient", boneHi, boneDark, { angle: 0 }), { border: edge(night, boneHi, "raised", 2) }),
      mask([[31, 12, 33, 38]], boneDark), mask([[29, 24, 35, 26], [30, 32, 34, 34]], red),
      box(22, 16, 20, 5, boneDark, { border: edge(night, boneHi, "raised", 2), trim: [band("in", 1, deep, red, night, "ridge")], }),
      P(shape("diamond", 29, 16, 6, 5), flatC(hot), { border: edge(night, flame, "glow", 1) }), box(29, 3, 6, 13, violet, { border: edge(night, boneDark, "raised", 2) }),
      mask([[29, 6, 35, 7], [29, 10, 35, 11]], bone), P(shape("round", 29, 0, 6, 6, { radius: 2 }), flatC(boneHi), { border: edge(night, boneDark, "bevel", 1) }),
      mask([[19, 19, 23, 25], [19, 25, 23, 30], [41, 19, 45, 25], [43, 25, 47, 30]], red), ...candle(12, 34, 4, 7), ...candle(48, 34, 4, 7), glowOp(3, 0.28, red),
      paletteCycle([[28, 9, 37, 44]], 0.45, "pingpong"),
    ]),
    S("Ouija Board", "carved talking board seen from above · planchette and corner candles · 6f", 6, [
      box(0, 0, 64, 64, night), box(7, 9, 50, 46, [53, 36, 28], { border: edge(night, bone, "raised", 3), trim: [band("in", 2, deep, bloodHi, night, "ridge")], }),
      mask([[9, 11, 55, 12], [9, 52, 55, 53]], boneDark), term(12, 11, 19, 8, "text", bone, coral, { lines: ["ABC"] }, { bw: 1, lo: night, hi: boneDark }),
      term(33, 11, 19, 8, "text", coral, bone, { lines: ["XYZ"] }, { bw: 1, lo: night, hi: boneDark }), term(13, 19, 38, 8, "text", boneHi, bone, { lines: ["1 2 3 4"] }, { bw: 1, lo: night, hi: boneDark }),
      term(10, 44, 44, 8, "text", coral, bone, { lines: ["GOODBYE"] }, { bw: 1, lo: night, hi: boneDark }),
      P(shape("round", 21, 28, 22, 15, { radius: 7 }), fill("gradient", boneHi, boneDark, { angle: 90 }), { border: edge(night, boneHi, "raised", 3), trim: [band("in", 1, bone, bloodHi, night, "ridge")] }),
      term(28, 31, 8, 7, "sparkle", hot, flame, { speed: 0.8 }, { shape: shape("round", 28, 31, 8, 7, { radius: 3 }), bg: [12, 4, 0], bw: 1, lo: night, hi: boneDark }),
      P({ kind: "polygon", points: [[29, 40], [35, 40], [32, 46]] }, flatC(boneHi), { border: edge(night, bone, "bevel", 1) }), ...candle(2, 43, 4, 14), ...candle(58, 43, 4, 14),
      dots([[10, 30], [54, 30], [10, 38], [54, 38]], boneDark, 2), glowOp(2, 0.24, fire),
    ]),
    S("Raven on Tombstone", "black raven perched on a weathered grave · blood moon backdrop · 6f", 6, [
      box(0, 0, 64, 64, night), moonAt(14, 2, 38), dots([[5, 10], [57, 7], [7, 25], [55, 21], [3, 38], [59, 34]], boneDark, 1),
      P({ kind: "polygon", points: [[0, 50], [14, 44], [30, 49], [46, 42], [64, 48], [64, 64], [0, 64]] }, fill("noise", stone, night, { cells: 4, contrast: 1.2 }), { border: edge(night, stoneHi, "bevel", 1) }),
      P(shape("arch", 14, 26, 30, 34), fill("gradient", stoneHi, stone, { angle: 90 }), { border: edge(night, boneDark, "raised", 3), trim: [band("in", 2, deep, boneDark, night, "ridge")] }),
      mask([[19, 38, 27, 40], [24, 42, 33, 44], [20, 47, 30, 49]], night), P(shape("capsule", 55, 24, 6, 34), iron, { border: edge(night, stoneHi, "bevel", 1) }), mask([[55, 20, 61, 26]], boneDark),
      P(shape("ellipse", 25, 14, 20, 18), flatC([12, 12, 16]), { border: edge(night, violet, "bevel", 2), trim: [band("in", 1, deep, ironHi, night, "ridge")] }),
      P(shape("round", 39, 9, 11, 10, { radius: 4 }), flatC([12, 12, 16]), { border: edge(night, violet, "raised", 2) }), P(shape("triangle", 49, 13, 7, 5), flatC(fire)), dots([[43, 12]], hot, 2),
      mask([[43, 11, 46, 13]], hot),
      P({ kind: "polygon", points: [[25, 22], [14, 18], [10, 28], [20, 33], [28, 30]] }, fill("gradient", stone, [12, 12, 16], { angle: 45 }), { border: edge(night, stoneHi, "bevel", 1) }),
      P({ kind: "polygon", points: [[29, 28], [44, 34], [41, 40], [27, 34]] }, fill("gradient", stone, [12, 12, 16], { angle: 90 }), { border: edge(night, stoneHi, "bevel", 1) }),
      mask([[33, 32, 35, 36], [37, 34, 39, 38]], ironHi), glowOp(3, 0.24, red), paletteCycle([[14, 2, 52, 40]], 0.4, "pingpong"),
    ]),
    S("Crypt Gate", "arched crypt door · iron bands, ring knocker and glowing keyhole · 5f", 5, [
      box(0, 0, 64, 64, stone, { border: edge(night, stoneHi, "groove", 3) }), mask([[3, 0, 5, 64], [20, 0, 22, 64], [42, 0, 44, 64], [60, 0, 62, 64], [0, 12, 64, 14], [0, 36, 64, 38], [0, 55, 64, 57]], night),
      P(shape("arch", 10, 4, 44, 54), flatC(deep), { border: edge(night, boneDark, "raised", 3), trim: [band("in", 2, blood, coral, night, "ridge")] }),
      P(shape("arch", 15, 10, 34, 48), fill("gradient", [85, 16, 0], [20, 4, 8], { angle: 90 }), { border: edge(night, boneDark, "raised", 2) }),
      mask([[17, 17, 48, 20], [17, 37, 48, 40]], iron, { clip: shape("arch", 15, 10, 34, 48) }), dots([[20, 18], [26, 18], [44, 18], [20, 38], [26, 38], [44, 38], [38, 38], [32, 18]], ironHi, 2),
      box(31, 10, 2, 48, night), P(shape("ring", 25, 25, 14, 14, { thickness: 3 }), fill("gradient", boneHi, boneDark, { angle: 45 }), { border: edge(night, boneHi, "raised", 2) }),
      P(shape("round", 30, 29, 4, 4, { radius: 2 }), flatC(hot)),
      glass(29, 34, 6, 7, C("sparkle", hot, flame, { speed: 0.8 }), { shape: shape("round", 29, 34, 6, 5, { radius: 2 }), bw: 1, lo: night, hi: coral }),
      P(shape("diamond", 6, 22, 5, 7), flatC(flame), { border: edge(ember, flame, "glow", 1) }), P(shape("diamond", 53, 22, 5, 7), flatC(flame), { border: edge(ember, flame, "glow", 1) }),
      box(4, 29, 9, 3, iron), box(51, 29, 9, 3, iron), box(9, 58, 46, 4, stoneHi, { border: edge(night, boneDark, "raised", 2) }), box(6, 62, 52, 2, stone), glowOp(3, 0.28, red),
    ]),
    S("Cursed Broadcast", "old television on a stone table · channel 13 crimson menu screen · 7f", 7, [
      box(0, 0, 64, 64, night), box(0, 50, 64, 14, stone, { border: edge(night, stoneHi, "groove", 2) }), mask([[4, 55, 25, 57], [38, 55, 60, 57]], night),
      mask([[26, 3, 28, 12], [38, 3, 36, 12], [28, 8, 36, 9]], ironHi), box(8, 7, 48, 36, iron, { border: edge(night, stoneHi, "raised", 3), trim: [band("in", 2, deep, coral, night, "ridge")], }),
      term(12, 10, 36, 29, "menu", coral, bone, { lines: ["VEIL", "MOON", "RITE"] }, { bg: [20, 4, 8], lo: night, hi: boneDark }),
      P(shape("round", 51, 14, 5, 5, { radius: 2 }), flatC(stoneHi), { border: edge(night, boneDark, "bevel", 1) }),
      P(shape("round", 51, 23, 5, 5, { radius: 2 }), flatC(stoneHi), { border: edge(night, boneDark, "bevel", 1) }), ledRow(50, 33, 2, 3, hot, 2), mask([[49, 37, 54, 39]], boneDark),
      box(27, 43, 10, 7, iron, { border: edge(night, stoneHi, "bevel", 1) }), box(16, 50, 32, 4, ironHi, { border: edge(night, stone, "raised", 1) }), mask([[8, 40, 13, 42], [51, 40, 56, 42]], blood),
      mask([[20, 56, 22, 60], [28, 56, 30, 60], [36, 56, 38, 60], [44, 56, 46, 60]], boneDark), glowOp(3, 0.28, red), paletteCycle([[12, 11, 48, 38]], 0.35, "pingpong"), grainOp(0.025),
    ]),
    S("Blood Hourglass", "gothic hourglass with falling crimson sand · rune frame · 7f", 7, [
      box(0, 0, 64, 64, night), P(shape("round", 8, 2, 48, 48, { radius: 22 }), fill("radial", deep, night, { contrast: 1.3 }), { border: edge(night, bloodHi, "bevel", 2) }),
      box(16, 4, 32, 5, stoneHi, { border: edge(night, boneHi, "raised", 2), trim: [band("in", 1, deep, coral, night, "ridge")], }),
      box(13, 55, 38, 6, stoneHi, { border: edge(night, boneHi, "raised", 3), trim: [band("in", 1, deep, coral, night, "ridge")], }), box(17, 9, 4, 46, boneDark, { border: edge(night, boneHi, "bevel", 1) }),
      box(43, 9, 4, 46, boneDark, { border: edge(night, boneHi, "bevel", 1) }), P(shape("round", 21, 9, 22, 21, { radius: 9 }), flatC(deep), { border: edge(night, boneHi, "raised", 2) }),
      P(shape("round", 21, 33, 22, 20, { radius: 9 }), flatC(deep), { border: edge(night, boneHi, "raised", 2) }),
      term(23, 11, 18, 16, "ripple", hot, coral, { speed: 0.9 }, { shape: shape("round", 23, 11, 18, 16, { radius: 7 }), bg: [20, 4, 8], noBorder: true }),
      P(shape("ellipse", 25, 12, 14, 7), fill("gradient", fire, red, { angle: 0 })), mask([[26, 17, 40, 20]], blood), box(31, 26, 2, 11, fire),
      P({ kind: "polygon", points: [[32, 34], [24, 47], [40, 47]] }, fill("gradient", hot, darkRed, { angle: 90 }), { border: edge(night, coral, "bevel", 1) }), mask([[29, 35, 35, 37], [33, 39, 37, 40]], fire),
      mask([[17, 12, 21, 14], [43, 12, 47, 14], [17, 30, 21, 32], [43, 30, 47, 32]], bone), P(shape("diamond", 30, 6, 4, 4), flatC(hot)), paletteCycle([[25, 12, 40, 47]], 0.45, "pingpong"),
      glowOp(3, 0.28, red), grainOp(0.02),
    ]),
    S("Offering Bowl", "stone pedestal bowl of rippling crimson · floating skull and coins · 6f", 6, [
      box(0, 0, 64, 64, night), P(shape("round", 8, 4, 48, 40, { radius: 22 }), fill("radial", deep, night, { contrast: 1.2 }), { border: edge(night, bloodHi, "bevel", 2) }),
      dots([[9, 10], [53, 8], [8, 25], [55, 24], [18, 18], [46, 30]], boneDark, 1),
      box(18, 47, 28, 12, stone, { border: edge(night, stoneHi, "raised", 3), trim: [band("in", 2, deep, coral, night, "ridge")], }), box(22, 43, 20, 5, stoneHi, { border: edge(night, boneDark, "raised", 2) }),
      P(shape("round", 11, 30, 42, 22, { radius: 10 }), fill("gradient", stoneHi, stone, { angle: 90 }), { border: edge(night, boneHi, "raised", 3), trim: [band("in", 2, deep, blood, night, "ridge")] }),
      term(14, 27, 36, 11, "ripple", hot, coral, { speed: 0.9 }, { shape: shape("ellipse", 14, 27, 36, 11), bg: [20, 4, 8], lo: night, hi: boneHi }),
      P(shape("round", 24, 29, 10, 10, { radius: 4 }), flatC(bone), { border: edge(night, boneHi, "bevel", 1) }), dots([[28, 32], [32, 32]], night, 2), box(27, 37, 4, 3, bone),
      dots([[41, 31], [46, 34], [20, 33], [38, 36]], flame, 2), mask([[17, 39, 20, 43], [27, 43, 30, 46], [42, 40, 45, 44], [48, 36, 50, 40]], red),
      dots([[18, 24], [34, 22], [45, 25], [27, 21], [39, 20]], fire, 1), ...candle(6, 40, 4, 8), ...candle(54, 40, 4, 8), glowOp(3, 0.3, red), paletteCycle([[14, 27, 50, 38]], 0.4, "pingpong"),
    ]),
    S("Shrine Archway", "moonlit ruined arch on a hill · crimson mist in the opening · 6f", 6, [
      box(0, 0, 64, 64, night), dots([[5, 6], [10, 12], [59, 7], [55, 16], [4, 22], [60, 28]], boneDark, 1),
      P({ kind: "polygon", points: [[0, 46], [12, 40], [24, 44], [36, 38], [50, 42], [64, 37], [64, 64], [0, 64]] }, fill("noise", stone, night, { cells: 4, contrast: 1.2 }), { border: edge(night, stoneHi, "bevel", 1) }),
      P(shape("arch", 8, 9, 48, 50), fill("bricks", stoneHi, stone, { cells: 4, contrast: 1.2 }), { border: edge(night, boneDark, "raised", 3) }),
      P(shape("arch", 16, 19, 32, 40), fill("gradient", [85, 0, 0], [20, 4, 8], { angle: 90 }), { border: edge(night, boneDark, "inset", 2) }),
      P(shape("round", 21, 22, 22, 22, { radius: 10 }), fill("radial", coral, darkRed, { contrast: 1.3 }), { border: edge(bg, red, "bevel", 2), clip: shape("arch", 16, 19, 32, 40) }),
      mask([[13, 15, 17, 19], [23, 10, 28, 13], [34, 8, 40, 11], [45, 12, 51, 16], [11, 32, 14, 44], [50, 30, 53, 42]], blood),
      P({ kind: "polygon", points: [[16, 52], [24, 47], [32, 51], [40, 45], [48, 50], [48, 58], [16, 58]] }, fill("plasma", darkRed, night, { contrast: 1.1, speed: 0.5 }), { clip: shape("arch", 16, 19, 32, 40) }),
      box(6, 56, 52, 4, stoneHi, { border: edge(night, boneDark, "raised", 2) }), box(3, 60, 58, 4, stone), ...candle(8, 48, 4, 8), ...candle(52, 48, 4, 8),
      dots([[9, 24], [55, 24], [9, 42], [55, 42]], blood, 2), glowOp(3, 0.28, red), paletteCycle([[21, 22, 43, 44]], 0.4, "pingpong"), grainOp(0.02),
    ]),
    S("Blood Vial Shelf", "apothecary rack of crimson potions · glass flasks and cork stoppers · 5f", 5, [
      box(0, 0, 64, 64, bg), box(3, 3, 58, 58, stone, { border: edge(night, stoneHi, "raised", 3), trim: [band("in", 2, deep, bloodHi, night, "groove")] }),
      box(6, 26, 52, 3, boneDark, { border: edge(night, boneHi, "bevel", 1) }), box(6, 52, 52, 3, boneDark, { border: edge(night, boneHi, "bevel", 1) }),
      P(shape("round", 9, 11, 11, 15, { radius: 4 }), fill("radial", coral, red, { contrast: 1.3 }), { border: edge(night, boneHi, "raised", 2), trim: [band("in", 1, bone, boneHi, night, "ridge")] }),
      box(12, 8, 5, 4, boneDark), P(shape("capsule", 24, 9, 8, 17), fill("gradient", hot, darkRed, { angle: 90 }), { border: edge(night, boneHi, "raised", 2) }), box(26, 6, 4, 4, boneDark),
      P(shape("diamond", 37, 10, 13, 16), fill("gradient", coral, blood, { angle: 45 }), { border: edge(night, boneHi, "raised", 2) }), box(42, 7, 3, 4, boneDark),
      P(shape("round", 52, 15, 7, 11, { radius: 3 }), flatC(fire), { border: edge(night, boneHi, "raised", 2) }), box(54, 12, 3, 4, boneDark),
      P(shape("capsule", 9, 34, 12, 18), fill("gradient", hot, blood, { angle: 90 }), { border: edge(night, boneHi, "raised", 2), trim: [band("in", 1, bone, boneHi, night, "ridge")] }),
      box(13, 31, 4, 4, boneDark), P(shape("round", 26, 32, 13, 20, { radius: 5 }), fill("radial", coral, darkRed, { contrast: 1.3 }), { border: edge(night, boneHi, "raised", 2) }), box(30, 29, 5, 4, boneDark),
      P(shape("chamfer", 43, 38, 13, 14, { corner: 3 }), fill("gradient", fire, red, { angle: 90 }), { border: edge(night, boneHi, "raised", 2) }), box(47, 34, 5, 4, boneDark),
      mask([[26, 39, 35, 42], [44, 43, 52, 46]], bone, { clip: shape("round", 26, 32, 13, 20, { radius: 5 }) }), dots([[12, 42], [18, 38], [47, 18], [55, 26]], fire, 1), glowOp(3, 0.26, red),
      paletteCycle([[22, 9, 55, 49]], 0.4, "pingpong"),
    ]),
    S("Obelisk Wasteland", "black obelisk on a dead plain under a crimson moon · glowing runes · 6f", 6, [
      box(0, 0, 64, 64, night), moonAt(34, 3, 27), dots([[4, 8], [9, 16], [58, 6], [60, 20], [4, 28], [28, 11]], boneDark, 1),
      P({ kind: "polygon", points: [[0, 43], [12, 37], [24, 41], [34, 35], [48, 40], [64, 36], [64, 64], [0, 64]] }, fill("noise", stone, darkRed, { cells: 4, contrast: 1.25 }), { border: edge(night, boneDark, "bevel", 1) }),
      P({ kind: "polygon", points: [[14, 55], [26, 57], [29, 64], [10, 64]] }, fill("gradient", stoneHi, stone, { angle: 90 }), { border: edge(night, boneDark, "raised", 1) }),
      P({ kind: "polygon", points: [[11, 57], [21, 11], [34, 7], [40, 12], [32, 58]] },
        fill("gradient", stoneHi, [20, 12, 16], { angle: 90 }),
        { border: edge(night, coral, "raised", 2), trim: [band("in", 1, stone, bloodHi, night, "ridge")] }),
      mask([[24, 18, 29, 21], [27, 24, 32, 30], [25, 30, 28, 35], [30, 36, 34, 43], [26, 45, 30, 52]], coral), mask([[20, 53, 34, 56], [35, 51, 37, 54]], blood),
      ...candle(45, 52, 4, 7), ...candle(52, 54, 4, 5), mask([[43, 46, 46, 52], [51, 48, 54, 54], [48, 42, 51, 48]], iron),
      P(shape("round", 6, 46, 12, 17, { radius: 4 }), fill("noise", stoneHi, stone, { cells: 3, contrast: 1.2 }), { border: edge(night, boneDark, "bevel", 1) }),
      paletteCycle([[23, 17, 34, 53]], 0.4, "pingpong"), glowOp(3, 0.28, red), grainOp(0.025),
    ]),
    S("Skeletal Hand", "skeletal hand rising from a red summoning ring · embers and sparks · 6f", 6, [
      box(0, 0, 64, 64, night), box(0, 50, 64, 14, deep, { border: edge(night, blood, "groove", 2) }), P(shape("ring", 8, 45, 48, 16, { thickness: 2 }), red, { border: edge(night, coral, "glow", 1) }),
      P(shape("ring", 14, 48, 36, 10, { thickness: 1 }), coral), box(29, 42, 4, 14, boneDark, { border: edge(night, boneHi, "bevel", 1) }), box(34, 43, 4, 13, bone, { border: edge(night, boneHi, "bevel", 1) }),
      mask([[31, 49, 36, 50], [31, 54, 36, 55]], night),
      P(shape("round", 24, 29, 18, 14, { radius: 6 }), flatC(bone), { border: edge(night, boneHi, "raised", 2), trim: [band("in", 1, bone, boneDark, night, "ridge")] }),
      ...[[22, 14, 5, 17], [29, 9, 5, 22], [36, 13, 5, 18], [43, 19, 5, 12]].map(([x, y, w, h]) => box(x, y, w, h, bone, { border: edge(night, boneHi, "raised", 1) })),
      P({ kind: "polygon", points: [[25, 35], [15, 29], [12, 33], [21, 41], [26, 41]] }, flatC(bone), { border: edge(night, boneHi, "raised", 1) }),
      mask([[24, 20, 28, 21], [31, 17, 35, 18], [38, 21, 42, 22], [24, 25, 28, 26], [31, 23, 35, 24], [38, 27, 42, 28], [17, 32, 19, 34]], boneDark),
      mask([[26, 33, 28, 35], [31, 37, 33, 39], [36, 34, 38, 36]], night), dots([[27, 16], [32, 12], [39, 16], [46, 21], [25, 28], [35, 30], [42, 32]], hot, 2),
      dots([[16, 18], [48, 12], [12, 36], [52, 38], [20, 44], [44, 46], [31, 4]], fire, 2), dots([[19, 24], [50, 25], [10, 12], [54, 8], [37, 5]], coral, 1), glowOp(3, 0.3, red),
      paletteCycle([[22, 9, 48, 44]], 0.45, "pingpong"),
    ]),
  ];
}
