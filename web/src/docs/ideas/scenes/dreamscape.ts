import {
  S, P, rect, shape, box, C, fill, edge, band, glass, mask,
  ledRow, dots, grainOp, glowOp, paletteCycle, term,
} from "./kit";
import type { Scene, RGB } from "./kit";

const night: RGB = [20, 12, 36];
const deep: RGB = [32, 36, 61];
const plum: RGB = [49, 32, 53];
const violet: RGB = [73, 49, 93];
const purple: RGB = [109, 65, 121];
const orchid: RGB = [134, 93, 150];
const lilac: RGB = [194, 134, 219];
const paleLilac: RGB = [231, 223, 255];
const blue: RGB = [178, 178, 255];
const peri: RGB = [134, 134, 251];
const pink: RGB = [255, 182, 182];
const rose: RGB = [251, 142, 138];
const hotPink: RGB = [255, 134, 251];
const cream: RGB = [255, 255, 255];
const moon: RGB = [239, 223, 215];
const peach: RGB = [247, 186, 146];
const gold: RGB = [251, 239, 105];
const mint: RGB = [162, 223, 146];

const starsPt: [number, number][] = [
  [4, 4], [12, 2], [22, 5], [35, 3], [47, 5], [58, 4], [6, 14], [60, 15],
  [3, 26], [59, 29], [9, 38], [55, 41], [16, 46], [30, 10], [50, 11],
];
const flatC = (c: RGB) => ({ kind: "flat", colour: c });
const stars = (pts: [number, number][] = starsPt, c: RGB = paleLilac) => dots(pts, c);
const cloud = (x: number, y: number, w: number, h: number, c: RGB = paleLilac, hi: RGB = cream) =>
  P(shape("blob", x, y, w, h, { power: 2.4 }), flatC(c),
    { border: edge(violet, hi, "raised", 2) });
const crescent = (x: number, y: number, d: number, bg: RGB, c: RGB = moon) => [
  P(shape("round", x, y, d, d, { radius: Math.floor(d / 2) }), fill("radial", c, gold, { contrast: 1.12 }),
    { border: edge(violet, cream, "raised", 2) }),
  P(shape("round", x + Math.round(d * 0.32), y - Math.round(d * 0.16), d, d, { radius: Math.floor(d / 2) }), flatC(bg)),
];

