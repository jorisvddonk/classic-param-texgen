import {
  S, P, rect, shape, box, C, fill, edge, band, glass, mask,
  ledRow, dots, glowOp, paletteCycle, term,
} from "./kit";
import type { Scene, RGB } from "./kit";

const bg: RGB = [8, 12, 4];
const deep: RGB = [4, 24, 0];
const board: RGB = [20, 57, 24];
const boardHi: RGB = [32, 89, 12];
const trace: RGB = [69, 125, 49];
const traceHi: RGB = [121, 251, 125];
const solder: RGB = [190, 243, 190];
const chip: RGB = [24, 28, 20];
const chipHi: RGB = [53, 57, 61];
const steel: RGB = [109, 121, 117];
const steelHi: RGB = [170, 174, 178];
const gold: RGB = [251, 239, 105];
const amber: RGB = [219, 174, 57];
const copper: RGB = [178, 121, 20];
const red: RGB = [255, 40, 32];

const pcb = (c: RGB = board, extra: any = {}) =>
  box(0, 0, 64, 64, c, { border: edge(deep, trace, "groove", 2), ...extra });
const flatC = (c: RGB) => ({ kind: "flat", colour: c });
const seg = (x: number, y: number) => ({
  top: [x + 3, y, x + 11, y + 3], mid: [x + 3, y + 10, x + 11, y + 13],
  bot: [x + 3, y + 21, x + 11, y + 24], ul: [x, y + 3, x + 3, y + 11],
  ur: [x + 11, y + 3, x + 14, y + 11], ll: [x, y + 12, x + 3, y + 21],
  lr: [x + 11, y + 12, x + 14, y + 21],
});
const allSegs = (x: number, y: number) => Object.values(seg(x, y));
const pinsX = (xs: number[], y: number, w = 2, h = 5, c: RGB = gold) =>
  mask(xs.map(x => [x, y, x + w, y + h]), c);
const pinsY = (ys: number[], x: number, w = 5, h = 2, c: RGB = gold) =>
  mask(ys.map(y => [x, y, x + w, y + h]), c);

