import {
  S, P, rect, shape, box, C, fill, edge, band, glass, mask,
  ledRow, dots, grainOp, glowOp, paletteCycle, term,
} from "./kit";
import type { Scene, RGB } from "./kit";

const space: RGB = [12, 16, 24];
const deep: RGB = [24, 36, 49];
const panel: RGB = [32, 32, 40];
const steelD: RGB = [53, 57, 61];
const steel: RGB = [109, 121, 117];
const steelM: RGB = [146, 150, 154];
const steelHi: RGB = [194, 198, 202];
const white: RGB = [235, 227, 231];
const orange: RGB = [255, 146, 20];
const orangeHi: RGB = [255, 178, 24];
const amber: RGB = [255, 219, 40];
const rust: RGB = [117, 40, 0];
const red: RGB = [243, 8, 0];
const holo: RGB = [134, 134, 251];
const pale: RGB = [178, 178, 255];
const star: RGB = [243, 247, 251];

const starsPt: [number, number][] = [
  [4, 5], [12, 9], [20, 4], [29, 8], [39, 5], [50, 9], [58, 4], [6, 20],
  [55, 22], [10, 32], [60, 37], [16, 12], [45, 14], [33, 3], [25, 28],
];
const flatC = (c: RGB) => ({ kind: "flat", colour: c });
const hazard = (x: number, y: number, w: number, h: number, clip?: any) =>
  P(rect(x, y, w, h), fill("hazard", amber, space, { cells: 4, angle: 45 }),
    { border: edge(space, orangeHi, "bevel", 1), ...(clip ? { clip } : {}) });
const boltRow = (x: number, y: number, n: number, step: number, c: RGB = steelHi) =>
  dots(Array.from({ length: n }, (_, i) => [x + i * step, y] as [number, number]), c, 2);
const gear = (x: number, y: number, s: number, teeth: number, depth: number, c1: RGB, c2: RGB, hi: RGB) =>
  P(shape("gear", x, y, s, s, { teeth, depth }), fill("gradient", c1, c2, { angle: 45 }),
    { border: edge(space, hi, "raised", 2) });