export function dreamscapeScenes(): Scene[] {
  return [
    S("Cloud Castle", "pastel castle on a cloud bank · flags, lit windows and crescent moon · 6f", 6, [
      box(0, 0, 64, 64, night), stars(), ...crescent(43, 4, 18, night),
      ...[[6, 50, 20, 12, paleLilac], [34, 48, 24, 14, blue], [16, 54, 32, 10, cream]].map(a => cloud(a[0], a[1], a[2], a[3], a[4] as RGB, cream)),
      box(24, 24, 16, 28, fill("gradient", paleLilac, lilac, { angle: 90 }), { border: edge(violet, cream, "raised", 3), trim: [band("in", 2, orchid, hotPink, violet, "ridge")] }),
      box(15, 30, 10, 22, fill("gradient", pink, rose, { angle: 90 }), { border: edge(violet, cream, "raised", 2) }),
      box(39, 27, 10, 25, fill("gradient", blue, peri, { angle: 90 }), { border: edge(violet, cream, "raised", 2) }),
      P(shape("triangle", 14, 21, 12, 10), flatC(gold), { border: edge(violet, cream, "raised", 2) }), P(shape("triangle", 38, 18, 12, 10), flatC(hotPink), { border: edge(violet, cream, "raised", 2) }),
      P(shape("triangle", 23, 15, 18, 10), flatC(lilac), { border: edge(violet, cream, "raised", 2) }), mask([[25, 9, 30, 16], [33, 7, 38, 16]], gold),
      mask([[18, 35, 21, 39], [42, 32, 45, 36], [42, 41, 45, 45], [28, 29, 31, 33], [31, 39, 34, 45]], gold), P(shape("arch", 28, 39, 8, 13), flatC(violet), { border: edge(night, pink, "bevel", 1) }),
      P(shape("triangle", 53, 14, 5, 4), flatC(hotPink)), box(55, 18, 1, 6, cream), paletteCycle([[24, 15, 49, 52]], 0.4, "pingpong"), glowOp(2, 0.24, pink),
    ]),
    S("Floating Island", "floating island with waterfall, tiny cottage and cloud bank · 6f", 6, [
      box(0, 0, 64, 64, night), stars(), ...crescent(45, 3, 15, night), cloud(2, 44, 24, 14, blue), cloud(40, 48, 24, 12, lilac),
      P(shape("ellipse", 8, 24, 48, 17), fill("gradient", mint, lilac, { angle: 90 }), { border: edge(violet, cream, "raised", 3), trim: [band("in", 2, orchid, pink, violet, "ridge")] }),
      P({ kind: "polygon", points: [[10, 38], [18, 53], [25, 44], [32, 58], [39, 46], [48, 52], [54, 38]] }, fill("gradient", purple, violet, { angle: 90 }), { border: edge(violet, lilac, "raised", 2) }),
      P(shape("ellipse", 23, 27, 14, 6), fill("gradient", blue, peri, { angle: 90 }), { border: edge(violet, paleLilac, "bevel", 1) }), mask([[34, 30, 38, 50], [36, 36, 40, 54], [32, 42, 34, 48]], blue),
      dots([[35, 52], [38, 56], [36, 47]], paleLilac, 2), box(43, 14, 6, 14, violet, { border: edge(night, lilac, "bevel", 1) }),
      P(shape("blob", 38, 5, 16, 13, { power: 2.2 }), flatC(pink), { border: edge(violet, cream, "raised", 2) }),
      box(16, 17, 14, 12, cream, { border: edge(violet, paleLilac, "raised", 2), trim: [band("in", 1, violet, pink, night)] }),
      P(shape("triangle", 14, 9, 18, 9), flatC(hotPink), { border: edge(violet, cream, "raised", 2) }), mask([[20, 21, 24, 25], [17, 20, 18, 24]], gold), box(24, 22, 4, 7, purple),
      box(8, 18, 4, 7, cream), P(shape("blob", 4, 10, 12, 10, { power: 2.1 }), flatC(gold), { border: edge(violet, cream, "bevel", 1) }), dots([[12, 36], [48, 36], [22, 40]], pink, 2),
      paletteCycle([[38, 5, 54, 18]], 0.45, "pingpong"), glowOp(2, 0.24, blue),
    ]),
    S("Portal Mirror", "oval mirror portal on clouds · swirling galaxy behind ornate frame · 6f", 6, [
      box(0, 0, 64, 64, night), stars(), cloud(0, 48, 22, 16, paleLilac), cloud(42, 49, 22, 15, blue), cloud(18, 54, 28, 10, pink),
      P(shape("round", 13, 3, 38, 50, { radius: 18 }), fill("gradient", paleLilac, blue, { angle: 45 }), { border: edge(violet, cream, "raised", 3), trim: [band("in", 2, orchid, hotPink, violet, "ridge")] }),
      term(18, 8, 28, 40, "vortex", paleLilac, hotPink, { speed: 1.1 }, { shape: shape("round", 18, 8, 28, 40, { radius: 14 }), bg: [32, 36, 61], bw: 2, lo: violet, hi: pink }),
      dots([[22, 14], [40, 17], [26, 39], [42, 36], [31, 11]], gold, 2),
      P({ kind: "polygon", points: [[22, 52], [26, 44], [38, 44], [42, 52], [36, 58], [28, 58]] }, fill("gradient", peach, orchid, { angle: 90 }), { border: edge(violet, cream, "raised", 2) }),
      mask([[28, 48, 36, 50], [29, 40, 31, 45], [35, 40, 37, 45]], gold), mask([[11, 18, 14, 30], [50, 14, 53, 26]], hotPink),
      P(shape("star", 6, 8, 9, 9, { teeth: 5, depth: 42 }), flatC(gold), { border: edge(violet, cream, "bevel", 1) }),
      P(shape("star", 50, 31, 8, 8, { teeth: 5, depth: 42 }), flatC(pink), { border: edge(violet, cream, "bevel", 1) }), paletteCycle([[18, 8, 46, 48]], 0.4, "pingpong"), glowOp(3, 0.28, hotPink),
    ]),
    S("Moon Swing", "crescent-moon swing hanging from a star charm · pastel clouds below · 6f", 6, [
      box(0, 0, 64, 64, night), stars(), box(8, 4, 48, 3, fill("gradient", paleLilac, orchid, { angle: 0 }), { border: edge(violet, cream, "raised", 2) }), dots([[8, 5], [55, 5]], gold, 3),
      P(shape("star", 28, 0, 8, 8, { teeth: 5, depth: 42 }), flatC(gold), { border: edge(violet, cream, "bevel", 1) }), cloud(0, 52, 22, 12, blue), cloud(42, 53, 22, 11, pink),
      P(shape("round", 16, 26, 32, 32, { radius: 15 }), fill("radial", moon, gold, { contrast: 1.15 }), { border: edge(violet, cream, "raised", 3), trim: [band("in", 2, lilac, pink, violet, "ridge")] }),
      P(shape("round", 16, 20, 32, 32, { radius: 15 }), flatC(night)), mask([[24, 7, 26, 55], [39, 7, 41, 55]], paleLilac), mask([[24, 20, 26, 22], [39, 20, 41, 22]], gold),
      P(shape("star", 27, 42, 10, 10, { teeth: 5, depth: 42 }), flatC(hotPink), { border: edge(violet, cream, "raised", 2) }), dots([[28, 55], [36, 55], [32, 57], [22, 53], [42, 53]], gold, 2),
      dots([[20, 13], [46, 14], [12, 28], [52, 24], [33, 16], [6, 40]], gold, 2), paletteCycle([[16, 26, 48, 60]], 0.4, "pingpong"), glowOp(3, 0.28, gold),
    ]),
    S("Dreamcatcher", "woven dreamcatcher hoop · beads, hanging feathers and sparkles · 5f", 5, [
      box(0, 0, 64, 64, fill("gradient", deep, night, { angle: 90 })), stars( [[4, 6], [10, 2], [54, 5], [60, 12], [5, 22], [59, 28], [4, 42], [60, 44], [10, 52], [52, 54]], paleLilac),
      cloud(0, 52, 22, 12, blue), cloud(42, 54, 22, 10, pink),
      P(shape("ring", 13, 5, 38, 38, { thickness: 4 }), fill("gradient", paleLilac, pink, { angle: 45 }), { border: edge(violet, cream, "raised", 3), trim: [band("in", 1, orchid, hotPink, violet, "ridge")] }),
      mask([[27, 11, 29, 37], [36, 13, 38, 36], [16, 23, 48, 25], [18, 15, 45, 16], [16, 31, 48, 32], [20, 38, 44, 39]], paleLilac),
      P(shape("ring", 25, 17, 14, 14, { thickness: 2 }), blue, { border: edge(violet, paleLilac, "bevel", 1) }), mask([[31, 11, 33, 44], [16, 23, 48, 25]], cream),
      P(shape("round", 28, 20, 8, 8, { radius: 3 }), fill("radial", hotPink, gold, { contrast: 1.3 }), { border: edge(violet, cream, "glow", 1) }),
      mask([[21, 43, 22, 53], [31, 43, 32, 56], [42, 43, 43, 52]], paleLilac), P(shape("round", 19, 52, 5, 5, { radius: 2 }), flatC(gold)), P(shape("round", 29, 56, 6, 6, { radius: 2 }), flatC(pink)),
      P(shape("round", 40, 51, 5, 5, { radius: 2 }), flatC(blue)),
      P({ kind: "polygon", points: [[17, 56], [23, 56], [22, 62], [18, 62]] }, fill("gradient", hotPink, lilac, { angle: 90 }), { border: edge(violet, cream, "bevel", 1) }),
      P({ kind: "polygon", points: [[46, 46], [52, 44], [59, 56], [51, 60]] }, fill("gradient", blue, peri, { angle: 90 }), { border: edge(violet, cream, "bevel", 1) }),
      P({ kind: "polygon", points: [[6, 44], [12, 46], [14, 58], [7, 61]] }, fill("gradient", gold, pink, { angle: 90 }), { border: edge(violet, cream, "bevel", 1) }), glowOp(3, 0.26, hotPink),
      paletteCycle([[27, 20, 36, 29]], 0.45, "pingpong"),
    ]),
    S("Sleeping Moon Face", "drowsy moon with nightcap and rosy cheeks · floating stars · 6f", 6, [
      box(0, 0, 64, 64, night), stars(), cloud(0, 52, 26, 14, blue), cloud(38, 53, 26, 12, pink),
      P(shape("round", 11, 11, 42, 42, { radius: 20 }), fill("radial", moon, peach, { contrast: 1.1 }), { border: edge(violet, cream, "raised", 3), trim: [band("in", 2, paleLilac, gold, violet, "ridge")] }),
      P({ kind: "polygon", points: [[15, 17], [28, 7], [47, 7], [57, 16], [55, 23], [47, 17], [35, 14], [24, 18]] }, fill("gradient", hotPink, pink, { angle: 45 }), { border: edge(violet, cream, "raised", 2) }),
      mask([[15, 16, 57, 20], [22, 12, 50, 15]], paleLilac), P(shape("round", 51, 15, 8, 8, { radius: 3 }), flatC(cream), { border: edge(violet, pink, "raised", 2) }),
      mask([[20, 29, 27, 31], [18, 32, 21, 34], [18, 29, 20, 31], [35, 29, 42, 31], [41, 32, 44, 34], [42, 29, 44, 31]], violet),
      P(shape("ellipse", 17, 35, 8, 5), flatC(pink)), P(shape("ellipse", 39, 35, 8, 5), flatC(pink)), mask([[28, 38, 33, 40], [30, 41, 35, 42], [32, 42, 36, 43]], rose),
      mask([[47, 8, 53, 10], [45, 11, 51, 13], [42, 14, 48, 16]], gold), dots([[8, 26], [54, 34], [10, 42], [57, 46], [27, 5]], cream, 2), dots([[29, 8], [36, 5], [20, 22]], gold, 2), glowOp(3, 0.26, pink),
      paletteCycle([[11, 11, 53, 53]], 0.35, "pingpong"),
    ]),
    S("Cloud Whale", "pastel sky whale swimming between clouds · star spout and moon · 6f", 6, [
      box(0, 0, 64, 64, fill("gradient", deep, night, { angle: 90 })), stars(), ...crescent(4, 4, 14, deep), cloud(0, 6, 18, 10, violet, paleLilac), cloud(48, 42, 16, 12, blue),
      cloud(0, 52, 26, 12, paleLilac), cloud(38, 54, 26, 10, pink),
      P(shape("blob", 10, 20, 44, 28, { power: 2.2 }), fill("gradient", blue, violet, { angle: 90 }), { border: edge(violet, paleLilac, "raised", 3), trim: [band("in", 2, orchid, pink, violet, "ridge")] }),
      P({ kind: "polygon", points: [[48, 28], [60, 20], [58, 28], [62, 34], [50, 36]] }, fill("gradient", peri, orchid, { angle: 45 }), { border: edge(violet, paleLilac, "raised", 2) }),
      P({ kind: "polygon", points: [[24, 42], [32, 52], [39, 43]] }, flatC(lilac), { border: edge(violet, paleLilac, "bevel", 2) }), mask([[16, 36, 46, 43]], paleLilac),
      mask([[20, 36, 42, 37], [24, 40, 38, 41], [28, 43, 34, 44]], blue), P(shape("round", 17, 27, 7, 7, { radius: 3 }), flatC(night), { border: edge(violet, cream, "bevel", 1) }), dots([[19, 29]], cream, 2),
      P(shape("ellipse", 22, 32, 6, 4), flatC(pink)), mask([[28, 16, 31, 24]], orchid), dots([[27, 12], [32, 9], [36, 13], [24, 8], [30, 5]], gold, 2), dots([[25, 15], [35, 7], [22, 13]], cream, 1),
      paletteCycle([[10, 20, 54, 48]], 0.4, "pingpong"), glowOp(3, 0.26, blue),
    ]),
    S("Stairway to Stars", "cloud staircase climbing diagonally to a glowing star portal · 6f", 6, [
      box(0, 0, 64, 64, fill("gradient", deep, night, { angle: 90 })), stars(), cloud(0, 50, 24, 14, paleLilac), cloud(36, 54, 28, 10, pink), cloud(4, 38, 18, 11, blue),
      ...[[4, 50, 16, 6, paleLilac], [11, 44, 16, 6, pink], [18, 38, 16, 6, blue], [25, 32, 16, 6, paleLilac],
          [32, 26, 16, 6, pink], [39, 20, 16, 6, blue]].map(([x, y, w, h, c]) =>
        box(x, y, w, h, c as RGB, {
          border: edge(violet, cream, "raised", 2),
          trim: [band("in", 1, violet, orchid, violet)],
        })),
      mask([[19, 42, 21, 50], [26, 36, 28, 44], [33, 30, 35, 38], [40, 24, 42, 32], [47, 18, 49, 26]], gold), dots([[20, 41], [27, 35], [34, 29], [41, 23], [48, 17]], gold, 2),
      P(shape("ring", 43, 3, 17, 17, { thickness: 2 }), fill("gradient", hotPink, paleLilac, { angle: 45 }), { border: edge(violet, cream, "raised", 2) }),
      P(shape("round", 46, 6, 11, 11, { radius: 5 }), fill("radial", paleLilac, peri, { contrast: 1.3 }), { border: edge(violet, cream, "glow", 1) }),
      P(shape("star", 48, 8, 7, 7, { teeth: 5, depth: 45 }), flatC(gold)), dots([[12, 46], [25, 34], [38, 22], [55, 20]], gold, 1), glowOp(3, 0.3, hotPink), paletteCycle([[43, 3, 60, 20]], 0.4, "pingpong"),
    ]),
    S("Pastel Hot Air Balloon", "striped pastel balloon over a cloud sea · basket and crescent moon · 6f", 6, [
      box(0, 0, 64, 64, fill("gradient", deep, night, { angle: 90 })), stars(), ...crescent(4, 5, 14, night), cloud(0, 50, 26, 14, blue), cloud(34, 53, 30, 11, pink), cloud(10, 57, 40, 8, paleLilac),
      P(shape("round", 14, 6, 36, 34, { radius: 16 }), fill("stripes", pink, paleLilac, { cells: 5, angle: 90 }), { border: edge(violet, cream, "raised", 3), trim: [band("in", 2, orchid, gold, violet, "ridge")] }),
      P({ kind: "mask", rects: [[15, 24, 49, 28]] }, fill("stripes", hotPink, blue, { cells: 6, angle: 0 })), P(shape("ellipse", 27, 37, 10, 5), flatC(orchid), { border: edge(violet, pink, "bevel", 1) }),
      mask([[22, 37, 24, 47], [42, 37, 44, 47], [31, 38, 33, 46]], violet),
      box(23, 44, 18, 11, fill("gradient", peach, orchid, { angle: 90 }), { border: edge(violet, cream, "raised", 2), trim: [band("in", 2, violet, gold, violet, "ridge")] }),
      mask([[23, 49, 41, 50], [28, 46, 29, 54], [35, 46, 36, 54]], violet), box(31, 3, 2, 5, gold), P(shape("triangle", 33, 2, 7, 4), flatC(hotPink)), dots([[10, 16], [54, 20], [12, 34], [55, 34]], gold, 2),
      paletteCycle([[14, 6, 50, 40]], 0.4, "pingpong"), glowOp(3, 0.26, pink),
    ]),
    S("Dreamscape Terminal", "pastel CRT on a cloud desk · lucid dream menu and glowing keys · 6f", 6, [
      box(0, 0, 64, 64, night), stars(), cloud(0, 54, 24, 12, blue), cloud(38, 54, 26, 11, pink),
      P(shape("round", 6, 5, 52, 40, { radius: 10 }), fill("gradient", paleLilac, pink, { angle: 90 }), { border: edge(violet, cream, "raised", 3), trim: [band("in", 2, orchid, hotPink, violet, "ridge")] }),
      term(12, 10, 40, 28, "menu", paleLilac, hotPink, { lines: ["LUCID", "DREAM", "WAKE"] }, { bg: [24, 12, 36], lo: deep, hi: pink }),
      P(shape("round", 22, 41, 5, 5, { radius: 2 }), flatC(gold), { border: edge(violet, cream, "bevel", 1) }),
      P(shape("round", 31, 41, 5, 5, { radius: 2 }), flatC(hotPink), { border: edge(violet, cream, "bevel", 1) }), ledRow(42, 42, 3, 4, paleLilac, 2),
      box(25, 46, 14, 8, fill("gradient", pink, orchid, { angle: 90 }), { border: edge(violet, cream, "raised", 2) }),
      box(15, 55, 34, 5, fill("gradient", blue, lilac, { angle: 90 }), { border: edge(violet, cream, "raised", 2) }), mask([[19, 56, 23, 58], [26, 56, 30, 58], [33, 56, 37, 58], [40, 56, 44, 58]], hotPink),
      dots([[9, 9], [54, 9], [8, 39], [55, 39]], gold, 2), glowOp(3, 0.28, hotPink), paletteCycle([[12, 10, 52, 38]], 0.35, "pingpong"),
    ]),
    S("Hourglass of Stars", "floating hourglass of galaxy sand · crescent and star charms · 6f", 6, [
      box(0, 0, 64, 64, fill("gradient", deep, night, { angle: 90 })), stars(), cloud(0, 52, 24, 13, paleLilac), cloud(38, 54, 26, 11, pink),
      box(16, 4, 32, 6, fill("gradient", paleLilac, gold, { angle: 0 }), { border: edge(violet, cream, "raised", 3), trim: [band("in", 1, violet, hotPink, violet, "ridge")] }),
      box(13, 55, 38, 6, fill("gradient", paleLilac, pink, { angle: 0 }), { border: edge(violet, cream, "raised", 3), trim: [band("in", 1, violet, hotPink, violet, "ridge")] }),
      box(18, 10, 4, 45, lilac, { border: edge(violet, cream, "bevel", 2) }), box(42, 10, 4, 45, lilac, { border: edge(violet, cream, "bevel", 2) }),
      P(shape("round", 21, 9, 22, 21, { radius: 9 }), deep, { border: edge(violet, cream, "raised", 2) }), P(shape("round", 21, 33, 22, 21, { radius: 9 }), deep, { border: edge(violet, cream, "raised", 2) }),
      term(23, 11, 18, 17, "vortex", paleLilac, hotPink, { speed: 1.0 }, { shape: shape("round", 23, 11, 18, 17, { radius: 8 }), bg: [32, 36, 61], noBorder: true }),
      P(shape("round", 23, 35, 18, 17, { radius: 8 }), fill("radial", blue, violet, { contrast: 1.25 }), { border: edge(violet, paleLilac, "bevel", 1) }),
      P(shape("round", 28, 39, 8, 8, { radius: 3 }), flatC(gold)), P(shape("round", 32, 38, 7, 7, { radius: 3 }), flatC(deep)), dots([[27, 19], [34, 16], [39, 23], [27, 44], [40, 45]], gold, 2),
      mask([[31, 26, 33, 36]], gold), dots([[31, 29], [32, 33]], cream, 2), P(shape("diamond", 30, 6, 4, 4), flatC(hotPink)), glowOp(3, 0.3, hotPink), paletteCycle([[23, 11, 41, 28]], 0.4, "pingpong"),
    ]),
    S("Cloud Jellyfish", "drifting pastel jellyfish spirit · glowing bell and star-tipped tendrils · 6f", 6, [
      box(0, 0, 64, 64, fill("gradient", deep, night, { angle: 90 })), stars(), ...crescent(47, 4, 13, deep), cloud(0, 52, 30, 14, blue), cloud(34, 54, 30, 12, pink),
      P(shape("round", 17, 8, 30, 24, { radius: 13 }), fill("radial", paleLilac, orchid, { contrast: 1.2 }), { border: edge(violet, cream, "glow", 2), trim: [band("in", 2, orchid, hotPink, violet, "ridge")] }),
      mask([[22, 13, 25, 23], [29, 11, 32, 25], [36, 12, 39, 23]], paleLilac), mask([[23, 28, 27, 31], [35, 28, 39, 31], [21, 25, 24, 29], [40, 25, 43, 29]], pink),
      mask([[23, 32, 24, 40], [29, 32, 30, 44], [35, 32, 36, 41], [40, 31, 41, 38]], paleLilac), mask([[20, 32, 21, 38], [44, 31, 45, 37]], blue),
      P({ kind: "polygon", points: [[19, 39], [24, 40], [25, 48], [21, 51], [17, 46]] }, fill("gradient", hotPink, lilac, { angle: 90 }), { border: edge(violet, pink, "bevel", 1) }),
      P({ kind: "polygon", points: [[28, 42], [33, 42], [34, 52], [30, 55], [26, 50]] }, fill("gradient", blue, peri, { angle: 90 }), { border: edge(violet, paleLilac, "bevel", 1) }),
      P({ kind: "polygon", points: [[37, 40], [42, 40], [43, 48], [39, 52], [35, 47]] }, fill("gradient", pink, rose, { angle: 90 }), { border: edge(violet, paleLilac, "bevel", 1) }),
      dots([[20, 50], [30, 55], [39, 51]], gold, 2), dots([[14, 20], [50, 22], [12, 34], [52, 14], [35, 5]], gold, 1), P(shape("star", 8, 10, 7, 7, { teeth: 5, depth: 42 }), flatC(gold)),
      paletteCycle([[17, 8, 47, 32]], 0.4, "pingpong"), glowOp(3, 0.28, hotPink),
    ]),
    S("Storybook Portal", "floating open storybook spilling a glowing star path into a portal · 6f", 6, [
      box(0, 0, 64, 64, night), stars(), cloud(0, 53, 22, 12, blue), cloud(42, 54, 22, 10, pink),
      P({ kind: "polygon", points: [[5, 46], [31, 42], [31, 58], [5, 61]] }, fill("gradient", paleLilac, blue, { angle: 90 }), { border: edge(violet, cream, "raised", 2) }),
      P({ kind: "polygon", points: [[33, 42], [59, 46], [59, 61], [33, 58]] }, fill("gradient", paleLilac, pink, { angle: 90 }), { border: edge(violet, cream, "raised", 2) }),
      box(31, 41, 2, 18, hotPink, { border: edge(violet, pink, "bevel", 1) }), mask([[9, 48, 27, 50], [9, 53, 24, 55], [37, 49, 55, 51], [37, 54, 52, 56]], violet),
      P(shape("ring", 18, 3, 28, 32, { thickness: 3 }), fill("gradient", hotPink, paleLilac, { angle: 45 }), { border: edge(violet, cream, "raised", 2), trim: [band("in", 1, orchid, gold, violet)] }),
      P(shape("round", 22, 7, 20, 24, { radius: 9 }), fill("radial", paleLilac, peri, { contrast: 1.3 }), { border: edge(violet, cream, "glow", 2) }),
      P(shape("star", 28, 13, 9, 9, { teeth: 5, depth: 45 }), flatC(gold)), mask([[30, 33, 34, 43], [24, 36, 30, 38], [34, 38, 42, 40]], gold),
      dots([[20, 18], [43, 12], [45, 30], [14, 32], [32, 4], [50, 20]], cream, 2), dots([[24, 28], [39, 22], [16, 24], [47, 8]], hotPink, 2), paletteCycle([[18, 3, 46, 35]], 0.4, "pingpong"),
      glowOp(3, 0.3, hotPink),
    ]),
    S("Sleeping Cloud Cat", "curled cream cat on a crescent moon · rosy cheeks and dream bubbles · 6f", 6, [
      box(0, 0, 64, 64, fill("gradient", deep, night, { angle: 90 })), stars(), cloud(0, 52, 24, 13, blue), cloud(40, 54, 24, 11, pink),
      P(shape("round", 10, 28, 44, 40, { radius: 19 }), fill("radial", moon, gold, { contrast: 1.1 }), { border: edge(violet, cream, "raised", 3), trim: [band("in", 2, lilac, pink, violet, "ridge")] }),
      P(shape("round", 10, 22, 44, 40, { radius: 19 }), flatC(night)),
      P(shape("blob", 15, 25, 36, 28, { power: 2.4 }), fill("radial", paleLilac, peach, { contrast: 1.2 }), { border: edge(violet, cream, "raised", 3) }),
      P(shape("round", 13, 28, 20, 17, { radius: 8 }), flatC(paleLilac), { border: edge(violet, cream, "raised", 2) }),
      P(shape("triangle", 15, 24, 7, 9), flatC(pink), { border: edge(violet, cream, "bevel", 1) }), P(shape("triangle", 25, 24, 7, 9), flatC(pink), { border: edge(violet, cream, "bevel", 1) }),
      mask([[19, 36, 23, 38], [25, 36, 29, 38], [17, 39, 19, 41], [29, 39, 31, 41]], violet), P(shape("ellipse", 22, 39, 5, 4), flatC(rose)), mask([[15, 43, 20, 45], [27, 43, 32, 45]], lilac),
      mask([[39, 42, 49, 45], [45, 36, 50, 44], [44, 30, 49, 38]], paleLilac), P(shape("star", 42, 25, 9, 9, { teeth: 5, depth: 42 }), flatC(gold), { border: edge(violet, cream, "bevel", 1) }),
      dots([[36, 27], [48, 47], [20, 30], [33, 33], [12, 20]], gold, 2), mask([[34, 14, 40, 16], [32, 17, 38, 19], [36, 11, 42, 13]], paleLilac), glowOp(2, 0.16, paleLilac),
      paletteCycle([[16, 26, 48, 64]], 0.35, "pingpong"),
    ]),
    S("Stargazer's Telescope", "brass telescope on a cloud hill · crescent moon and constellations · 6f", 6, [
      box(0, 0, 64, 64, fill("gradient", deep, night, { angle: 90 })), stars(), ...crescent(45, 4, 16, night),
      mask([[6, 14, 10, 15], [10, 15, 14, 20], [14, 20, 22, 18], [22, 18, 26, 24], [48, 26, 52, 30], [52, 30, 58, 28]], gold),
      dots([[6, 14], [10, 15], [14, 20], [22, 18], [26, 24], [48, 26], [52, 30], [58, 28]], paleLilac, 2), dots([[38, 12], [34, 20], [40, 26], [54, 16]], gold, 1),
      cloud(0, 48, 28, 16, blue), cloud(30, 52, 34, 12, pink), cloud(12, 57, 40, 7, paleLilac),
      P({ kind: "polygon", points: [[20, 40], [28, 36], [46, 14], [54, 18]] }, fill("gradient", moon, peach, { angle: 45 }), { border: edge(violet, cream, "raised", 3), trim: [band("in", 1, violet, hotPink, violet)] }),
      P(shape("ellipse", 47, 10, 11, 12), fill("radial", peri, paleLilac, { contrast: 1.3 }), { border: edge(violet, cream, "raised", 2) }), mask([[24, 38, 27, 44], [45, 20, 52, 24]], violet),
      P(shape("round", 27, 34, 8, 8, { radius: 3 }), flatC(lilac), { border: edge(violet, cream, "bevel", 1) }), mask([[28, 40, 30, 50], [36, 40, 38, 50], [32, 40, 34, 52]], gold),
      P(shape("ellipse", 24, 48, 18, 6), flatC(orchid), { border: edge(violet, cream, "bevel", 1) }), dots([[7, 24], [12, 30], [57, 36], [5, 38]], hotPink, 2), glowOp(3, 0.26, gold),
      paletteCycle([[30, 22, 54, 42]], 0.35, "pingpong"),
    ]),
    S("Sky Roundabout", "pastel roundabout on a cloud platform · striped canopy, poles and star topper · 6f", 6, [
      box(0, 0, 64, 64, fill("gradient", deep, night, { angle: 90 })), stars(), cloud(0, 52, 26, 14, blue), cloud(36, 54, 28, 11, pink),
      P(shape("ellipse", 8, 48, 48, 10), flatC(paleLilac), { border: edge(violet, cream, "raised", 2) }),
      P({ kind: "polygon", points: [[7, 17], [57, 17], [50, 5], [14, 5]] },
        fill("stripes", pink, paleLilac, { cells: 5, angle: 0 }),
        { border: edge(violet, cream, "raised", 3), trim: [band("in", 2, orchid, hotPink, violet, "ridge")] }),
      mask([[9, 18, 55, 21]], hotPink), dots([[11, 21], [19, 21], [27, 21], [35, 21], [43, 21], [51, 21]], gold, 2),
      P(shape("star", 27, 0, 10, 10, { teeth: 5, depth: 45 }), flatC(gold), { border: edge(violet, cream, "raised", 2) }), box(31, 20, 2, 28, gold), mask([[11, 21, 13, 48], [49, 21, 51, 48]], gold),
      ...[[17, 30, 9, 9, paleLilac], [38, 30, 9, 9, hotPink]].map(([x, y, w, h, c]) => P(shape("round", x, y, w, h, { radius: 4 }), flatC(c as RGB), { border: edge(violet, cream, "raised", 2) })),
      P({ kind: "polygon", points: [[14, 39], [29, 39], [26, 46], [17, 46]] }, flatC(blue), { border: edge(violet, cream, "raised", 2) }),
      P({ kind: "polygon", points: [[35, 39], [50, 39], [47, 46], [38, 46]] }, flatC(rose), { border: edge(violet, cream, "raised", 2) }), dots([[16, 31], [21, 31], [42, 32], [46, 32]], cream, 2),
      glowOp(3, 0.26, pink), paletteCycle([[11, 21, 51, 22]], 0.4, "pingpong"), grainOp(0.012),
    ]),
    S("Aurora Lake", "aurora ribbons over violet mountains and a mirror lake · lantern boat · 6f", 6, [
      box(0, 0, 64, 64, fill("gradient", deep, night, { angle: 90 })), stars(),
      P({ kind: "polygon", points: [[0, 12], [12, 6], [24, 10], [34, 4], [46, 10], [56, 5], [64, 11], [64, 20],
        [52, 16], [40, 20], [28, 15], [14, 19], [0, 16]] },
        fill("gradient", hotPink, blue, { angle: 0 }),
        { border: edge(violet, paleLilac, "glow", 1) }),
      P({ kind: "polygon", points: [[4, 18], [16, 13], [28, 17], [42, 12], [56, 17], [64, 14], [64, 24],
        [50, 21], [36, 25], [22, 20], [10, 24]] },
        fill("gradient", paleLilac, peri, { angle: 0 }),
        { border: edge(violet, pink, "glow", 1) }),
      P({ kind: "polygon", points: [[0, 36], [10, 27], [20, 33], [30, 24], [42, 34], [52, 28], [64, 36], [64, 48], [0, 48]] }, fill("gradient", purple, violet, { angle: 90 }), { border: edge(night, paleLilac, "raised", 2) }),
      mask([[10, 30, 15, 34], [17, 32, 20, 35], [29, 26, 33, 32], [35, 31, 39, 35], [51, 29, 56, 33]], paleLilac),
      box(0, 46, 64, 18, fill("gradient", deep, night, { angle: 90 }), { border: edge(night, peri, "groove", 2) }),
      mask([[4, 50, 20, 52], [26, 53, 42, 54], [44, 49, 59, 51], [10, 57, 30, 59], [38, 58, 55, 60]], peri), mask([[22, 54, 38, 55], [50, 55, 58, 56]], hotPink),
      P({ kind: "polygon", points: [[23, 43], [41, 43], [38, 48], [26, 48]] }, flatC(violet), { border: edge(night, pink, "bevel", 1) }), mask([[31, 38, 33, 44]], gold),
      P(shape("round", 29, 36, 5, 6, { radius: 2 }), flatC(gold), { border: edge(violet, cream, "glow", 1) }), mask([[35, 31, 36, 42], [35, 31, 38, 32]], violet), P(shape("diamond", 8, 8, 5, 5), flatC(gold)),
      paletteCycle([[0, 12, 64, 25]], 0.4, "pingpong"), glowOp(3, 0.28, blue), grainOp(0.015),
    ]),
    S("Candy Moon Rocket", "pastel rocket with porthole · star trail through pink clouds · 6f", 6, [
      box(0, 0, 64, 64, fill("gradient", deep, night, { angle: 90 })), stars(), ...crescent(46, 4, 14, night), cloud(0, 52, 28, 14, pink), cloud(34, 54, 30, 12, blue),
      P(shape("capsule", 21, 8, 22, 40), fill("gradient", cream, paleLilac, { angle: 0 }), { border: edge(violet, cream, "raised", 3), trim: [band("in", 2, orchid, hotPink, violet, "ridge")] }),
      P({ kind: "polygon", points: [[23, 10], [41, 10], [32, 0]] }, flatC(rose), { border: edge(violet, cream, "raised", 2) }),
      P({ kind: "mask", rects: [[22, 26, 42, 30]] }, fill("stripes", hotPink, blue, { cells: 6, angle: 0 })),
      P(shape("round", 26, 30, 12, 12, { radius: 5 }), blue, { border: edge(violet, cream, "raised", 2) }),
      term(28, 32, 8, 8, "sparkle", gold, cream, { speed: 0.8 }, { shape: shape("round", 28, 32, 8, 8, { radius: 3 }), bg: [32, 36, 61], noBorder: true }),
      P({ kind: "polygon", points: [[21, 36], [12, 48], [21, 45]] }, flatC(peri), { border: edge(violet, paleLilac, "bevel", 2) }),
      P({ kind: "polygon", points: [[43, 36], [52, 48], [43, 45]] }, flatC(peri), { border: edge(violet, paleLilac, "bevel", 2) }),
      P({ kind: "polygon", points: [[26, 48], [38, 48], [35, 55], [29, 55]] }, fill("gradient", gold, hotPink, { angle: 90 })), dots([[25, 55], [32, 53], [39, 56], [22, 59], [42, 60], [30, 59]], gold, 2),
      P({ kind: "polygon", points: [[8, 40], [14, 33], [18, 38], [13, 43]] }, flatC(gold), { border: edge(violet, cream, "bevel", 1) }),
      dots([[10, 34], [6, 46], [16, 28], [4, 38], [54, 22], [58, 30]], hotPink, 2), paletteCycle([[21, 8, 43, 48]], 0.4, "pingpong"), glowOp(3, 0.3, hotPink),
    ]),
    S("Wish Lanterns", "flock of glowing sky lanterns rising over a cloud sea · stars · 6f", 6, [
      box(0, 0, 64, 64, fill("gradient", deep, night, { angle: 90 })), stars(), ...crescent(4, 4, 14, night), cloud(0, 52, 24, 14, blue), cloud(24, 55, 26, 10, paleLilac), cloud(44, 53, 20, 12, pink),
      ...[[8, 12, 12, 15, gold], [41, 6, 13, 16, peach], [50, 26, 10, 13, pink], [4, 27, 9, 12, peach],
          [12, 38, 11, 14, gold], [51, 43, 9, 12, pink]].map(([x, y, w, h, c]) =>
        P(shape("round", x, y, w, h, { radius: 4 }), fill("gradient", c as RGB, rose, { angle: 90 }),
          { border: edge(violet, cream, "glow", 2), trim: [band("in", 1, violet, gold, violet, "ridge")] })),
      mask([[11, 22, 17, 23], [44, 17, 51, 18], [53, 34, 57, 35], [7, 35, 10, 36], [15, 47, 20, 48], [54, 50, 57, 51]], violet),
      P(shape("round", 20, 24, 25, 28, { radius: 8 }), fill("gradient", gold, rose, { angle: 90 }), { border: edge(violet, cream, "glow", 3), trim: [band("in", 2, peach, cream, violet, "ridge")] }),
      mask([[23, 38, 42, 39], [24, 47, 41, 48], [30, 44, 35, 48]], violet), mask([[25, 27, 26, 36], [37, 26, 38, 36]], cream), mask([[28, 41, 29, 46], [36, 41, 37, 46]], gold),
      dots([[17, 10], [36, 24], [46, 40], [8, 44], [60, 18], [57, 8], [28, 16]], gold, 2), paletteCycle([[20, 24, 45, 52]], 0.4, "pingpong"), glowOp(2, 0.2, gold),
    ]),
    S("Dream Emblem Poster", "pastel dream badge poster · starburst, crescent eye and ribbon · 5f", 5, [
      box(0, 0, 64, 64, deep), box(3, 3, 58, 58, night, { border: edge(violet, pink, "raised", 3), trim: [band("in", 2, paleLilac, hotPink, violet, "dashed")], }),
      P(shape("star", 11, 5, 42, 40, { teeth: 16, depth: 38 }), fill("gradient", pink, peri, { angle: 45 }), { border: edge(violet, cream, "bevel", 1) }),
      P(shape("round", 18, 8, 28, 28, { radius: 13 }), fill("radial", paleLilac, blue, { contrast: 1.25 }), { border: edge(violet, cream, "raised", 2) }),
      P(shape("round", 23, 7, 22, 24, { radius: 11 }), flatC(night)), mask([[26, 20, 31, 22], [25, 22, 28, 24], [35, 20, 40, 22], [38, 22, 41, 24]], violet), P(shape("ellipse", 28, 23, 7, 5), flatC(pink)),
      P(shape("star", 43, 12, 8, 8, { teeth: 5, depth: 45 }), flatC(gold)), P(shape("star", 14, 19, 6, 6, { teeth: 4, depth: 40 }), flatC(cream)),
      cloud(8, 34, 20, 11, paleLilac), cloud(36, 35, 20, 10, blue), cloud(20, 37, 26, 8, pink),
      box(8, 44, 48, 12, violet, { border: edge(night, paleLilac, "raised", 2), trim: [band("in", 1, orchid, hotPink, night, "ridge")], }),
      term(14, 46, 36, 8, "text", cream, pink, { lines: ["DREAM"] }, { bw: 0, bg: violet }), dots([[7, 10], [56, 9], [7, 40], [56, 40], [12, 56], [51, 56]], gold, 2),
      paletteCycle([[11, 5, 53, 45]], 0.4, "pingpong"), glowOp(2, 0.26, pink),
    ]),
  ];
}