export function circuitBoardScenes(): Scene[] {
  return [
    S("Logic Gate Board", "green PCB · traces, central AND chip and gold pin rows · 6f", 6, [
      pcb(), box(3, 3, 58, 58, deep, { border: edge(deep, trace, "inset", 1) }),
      mask([[6, 16, 22, 18], [42, 16, 58, 18], [6, 46, 22, 48], [42, 46, 58, 48], [20, 16, 22, 24], [20, 40, 22, 48], [42, 16, 44, 24], [42, 40, 44, 48], [6, 30, 16, 32], [48, 30, 58, 32]], trace),
      dots([[6, 16], [6, 46], [57, 16], [57, 46], [6, 31], [57, 31]], gold), box(18, 20, 28, 24, chip, { border: edge(deep, steelHi, "raised", 2), trim: [band("in", 2, boardHi, gold, deep, "ridge")], }),
      pinsX([20, 24, 28, 36, 40], 14, 2, 6), pinsX([20, 24, 28, 36, 40], 44, 2, 6), pinsY([24, 28, 36], 12, 6, 2), pinsY([24, 28, 36], 46, 6, 2),
      term(21, 26, 17, 12, "text", gold, traceHi, { lines: ["AND"] }, { bw: 1, lo: deep, hi: steel }), glass(38, 27, 6, 10, C("progress", traceHi, gold, { speed: 0.9 }), { bw: 1, lo: deep, hi: steel }),
      ledRow(10, 10, 4, 5, gold, 2), paletteCycle([[18, 20, 46, 44]], 0.5, "pingpong"), glowOp(2, 0.22, traceHi),
    ]),
    S("Microcontroller CRT", "beige monitor on a desk · code terminal and PCB keyboard · 7f", 7, [
      box(0, 0, 64, 64, bg), box(0, 0, 64, 44, deep), box(8, 5, 48, 37, steel, { border: edge(deep, steelHi, "raised", 2), trim: [band("in", 2, chip, amber, deep, "ridge")], }),
      term(11, 9, 42, 28, "terminal", traceHi, gold, { lines: ["BOOT", "GPIO 1", "RUN OK"], speed: 0.9 }, { lo: deep, hi: steel }), ledRow(14, 39, 3, 4, traceHi, 2),
      box(28, 42, 8, 8, steel, { border: edge(deep, steelHi, "bevel", 1) }), box(18, 50, 28, 4, steelHi, { border: edge(deep, steel, "raised", 1) }),
      box(6, 54, 52, 8, board, { border: edge(deep, trace, "raised", 2) }),
      mask([[10, 56, 14, 60], [16, 56, 20, 60], [22, 56, 26, 60], [28, 56, 32, 60], [34, 56, 38, 60], [40, 56, 44, 60], [46, 56, 50, 60], [52, 56, 56, 60]], amber), ledRow(46, 48, 3, 4, gold, 2),
      glowOp(2, 0.2, traceHi),
    ]),
    S("Oscilloscope Bench", "benchtop scope · animated waveform and control knobs · 6f", 6, [
      box(0, 0, 64, 64, bg), box(0, 50, 64, 14, board, { border: edge(deep, trace, "groove", 2) }), mask([[2, 56, 12, 58], [52, 56, 62, 58], [30, 55, 32, 64]], trace),
      box(5, 7, 54, 43, chipHi, { border: edge(deep, steelHi, "raised", 3), trim: [band("in", 2, chip, amber, deep, "ridge")], }),
      term(9, 11, 37, 27, "scope", traceHi, gold, { speed: 1.15 }, { lo: deep, hi: steel }), P(shape("round", 50, 12, 7, 7, { radius: 3 }), steel, { border: edge(deep, steelHi, "bevel", 1) }),
      P(shape("round", 50, 22, 7, 7, { radius: 3 }), steel, { border: edge(deep, steelHi, "bevel", 1) }), P(shape("round", 50, 32, 7, 7, { radius: 3 }), steel, { border: edge(deep, steelHi, "bevel", 1) }),
      mask([[53, 13, 54, 18], [52, 25, 54, 27], [50, 33, 53, 35]], gold), ledRow(12, 42, 5, 5, traceHi, 2), mask([[42, 41, 46, 45]], red),
      P({ kind: "polygon", points: [[30, 50], [34, 50], [44, 60], [40, 61]] }, copper, { border: edge(deep, amber, "bevel", 1) }), box(40, 59, 8, 3, steelHi), glowOp(2, 0.24, traceHi),
    ]),
    S("CPU Socket Close-up", "top-down processor package · gold pins and metal heat spreader · 5f", 5, [
      pcb(boardHi), box(4, 4, 56, 56, deep, { border: edge(deep, trace, "inset", 2) }), mask([[6, 6, 58, 8], [6, 56, 58, 58], [6, 6, 8, 58], [56, 6, 58, 58]], trace),
      mask([
        ...Array.from({ length: 8 }, (_, i) => [11 + i * 6, 9, 13 + i * 6, 13]),
        ...Array.from({ length: 8 }, (_, i) => [11 + i * 6, 51, 13 + i * 6, 55]),
        ...Array.from({ length: 7 }, (_, i) => [9, 15 + i * 5, 13, 17 + i * 5]),
        ...Array.from({ length: 7 }, (_, i) => [51, 15 + i * 5, 55, 17 + i * 5]),
      ], gold),
      box(14, 14, 36, 36, chip, { border: edge(deep, steelHi, "raised", 3), trim: [band("in", 2, copper, gold, deep, "ridge")], }),
      P(shape("chamfer", 18, 18, 28, 28, { corner: 4 }), fill("brushed", steelHi, steel, { brushed: 0.2 }), { border: edge(chip, steel, "bevel", 2) }),
      term(21, 26, 22, 12, "text", gold, traceHi, { lines: ["CORE"], scale: 0.75 }, { bw: 1, lo: deep, hi: steel }), P(shape("triangle", 18, 44, 5, 4), gold), mask([[46, 18, 48, 20]], red),
      ledRow(21, 41, 6, 4, traceHi, 2), paletteCycle([[18, 18, 46, 46]], 0.45, "pingpong"), glowOp(2, 0.2, traceHi),
    ]),
    S("RAM Stick", "single memory module · black chips, gold contacts and label · 5f", 5, [
      box(0, 0, 64, 64, deep), box(0, 0, 64, 62, board, { border: edge(deep, trace, "groove", 2) }), mask([[4, 14, 60, 16], [4, 48, 60, 50], [4, 16, 5, 22], [59, 42, 60, 48]], trace),
      box(5, 20, 54, 28, boardHi, { border: edge(deep, gold, "raised", 2), trim: [band("in", 1, trace, traceHi, deep, "ridge")], }),
      ...[[9, 24], [20, 24], [31, 24], [42, 24]].map(([x, y]) => box(x, y, 9, 13, chip, { border: edge(deep, steelHi, "raised", 1) })), ledRow(53, 25, 3, 2, gold, 2),
      term(21, 39, 18, 8, "text", gold, traceHi, { lines: ["8M"] }, { bw: 0, bg: chip }), mask(Array.from({ length: 17 }, (_, i) => [8 + i * 3, 48, 10 + i * 3, 55]), gold), mask([[29, 48, 33, 55]], deep),
      P(shape("round", 7, 43, 4, 4, { radius: 2 }), deep), glowOp(2, 0.16, traceHi), paletteCycle([[52, 24, 60, 36]], 0.5, "pingpong"),
    ]),
    S("Traffic Light Controller", "signal head and PCB driver box · status screen and keypad · 8f", 8, [
      box(0, 0, 64, 64, bg), box(0, 54, 64, 10, board, { border: edge(deep, trace, "groove", 2) }),
      box(12, 5, 24, 42, chip, { border: edge(deep, steelHi, "raised", 3), trim: [band("in", 2, board, amber, deep, "ridge")], }),
      P(shape("round", 17, 9, 14, 14, { radius: 6 }), red, { border: edge(deep, steelHi, "bevel", 2) }), P(shape("round", 17, 22, 14, 14, { radius: 6 }), amber, { border: edge(deep, steelHi, "bevel", 2) }),
      P(shape("round", 17, 35, 14, 14, { radius: 6 }), [0, 101, 0], { border: edge(deep, steelHi, "bevel", 2) }), box(20, 47, 8, 12, steel, { border: edge(deep, steelHi, "bevel", 1) }),
      box(13, 58, 22, 4, chipHi, { border: edge(deep, steelHi, "raised", 1) }), box(40, 10, 19, 45, board, { border: edge(deep, traceHi, "raised", 2), trim: [band("in", 1, deep, trace, deep)], }),
      term(42, 13, 15, 13, "bars", traceHi, gold, { speed: 0.9 }, { bw: 1, lo: deep, hi: trace }), term(42, 29, 12, 13, "keypad", gold, traceHi, { scale: 0.6 }, { bw: 1, lo: deep, hi: trace }),
      ledRow(42, 45, 4, 4, red, 2), glass(43, 49, 12, 4, C("progress", traceHi, gold, { speed: 1, scale: 0.5 }), { bw: 0, bg: deep }), paletteCycle([[17, 9, 31, 49]], 0.4, "cycle"), glowOp(2, 0.22, red),
    ]),
    S("Chip Bug Robot", "tiny solder-bug robot · chip body, pin legs and antennae · 6f", 6, [
      pcb(), mask([[2, 4, 62, 5], [2, 59, 62, 60], [4, 26, 12, 28], [52, 34, 60, 36], [14, 50, 22, 52], [42, 12, 50, 14]], trace), dots([[12, 4], [56, 4], [58, 50], [8, 56]], gold),
      P(shape("ellipse", 14, 46, 36, 10), deep), mask([[12, 22, 20, 25], [44, 22, 52, 25], [10, 31, 20, 34], [44, 31, 54, 34], [13, 40, 20, 43], [44, 40, 51, 43]], gold),
      mask([[25, 12, 27, 22], [37, 12, 39, 22]], copper), dots([[24, 10], [39, 10]], red, 2),
      P(shape("chamfer", 20, 20, 24, 26, { corner: 4 }), chip, { border: edge(deep, steelHi, "raised", 3), trim: [band("in", 2, boardHi, gold, deep, "ridge")], }),
      P(shape("round", 24, 28, 7, 7, { radius: 3 }), traceHi, { border: edge(deep, solder, "glow", 1) }), P(shape("round", 33, 28, 7, 7, { radius: 3 }), traceHi, { border: edge(deep, solder, "glow", 1) }),
      mask([[29, 38, 35, 40]], gold), ledRow(26, 43, 4, 3, amber, 2), paletteCycle([[24, 28, 40, 35]], 0.7, "pingpong"), glowOp(2, 0.26, traceHi),
    ]),
    S("Circuit Tree", "copper trunk and branching trace limbs · glowing pad leaves · 5f", 5, [
      box(0, 0, 64, 64, deep), box(0, 0, 64, 64, board, { border: edge(deep, trace, "groove", 2) }),
      P(shape("blob", 8, 5, 48, 34, { power: 2.4 }), fill("noise", boardHi, trace, { cells: 5, contrast: 1.15 }), { border: edge(deep, traceHi, "bevel", 2) }),
      P(shape("blob", 14, 17, 36, 30, { power: 2.2 }), flatC(boardHi), { border: edge(deep, trace, "bevel", 1) }),
      mask([[31, 34, 34, 56], [22, 44, 31, 46], [34, 40, 43, 42], [24, 34, 26, 46], [38, 28, 40, 42], [20, 30, 25, 32], [40, 24, 46, 26]], copper),
      P(shape("round", 27, 53, 10, 7, { radius: 3 }), chip, { border: edge(deep, steelHi, "bevel", 1) }),
      dots([[18, 14], [28, 9], [40, 12], [47, 21], [14, 25], [24, 21], [36, 20], [42, 31], [22, 32], [32, 27], [20, 39], [45, 36]], gold, 3),
      dots([[21, 16], [31, 12], [43, 26], [25, 25], [38, 37], [16, 35]], red, 2), dots([[26, 56], [36, 56]], traceHi, 2), paletteCycle([[14, 8, 56, 40]], 0.45, "pingpong"), glowOp(2, 0.22, gold),
    ]),
    S("Seven-Segment Counter", "digital counter module · LED digits '13', driver chip and wires · 8f", 8, [
      pcb(boardHi), box(4, 4, 56, 38, chip, { border: edge(deep, steelHi, "raised", 3), trim: [band("in", 2, board, amber, deep, "ridge")], }),
      box(8, 8, 48, 30, deep, { border: edge(deep, steel, "inset", 2) }), mask([...allSegs(14, 11), ...allSegs(38, 11)], chip),
      mask([seg(14, 11).ur, seg(14, 11).lr, seg(38, 11).top, seg(38, 11).ur, seg(38, 11).mid, seg(38, 11).lr, seg(38, 11).bot], red), dots([[31, 17], [33, 17], [31, 27], [33, 27]], amber, 2),
      mask([[6, 44, 16, 46], [16, 44, 18, 52], [18, 52, 30, 54], [46, 52, 58, 54], [56, 44, 58, 52]], trace),
      box(20, 46, 24, 15, chip, { border: edge(deep, steelHi, "raised", 2), trim: [band("in", 1, boardHi, gold, deep, "ridge")], }), pinsX([22, 26, 30, 34, 38], 42, 2, 4), pinsX([22, 26, 30, 34, 38], 61, 2, 3),
      dots([[10, 49], [13, 49], [52, 47], [55, 47]], gold, 2), ledRow(50, 50, 3, 3, traceHi, 2), paletteCycle([[14, 11, 28, 35], [38, 11, 52, 35]], 0.4, "pingpong"), glowOp(2, 0.26, red),
    ]),
    S("PCB Heart", "heart-shaped circuit board · golden traces and heartbeat screen · 6f", 6, [
      box(0, 0, 64, 64, bg), box(0, 0, 64, 64, deep, { border: edge(deep, trace, "groove", 2) }),
      mask([[4, 8, 14, 10], [50, 8, 60, 10], [4, 54, 20, 56], [44, 54, 60, 56], [8, 10, 10, 20], [54, 10, 56, 20], [12, 46, 14, 56], [50, 46, 52, 56]], trace), dots([[4, 8], [60, 8], [4, 55], [60, 55]], gold),
      P({ kind: "polygon", points: [[32, 56], [24, 48], [12, 36], [10, 26], [14, 16], [22, 13],
        [28, 16], [32, 22], [36, 16], [42, 13], [50, 16], [54, 26], [52, 36], [40, 48]] },
        fill("circuit", trace, boardHi, { cells: 5 }),
        { border: edge(deep, gold, "raised", 2), trim: [band("in", 2, boardHi, traceHi, deep, "ridge")] }),
      glass(21, 22, 22, 16, C("heartbeat", gold, red, { speed: 1.25 }), { bg: [8, 12, 8], lo: deep, hi: steel }), mask([[28, 43, 36, 45]], copper), dots([[12, 28], [51, 28], [18, 42], [46, 42]], solder, 2),
      paletteCycle([[22, 23, 42, 37]], 0.5, "pingpong"), glowOp(2, 0.24, red),
    ]),
    S("Cartridge Console", "upright game cartridge · label screen, grip ribs and gold edge · 5f", 5, [
      box(0, 0, 64, 64, bg), box(0, 0, 64, 12, deep), box(0, 50, 64, 14, board, { border: edge(deep, trace, "groove", 2) }), mask([[2, 55, 14, 57], [50, 55, 62, 57]], trace),
      P(shape("ellipse", 14, 52, 36, 7), deep), P(shape("chamfer", 16, 6, 32, 46, { corner: 4 }), chip, { border: edge(deep, steelHi, "raised", 3), trim: [band("in", 2, copper, gold, deep, "ridge")], }),
      term(20, 11, 24, 14, "text", gold, traceHi, { lines: ["TRACE"], scale: 0.7 }, { bw: 1, lo: deep, hi: steel }), box(20, 28, 24, 10, boardHi, { border: edge(deep, trace, "inset", 1) }),
      mask([[23, 31, 31, 35], [34, 30, 41, 32], [35, 34, 38, 36]], traceHi), mask(Array.from({ length: 9 }, (_, i) => [20 + i * 3, 47, 22 + i * 3, 54]), gold), mask([[16, 6, 24, 8]], steelHi),
      mask([[40, 6, 48, 8]], steelHi), ledRow(43, 31, 2, 3, red, 2), glowOp(2, 0.18, traceHi),
    ]),
    S("Bus Router Antenna", "wireless router box · mast and radiating signal rings · 6f", 6, [
      box(0, 0, 64, 64, deep), box(0, 0, 64, 64, bg, { border: edge(deep, board, "groove", 2) }), mask([[4, 8, 6, 40], [58, 16, 60, 48], [8, 52, 20, 54], [42, 52, 56, 54]], boardHi),
      box(31, 16, 3, 30, steelHi, { border: edge(deep, steel, "bevel", 1) }), dots([[32, 14]], red, 3), P(shape("ring", 15, 4, 34, 34, { thickness: 2 }), trace, { border: edge(deep, traceHi, "glow", 1) }),
      P(shape("ring", 21, 10, 22, 22, { thickness: 2 }), traceHi, { border: edge(deep, solder, "glow", 1) }), P(shape("round", 28, 17, 8, 8, { radius: 3 }), gold, { border: edge(deep, copper, "bevel", 1) }),
      box(14, 42, 36, 15, boardHi, { border: edge(deep, traceHi, "raised", 2), trim: [band("in", 2, deep, gold, deep, "ridge")], }),
      term(18, 45, 15, 9, "pulse", gold, traceHi, { speed: 1.1 }, { bw: 0, bg: deep }), ledRow(37, 46, 4, 3, traceHi, 2), mask([[37, 51, 45, 54]], amber), dots([[17, 55], [47, 55]], steelHi, 2),
      paletteCycle([[15, 4, 49, 38]], 0.55, "pingpong"), glowOp(2, 0.24, traceHi),
    ]),
    S("Server Rack Blade", "stacked rack tower · vents, status LEDs and telemetry screen · 6f", 6, [
      box(0, 0, 64, 64, deep), box(2, 2, 60, 60, board, { border: edge(deep, trace, "groove", 2) }), mask([[4, 8, 6, 56], [58, 8, 60, 56]], trace),
      box(15, 4, 34, 56, chip, { border: edge(deep, steelHi, "raised", 3), trim: [band("in", 2, boardHi, gold, deep, "ridge")], }),
      ...[[36, 10], [36, 17], [36, 24]].map(([x, y]) => box(x, y, 11, 5, board, { border: edge(deep, trace, "bevel", 1) })),
      mask([[18, 12, 22, 19], [24, 12, 28, 19], [18, 19, 22, 26], [24, 19, 28, 26], [18, 26, 22, 33], [24, 26, 28, 33]], deep),
      term(21, 38, 22, 15, "bars", traceHi, gold, { speed: 0.9, scale: 0.8 }, { bw: 1, lo: deep, hi: steel }), ledRow(19, 55, 5, 4, gold, 2), dots([[17, 55], [45, 55]], red, 2),
      mask([[11, 24, 14, 36], [50, 24, 53, 36]], steel), dots([[12, 12], [51, 12], [12, 52], [51, 52]], steelHi, 2), glowOp(2, 0.2, traceHi),
    ]),
    S("Soldering Station", "fine soldering iron over a small PCB · smoke wisps and temp gauge · 5f", 5, [
      box(0, 0, 64, 64, bg), box(0, 42, 64, 22, board, { border: edge(deep, trace, "groove", 2) }), box(0, 40, 64, 3, chipHi),
      P({ kind: "polygon", points: [[8, 9], [16, 9], [30, 30], [25, 33]] }, copper, { border: edge(deep, gold, "bevel", 2) }),
      P({ kind: "polygon", points: [[26, 29], [31, 31], [34, 37], [31, 38]] }, steelHi, { border: edge(deep, steel, "bevel", 1) }), box(32, 36, 3, 3, gold),
      dots([[38, 31], [41, 27], [45, 23], [47, 18]], steelHi), box(20, 42, 24, 14, boardHi, { border: edge(deep, traceHi, "raised", 2), trim: [band("in", 1, deep, gold, deep, "ridge")], }),
      mask([[23, 45, 41, 47], [24, 49, 28, 53], [35, 49, 39, 53]], trace), box(28, 46, 8, 6, chip, { border: edge(deep, steelHi, "bevel", 1) }), dots([[36, 52], [34, 37]], gold, 2),
      box(48, 6, 14, 34, chip, { border: edge(deep, steelHi, "raised", 2), trim: [band("in", 1, board, amber, deep, "ridge")], }),
      term(50, 9, 10, 12, "bars", traceHi, gold, { speed: 1, scale: 0.75 }, { bw: 1, lo: deep, hi: steel }), ledRow(51, 25, 3, 4, red, 2), mask([[50, 33, 59, 35]], gold),
      P(shape("ring", 3, 39, 14, 5, { thickness: 1 }), steelHi, { border: edge(deep, steel, "bevel", 1) }), paletteCycle([[38, 30, 50, 34]], 0.6, "pingpong"), glowOp(2, 0.26, gold),
    ]),
    S("Circuit Board Door", "bulkhead door with PCB paneling · status display and keypad · 5f", 5, [
      box(0, 0, 64, 64, bg), box(4, 3, 56, 58, board, { border: edge(deep, traceHi, "raised", 2), trim: [band("in", 2, deep, trace, deep, "groove")], }),
      mask([[6, 8, 14, 10], [50, 10, 58, 12], [6, 54, 14, 56], [50, 52, 58, 54]], trace),
      P(shape("chamfer", 15, 6, 34, 51, { corner: 4 }), deep, { border: edge(deep, solder, "raised", 3), trim: [band("in", 2, trace, gold, deep, "ridge")], }),
      mask([[19, 12, 35, 14], [19, 18, 24, 20], [30, 18, 45, 20], [38, 24, 40, 34], [21, 36, 30, 38], [21, 42, 43, 44], [44, 36, 46, 44]], trace),
      dots([[19, 12], [35, 14], [45, 20], [40, 30], [21, 36], [43, 44]], gold, 2), term(21, 24, 14, 9, "text", gold, traceHi, { lines: ["OK"] }, { bw: 1, lo: deep, hi: trace }),
      box(44, 29, 9, 16, chip, { border: edge(deep, steelHi, "raised", 2) }), mask([[46, 31, 48, 33], [50, 31, 52, 33], [46, 35, 48, 37], [50, 35, 52, 37], [46, 39, 48, 41], [50, 39, 52, 41]], gold),
      mask([[46, 43, 52, 44]], red), P(rect(16, 48, 32, 5), fill("hazard", gold, deep, { cells: 4, angle: 45 }), { border: edge(deep, amber, "bevel", 1) }), ledRow(19, 58, 4, 4, traceHi, 2),
      glowOp(2, 0.2, traceHi),
    ]),
    S("Silicon Wafer", "circular silicon wafer · die grid, notch and specular arc · 5f", 5, [
      box(0, 0, 64, 64, deep), box(0, 0, 64, 64, bg, { border: edge(deep, board, "groove", 2) }), mask([[4, 10, 12, 12], [52, 8, 60, 10], [6, 50, 14, 52], [50, 52, 58, 54]], boardHi),
      box(22, 56, 20, 5, chip, { border: edge(deep, steelHi, "bevel", 1) }),
      P(shape("round", 8, 6, 48, 48, { radius: 23 }), fill("radial", steelHi, steel, { contrast: 1.2 }), { border: edge(deep, solder, "bevel", 2) }),
      P(rect(11, 9, 42, 42), fill("grid", traceHi, boardHi, { cells: 6, thickness: 10 }), { clip: shape("round", 10, 8, 44, 44, { radius: 21 }) }),
      P(shape("ring", 9, 7, 46, 46, { thickness: 2 }), traceHi, { border: edge(deep, steelHi, "groove", 2) }),
      mask([[17, 12, 20, 15], [22, 12, 24, 15], [27, 12, 29, 15], [32, 12, 34, 15], [14, 18, 16, 22], [14, 24, 16, 28], [14, 30, 16, 34]], solder),
      P({ kind: "polygon", points: [[27, 55], [37, 55], [32, 63]] }, deep), mask([[12, 36, 13, 44], [14, 42, 15, 47]], steelHi),
      P(shape("round", 43, 13, 6, 6, { radius: 2 }), red, { border: edge(deep, gold, "bevel", 1) }), glowOp(2, 0.24, traceHi),
    ]),
    S("LED Matrix Sign", "hanging dot-matrix sign · lit arrow and scrolling ticker · 8f", 8, [
      box(0, 0, 64, 64, deep), box(4, 4, 56, 58, board, { border: edge(deep, trace, "groove", 2) }), mask([[14, 0, 16, 10], [48, 0, 50, 10]], steel),
      box(6, 10, 52, 38, chip, { border: edge(deep, steelHi, "raised", 3), trim: [band("in", 2, board, amber, deep, "ridge")], }),
      mask(Array.from({ length: 14 }, (_, c) => Array.from({ length: 9 }, (_, r) => [11 + c * 3, 14 + r * 3, 13 + c * 3, 16 + r * 3])).flat(), deep),
      mask([[23, 16, 29, 18], [26, 19, 32, 21], [29, 22, 38, 24], [32, 25, 41, 27], [29, 28, 38, 30], [26, 31, 32, 33], [23, 34, 29, 36], [38, 25, 41, 27], [41, 23, 44, 25], [44, 21, 47, 23]], gold),
      mask([[14, 22, 17, 30], [17, 25, 20, 27]], red), ledRow(9, 43, 6, 4, traceHi, 2), mask([[44, 43, 55, 45]], amber),
      term(7, 50, 50, 9, "ticker", gold, traceHi, { lines: ["LOGIC GATE OPEN  "], speed: 0.9, scale: 0.6 }, { bw: 1, lo: deep, hi: steel }), dots([[8, 12], [56, 12], [8, 48], [56, 48]], steelHi, 2),
      paletteCycle([[23, 16, 48, 36]], 0.55, "pingpong"), glowOp(2, 0.26, gold),
    ]),
    S("PCB Butterfly", "butterfly specimen built from circuit wings and chip body · 5f", 6, [
      box(0, 0, 64, 64, bg), box(4, 4, 56, 56, board, { border: edge(deep, steelHi, "raised", 2), trim: [band("in", 2, boardHi, trace, deep, "groove")], }), mask([[31, 14, 33, 22], [31, 22, 33, 46]], copper),
      P({ kind: "polygon", points: [[31, 25], [10, 10], [6, 18], [10, 30], [28, 33]] }, fill("circuit", trace, boardHi, { cells: 4 }), { border: edge(deep, gold, "raised", 2), trim: [band("in", 1, boardHi, traceHi, deep)] }),
      P({ kind: "polygon", points: [[33, 25], [54, 10], [58, 18], [54, 30], [36, 33]] }, fill("circuit", trace, boardHi, { cells: 4 }), { border: edge(deep, gold, "raised", 2), trim: [band("in", 1, boardHi, traceHi, deep)] }),
      P({ kind: "polygon", points: [[30, 34], [12, 38], [14, 49], [26, 44]] }, boardHi, { border: edge(deep, traceHi, "raised", 2) }),
      P({ kind: "polygon", points: [[34, 34], [52, 38], [50, 49], [38, 44]] }, boardHi, { border: edge(deep, traceHi, "raised", 2) }), mask([[31, 9, 33, 22], [33, 9, 35, 22]], gold),
      dots([[29, 8], [36, 8]], red, 2), P(shape("capsule", 28, 22, 8, 22), chip, { border: edge(deep, steelHi, "raised", 2), trim: [band("in", 1, boardHi, gold, deep)], }),
      dots([[16, 16], [23, 20], [46, 16], [41, 22], [19, 41], [44, 41]], gold, 2), dots([[13, 25], [51, 25], [24, 37], [40, 37]], traceHi, 2), mask([[5, 5, 59, 7], [5, 57, 59, 59]], trace),
      glowOp(2, 0.22, traceHi),
    ]),
    S("Circuit Transit Map", "poster map of coloured trace routes and station pads · 6f", 6, [
      box(0, 0, 64, 64, board, { border: edge(deep, gold, "raised", 3) }), term(7, 6, 50, 8, "marquee", gold, traceHi, { lines: ["PCB METRO"], speed: 0.8, scale: 0.6 }, { bw: 1, lo: deep, hi: trace }),
      box(6, 16, 52, 40, deep, { border: edge(deep, trace, "inset", 2) }), mask([[10, 22, 36, 24], [36, 22, 38, 34], [38, 32, 52, 34], [16, 40, 18, 48], [18, 46, 46, 48]], trace),
      mask([[10, 34, 26, 36], [16, 22, 18, 36], [26, 34, 28, 44], [28, 42, 46, 44], [44, 34, 46, 44]], gold), mask([[12, 48, 22, 50], [22, 42, 24, 50], [24, 42, 34, 44]], red),
      ...[[10, 22], [16, 34], [24, 46], [38, 24], [44, 34], [46, 46], [52, 34], [18, 48]].map(([x, y]) => P(shape("round", x - 1, y - 1, 4, 4, { radius: 1 }), solder, { border: edge(deep, gold, "bevel", 1) })),
      dots([[14, 42], [34, 34], [42, 22], [30, 50], [50, 42]], gold, 2), box(47, 45, 9, 9, boardHi, { border: edge(deep, traceHi, "bevel", 1) }),
      term(48, 46, 7, 7, "progress", traceHi, gold, { speed: 0.8, scale: 0.45 }, { bw: 0, bg: deep }), dots([[8, 18], [55, 18], [8, 53], [55, 53]], steelHi, 2), glowOp(2, 0.16, gold),
    ]),
    S("Chip Emblem Poster", "vintage logic-chip badge · starburst seal, ribbon and gold border · 5f", 5, [
      box(0, 0, 64, 64, deep), box(3, 3, 58, 58, board, { border: edge(deep, gold, "raised", 3), trim: [band("in", 2, gold, amber, deep, "dashed")], }),
      P(shape("star", 12, 6, 40, 40, { teeth: 12, depth: 36 }), fill("gradient", gold, amber, { angle: 45 }), { border: edge(deep, copper, "bevel", 1) }),
      P(shape("round", 19, 10, 26, 26, { radius: 11 }), deep, { border: edge(deep, solder, "raised", 2) }),
      box(25, 16, 14, 14, chip, { border: edge(deep, steelHi, "raised", 2), trim: [band("in", 1, boardHi, gold, deep)], }),
      mask([[27, 12, 29, 16], [32, 12, 34, 16], [37, 12, 39, 16], [27, 30, 29, 34], [32, 30, 34, 34], [37, 30, 39, 34], [21, 20, 25, 22], [39, 20, 43, 22]], gold),
      box(9, 39, 46, 12, chip, { border: edge(deep, gold, "raised", 2), trim: [band("in", 1, boardHi, traceHi, deep)], }),
      term(12, 41, 40, 8, "text", gold, traceHi, { lines: ["LOGIC"], scale: 0.9 }, { bw: 0, bg: chip }), dots([[8, 54], [55, 54], [8, 58], [55, 58]], traceHi, 2), mask([[2, 22, 5, 28], [59, 22, 62, 28]], gold),
      paletteCycle([[12, 6, 52, 46]], 0.45, "pingpong"), glowOp(2, 0.24, gold),
    ]),
  ];
}
