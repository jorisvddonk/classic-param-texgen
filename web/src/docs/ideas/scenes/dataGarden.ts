import {
  S, P, rect, shape, box, flat, fill, edge, band, glass, mask,
  ledRow, dots, glowOp, paletteCycle, term, C,
} from "./kit";
import type { Scene, RGB } from "./kit";

const bg: RGB = [4, 24, 0];
const deep: RGB = [8, 40, 8];
const forest: RGB = [24, 61, 8];
const mid: RGB = [45, 109, 36];
const midL: RGB = [69, 125, 49];
const leaf: RGB = [105, 174, 97];
const leafL: RGB = [138, 194, 117];
const lime: RGB = [121, 251, 125];
const mint: RGB = [190, 243, 190];
const cyan: RGB = [162, 223, 146];
const blue: RGB = [134, 134, 251];
const gold: RGB = [219, 174, 57];
const goldL: RGB = [255, 219, 40];
const goldD: RGB = [178, 121, 20];
const bark: RGB = [85, 65, 57];
const barkL: RGB = [138, 77, 45];
const barkD: RGB = [45, 36, 40];
const soil: RGB = [49, 20, 12];
const dirt: RGB = [73, 61, 57];
const wall: RGB = [20, 32, 28];
const dark: RGB = [12, 16, 24];
const pond: RGB = [16, 36, 24];
const steel: RGB = [77, 81, 85];
const steelHi: RGB = [125, 130, 134];
const cream: RGB = [239, 223, 215];
const white: RGB = [255, 255, 255];
const pink: RGB = [255, 182, 182];
const lilac: RGB = [231, 223, 255];
const orange: RGB = [255, 146, 20];

const B = (x: number, y: number, w: number, h: number, c: RGB,
           hi: RGB = mint, style = "raised", bw = 2, extra: any = {}) =>
  box(x, y, w, h, c, { border: edge(deep, hi, style, bw), ...extra });
const rd = (x: number, y: number, w: number, h: number, c: RGB,
            hi: RGB = white, bw = 2, extra: any = {}) =>
  P(shape("round", x, y, w, h, { radius: Math.floor(Math.min(w, h) / 2) }), flat(c),
    { border: edge(deep, hi, "raised", bw), ...extra });
const leafP = (x: number, y: number, w: number, h: number, c: RGB = leaf, hi: RGB = leafL) =>
  P(shape("ellipse", x, y, w, h), flat(c), { border: edge(deep, hi, "raised", 1) });
const scr = (x: number, y: number, w: number, h: number, c: RGB, hi: RGB = lime, bw = 2) =>
  B(x, y, w, h, steel, steelHi, "raised", bw, { trim: [band("in", 2, dark, hi, deep, "ridge")] });