export function orbitalFactoryScenes(): Scene[] {
  return [
    S("Dock Bay 07", "open orbital dock door · cargo ship in the bay and bay sign · 6f", 6, [
      box(0, 0, 64, 64, steelD, { border: edge(space, steel, "groove", 2) }), box(5, 4, 54, 54, panel, { border: edge(space, steelM, "raised", 3), trim: [band("in", 2, steelD, orange, space, "ridge")], }),
      box(11, 10, 42, 36, space, { border: edge(space, steelHi, "inset", 2) }), dots(starsPt.slice(0, 11), star),
      P(shape("round", 43, 13, 8, 8, { radius: 3 }), fill("radial", pale, deep, { contrast: 1.2 }), { border: edge(space, holo, "bevel", 1) }),
      P(shape("capsule", 19, 25, 25, 11), fill("gradient", steelHi, steel, { angle: 90 }), { border: edge(space, white, "raised", 2), trim: [band("in", 1, steelD, orange, space, "ridge")] }),
      P(shape("capsule", 22, 20, 10, 7), steelM, { border: edge(space, steelHi, "bevel", 1) }), mask([[27, 29, 33, 32], [35, 29, 41, 32]], amber), mask([[30, 36, 32, 42], [36, 36, 38, 42]], steelD),
      hazard(11, 10, 42, 4), hazard(11, 42, 42, 4), term(17, 47, 30, 8, "text", amber, orange, { lines: ["BAY 07"] }, { bw: 1, lo: space, hi: steel }), P(shape("round", 8, 14, 3, 3, { radius: 1 }), flatC(red)),
      P(shape("round", 53, 14, 3, 3, { radius: 1 }), flatC(orange)), glowOp(2, 0.24, orange), paletteCycle([[27, 31, 41, 34]], 0.55, "pingpong"),
    ]),
    S("Assembly Robot Arm", "orange industrial arm placing a glowing chip on a bench · 6f", 6, [
      box(0, 0, 64, 64, space), box(3, 3, 58, 42, panel, { border: edge(space, steelD, "raised", 3), trim: [band("in", 2, steelD, orange, space, "ridge")] }),
      mask([[8, 8, 28, 9], [8, 8, 9, 28], [36, 8, 56, 9], [55, 8, 56, 28]], steelD), box(0, 44, 64, 20, steelD, { border: edge(space, steel, "raised", 2) }), hazard(0, 46, 64, 4),
      box(8, 35, 20, 10, steel, { border: edge(space, steelHi, "raised", 2), trim: [band("in", 1, orange, amber, space, "ridge")] }),
      P(shape("round", 12, 29, 13, 10, { radius: 4 }), steelHi, { border: edge(space, steel, "raised", 2) }),
      P({ kind: "polygon", points: [[16, 32], [22, 37], [41, 21], [37, 15]] }, fill("gradient", orangeHi, orange, { angle: 45 }), { border: edge(space, amber, "raised", 2), trim: [band("in", 1, rust, orange, space)] }),
      P(shape("round", 34, 13, 11, 11, { radius: 4 }), steelHi, { border: edge(space, steel, "raised", 2) }), P(shape("round", 37, 16, 5, 5, { radius: 2 }), flatC(rust)),
      P({ kind: "polygon", points: [[38, 19], [43, 15], [55, 32], [49, 36]] }, fill("gradient", orangeHi, orange, { angle: 45 }), { border: edge(space, amber, "raised", 2) }),
      box(45, 34, 11, 6, steelD, { border: edge(space, steelHi, "raised", 2) }), mask([[46, 40, 49, 45], [52, 40, 55, 45]], steelHi), box(46, 45, 8, 6, amber, { border: edge(space, white, "glow", 2) }),
      box(20, 58, 32, 5, steel, { border: edge(space, steelHi, "raised", 2) }), term(38, 48, 22, 9, "bars", amber, orange, { speed: 0.9 }, { bw: 1, lo: space, hi: steel }), boltRow(8, 12, 3, 5, steelM),
      dots([[45, 43], [54, 43], [48, 40], [52, 39]], amber), paletteCycle([[46, 45, 54, 51]], 0.55, "pingpong"), glowOp(3, 0.26, orange),
    ]),
    S("Cargo Crate Stack", "stacked freight crates · barcode labels and one open glowing crate · 5f", 5, [
      box(0, 0, 64, 64, space), dots(starsPt.slice(0, 8), steelD), box(0, 48, 64, 16, steelD, { border: edge(space, steel, "raised", 2) }), hazard(0, 50, 64, 4),
      box(5, 29, 24, 20, steel, { border: edge(space, steelHi, "raised", 3), trim: [band("in", 2, steelD, orange, space, "ridge")] }), mask([[5, 37, 29, 39], [16, 29, 18, 49]], steelD),
      term(7, 32, 20, 9, "text", amber, orange, { lines: ["FRAG"] }, { bw: 1, lo: space, hi: steelHi }), boltRow(8, 45, 4, 5, amber),
      box(15, 11, 26, 18, panel, { border: edge(space, steelM, "raised", 3), trim: [band("in", 2, deep, amber, space, "ridge")] }), hazard(17, 13, 22, 4),
      term(18, 18, 20, 8, "text", amber, orange, { lines: ["BOX"] }, { bw: 1, lo: space, hi: steel }),
      box(37, 34, 23, 15, steelD, { border: edge(space, steelHi, "raised", 3), trim: [band("in", 1, rust, orange, space, "ridge")] }),
      P({ kind: "polygon", points: [[37, 34], [60, 34], [56, 26], [42, 26]] }, steelM, { border: edge(space, steelHi, "raised", 2) }), box(41, 40, 15, 5, space, { border: edge(space, steel, "inset", 1) }),
      P(shape("blob", 43, 37, 11, 8, { power: 2.3 }), fill("plasma", amber, orange, { contrast: 1.4, speed: 0.6 }), { border: edge(space, amber, "glow", 2) }),
      dots([[48, 35], [53, 38], [45, 34], [50, 32]], amber), P(shape("round", 44, 45, 5, 5, { radius: 2 }), flatC(red), { border: edge(space, steelHi, "bevel", 1) }), boltRow(9, 23, 4, 5, steelHi),
      glowOp(3, 0.24, orange), paletteCycle([[43, 37, 54, 45]], 0.45, "pingpong"),
    ]),
    S("Conveyor Line", "scanner arch over a moving conveyor · crates and progress readout · 6f", 6, [
      box(0, 0, 64, 64, space), box(0, 0, 64, 14, panel, { border: edge(space, steelD, "groove", 2) }), mask([[4, 4, 24, 5], [4, 4, 5, 10], [40, 4, 60, 5], [59, 4, 60, 10]], steelD),
      term(17, 3, 30, 9, "bars", amber, holo, { speed: 0.9 }, { bw: 1, lo: space, hi: steel }),
      box(7, 17, 7, 36, steel, { border: edge(space, steelHi, "raised", 2), trim: [band("in", 1, steelD, orange, space, "ridge")] }),
      box(50, 17, 7, 36, steel, { border: edge(space, steelHi, "raised", 2), trim: [band("in", 1, steelD, orange, space, "ridge")] }),
      box(7, 13, 50, 7, steelM, { border: edge(space, steelHi, "raised", 2), trim: [band("in", 1, steelD, amber, space, "ridge")] }),
      term(18, 20, 28, 22, "scanGate", holo, pale, { speed: 1.1 }, { bg: [16, 24, 40], lo: space, hi: holo }), box(2, 44, 60, 9, steelD, { border: edge(space, steelHi, "raised", 3) }),
      mask([[6, 49, 10, 53], [17, 49, 21, 53], [28, 49, 32, 53], [39, 49, 43, 53], [50, 49, 54, 53]], steel), mask([[10, 46, 58, 48]], steelM),
      ...[[12, 34, 10, 10, orange], [25, 35, 12, 9, steelM], [42, 32, 11, 12, amber]].map(([x, y, w, h, c]) => box(x, y, w, h, c, { border: edge(space, steelHi, "raised", 2), trim: [band("in", 1, rust, orange, space)] })),
      mask([[29, 38, 35, 41], [45, 36, 50, 40]], space), ledRow(10, 16, 2, 3, red, 2), ledRow(52, 16, 2, 3, amber, 2), paletteCycle([[18, 20, 46, 42]], 0.4, "pingpong"), glowOp(3, 0.22, holo),
    ]),
    S("Crane Control Console", "operator desk with joystick · dock view window and progress screen · 5f", 5, [
      box(0, 0, 64, 64, space), box(5, 4, 54, 20, space, { border: edge(space, steelHi, "raised", 3), trim: [band("in", 2, steelD, orange, space, "ridge")], }), dots(starsPt.slice(4, 13), star),
      mask([[8, 15, 56, 17], [38, 7, 40, 16], [22, 11, 40, 13], [21, 13, 23, 22]], orange), box(20, 20, 8, 5, amber, { border: edge(space, orange, "bevel", 1) }),
      P({ kind: "polygon", points: [[4, 30], [60, 30], [64, 46], [0, 46]] }, fill("gradient", steelM, steel, { angle: 90 }), { border: edge(space, steelHi, "raised", 3) }),
      box(0, 44, 64, 20, steelD, { border: edge(space, steel, "raised", 2), trim: [band("in", 2, space, orange, space, "ridge")], }),
      term(6, 32, 28, 16, "chart", amber, orange, { speed: 0.8 }, { bw: 1, lo: space, hi: steelHi }), P(shape("round", 39, 34, 9, 9, { radius: 4 }), steelHi, { border: edge(space, steel, "raised", 2) }),
      mask([[43, 36, 45, 43]], orange), ledRow(51, 35, 3, 4, amber, 2), ledRow(51, 41, 3, 4, red, 2), box(38, 47, 18, 5, steel, { border: edge(space, steelHi, "raised", 2) }),
      P(shape("round", 46, 45, 8, 6, { radius: 2 }), steelD, { border: edge(space, steelHi, "bevel", 1) }), mask([[49, 34, 51, 46]], orangeHi),
      P(shape("round", 47, 31, 5, 5, { radius: 2 }), amber, { border: edge(space, orange, "bevel", 1) }), mask([[9, 51, 15, 54], [19, 51, 25, 54], [29, 51, 35, 54]], amber),
      dots([[50, 39], [54, 49], [59, 20], [25, 15]], orange), glowOp(2, 0.22, orange),
    ]),
    S("Fuel Canister", "pressurized orange fuel tank · hazard band, gauge and venting steam · 5f", 5, [
      box(0, 0, 64, 64, space), dots(starsPt.slice(0, 9), steelD), box(0, 54, 64, 10, steelD, { border: edge(space, steel, "raised", 2) }), hazard(0, 56, 64, 4),
      P(shape("capsule", 17, 13, 30, 42), fill("gradient", orangeHi, rust, { angle: 0 }), { border: edge(space, steelHi, "raised", 3), trim: [band("in", 2, orange, amber, space, "ridge")] }),
      hazard(17, 36, 30, 7, shape("capsule", 17, 13, 30, 42)), box(25, 5, 14, 9, steelM, { border: edge(space, steelHi, "raised", 3), trim: [band("in", 2, steelD, orange, space, "ridge")], }),
      box(28, 2, 8, 4, steelD, { border: edge(space, steelHi, "bevel", 1) }), mask([[18, 17, 22, 19], [42, 17, 46, 19], [18, 47, 22, 49], [42, 47, 46, 49]], steelHi),
      term(26, 14, 12, 11, "gauge", holo, amber, { speed: 0.9 }, { bw: 1, lo: space, hi: steelHi }), term(22, 26, 20, 9, "text", amber, orange, { lines: ["FUEL"] }, { bw: 1, lo: space, hi: steel }),
      mask([[23, 44, 29, 46], [33, 44, 39, 46]], space), P(shape("round", 8, 56, 7, 6, { radius: 3 }), steelM, { border: edge(space, steel, "bevel", 1) }),
      P(shape("round", 50, 56, 7, 6, { radius: 3 }), steelM, { border: edge(space, steel, "bevel", 1) }), dots([[10, 11], [14, 7], [7, 16], [12, 4]], steelM, 2), dots([[52, 10], [56, 7], [48, 14]], steel, 2),
      glowOp(3, 0.24, orange), paletteCycle([[26, 16, 38, 29]], 0.45, "pingpong"),
    ]),
    S("Maintenance Drone", "round hovering repair drone · lens eye, thrusters and claw · 6f", 6, [
      box(0, 0, 64, 64, space), box(0, 50, 64, 14, panel, { border: edge(space, steelD, "groove", 2) }), hazard(0, 52, 64, 4), P(shape("ellipse", 17, 50, 30, 7), flatC(space)),
      P(shape("round", 15, 15, 34, 26, { radius: 12 }), fill("gradient", steelHi, steel, { angle: 90 }), { border: edge(space, steelHi, "raised", 3), trim: [band("in", 2, steelD, orange, space, "ridge")] }),
      term(24, 21, 16, 12, "pulse", holo, pale, { speed: 1.1 }, { shape: shape("round", 24, 21, 16, 12, { radius: 5 }), bg: [8, 12, 20], bw: 2, lo: space, hi: steelHi }), mask([[31, 11, 33, 16]], steelD),
      dots([[32, 9]], red, 2), box(9, 24, 7, 6, steelD, { border: edge(space, steelM, "raised", 2) }), box(48, 24, 7, 6, steelD, { border: edge(space, steelM, "raised", 2) }),
      mask([[6, 26, 9, 28], [55, 26, 58, 28]], steelHi), P({ kind: "polygon", points: [[6, 30], [10, 30], [12, 38], [8, 41], [4, 37]] }, orange, { border: edge(space, amber, "bevel", 1) }),
      mask([[4, 32, 7, 34], [9, 32, 12, 34]], steelD), P({ kind: "polygon", points: [[25, 41], [39, 41], [36, 47], [28, 47]] }, orange, { border: edge(space, amber, "bevel", 1) }),
      P({ kind: "polygon", points: [[30, 47], [34, 47], [33, 54], [31, 54]] }, fill("gradient", amber, red, { angle: 90 })),
      P(shape("round", 44, 40, 8, 6, { radius: 2 }), steelM, { border: edge(space, steelHi, "bevel", 1) }), ledRow(17, 30, 4, 4, amber, 2), mask([[43, 39, 49, 41]], orange),
      dots([[10, 16], [53, 16], [6, 44], [56, 44]], orange, 2), glowOp(3, 0.24, holo), paletteCycle([[24, 21, 40, 33]], 0.5, "pingpong"),
    ]),
    S("Factory Sector Sign", "riveted industrial sign · orange gear seal and sector lettering · 5f", 5, [
      box(0, 0, 64, 64, space), box(4, 4, 56, 56, panel, { border: edge(space, steelD, "groove", 2) }), mask([[16, 0, 20, 8], [44, 0, 48, 8]], steelM),
      box(6, 8, 52, 44, steelD, { border: edge(space, steelHi, "raised", 3), trim: [band("in", 2, panel, orange, space, "ridge")], }), gear(11, 16, 20, 8, 68, orangeHi, orange, amber),
      P(shape("round", 16, 21, 10, 10, { radius: 4 }), flatC(steelD), { border: edge(space, steelHi, "bevel", 2) }), P(shape("round", 19, 24, 4, 4, { radius: 2 }), flatC(amber)),
      term(31, 15, 24, 9, "text", amber, orange, { lines: ["ORBIT"] }, { bw: 1, lo: space, hi: steelM }), term(31, 26, 24, 9, "text", white, orange, { lines: ["SEC 7"] }, { bw: 1, lo: space, hi: steelM }),
      hazard(8, 39, 48, 6), boltRow(10, 13, 4, 14, steelHi), boltRow(10, 48, 4, 14, steelHi), dots([[12, 44], [22, 44], [32, 44], [42, 44], [52, 44]], orange), ledRow(14, 51, 6, 6, amber, 2),
      glowOp(2, 0.22, orange),
    ]),
    S("Airlock Door", "octagonal pressure door · round porthole, locking bars and LOCKED readout · 5f", 5, [
      box(0, 0, 64, 64, panel, { border: edge(space, steelD, "groove", 2) }), hazard(3, 4, 58, 4), hazard(3, 54, 58, 4),
      P(shape("octagon", 9, 5, 46, 50), fill("gradient", steelHi, steel, { angle: 90 }), { border: edge(space, white, "raised", 3), trim: [band("in", 2, steelD, orange, space, "ridge")] }),
      mask([[11, 15, 15, 21], [11, 35, 15, 41], [49, 15, 53, 21], [49, 35, 53, 41]], steelD),
      P(shape("round", 23, 12, 18, 18, { radius: 8 }), fill("radial", deep, space, { contrast: 1.2 }), { border: edge(space, steelHi, "inset", 3) }),
      dots([[27, 16], [34, 18], [30, 24], [37, 23], [25, 22]], star), term(16, 40, 32, 8, "text", amber, orange, { lines: ["LOCKED"] }, { bw: 1, lo: space, hi: steelD }), mask([[32, 31, 32, 39]], steelD),
      boltRow(14, 8, 2, 6, steelHi), boltRow(42, 8, 2, 6, steelHi), boltRow(14, 51, 2, 6, steelHi), boltRow(42, 51, 2, 6, steelHi),
      P(shape("round", 30, 30, 4, 4, { radius: 1 }), flatC(red), { border: edge(space, amber, "glow", 1) }), glowOp(2, 0.22, amber),
    ]),
    S("Cargo Scanner Arch", "walk-through scanner gate · scanning light and crate in transit · 6f", 6, [
      box(0, 0, 64, 64, space), box(0, 52, 64, 12, steelD, { border: edge(space, steel, "raised", 2) }), hazard(0, 54, 64, 4),
      P(shape("arch", 7, 5, 50, 50), steelD, { border: edge(space, steelHi, "raised", 3), trim: [band("in", 2, panel, amber, space, "ridge")], }),
      P(shape("arch", 15, 14, 34, 41), fill("gradient", [16, 24, 48], deep, { angle: 90 }), { border: edge(space, holo, "inset", 2) }),
      term(15, 14, 34, 41, "scanGate", holo, pale, { speed: 1.1 }, { shape: shape("arch", 15, 14, 34, 41), bg: [12, 20, 38], noBorder: true }),
      box(23, 36, 18, 17, steel, { border: edge(space, amber, "raised", 2), trim: [band("in", 2, steelD, orange, space, "ridge")], }), mask([[26, 40, 32, 42], [35, 40, 38, 44], [26, 45, 30, 47]], steelD),
      term(18, 6, 28, 8, "text", amber, holo, { lines: ["SCAN"] }, { bw: 1, lo: space, hi: steelHi }), ledRow(9, 17, 2, 4, amber, 2), ledRow(9, 39, 2, 4, holo, 2),
      ledRow(52, 17, 2, 4, amber, 2), ledRow(52, 39, 2, 4, holo, 2), dots([[4, 8], [59, 12], [4, 46], [59, 48], [8, 4], [56, 4]], star), box(2, 28, 6, 12, panel, { border: edge(space, steelM, "raised", 1) }),
      mask([[3, 30, 7, 32], [3, 35, 7, 37]], amber), paletteCycle([[15, 14, 49, 55]], 0.4, "pingpong"), glowOp(3, 0.24, holo),
    ]),
    S("Robot Loader", "boxy orange cargo robot · glowing beacon and lifted crate · 6f", 6, [
      box(0, 0, 64, 64, space), box(0, 0, 64, 40, panel, { border: edge(space, steelD, "groove", 2) }), box(0, 48, 64, 16, steelD, { border: edge(space, steel, "raised", 2) }), hazard(0, 50, 64, 4),
      box(8, 30, 26, 18, orange, { border: edge(space, orangeHi, "raised", 3), trim: [band("in", 2, rust, amber, space, "ridge")], }),
      box(11, 13, 20, 16, steelM, { border: edge(space, steelHi, "raised", 3), trim: [band("in", 2, steelD, holo, space, "ridge")], }),
      term(15, 18, 12, 8, "text", amber, orange, { lines: ["R7"] }, { bw: 1, lo: space, hi: steelHi }), dots([[23, 16], [27, 16]], holo, 2), mask([[19, 10, 23, 13]], steelD),
      P(shape("round", 19, 7, 7, 6, { radius: 2 }), flatC(amber), { border: edge(space, orange, "glow", 1) }), box(34, 16, 5, 34, steelM, { border: edge(space, steelHi, "raised", 2) }),
      mask([[36, 20, 37, 46]], steelD), box(39, 40, 19, 4, steelHi, { border: edge(space, steel, "raised", 2) }),
      box(45, 26, 13, 14, steel, { border: edge(space, steelHi, "raised", 2), trim: [band("in", 1, steelD, amber, space, "ridge")], }), mask([[48, 29, 49, 36], [51, 29, 52, 36], [54, 29, 55, 36]], amber),
      box(47, 32, 9, 2, space), P(shape("round", 11, 42, 12, 12, { radius: 5 }), steelD, { border: edge(space, steelHi, "raised", 2) }),
      P(shape("round", 24, 42, 12, 12, { radius: 5 }), steelD, { border: edge(space, steelHi, "raised", 2) }),
      P(shape("round", 14, 45, 6, 6, { radius: 2 }), amber), P(shape("round", 27, 45, 6, 6, { radius: 2 }), amber), mask([[39, 58, 58, 60]], steelM), paletteCycle([[19, 7, 26, 13]], 0.45, "pingpong"),
      glowOp(2, 0.26, orange), grainOp(0.015),
    ]),
    S("Zero-G Welding", "space welder beside a curved station hull · torch sparks and tether · 6f", 6, [
      box(0, 0, 64, 64, space), dots(starsPt, star),
      P(shape("round", 35, 9, 42, 58, { radius: 20 }), fill("steel", steelM, steelD, { cells: 6, contrast: 1.15 }), { border: edge(space, steelHi, "raised", 3), trim: [band("in", 2, steelD, orange, space, "ridge")] }),
      mask([[40, 16, 42, 26], [52, 16, 54, 26], [40, 36, 42, 46], [52, 36, 54, 46], [42, 26, 54, 28], [42, 46, 54, 48]], steel), mask([[49, 33, 53, 39]], amber),
      mask([[7, 42, 12, 48], [7, 42, 30, 44], [18, 44, 20, 55]], steelM), box(4, 33, 8, 16, steelD, { border: edge(space, steelHi, "raised", 2), trim: [band("in", 1, orange, amber, space)] }),
      P(shape("round", 11, 17, 19, 17, { radius: 8 }), fill("gradient", white, steelM, { angle: 90 }), { border: edge(space, steelHi, "raised", 3) }),
      box(16, 22, 10, 8, space, { border: edge(space, steel, "inset", 2) }), mask([[17, 23, 20, 26], [18, 24, 19, 25]], holo),
      P(shape("capsule", 10, 34, 20, 16), fill("gradient", white, steelM, { angle: 0 }), { border: edge(space, steelHi, "raised", 2), trim: [band("in", 2, steelD, orange, space, "ridge")] }),
      P({ kind: "polygon", points: [[7, 36], [3, 48], [10, 44], [12, 36]] }, orange, { border: edge(space, amber, "bevel", 1) }),
      P({ kind: "polygon", points: [[27, 36], [37, 31], [39, 35], [29, 41]] }, steelM, { border: edge(space, steelHi, "raised", 2) }), box(33, 30, 6, 6, orange, { border: edge(space, amber, "bevel", 1) }),
      dots([[37, 30], [40, 28], [42, 32], [39, 34], [43, 25], [35, 27], [45, 29]], amber, 2), dots([[38, 26], [44, 33], [47, 27], [42, 23]], white, 1), dots([[11, 51], [15, 53], [8, 54], [18, 50]], steelD, 2),
      glowOp(3, 0.3, amber), paletteCycle([[34, 26, 46, 35]], 0.55, "pingpong"),
    ]),
    S("Orbital Shipyard Window", "wide viewport · half-built station, solar arrays and dock lights · 6f", 6, [
      box(0, 0, 64, 64, steelD, { border: edge(space, steel, "groove", 2) }), box(4, 4, 56, 48, steel, { border: edge(space, steelHi, "raised", 3), trim: [band("in", 2, panel, orange, space, "ridge")], }),
      term(8, 8, 48, 36, "sparkle", star, holo, { speed: 0.6 }, { bg: [12, 16, 24], lo: space, hi: steelHi }),
      P(rect(8, 24, 16, 9), fill("grid", holo, deep, { cells: 4, thickness: 16 }), { border: edge(space, pale, "groove", 1) }),
      P(rect(40, 24, 16, 9), fill("grid", holo, deep, { cells: 4, thickness: 16 }), { border: edge(space, pale, "groove", 1) }),
      P(shape("capsule", 21, 22, 22, 12), fill("gradient", steelHi, steel, { angle: 90 }), { border: edge(space, white, "raised", 2), trim: [band("in", 1, steelD, orange, space)] }),
      P(shape("capsule", 29, 14, 7, 12), steelM, { border: edge(space, steelHi, "raised", 2) }), mask([[24, 27, 28, 30], [31, 27, 35, 30], [38, 27, 41, 30]], amber),
      mask([[8, 34, 56, 36], [20, 14, 22, 22], [44, 14, 46, 22]], steel), P(shape("round", 13, 12, 8, 8, { radius: 3 }), flatC(orange), { border: edge(space, amber, "glow", 1) }),
      dots([[48, 16], [52, 20], [44, 20], [54, 12]], star), box(8, 51, 48, 9, panel, { border: edge(space, steelHi, "raised", 2) }),
      term(10, 52, 30, 8, "text", amber, orange, { lines: ["DOCK 3"] }, { bw: 1, lo: space, hi: steel }), ledRow(42, 54, 4, 3, amber, 2), dots([[7, 7], [56, 7], [7, 49], [56, 49]], orange, 2),
      paletteCycle([[9, 9, 55, 43]], 0.35, "pingpong"), glowOp(2, 0.2, holo),
    ]),
    S("Hazard Tank Cluster", "three storage tanks with linked pipes and gauges · industrial bay · 5f", 5, [
      box(0, 0, 64, 64, space), box(0, 0, 64, 50, panel, { border: edge(space, steelD, "groove", 2) }), mask([[2, 12, 62, 13], [2, 30, 62, 31], [20, 2, 21, 50], [42, 2, 43, 50]], steelD),
      box(0, 48, 64, 16, steelD, { border: edge(space, steel, "raised", 2) }), hazard(0, 50, 64, 4), mask([[17, 9, 26, 12], [37, 9, 47, 12], [26, 10, 28, 20], [45, 10, 47, 22], [6, 22, 12, 26]], steelM),
      P(shape("capsule", 5, 22, 15, 32), fill("gradient", orangeHi, rust, { angle: 0 }), { border: edge(space, steelHi, "raised", 3), trim: [band("in", 2, orange, amber, space)] }),
      P(shape("capsule", 22, 8, 20, 44), fill("gradient", steelHi, steel, { angle: 0 }), { border: edge(space, white, "raised", 3), trim: [band("in", 2, steelD, orange, space)] }),
      P(shape("capsule", 44, 18, 15, 34), fill("gradient", steelHi, steelM, { angle: 0 }), { border: edge(space, steelHi, "raised", 3), trim: [band("in", 2, steelD, amber, space)] }),
      hazard(22, 36, 20, 6, shape("capsule", 22, 8, 20, 44)), term(25, 14, 14, 13, "gauge", amber, holo, { speed: 0.9 }, { bw: 1, lo: space, hi: steelHi }), mask([[24, 31, 40, 32], [24, 30, 40, 34]], steelD),
      ledRow(8, 31, 3, 3, amber, 2), ledRow(8, 37, 3, 3, red, 2), P(shape("round", 49, 26, 6, 6, { radius: 2 }), flatC(amber), { border: edge(space, orange, "bevel", 1) }),
      mask([[48, 36, 55, 37], [48, 40, 55, 41]], space), P(shape("triangle", 50, 44, 6, 5), flatC(amber)), dots([[8, 12], [33, 3], [57, 12], [20, 22], [56, 30]], steelHi, 2), glowOp(3, 0.24, orange),
      paletteCycle([[25, 14, 39, 27]], 0.45, "pingpong"),
    ]),
    S("Launch Cargo Pod", "cargo pod on a launch rail · exhaust flame, smoke and T-09 sign · 6f", 6, [
      box(0, 0, 64, 64, space), dots(starsPt.slice(2, 14), star), box(0, 51, 64, 13, steelD, { border: edge(space, steel, "raised", 2) }), hazard(0, 53, 64, 4),
      box(5, 6, 5, 46, steelM, { border: edge(space, steelHi, "raised", 2), trim: [band("in", 1, steelD, orange, space)] }), mask([[10, 14, 17, 16], [10, 30, 17, 32], [10, 44, 17, 46]], steel),
      term(2, 22, 20, 8, "text", amber, orange, { lines: ["T-09"] }, { bw: 1, lo: space, hi: steelM }),
      P(shape("capsule", 25, 8, 20, 42), fill("gradient", white, steelM, { angle: 0 }), { border: edge(space, steelHi, "raised", 3), trim: [band("in", 2, steelD, orange, space, "ridge")] }),
      P({ kind: "polygon", points: [[29, 4], [41, 4], [44, 12], [26, 12]] }, fill("gradient", orangeHi, orange, { angle: 45 }), { border: edge(space, amber, "raised", 2) }),
      P({ kind: "polygon", points: [[25, 38], [17, 50], [25, 48]] }, orange, { border: edge(space, amber, "bevel", 2) }),
      P({ kind: "polygon", points: [[45, 38], [53, 50], [45, 48]] }, orange, { border: edge(space, amber, "bevel", 2) }),
      term(29, 16, 12, 11, "pulse", holo, pale, { speed: 1.1 }, { shape: shape("round", 29, 16, 12, 11, { radius: 5 }), bg: [8, 12, 20], bw: 2, lo: space, hi: steelHi }),
      hazard(25, 32, 20, 6, shape("capsule", 25, 8, 20, 42)), term(28, 39, 14, 8, "text", amber, orange, { lines: ["C7"] }, { bw: 0, bg: space }),
      P({ kind: "polygon", points: [[28, 52], [42, 52], [38, 62], [32, 62]] }, fill("gradient", amber, red, { angle: 90 })),
      P({ kind: "polygon", points: [[31, 52], [39, 52], [36, 59], [34, 59]] }, flatC(white)), P(shape("round", 12, 56, 9, 6, { radius: 3 }), steelM), P(shape("round", 46, 56, 9, 6, { radius: 3 }), steelM),
      dots([[22, 57], [46, 52], [42, 58], [18, 53]], steel, 2), glowOp(3, 0.3, orange), paletteCycle([[28, 53, 42, 62]], 0.5, "pingpong"),
    ]),
    S("Parts Vending Kiosk", "industrial parts vending cabinet · lit product shelves and keypad · 5f", 5, [
      box(0, 0, 64, 64, space), box(0, 52, 64, 12, steelD, { border: edge(space, steel, "raised", 2) }), hazard(0, 54, 64, 4),
      P(shape("chamfer", 12, 3, 40, 56, { corner: 4 }), fill("gradient", steelHi, steel, { angle: 0 }), { border: edge(space, white, "raised", 3), trim: [band("in", 2, steelD, orange, space, "ridge")] }),
      box(16, 8, 32, 26, space, { border: edge(space, steelHi, "inset", 2) }), mask([[17, 16, 47, 18], [17, 25, 47, 27]], steelD),
      ...[[19, 11, 7, 5, orange], [29, 11, 6, 5, steelM], [38, 10, 6, 6, amber],
          [19, 20, 6, 6, holo], [27, 20, 7, 5, orange], [37, 20, 7, 5, steelHi]].map(([x, y, w, h, c]) =>
        box(x, y, w, h, c, { border: edge(space, steelHi, "bevel", 1) })),
      mask([[20, 13, 22, 14], [30, 13, 33, 14], [39, 11, 42, 15], [20, 22, 22, 24]], steelD), box(17, 37, 16, 13, panel, { border: edge(space, steelD, "inset", 1) }),
      mask([[19, 39, 22, 42], [24, 39, 27, 42], [29, 39, 32, 42], [19, 44, 22, 47], [24, 44, 27, 47], [29, 44, 32, 47]], amber), mask([[19, 50, 32, 52]], orange),
      term(36, 37, 11, 12, "bars", holo, amber, { speed: 1 }, { bw: 1, lo: space, hi: steelD }), box(34, 50, 13, 4, steelD, { border: edge(space, steelHi, "bevel", 1) }), ledRow(36, 51, 3, 3, amber, 2),
      box(18, 51, 13, 5, space, { border: edge(space, steelD, "inset", 2) }), mask([[20, 53, 29, 54]], steelHi), dots([[15, 9], [50, 9], [15, 45], [50, 45]], steelD, 2), glowOp(2, 0.22, amber),
      paletteCycle([[17, 9, 47, 33]], 0.4, "pingpong"),
    ]),
    S("Gear Mechanism", "exposed gear train on a steel panel · three interlocking cogs · 5f", 5, [
      box(0, 0, 64, 64, panel, { border: edge(space, steelD, "groove", 2) }), mask([[0, 16, 64, 17], [0, 48, 64, 49], [21, 0, 22, 64], [42, 0, 43, 64]], steelD),
      gear(6, 14, 34, 10, 70, orangeHi, orange, amber), P(shape("round", 17, 25, 12, 12, { radius: 5 }), steelD, { border: edge(space, steelHi, "raised", 2) }),
      P(shape("round", 20, 28, 6, 6, { radius: 2 }), flatC(steelM)), gear(33, 6, 23, 8, 66, steelHi, steelM, white),
      P(shape("round", 41, 14, 7, 7, { radius: 3 }), steelD, { border: edge(space, steel, "bevel", 1) }), gear(38, 34, 19, 7, 64, amber, orange, white),
      P(shape("round", 44, 40, 7, 7, { radius: 3 }), steelD, { border: edge(space, steelHi, "bevel", 1) }), gear(8, 44, 15, 6, 66, steelM, steelD, steelHi),
      P(shape("round", 13, 49, 5, 5, { radius: 2 }), flatC(orangeHi)), mask([[18, 18, 22, 22], [24, 40, 27, 44], [48, 22, 52, 25], [51, 50, 55, 53]], amber),
      dots([[8, 8], [56, 8], [8, 56], [56, 56], [34, 30], [29, 55]], steelHi, 2), hazard(50, 54, 14, 6), ledRow(49, 35, 2, 3, red, 2), glowOp(2, 0.2, orange), grainOp(0.015),
    ]),
    S("Factory Floor Map", "blueprint schematic of the foundry deck · rooms, route and markers · 5f", 5, [
      box(0, 0, 64, 64, deep, { border: edge(space, steelHi, "raised", 3), trim: [band("in", 2, steelD, holo, space, "groove")] }),
      mask(Array.from({ length: 7 }, (_, i) => [8, 18 + i * 6, 56, 19 + i * 6]), steelD), mask(Array.from({ length: 9 }, (_, i) => [10 + i * 6, 15, 11 + i * 6, 54]), steelD),
      box(9, 18, 19, 13, panel, { border: edge(space, holo, "bevel", 1) }), box(35, 18, 20, 11, panel, { border: edge(space, holo, "bevel", 1) }),
      box(9, 37, 13, 14, panel, { border: edge(space, holo, "bevel", 1) }), box(28, 34, 27, 17, panel, { border: edge(space, holo, "bevel", 1) }),
      mask([[16, 31, 18, 37], [18, 35, 37, 37], [37, 29, 39, 46], [28, 44, 37, 46], [44, 24, 46, 30], [46, 28, 52, 30]], amber),
      dots([[14, 24], [24, 24], [42, 23], [48, 23], [13, 44], [19, 44], [33, 40], [48, 47]], holo, 3), dots([[16, 33], [38, 35], [50, 29]], orange, 2),
      term(8, 5, 48, 8, "text", amber, holo, { lines: ["DECK C"] }, { bw: 1, lo: space, hi: steel }), P(shape("star", 49, 42, 7, 7, { teeth: 4, depth: 38 }), flatC(orange)),
      mask([[9, 56, 25, 57], [42, 56, 55, 57]], steelM), dots([[10, 58], [14, 58], [18, 58], [46, 58], [50, 58]], amber), glowOp(2, 0.2, holo),
    ]),
    S("Hologram Crate Display", "projector pedestal casting a blue crate hologram · telemetry · 6f", 6, [
      box(0, 0, 64, 64, space), dots(starsPt.slice(1, 12), steelD), box(0, 52, 64, 12, panel, { border: edge(space, steelD, "groove", 2) }), mask([[32, 52, 30, 14], [34, 52, 38, 26]], holo),
      P({ kind: "polygon", points: [[27, 50], [31, 20], [38, 20], [42, 50]] }, fill("scanlines", deep, holo, { cells: 4 }), { border: edge(space, holo, "glow", 1) }),
      P(rect(19, 16, 26, 22), fill("gradient", [24, 36, 80], deep, { angle: 90 }), { border: edge(space, pale, "glow", 2), trim: [band("in", 2, deep, holo, space)] }),
      mask([[24, 16, 25, 38], [31, 16, 32, 38], [38, 16, 39, 38], [19, 23, 45, 24], [19, 30, 45, 31]], holo),
      P({ kind: "polygon", points: [[19, 16], [27, 10], [53, 10], [45, 16]] }, fill("gradient", holo, deep, { angle: 45 }), { border: edge(space, pale, "bevel", 1) }),
      mask([[21, 14, 27, 13], [28, 13, 36, 12], [37, 12, 45, 11]], pale), P({ kind: "polygon", points: [[45, 16], [53, 10], [53, 30], [45, 38]] }, deep, { border: edge(space, holo, "bevel", 1) }),
      mask([[49, 16, 50, 28], [45, 22, 53, 23]], holo), box(24, 49, 16, 7, steel, { border: edge(space, steelHi, "raised", 2), trim: [band("in", 1, steelD, holo, space, "ridge")], }),
      P(shape("round", 27, 46, 10, 5, { radius: 2 }), fill("radial", pale, holo, { contrast: 1.3 }), { border: edge(space, pale, "glow", 2) }),
      term(48, 38, 13, 12, "gauge", holo, amber, { speed: 0.9 }, { bw: 1, lo: space, hi: steel }), ledRow(49, 52, 3, 4, amber, 2), mask([[52, 25, 59, 29], [52, 30, 59, 32], [52, 33, 57, 35]], steelD),
      paletteCycle([[19, 10, 53, 38]], 0.4, "pingpong"), glowOp(3, 0.26, holo),
    ]),
    S("Factory Moon Skyline", "industrial foundry on a pale moon horizon · stacks, smoke and lit windows · 6f", 6, [
      box(0, 0, 64, 64, space), dots(starsPt, star),
      P(shape("round", -12, 38, 88, 58, { radius: 40 }), fill("noise", steelM, steelD, { cells: 4, contrast: 1.15 }), { border: edge(space, steelHi, "raised", 3) }),
      P(shape("capsule", 34, 9, 5, 18), steelD, { border: edge(space, steel, "raised", 1) }), P(shape("capsule", 45, 14, 4, 13), steelD, { border: edge(space, steel, "raised", 1) }),
      box(7, 29, 24, 23, panel, { border: edge(space, steelHi, "raised", 3), trim: [band("in", 2, steelD, orange, space, "ridge")], }),
      mask([[10, 33, 13, 36], [16, 33, 19, 36], [22, 33, 25, 36], [10, 40, 13, 43], [22, 40, 25, 43]], amber),
      box(30, 22, 18, 30, steel, { border: edge(space, steelHi, "raised", 3), trim: [band("in", 2, steelD, orange, space, "ridge")], }),
      mask([[33, 27, 36, 30], [40, 27, 43, 30], [33, 35, 36, 38], [40, 35, 43, 38], [37, 42, 40, 45]], amber),
      box(47, 32, 12, 20, steelD, { border: edge(space, steelM, "raised", 2), trim: [band("in", 1, steelD, amber, space)] }),
      P(shape("capsule", 50, 22, 7, 12), orange, { border: edge(space, amber, "bevel", 2) }), hazard(7, 48, 52, 4), dots([[36, 5], [33, 8], [40, 4], [44, 9], [48, 11], [52, 14]], steelM, 2),
      dots([[31, 3], [42, 2], [50, 10], [55, 12]], steel, 2), P(shape("round", 53, 4, 4, 4, { radius: 1 }), flatC(orange)), mask([[8, 16, 30, 17], [8, 18, 12, 24], [26, 16, 30, 22]], steelD),
      glowOp(3, 0.26, orange), paletteCycle([[10, 27, 45, 45]], 0.4, "pingpong"), grainOp(0.02),
    ]),
  ];
}