export function dataGardenScenes(): Scene[] {
  return [
    S("Circuit Tree", "night grove · trunk of conduits under a circuit-board canopy · 6f", 6, [
      box(0, 0, 64, 64, bg), dots([[5, 5], [55, 8], [60, 18], [3, 24], [49, 4], [62, 36], [2, 44]], midL, 1),
      P(shape("ellipse", -12, 54, 88, 20), flat(deep), { border: edge(bg, mid, "raised", 1) }),
      mask([[28, 58, 31, 63], [34, 58, 37, 63], [22, 59, 27, 61], [38, 59, 43, 61], [15, 61, 21, 62], [44, 61, 50, 62], [8, 62, 15, 63], [49, 62, 56, 63]], mid),
      P({ kind: "polygon", points: [[27, 58], [28, 46], [22, 34], [18, 26], [21, 25], [29, 38], [30, 28], [34, 28], [35, 38], [43, 25], [46, 26], [37, 46], [37, 58]] }, fill("gradient", bark, barkL, { angle: 0 }), { border: edge(barkD, barkL, "raised", 1) }),
      P(shape("blob", 4, 10, 27, 25, { power: 2.3 }), fill("circuit", [32, 89, 12], leaf, { cells: 6 }), { border: edge(deep, leafL, "raised", 2) }),
      P(shape("blob", 33, 12, 27, 25, { power: 2.3 }), fill("circuit", [32, 89, 12], leaf, { cells: 6 }), { border: edge(deep, leafL, "raised", 2) }),
      P(shape("blob", 8, 4, 48, 36, { power: 2.5 }), fill("circuit", forest, leafL, { cells: 8 }), { border: edge(deep, lime, "raised", 2) }),
      dots([[14, 12], [26, 8], [38, 10], [48, 16], [16, 26], [30, 20], [44, 28], [52, 24], [10, 34], [36, 32]], goldL, 2),
      box(46, 47, 15, 11, steel, { border: edge(deep, steelHi, "raised", 2) }),
      term(48, 49, 11, 7, "glyphs", lime, goldL, { rows: 1, speed: 0.8 }, { bw: 1 }), glowOp(2, 0.22, lime),
    ]),
    S("Data Flower", "tall digital bloom · eight cyan petals and pulsing screen core · 6f", 6, [
      box(0, 0, 64, 64, bg), box(0, 52, 64, 12, deep), box(0, 50, 64, 2, mid),
      box(31, 30, 2, 22, mid, { border: edge(deep, leafL, "bevel", 1) }), leafP(16, 38, 15, 7, leaf, lime),
      leafP(33, 42, 15, 7, leafL, mint), mask([[19, 41, 27, 42], [36, 45, 45, 46]], deep),
      ...[[26, 4, 12, 11, mint], [38, 9, 12, 11, cyan], [43, 19, 11, 12, mint], [38, 30, 12, 11, cyan], [26, 33, 12, 11, mint], [14, 28, 12, 11, cyan], [9, 18, 11, 12, mint], [15, 8, 11, 11, cyan]].map( ([x, y, w, h, c]: any) => rd(x, y, w, h, c, white, 1)),
      rd(24, 14, 16, 16, gold, goldL, 2),
      term(26, 16, 12, 12, "pulse", mint, goldL, { speed: 0.9 }, { shape: shape("round", 26, 16, 12, 12, { radius: 5 }), bg: [4, 8, 12], bw: 1 }),
      dots([[7, 12], [57, 14], [10, 36], [54, 38], [3, 26], [61, 28]], goldL, 2), glowOp(2, 0.22, mint),
    ]),
    S("Root Terminal", "soil cross-section · glowing root network wired to a small terminal · 6f", 6, [
      box(0, 0, 64, 22, dark), dots([[5, 4], [12, 8], [52, 5], [58, 10], [30, 2]], midL, 1), box(0, 22, 64, 4, mid),
      mask([[2, 18, 4, 22], [8, 19, 10, 22], [15, 18, 17, 22], [46, 17, 48, 22], [53, 19, 55, 22], [60, 18, 62, 22]], midL),
      box(0, 26, 64, 38, soil), mask([[0, 38, 64, 39], [0, 50, 64, 51]], dirt),
      mask([[30, 26, 32, 46], [22, 34, 31, 36], [18, 34, 20, 44], [33, 36, 43, 38], [41, 38, 43, 50], [24, 46, 31, 48], [32, 46, 40, 48], [10, 44, 19, 46], [8, 44, 10, 52], [43, 50, 52, 52], [50, 52, 52, 58], [24, 48, 26, 58], [38, 48, 40, 60], [14, 52, 25, 54], [40, 58, 48, 60], [55, 44, 58, 46], [56, 46, 58, 50]], mid),
      mask([[31, 28, 32, 42], [23, 34, 29, 35], [19, 36, 20, 42], [34, 37, 41, 38], [42, 40, 42, 48], [25, 46, 30, 47], [33, 47, 40, 48], [12, 44, 18, 45], [9, 45, 10, 51], [44, 51, 50, 52], [51, 52, 51, 57], [24, 49, 25, 57], [38, 49, 39, 59], [15, 53, 24, 54], [41, 58, 47, 59]], lime),
      dots([[8, 51], [50, 57], [24, 57], [39, 60], [15, 53], [57, 45], [43, 38], [18, 43]], goldL, 2),
      mask([[21, 22, 23, 26], [42, 22, 44, 26]], steel),
      B(17, 2, 31, 20, steel, steelHi, "raised", 2, { trim: [band("in", 2, dark, lime, deep, "ridge")] }),
      term(19, 5, 27, 14, "terminal", lime, mint, { lines: ["ROOT"], speed: 0.7 }, { bw: 1 }), glowOp(2, 0.22, lime),
    ]),
    S("Greenhouse Rack", "pitched glass greenhouse · server racks sprouting leaves · 5f", 5, [
      box(0, 0, 64, 64, wall), box(0, 54, 64, 10, deep),
      B(7, 21, 50, 33, [16, 40, 8], lime, "raised", 3, { trim: [band("in", 2, deep, mint, deep, "ridge")] }),
      P({ kind: "polygon", points: [[4, 21], [32, 3], [60, 21]] }, fill("gradient", [16, 40, 8], forest, { angle: 90 }), { border: edge(deep, lime, "raised", 3) }),
      mask([[18, 16, 26, 17], [13, 20, 28, 21], [25, 11, 31, 12]], leaf),
      B(13, 28, 14, 23, steel, steelHi, "raised", 2),
      mask([[15, 31, 25, 33], [15, 35, 25, 37], [15, 39, 25, 41], [15, 43, 25, 45]], dark),
      dots([[22, 31], [22, 35], [22, 39], [22, 43]], goldL, 2), mask([[19, 22, 20, 28]], mid),
      leafP(12, 21, 8, 5, leaf, leafL), leafP(20, 19, 8, 5, leafL, mint), leafP(17, 16, 8, 5, leaf, leafL),
      B(35, 34, 14, 17, steel, steelHi, "raised", 2), mask([[37, 37, 47, 39]], dark),
      term(37, 43, 10, 7, "equalizer", lime, goldL, { rows: 5, speed: 0.9 }, { bw: 1 }),
      leafP(36, 27, 8, 5, leaf, leafL), leafP(44, 28, 8, 5, leafL, mint), leafP(40, 24, 8, 5, leaf, leafL),
      B(27, 46, 9, 6, goldD, gold, "raised", 1), box(31, 31, 2, 15, mid, { border: edge(deep, leafL, "bevel", 1) }),
      leafP(21, 32, 11, 6, leaf, lime), leafP(32, 29, 11, 6, leafL, lime), leafP(22, 39, 9, 5, leafL, mint),
      rd(27, 25, 8, 7, leafL, mint, 1), box(9, 52, 46, 3, steel, { border: edge(deep, steelHi, "bevel", 1) }),
      glowOp(2, 0.2, lime),
    ]),
    S("Leaf Sensor Lab", "oversized leaf under a ring scanner · bars and gauge readouts · 5f", 5, [
      box(0, 0, 64, 64, wall), box(0, 54, 64, 10, deep), B(4, 50, 56, 5, steel, steelHi, "raised", 2),
      leafP(8, 17, 35, 29, leaf, lime), mask([[24, 20, 26, 46]], leafL),
      mask([[24, 27, 15, 23], [24, 31, 17, 31], [25, 27, 34, 22], [25, 31, 34, 30], [25, 37, 36, 39], [25, 39, 14, 41]], lime),
      dots([[15, 23], [17, 31], [34, 22], [34, 30], [36, 39], [14, 41]], goldL, 2),
      P(shape("ring", 21, 17, 23, 23, { thickness: 4 }), steelHi, { border: edge(deep, white, "raised", 2) }),
      P({ kind: "polygon", points: [[40, 36], [45, 39], [47, 48], [42, 50]] }, steel, { border: edge(deep, steelHi, "bevel", 1) }),
      term(25, 21, 15, 15, "ripple", lime, mint, { speed: 0.8 }, { shape: shape("round", 25, 21, 15, 15, { radius: 6 }), bg: pond, bw: 1 }),
      P(shape("round", 25, 21, 15, 15, { radius: 6 }), fill("stripes", pond, white, { cells: 5, angle: 55 }), { transparent: { colours: [pond] } }),
      B(44, 22, 18, 28, steel, steelHi, "raised", 2, { trim: [band("in", 2, dark, lime, deep, "ridge")] }),
      term(46, 25, 14, 10, "bars", lime, goldL, { scale: 0.6, speed: 0.9 }, { bw: 1 }),
      term(46, 37, 14, 11, "gauge", goldL, lime, { scale: 0.65, speed: 0.8 }, { bw: 1 }), glowOp(2, 0.18, lime),
    ]),
    S("Data Watering Can", "green watering can pouring pixel rain onto a sprout · 6f", 6, [
      box(0, 0, 64, 64, bg), box(0, 50, 64, 14, deep), box(0, 48, 64, 2, mid), leafP(2, 44, 7, 4, leaf, leafL),
      leafP(8, 45, 5, 4, leafL, lime), mask([[4, 46, 5, 49], [10, 47, 11, 49]], mid),
      P(shape("ring", 1, 25, 20, 24, { thickness: 3 }), steelHi, { border: edge(deep, white, "bevel", 1), clip: shape("rect", 0, 24, 12, 28) }),
      B(10, 30, 26, 22, mid, leafL, "raised", 3, { trim: [band("in", 2, deep, gold, deep, "ridge")] }),
      term(13, 35, 15, 11, "gauge", mint, goldL, { scale: 0.65, speed: 0.8 }, { bw: 1 }),
      P({ kind: "polygon", points: [[35, 35], [51, 18], [55, 21], [38, 42]] }, fill("gradient", steel, steelHi, { angle: 45 }), { border: edge(deep, steelHi, "raised", 2) }),
      P(shape("ellipse", 48, 11, 14, 9), gold, { border: edge(deep, goldL, "raised", 2) }),
      dots([[51, 14], [55, 13], [53, 17], [57, 16]], deep, 2),
      glass(49, 18, 10, 30, C("rain", mint, lime, { speed: 1.2 }), { shape: shape("polygon", 0, 0, 1, 1, { points: [[49, 18], [58, 22], [54, 50], [46, 50]] }), noBorder: true }),
      P(shape("ellipse", 40, 48, 22, 8), soil, { border: edge(deep, bark, "bevel", 1) }),
      box(49, 38, 2, 11, mid, { border: edge(deep, leafL, "bevel", 1) }), leafP(41, 32, 9, 7, leaf, lime),
      leafP(51, 30, 9, 7, leafL, mint), glowOp(2, 0.2, lime),
    ]),
    S("Bonsai Circuit Pot", "twisted bonsai with circuit-board foliage pads in a gold pot · 5f", 5, [
      box(0, 0, 64, 64, dark), box(0, 52, 64, 12, barkD), box(0, 50, 64, 2, bark), rd(4, 4, 9, 9, gold, goldL, 1),
      dots([[14, 8], [48, 6], [58, 30], [6, 22]], midL, 1),
      P(shape("chamfer", 16, 40, 32, 13, { corner: 4 }), fill("gradient", goldD, gold, { angle: 0 }), { border: edge(deep, goldL, "raised", 2), trim: [band("in", 2, deep, goldL, deep, "ridge")] }),
      mask([[19, 53, 24, 56], [40, 53, 45, 56]], barkL),
      P({ kind: "polygon", points: [[30, 42], [27, 36], [32, 31], [25, 27], [27, 23], [34, 29], [33, 35], [36, 38], [38, 42]] }, fill("gradient", bark, barkL, { angle: 0 }), { border: edge(barkD, barkL, "raised", 1) }),
      mask([[24, 26, 19, 28], [33, 29, 43, 27], [36, 33, 46, 34], [27, 33, 20, 34]], bark),
      P(shape("ellipse", 6, 11, 24, 12), fill("circuit", forest, leafL, { cells: 6 }), { border: edge(deep, lime, "raised", 2) }),
      P(shape("ellipse", 36, 9, 24, 11), fill("circuit", [32, 89, 12], lime, { cells: 6 }), { border: edge(deep, mint, "raised", 2) }),
      P(shape("ellipse", 20, 2, 26, 12), fill("circuit", mid, lime, { cells: 5 }), { border: edge(deep, mint, "raised", 2) }),
      P(shape("ellipse", 38, 27, 19, 10), fill("circuit", [32, 89, 12], leafL, { cells: 5 }), { border: edge(deep, lime, "raised", 2) }),
      dots([[11, 16], [22, 7], [33, 6], [47, 13], [56, 15], [45, 31], [51, 32]], goldL, 2), glowOp(1, 0.14, lime),
    ]),
    S("Bio-Reactor Tank", "glass bio-reactor · plasma broth with leaf electrodes and gauges · 6f", 6, [
      box(0, 0, 64, 64, wall), box(0, 54, 64, 10, deep), B(11, 5, 29, 50, steel, steelHi, "raised", 3),
      term(15, 10, 21, 40, "plasma", lime, leaf, { speed: 0.9, scale: 1.1 }, { shape: shape("capsule", 15, 10, 21, 40), bg: pond, noBorder: true }),
      P(shape("ellipse", 19, 20, 7, 16), flat(mint), { border: edge(deep, lime, "bevel", 1) }),
      P(shape("ellipse", 26, 28, 7, 16), flat(mint), { border: edge(deep, lime, "bevel", 1) }),
      dots([[22, 15], [29, 19], [24, 44], [30, 42]], mint, 1), B(9, 2, 33, 6, steel, steelHi, "raised", 2),
      box(42, 4, 5, 3, steelHi), mask([[37, 36, 42, 39]], steelHi), mask([[37, 36, 42, 37]], lime),
      B(41, 12, 20, 41, steel, steelHi, "raised", 2, { trim: [band("in", 2, dark, lime, deep, "ridge")] }),
      term(44, 16, 15, 14, "gauge", lime, goldL, { scale: 0.7, speed: 0.9 }, { bw: 1 }),
      term(44, 33, 15, 17, "bars", lime, goldL, { scale: 0.75, speed: 0.9 }, { bw: 1 }),
      B(8, 54, 50, 5, steel, steelHi, "raised", 2), ledRow(12, 56, 4, 4, lime, 2), glowOp(2, 0.24, lime),
    ]),
    S("Seed Vault Drawer", "wooden seed cabinet · one glowing drawer pulled open with a sprout · 5f", 5, [
      box(0, 0, 64, 64, wall), box(0, 60, 64, 4, barkD),
      B(4, 4, 56, 56, [113, 105, 53], cream, "raised", 3, { trim: [band("in", 2, barkD, gold, deep, "ridge")] }),
      ...[[9, 10, goldL], [26, 10, lime], [43, 10, mint], [9, 25, pink], [26, 25, leafL]].flatMap( ([x, y, c]: any) => [ box(x, y, 15, 12, [134, 125, 89], { border: edge(barkD, cream, "raised", 2) }), box(x + 2, y + 3, 8, 4, cream, { border: edge(barkD, bark, "bevel", 1) }), dots([[x + 3, y + 4], [x + 5, y + 5], [x + 7, y + 4]], c as RGB, 2), rd(x + 10, y + 7, 4, 4, gold, goldL, 1), ]),
      ...[40, 45].flatMap((y: number) => [ box(9, y, 15, 12, [134, 125, 89], { border: edge(barkD, cream, "raised", 2) }), box(11, y + 3, 8, 4, cream, { border: edge(barkD, bark, "bevel", 1) }), dots([[12, y + 4], [14, y + 5], [16, y + 4]], gold as RGB, 2), rd(19, y + 7, 4, 4, gold, goldL, 1), ]),
      mask([[48, 17, 50, 24]], mid), leafP(43, 12, 7, 5, leaf, leafL), leafP(49, 10, 8, 5, leafL, mint),
      rd(46, 7, 5, 5, lime, white, 1),
      B(37, 23, 21, 26, [134, 125, 89], cream, "raised", 2, { trim: [band("in", 2, barkD, goldL, deep, "ridge")] }),
      term(40, 27, 15, 11, "sparkle", goldL, lime, { speed: 0.7 }, { bw: 1, bg: pond }),
      dots([[42, 41], [46, 43], [51, 40], [54, 44]], goldL, 2), dots([[44, 45], [49, 46]], lime, 2),
      glowOp(2, 0.2, lime),
    ]),
    S("Pollinator Drone", "striped robot bee hovering beside a circuit-petal flower · 6f", 6, [
      box(0, 0, 64, 64, bg), box(0, 52, 64, 12, deep), box(0, 50, 64, 2, mid),
      P(shape("hexagon", 2, 5, 12, 11), flat(wall), { border: edge(deep, midL, "bevel", 1) }),
      P(shape("hexagon", 49, 3, 11, 10), flat(wall), { border: edge(deep, midL, "bevel", 1) }),
      P(shape("hexagon", 53, 26, 10, 9), flat(wall), { border: edge(deep, midL, "bevel", 1) }),
      dots([[7, 9], [12, 10], [53, 7], [57, 29]], goldD, 2),
      box(47, 36, 3, 16, mid, { border: edge(deep, leafL, "bevel", 1) }), leafP(36, 39, 12, 6, leaf, lime),
      leafP(50, 43, 11, 6, leafL, mint), rd(43, 17, 10, 10, cyan, white, 1), rd(36, 23, 10, 10, mint, white, 1),
      rd(50, 23, 10, 10, cyan, white, 1), rd(43, 33, 10, 10, mint, white, 1),
      P(shape("hexagon", 41, 21, 14, 14), gold, { border: edge(deep, goldL, "raised", 2) }),
      dots([[46, 26], [49, 28], [46, 30]], deep, 2), leafP(14, 15, 12, 9, mint, white),
      leafP(24, 13, 12, 9, mint, white), mask([[19, 17, 25, 18], [22, 21, 28, 22], [29, 15, 35, 16]], leafL),
      P(shape("ellipse", 12, 25, 21, 13), fill("stripes", gold, barkD, { cells: 4, angle: 90 }), { border: edge(barkD, goldL, "raised", 2) }),
      P({ kind: "polygon", points: [[13, 28], [7, 31], [13, 34]] }, flat(barkD), { border: edge(deep, bark, "bevel", 1) }),
      rd(31, 27, 9, 9, bark, steelHi, 1), rd(35, 29, 4, 4, lime, white, 1),
      mask([[36, 22, 37, 27], [41, 22, 42, 28], [19, 37, 20, 42], [26, 37, 27, 42], [32, 35, 33, 41]], bark),
      dots([[37, 21], [42, 21]], goldL, 2), dots([[39, 17], [42, 14]], lime, 1),
      dots([[30, 44], [34, 47], [37, 44]], goldL, 1), paletteCycle([[36, 17, 61, 44]], 0.35, "pingpong"),
      glowOp(2, 0.22, goldL),
    ]),
    S("Vine Growth Chart", "trellis wall · climbing vine wired with gold nodes and a growth monitor · 6f", 6, [
      box(0, 0, 64, 64, wall),
      mask([[6, 4, 7, 58], [20, 4, 21, 58], [34, 4, 35, 58], [48, 4, 49, 58], [2, 8, 62, 9], [2, 24, 62, 25], [2, 40, 62, 41], [2, 56, 62, 57]], forest),
      B(0, 58, 64, 6, soil, bark, "raised", 1),
      mask([[6, 56, 9, 48], [12, 48, 15, 40], [18, 40, 21, 32], [25, 32, 28, 24], [32, 24, 35, 16], [39, 16, 42, 10]], mid),
      mask([[7, 54, 8, 48], [13, 46, 14, 40], [19, 38, 20, 32], [26, 30, 27, 24], [33, 22, 34, 16], [40, 14, 41, 10]], leafL),
      leafP(1, 46, 8, 5), leafP(15, 46, 8, 5, leafL, mint), leafP(15, 36, 8, 5), leafP(30, 30, 8, 5, leafL, lime),
      leafP(34, 20, 8, 5), leafP(42, 11, 8, 5, leafL, mint),
      dots([[6, 52], [12, 44], [19, 36], [26, 28], [33, 20], [40, 13], [26, 9]], goldL, 2),
      rd(51, 4, 10, 10, gold, goldL, 2), rd(54, 7, 4, 4, lime, white, 1), mask([[49, 56, 52, 58]], steel),
      B(40, 32, 21, 24, steel, steelHi, "raised", 2, { trim: [band("in", 2, dark, lime, deep, "ridge")] }),
      term(43, 35, 15, 12, "chart", lime, goldL, { speed: 0.8 }, { bw: 1 }), ledRow(45, 49, 4, 3, goldL, 2),
      mask([[45, 52, 53, 53]], lime), glowOp(2, 0.2, lime),
    ]),
    S("Garden Weather Station", "dawn garden · solar-panel weather post with wave screen, gauge and vines · 6f", 6, [
      box(0, 0, 64, 64, [32, 36, 61]),
      dots([[5, 6], [14, 3], [52, 8], [59, 14], [44, 4], [20, 10], [60, 24]], mint, 1),
      P(shape("ellipse", -12, 54, 88, 20), flat(deep), { border: edge(bg, mid, "raised", 1) }),
      mask([[28, 30, 30, 36], [32, 36, 34, 44], [28, 44, 30, 50]], mid), leafP(23, 33, 6, 4),
      leafP(32, 40, 6, 4, leafL, mint), leafP(23, 48, 6, 4), B(29, 16, 5, 42, steel, steelHi, "raised", 1),
      P({ kind: "polygon", points: [[5, 10], [26, 5], [29, 16], [8, 21]] }, fill("grid", [93, 77, 255], [32, 36, 61], { cells: 4, thickness: 20 }), { border: edge(deep, mint, "raised", 2) }),
      box(28, 12, 5, 5, steelHi, { border: edge(deep, steel, "bevel", 1) }), box(30, 4, 2, 12, steelHi),
      P({ kind: "polygon", points: [[32, 4], [44, 8], [32, 12]] }, gold, { border: edge(deep, goldL, "bevel", 1) }),
      mask([[44, 13, 60, 15]], steelHi), rd(42, 10, 7, 7, steelHi, mint, 1), rd(57, 10, 7, 7, steelHi, mint, 1),
      rd(51, 18, 7, 7, steel, steelHi, 1),
      B(18, 27, 24, 18, steel, steelHi, "raised", 2, { trim: [band("in", 2, dark, lime, deep, "ridge")] }),
      term(20, 29, 20, 14, "wave", lime, goldL, { speed: 1.0, scale: 0.8 }, { bw: 1 }),
      glass(46, 36, 6, 20, null, { bg: pond, bw: 2 }), mask([[48, 46, 51, 55]], blue),
      mask([[43, 40, 46, 41], [43, 45, 46, 46], [43, 50, 46, 51]], mint),
      box(44, 56, 10, 3, steel, { border: edge(deep, steelHi, "bevel", 1) }),
      glass(12, 38, 4, 18, null, { bg: wall, bw: 1 }), mask([[13, 47, 15, 55]], goldL),
      mask([[8, 41, 11, 42], [8, 47, 11, 48], [8, 53, 11, 54]], mint), leafP(8, 52, 9, 5),
      leafP(48, 55, 9, 5, leafL, lime), leafP(14, 56, 7, 4, leafL, mint), glowOp(2, 0.18, lime),
    ]),
    S("Sap Tap", "close-up trunk with a steel tap dripping glowing data sap into a jar · 5f", 5, [
      box(0, 0, 64, 64, bg), box(0, 54, 64, 10, deep), box(0, 52, 64, 2, mid),
      dots([[44, 4], [56, 3], [62, 24], [48, 30]], mint, 1),
      B(4, 4, 26, 52, bark, barkL, "raised", 3, { trim: [band("in", 2, barkD, barkL, barkD, "ridge")] }),
      mask([[9, 8, 10, 32], [13, 14, 14, 46], [18, 9, 19, 28], [22, 20, 23, 50], [26, 10, 27, 38], [11, 36, 12, 50]], barkD),
      B(36, 1, 24, 24, steel, steelHi, "raised", 2, { trim: [band("in", 2, dark, lime, deep, "ridge")] }),
      term(40, 5, 16, 16, "terminal", lime, mint, { lines: ["SAP"], speed: 0.65 }, { bw: 1 }), leafP(56, 26, 6, 5),
      leafP(57, 34, 5, 4, leafL, lime), B(28, 22, 4, 10, steelHi, steelHi, "raised", 1),
      P(shape("capsule", 30, 24, 16, 6), steel, { border: edge(deep, steelHi, "raised", 1) }),
      box(35, 19, 2, 4, steelHi), rd(32, 13, 8, 7, gold, goldL, 2), mask([[35, 15, 37, 17]], deep),
      glass(35, 36, 22, 18, null, { bg: pond, lo: deep, hi: mint, style: "inset", bw: 2 }),
      P(rect(38, 46, 16, 6), fill("waves", lime, midL, { cells: 2, speed: 0.9 }), { clip: shape("rect", 37, 38, 18, 14) }),
      B(33, 34, 26, 4, steel, steelHi, "raised", 1), dots([[44, 31], [44, 40], [44, 43]], mint),
      dots([[41, 42], [49, 44]], goldL, 2), mask([[31, 27, 33, 28]], deep), glowOp(2, 0.2, lime),
    ]),
    S("Mushroom Mesh", "glowing mushroom cluster wired by a mycelium mesh · 5f", 5, [
      P({ kind: "whole" }, flat(bg), { content: C("fireflies", mint, goldL, { speed: 0.7 }) }),
      P(shape("ellipse", -10, 52, 84, 18), flat(deep), { border: edge(bg, mid, "raised", 1) }),
      mask([[10, 57, 54, 58], [16, 53, 50, 54], [16, 48, 17, 58], [34, 47, 35, 54], [50, 44, 51, 54]], mid),
      dots([[16, 48], [34, 47], [50, 44], [24, 54], [42, 54], [17, 57], [35, 57], [51, 56]], goldL, 2),
      B(13, 34, 7, 19, cream, white, "raised", 1),
      P(shape("ellipse", 5, 21, 24, 16), fill("circuit", mid, lime, { cells: 5 }), { border: edge(deep, mint, "raised", 2) }),
      dots([[10, 27], [18, 25], [15, 31], [21, 29]], cream, 2), B(28, 32, 9, 22, cream, white, "raised", 2),
      P(shape("ellipse", 17, 13, 31, 23), fill("circuit", goldD, goldL, { cells: 6 }), { border: edge(deep, goldL, "raised", 2) }),
      dots([[22, 20], [30, 17], [38, 22], [27, 27], [36, 28]], cream, 2),
      B(48, 40, 6, 13, cream, white, "raised", 1),
      P(shape("ellipse", 42, 29, 18, 14), fill("circuit", forest, leafL, { cells: 5 }), { border: edge(deep, mint, "raised", 2) }),
      dots([[46, 35], [52, 33], [50, 39]], mint, 2),
      P(shape("ellipse", 2, 42, 13, 10), fill("gradient", orange, goldL, { angle: 90 }), { border: edge(deep, goldL, "raised", 1) }),
      box(6, 51, 4, 4, cream, { border: edge(deep, bark, "bevel", 1) }), dots([[5, 45], [9, 47]], white, 2),
      glowOp(2, 0.18, goldL),
    ]),
    S("Listening Fern", "curved signal fern receiving rings · scope terminal at its base · 6f", 6, [
      box(0, 0, 64, 64, bg), box(0, 52, 64, 12, deep), box(0, 50, 64, 2, mid),
      P(shape("ring", 45, 9, 10, 10, { thickness: 1 }), lime, { clip: shape("rect", 20, 0, 44, 26) }),
      P(shape("ring", 39, 3, 22, 22, { thickness: 1 }), mint, { clip: shape("rect", 20, 0, 44, 26) }),
      P(shape("ring", 33, -3, 34, 34, { thickness: 1 }), goldL, { clip: shape("rect", 20, 0, 44, 26) }),
      dots([[50, 14], [52, 12], [47, 10]], goldL, 2),
      P({ kind: "polygon", points: [[6, 52], [10, 42], [17, 32], [26, 24], [36, 18], [43, 17], [43, 20], [36, 22], [28, 28], [21, 36], [15, 46], [11, 54]] }, fill("gradient", mid, leafL, { angle: 45 }), { border: edge(deep, lime, "bevel", 1) }),
      leafP(2, 40, 12, 5), leafP(8, 30, 11, 5, leafL, lime), leafP(15, 21, 11, 5), leafP(24, 14, 11, 5, leafL, mint),
      leafP(18, 42, 10, 5), leafP(25, 33, 10, 5, leafL, lime), leafP(32, 26, 10, 5),
      leafP(34, 9, 11, 5, leafL, mint), box(45, 6, 2, 6, steelHi), rd(42, 12, 8, 8, gold, goldL, 2),
      B(34, 34, 25, 19, steel, steelHi, "raised", 2, { trim: [band("in", 2, dark, lime, deep, "ridge")] }),
      term(38, 37, 18, 13, "scope", lime, goldL, { speed: 1.0 }, { bw: 1 }), leafP(57, 45, 5, 4),
      glowOp(2, 0.2, lime),
    ]),
    S("Circuit Pond", "night pond with ripple screen water · circuit lily pads and sensor buoy · 6f", 6, [
      box(0, 0, 64, 64, dark), dots([[6, 5], [16, 9], [42, 4], [58, 12], [3, 17], [36, 7]], mint, 1),
      rd(52, 3, 8, 8, cream, white, 1), box(0, 22, 64, 4, mid),
      mask([[5, 12, 6, 24], [10, 8, 11, 24], [14, 14, 15, 24], [55, 10, 56, 24], [59, 14, 60, 24]], mid),
      rd(4, 10, 4, 4, goldL, gold, 1), rd(9, 6, 4, 4, goldL, gold, 1), rd(54, 8, 4, 4, goldL, gold, 1),
      glass(2, 26, 60, 34, C("wavebars", mint, lime, { rows: 5, speed: 0.5 }), { shape: shape("round", 2, 26, 60, 34, { radius: 14 }), bg: pond, noBorder: true }),
      mask([[8, 30, 16, 31], [36, 28, 44, 29], [22, 34, 30, 35], [44, 31, 52, 32], [10, 54, 18, 55], [30, 55, 40, 56]], mint),
      leafP(25, 5, 10, 7, mint, white), leafP(33, 5, 10, 7, mint, white),
      mask([[28, 7, 34, 8], [37, 7, 43, 8]], leafL),
      P(shape("capsule", 25, 11, 15, 5), blue, { border: edge(deep, lilac, "raised", 1) }),
      mask([[18, 13, 26, 14]], blue), rd(39, 11, 6, 5, steelHi, white, 1), box(29, 24, 2, 7, steelHi),
      rd(27, 21, 6, 5, goldL, gold, 1), rd(26, 30, 8, 10, steel, steelHi, 2),
      P(shape("round", 8, 38, 18, 11), flat(leaf), { border: edge(deep, lime, "raised", 1) }),
      mask([[13, 42, 21, 43], [17, 40, 18, 45]], deep), dots([[13, 41], [20, 44]], goldL, 2),
      rd(15, 34, 6, 5, pink, white, 1), rd(18, 33, 4, 4, white, lilac, 1),
      P(shape("round", 38, 42, 18, 11), flat(leafL), { border: edge(deep, mint, "raised", 1) }),
      mask([[43, 46, 51, 47], [47, 44, 48, 49]], deep), dots([[43, 45], [50, 48]], goldL, 2),
      dots([[8, 5], [20, 8], [46, 9]], goldL, 1), glowOp(2, 0.2, mint),
    ]),
    S("Data Garden Poster", "framed garden poster · circuit leaf emblem, title and scrolling ticker · 4f", 4, [
      box(0, 0, 64, 64, dark),
      P(shape("chamfer", 4, 3, 56, 58, { corner: 3 }), fill("gradient", deep, bg, { angle: 90 }), { border: edge([4, 8, 12], mint, "raised", 3), trim: [band("in", 2, deep, lime, deep, "dashed")] }),
      dots([[7, 6], [55, 6], [7, 57], [55, 57]], goldL, 2),
      mask([[12, 16, 25, 17], [39, 17, 52, 18], [12, 20, 20, 21], [44, 21, 52, 22]], midL),
      dots([[12, 16], [51, 18], [12, 20], [51, 22]], goldL, 2),
      P(shape("ellipse", 25, 10, 14, 13), fill("circuit", leaf, mint, { cells: 4 }), { border: edge(deep, lime, "raised", 2) }),
      mask([[31, 23, 33, 29]], lime), dots([[31, 8], [38, 16], [28, 22]], goldL, 2),
      term(10, 28, 44, 19, "text", mint, lime, { lines: ["DATA", "GARDEN"], speed: 0.8 }),
      ledRow(14, 48, 10, 4, goldL, 2),
      term(10, 51, 44, 7, "ticker", goldL, lime, { lines: ["GROW NET GROW"], speed: 0.6 }), glowOp(2, 0.16, lime),
    ]),
    S("Sprout Test Tubes", "rack of three glass tubes · glowing liquid waves and sprouting leaves · 5f", 5, [
      box(0, 0, 64, 64, wall), box(0, 54, 64, 10, deep), box(0, 52, 64, 2, mid),
      ...[6, 25, 44].flatMap((x: number, i: number) => [ glass(x, 8, 14, 44, null, { shape: shape("capsule", x, 8, 14, 44), bg: pond, lo: deep, hi: mint, style: "inset", bw: 2 }), P(rect(x + 2, 31 + i * 4, 10, 31 - i * 4), fill("waves", ([lime, goldL, cyan] as RGB[])[i], ([leaf, gold, mint] as RGB[])[i], { cells: 2, speed: 0.8 + i * 0.2 }), { clip: shape("capsule", x, 8, 14, 44) }), dots([[x + 4, 27 + i * 4], [x + 8, 23 + i * 4]], white, 1), mask([[x + 6, 2, x + 8, 7]], mid), leafP(x + 1, 0, 7, 5), leafP(x + 7, 1, 7, 5, leafL, mint), B(x - 1, 5, 16, 5, steel, steelHi, "raised", 1), ]),
      B(4, 33, 56, 5, steel, steelHi, "raised", 2),
      ...[6, 25, 44].flatMap((x: number, i: number) => [ box(x + 2, 34, 10, 3, cream, { border: edge(barkD, bark, "bevel", 1) }), dots([[x + 3, 35], [x + 6, 35]], ([lime, goldL, cyan] as RGB[])[i], 2), ]),
      glowOp(2, 0.2, lime),
    ]),
    S("Hanging Terrarium Globe", "round glass globe on a chain · miniature circuit tree inside · 5f", 5, [
      box(0, 0, 64, 64, dark),
      dots([[5, 5], [12, 14], [54, 8], [59, 22], [8, 40], [60, 44], [4, 58], [56, 58], [3, 22], [61, 6]], mint, 1),
      mask([[31, 1, 33, 3], [31, 5, 33, 7]], steelHi), B(25, 6, 14, 6, steel, steelHi, "raised", 2),
      P(shape("round", 8, 10, 48, 48, { radius: 20 }), flat(pond), { border: edge(deep, mint, "raised", 3), trim: [band("in", 2, deep, leafL, deep, "ridge")] }),
      term(12, 14, 40, 40, "sparkle", mint, goldL, { speed: 0.6 }, { shape: shape("round", 12, 14, 40, 40, { radius: 16 }), bg: pond, noBorder: true }),
      P(shape("ellipse", 14, 44, 36, 14), flat(deep), { border: edge(bg, mid, "bevel", 1), clip: shape("round", 12, 14, 40, 40, { radius: 16 }) }),
      P(shape("blob", 20, 20, 24, 18, { power: 2.3 }), fill("circuit", [32, 89, 12], lime, { cells: 5 }), { border: edge(deep, mint, "raised", 2), clip: shape("round", 12, 14, 40, 40, { radius: 16 }) }),
      P({ kind: "polygon", points: [[29, 48], [30, 40], [27, 36], [30, 36], [31, 32], [33, 32], [34, 36], [38, 35], [35, 40], [35, 48]] }, fill("gradient", bark, barkL, { angle: 0 }), { border: edge(barkD, barkL, "raised", 1), clip: shape("round", 12, 14, 40, 40, { radius: 16 }) }),
      mask([[25, 48, 30, 49], [35, 48, 40, 49]], mid), mask([[13, 22, 15, 32], [16, 17, 18, 21]], white),
      rd(29, 58, 6, 5, steel, steelHi, 1), glowOp(2, 0.22, mint),
    ]),
    S("Garden Gate Arch", "wooden garden arch wrapped in leaves · fireflies glowing inside · 5f", 5, [
      box(0, 0, 64, 64, bg),
      P(shape("arch", 6, 6, 52, 52), fill("gradient", bark, barkL, { angle: 0 }), { border: edge(barkD, leafL, "raised", 3) }),
      term(14, 20, 36, 38, "fireflies", mint, goldL, { speed: 0.8 }, { shape: shape("arch", 14, 20, 36, 38), bg: deep, noBorder: true }),
      P(shape("ellipse", -12, 50, 88, 20), flat(deep), { border: edge(bg, mid, "raised", 1) }),
      P(shape("ellipse", 20, 52, 24, 10), flat([134, 125, 89]), { border: edge(deep, goldD, "bevel", 1) }),
      leafP(2, 28, 8, 5), leafP(3, 38, 8, 5, leafL, mint), leafP(2, 46, 8, 5), leafP(8, 14, 8, 5, leafL, lime),
      leafP(16, 6, 8, 5), leafP(26, 2, 8, 5, leafL, mint), leafP(36, 3, 8, 5), leafP(46, 7, 8, 5, leafL, lime),
      leafP(54, 16, 8, 5), leafP(54, 28, 8, 5, leafL, mint), leafP(54, 38, 8, 5), leafP(54, 46, 8, 5, leafL, lime),
      rd(3, 22, 5, 5, pink, white, 1), rd(56, 22, 5, 5, goldL, gold, 1), rd(12, 9, 5, 5, orange, white, 1),
      rd(48, 11, 5, 5, pink, white, 1), rd(3, 43, 5, 5, goldL, gold, 1), rd(56, 43, 5, 5, orange, white, 1),
      B(16, 5, 32, 13, barkL, goldL, "raised", 2),
      term(18, 7, 28, 9, "text", mint, goldL, { lines: ["GROW"], speed: 0.6 }), glowOp(2, 0.2, lime),
    ]),
  ];
}
