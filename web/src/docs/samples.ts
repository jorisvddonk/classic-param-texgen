// Built-in sample manifests selectable from the playground toolbar.

// ----------------------------------------------------------------- samples ----
type Sample = { label: string; manifest: any };
const sample = (label: string, ops: any[], frames = 1, palette?: any): Sample => ({
  label,
  manifest: {
    canvas: { width: 64, height: 64 },
    ...(palette ? { palette } : {}),
    textures: { demo: { frames, ops } },
  },
});
const damageSample = (label: string, ops: any[]) =>
  sample(label, ops, 1, { file: "misc-palette.256", bits: 6 });
const sBg = { paint: { shape: { kind: "whole" }, fill: { kind: "flat", colour: [8, 10, 14] } } };
const sPlate = (shape: any, fill: any, extra: any = {}) =>
  ({ paint: { shape, fill, ...extra } });
const sChamfer = { kind: "chamfer", rect: [10, 10, 54, 54], corner: 12 };
const sRound = { kind: "round", rect: [10, 10, 54, 54], radius: 12 };
const sStar = { kind: "polygon",
  points: [[32, 5], [39, 24], [59, 24], [43, 36], [49, 58],
           [32, 45], [15, 58], [21, 36], [5, 24], [25, 24]] };

export const SAMPLES: Record<string, Sample[]> = {
  general: [
    sample("chamfer plate", [sBg, sPlate(sChamfer, { kind: "brushed", colour: [30, 46, 60], brushed: 0.06 })]),
    sample("star sigil", [sBg, sPlate(sStar, { kind: "flat", colour: [60, 150, 200] })]),
    sample("plasma", [sPlate({ kind: "whole" }, { kind: "plasma", colour: [3, 6, 16], colour2: [44, 12, 56], scale: 1.3 })], 8),
    sample("transparent key", [
      sPlate({ kind: "whole" }, { kind: "checker", colour: [40, 120, 220],
                                  colour2: [10, 30, 20], cells: 8 }),
      sPlate({ kind: "whole" }, { kind: "damage", colour: [10, 8, 6],
                                  colour2: [220, 120, 40], cells: 8,
                                  contrast: 1.6 },
             { transparent: { luma: [0, 45] } }),
    ]),
    sample("screen", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] },
      { kind: "flat", colour: [8, 10, 12] },
      { border: { width: 2, style: "inset" }, content: { kind: "wave", ink: [80, 230, 200] } })], 6),
    sample("trim stack", [sBg, sPlate({ kind: "polygon", points: [[12, 8], [52, 8], [52, 56], [12, 56]] },
      { kind: "flat", colour: [26, 28, 30] },
      { trim: [{ side: "in", size: 64, colour: [0, 0, 0] },
               { side: "in", size: 3, colour: [70, 4, 6] },
               { side: "out", size: 3, colour: [8, 10, 64], style: "raised" }] })]),
    sample("raised bezel", [sBg, sPlate(sRound, { kind: "flat", colour: [34, 38, 42] },
      { border: { width: 3, style: "raised", colour: [40, 90, 140], highlight: [150, 210, 255], shadow: [8, 18, 30] } })]),
    sample("profile", [sBg, sPlate(sChamfer, { kind: "profile", stops: [[0, [10, 14, 36]], [0.5, [72, 158, 214]], [1, [12, 22, 52]]] })]),
    sample("grain", [sBg, sPlate(sRound, { kind: "flat", colour: [52, 90, 120] }), { grain: { amount: 0.06 } }]),
  ],
  shapes: [
    sample("round", [sBg, sPlate(sRound, { kind: "flat", colour: [60, 150, 200] })]),
    sample("chamfer", [sBg, sPlate(sChamfer, { kind: "flat", colour: [60, 150, 200] })]),
    sample("star", [sBg, sPlate(sStar, { kind: "flat", colour: [60, 150, 200] })]),
    sample("mask cross", [sBg, sPlate({ kind: "mask", rects: [[24, 8, 40, 56], [8, 24, 56, 40]] }, { kind: "flat", colour: [60, 150, 200] })]),
    sample("inset", [sBg, sPlate({ kind: "chamfer", rect: [6, 6, 58, 58], corner: 10, inset: 4 }, { kind: "flat", colour: [60, 150, 200] })]),
    sample("whole", [sPlate({ kind: "whole" }, { kind: "flat", colour: [40, 90, 130] })]),
    sample("tshape", [sBg, sPlate({ kind: "tshape", rect: [8, 8, 56, 56], thickness: 30 },
                                  { kind: "flat", colour: [60, 150, 200] })]),
    sample("semicircle", [sBg, sPlate({ kind: "semicircle", rect: [8, 8, 56, 56], direction: "up" },
                                      { kind: "flat", colour: [60, 150, 200] })]),
    sample("decagon", [sBg, sPlate({ kind: "decagon", rect: [8, 8, 56, 56] },
                                   { kind: "flat", colour: [60, 150, 200] })]),
  ],
  fills: [
    sample("flat", [sBg, sPlate(sChamfer, { kind: "flat", colour: [52, 128, 178] })]),
    sample("profile", [sBg, sPlate(sChamfer, { kind: "profile", stops: [[0, [10, 14, 36]], [0.45, [72, 158, 214]], [1, [12, 22, 52]]] })]),
    sample("brushed", [sBg, sPlate(sChamfer, { kind: "brushed", colour: [70, 132, 168], brushed: 0.12 })]),
    sample("plasma", [sPlate({ kind: "whole" }, { kind: "plasma", colour: [3, 6, 16], colour2: [44, 12, 56], scale: 1.3, speed: 0.9 })], 8),
    sample("combine", [sBg, sPlate(sChamfer, { kind: "brushed", colour: [60, 90, 120], brushed: 0.04 }), { grain: { amount: 0.02 } }]),
    sample("checker", [sBg, sPlate(sChamfer, { kind: "checker", colour: [50, 120, 180], colour2: [220, 180, 60], cells: 9 })]),
    sample("hologram", [sBg, sPlate(sChamfer, { kind: "hologram", colour: [30, 60, 120], colour2: [180, 240, 255], cells: 6 })]),
    sample("voronoi", [sBg, sPlate(sChamfer, { kind: "voronoi", colour: [40, 60, 90], colour2: [200, 120, 60], cells: 12 })]),
    sample("paletteBands", [sBg, sPlate(sChamfer, { kind: "paletteBands", colour: [20, 20, 30], colour2: [200, 40, 40], colour3: [40, 180, 80], cells: 5 })], 8),
    sample("colorPulse", [sBg, sPlate(sChamfer, { kind: "colorPulse", colour: [30, 40, 80], colour2: [220, 180, 40] })], 8),
    sample("pulseWave", [sBg, sPlate({ kind: "mask", rects: [[8, 18, 56, 22], [28, 8, 32, 56]] },
      { kind: "pulseWave", colour: [169, 22, 22], colour2: [255, 255, 255],
        angle: 0, waves: 1, speed: 1, peak: 0.85 })], 8),
    sample("cobbles", [sBg, sPlate(sChamfer, {
      kind: "cobbles",
      colours: [[105, 105, 105], [121, 121, 121], [137, 137, 137], [89, 89, 89]],
      colour3: [32, 32, 34], cells: 9, contrast: 1.8, warp: 0.5,
    })]),
    sample("rockFace", [sBg, sPlate(sChamfer, {
      kind: "rockFace", cells: 14, seam: 0.085, warp: 0.65,
      contrast: 0.95, facet: 0.25, crack: 0.006,
      colours: [[117, 109, 113], [162, 154, 158], [93, 85, 89]],
      colour3: [32, 32, 40],
    })]),
    sample("masonry", [sBg, sPlate(sChamfer, {
      kind: "masonry", cells: 16, roughness: 0.08, joint: 1,
      colours: [[36, 32, 0], [57, 53, 20]], colour3: [69, 73, 77],
    })]),
    sample("planet", [sBg, sPlate({ kind: "ellipse", rect: [4, 4, 60, 60] }, {
      kind: "planet", colour: [8, 28, 72], colour2: [28, 78, 38],
      colour3: [176, 168, 128], accent: [230, 238, 246],
      cells: 9, scale: 1, split: 0.55, contrast: 1.7,
      cloud: 0.55, ice: true,
    })]),
  ],
  borders: [
    sample("raised", [sBg, sPlate(sRound, { kind: "flat", colour: [34, 38, 42] }, { border: { width: 3, style: "raised", colour: [40, 90, 140], highlight: [150, 210, 255], shadow: [8, 18, 30] } })]),
    sample("inset", [sBg, sPlate(sRound, { kind: "flat", colour: [34, 38, 42] }, { border: { width: 3, style: "inset", colour: [40, 90, 140], highlight: [150, 210, 255], shadow: [8, 18, 30] } })]),
    sample("flat ring", [sBg, sPlate(sRound, { kind: "flat", colour: [34, 38, 42] }, { border: { width: 3, style: "none", colour: [40, 90, 140] } })]),
    sample("thick chamfer", [sBg, sPlate(sChamfer, { kind: "flat", colour: [30, 34, 38] }, { border: { width: 6, style: "raised", colour: [60, 100, 150] } })]),
    sample("double edge", [sBg, sPlate(sStar, { kind: "flat", colour: [30, 34, 38] }, { border: { width: 2, style: "inset", colour: [70, 30, 30] } })]),
  ],
  trims: [
    sample("red in", [sBg, sPlate(sChamfer, { kind: "flat", colour: [26, 28, 30] }, { trim: [{ side: "in", size: 2, colour: [70, 4, 6] }] })]),
    sample("blue out", [sBg, sPlate(sChamfer, { kind: "flat", colour: [26, 28, 30] }, { trim: [{ side: "out", size: 2, colour: [8, 10, 64] }] })]),
    sample("black fill + red", [sBg, sPlate(sChamfer, { kind: "flat", colour: [26, 28, 30] }, { trim: [{ side: "in", size: 64, colour: [0, 0, 0] }, { side: "in", size: 3, colour: [70, 4, 6] }] })]),
    sample("stacked", [sBg, sPlate({ kind: "polygon", points: [[12, 8], [52, 8], [52, 56], [12, 56]] }, { kind: "flat", colour: [26, 28, 30] }, { trim: [{ side: "in", size: 64, colour: [0, 0, 0] }, { side: "in", size: 3, colour: [70, 4, 6] }, { side: "out", size: 3, colour: [8, 10, 64], style: "raised" }] })]),
    sample("raised rim", [sBg, sPlate(sRound, { kind: "flat", colour: [30, 32, 34] }, { trim: [{ side: "in", size: 4, colour: [60, 64, 68], style: "raised", highlight: [190, 210, 230], shadow: [4, 6, 10] }] })]),
  ],
  content: [
    sample("wave", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "wave", ink: [80, 230, 200] } })], 8),
    sample("text", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "text", lines: ["TEXGEN", "LIVE"] } })]),
    sample("fire", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "fire" } })], 8),
    sample("chart", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "chart" } })], 8),
    sample("plasma", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "plasma", ink: [16, 8, 40], ink2: [110, 30, 120] } })], 8),
  ],
  animations: [
    sample("wave", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "wave", ink: [80, 230, 200] } })], 8),
    sample("fire", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "fire" } })], 8),
    sample("static", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "static" } })], 8),
    sample("camera", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "camera" } })], 8),
    sample("plasma", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "plasma" } })], 8),
    sample("rain", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "rain", ink: [80, 220, 160] } })], 8),
    sample("radar", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "radar", ink: [80, 220, 160] } })], 8),
    sample("comet", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "comet", ink2: [220, 180, 60] } })], 8),
    sample("chevronWipe", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "chevronWipe", ink: [220, 180, 60], ink2: [80, 220, 160] } })], 8),
    sample("groundLights", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "groundLights", ink: [240, 180, 40] } })], 8),
    sample("ticker", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "ticker", lines: ["TEXGEN  LIVE  FEED"], speed: 1.4 } })], 8),
    sample("paletteBars", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "paletteBars", ink: [220, 170, 40], ink2: [50, 200, 160] } })], 8),
    sample("paletteChase", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "paletteChase", ink: [220, 170, 40], ink2: [50, 200, 160] } })], 8),
    { label: "tween", manifest: {
        canvas: { width: 64, height: 64 },
        textures: { demo: { frames: 12, ops: [
          { paint: { shape: { kind: "whole" },
                     fill: { kind: "paletteBands", colour: [10,10,20],
                             colour2: [220,60,40], colour3: [40,200,90],
                             cells: 5, offset_x: 0 } } },
          { paint: { shape: { kind: "round", rect: [14,14,50,50], radius: 8 },
                     fill: { kind: "flat", colour: [8,10,12] },
                     content: { kind: "paletteBars", ink: [220,170,40],
                                ink2: [50,200,160] } } },
        ], animate: [
          { path: "ops.0.fill.offset_x", from: 0, to: 36, duration: 11, ease: "linear" },
          { path: "ops.0.fill.cells", from: 4, to: 12, duration: 11, ease: "sine", pingpong: true },
          { path: "ops.1.shape.rect.0", from: 10, to: 18, duration: 11, ease: "quad" },
        ] } },
      } },
  ],
  screens: [
    sample("text", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "text", lines: ["SYSTEM", "READY"] } })]),
    sample("chart", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "chart" } })]),
    sample("keys", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "keys" } })]),
    sample("crest", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "crest" } })]),
    sample("window", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "window" } })], 8),
    sample("terminal", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "terminal", lines: ["> BOOT", "> LINK OK", "READY"] } })]),
    sample("dashboard", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "dashboard" } })]),
    sample("keypad", [sBg, sPlate({ kind: "rect", rect: [6, 6, 58, 58] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "keypad" } })]),
  ],
  frames: [
    sample("blue plate", [sBg, sPlate(sChamfer, { kind: "flat", colour: [40, 80, 120] })]),
    sample("red plate", [sBg, sPlate(sChamfer, { kind: "flat", colour: [130, 36, 36] })]),
    sample("green plate", [sBg, sPlate(sChamfer, { kind: "flat", colour: [36, 130, 60] })]),
    sample("star", [sBg, sPlate(sStar, { kind: "flat", colour: [60, 150, 200] })]),
    sample("screen", [sBg, sPlate({ kind: "rect", rect: [8, 8, 56, 56] }, { kind: "flat", colour: [8, 10, 12] }, { content: { kind: "bars" } })]),
  ],
  damage: [
    damageSample("shot-burst", [sBg, sPlate(sChamfer, {
      kind: "concrete", colour: [150, 146, 132], colour2: [198, 194, 186],
      colour3: [70, 66, 58], cells: 7 }),
      { impact: { count: 1, size: 6, colour: [14, 9, 8], rim: [228, 220, 206],
                  dirt: [72, 36, 30], scorch: 0.22, core: 0.9, splat: 0.95,
                  pits: 0.35, cracks: 0.5, chipped: 0.15, spread: 1.8, seed: 11 } }]),
    damageSample("scorch-smear", [sBg, sPlate(sChamfer, {
      kind: "steel", colour: [120, 128, 136], colour2: [190, 198, 206],
      colour3: [44, 50, 56], cells: 7 }),
      { impact: { count: 3, size: 10, colour: [12, 10, 8], rim: [150, 148, 140],
                  dirt: [38, 32, 27], scorch: 0.95, core: 0.28, splat: 0.1,
                  pits: 0.35, cracks: 0.08, chipped: 0.1, spread: 2.5, angle: 15, seed: 14 } }]),
    damageSample("spalled-wall", [sBg, sPlate(sChamfer, {
      kind: "concrete", colour: [156, 152, 138], colour2: [198, 194, 186],
      colour3: [79, 77, 69], cells: 8 }),
      { impact: { count: 3, size: 9, colour: [24, 22, 19], rim: [228, 222, 210],
                  dirt: [104, 96, 84], scorch: 0.35, core: 0.55, splat: 0.12,
                  pits: 0.95, cracks: 0.55, chipped: 0.95, spread: 2.4, seed: 16 } }]),
    damageSample("blast-crater", [sBg, sPlate(sChamfer, {
      kind: "concrete", colour: [162, 158, 144], colour2: [198, 194, 186],
      colour3: [79, 77, 69], cells: 7 }),
      { impact: { count: 1, size: 15, colour: [16, 14, 12], rim: [218, 212, 198],
                  dirt: [58, 52, 44], scorch: 0.85, core: 0.98, splat: 0.6,
                  pits: 0.65, cracks: 0.75, chipped: 0.85, spread: 2.0, seed: 18 } }]),
  ],
  ops: [
    damageSample("bevelTiles", [sBg, sPlate(sChamfer, {
      kind: "steel", colour: [72, 84, 96], colour2: [132, 146, 160],
      colour3: [36, 42, 48], cells: 7 }),
      { bevelTiles: { period: 16, offset_a: 8, offset_b: 7,
                      base: 64, strength: 1.35 } }]),
    damageSample("gridTiles", [sBg, sPlate(sChamfer, {
      kind: "steel", colour: [46, 54, 62], colour2: [130, 140, 150],
      colour3: [24, 28, 34], cells: 7 }),
      { gridTiles: { period_x: 32, period_y: 32, offset_x: 8, offset_y: 12,
                     groove_x: 2, groove_y: 3, strength: 1.3 } }]),
    damageSample("hexTiles", [sBg, sPlate(sChamfer, {
      kind: "flat", colour: [56, 64, 72] }),
      { hexTiles: { period_x: 16, period_y: 12, offset_x: 4, offset_y: 2,
                    groove: 0.5, inner: 1.4, outer: 2.2, strength: 1.25 } }]),
    sample("shade", [sPlate({ kind: "whole" }, {
      kind: "gradient", colour: [40, 88, 132], colour2: [235, 190, 110],
      angle: 90 }),
      { shade: { amount: 0.85, falloff: 0.45, power: 2.0,
                 colour: [4, 6, 12], edge: "bottom" } }]),
    sample("rays", [sPlate({ kind: "whole" },
      { kind: "flat", colour: [10, 12, 16] }),
      { rays: { count: 24, length: 40, width: 0.9,
                colour: [255, 170, 40], glow: [255, 80, 20],
                glow_radius: 5, glow_amount: 0.4, branch: 0.75,
                jitter: 0.5, seed: 9 } }]),
    sample("scanlines", [sBg, sPlate({ kind: "rect", rect: [8, 8, 56, 56] },
      { kind: "flat", colour: [10, 14, 18] },
      { content: { kind: "terminal", ink: [90, 240, 180],
                   lines: ["> LINK", "READY"] } }),
      { scanlines: { period: 3, offset: 1, amount: 0.35, colour: [0, 8, 12] } }]),
    sample("glitch", [sBg, sPlate(sChamfer, {
      kind: "checker", cells: 6, colour: [44, 86, 140],
      colour2: [214, 178, 96] }),
      { glitch: { bands: [{ y: 12, height: 5, shift: 6 },
                          { y: 32, height: 4, shift: -7 },
                          { y: 48, height: 6, shift: 5 }],
                  origin: [32, 32], radius: 22,
                  highlight: [130, 28, 18], highlight_amount: 0.55 } }]),
    sample("shadow", [sPlate({ kind: "whole" }, {
      kind: "plasma", colour: [210, 190, 150], colour2: [245, 235, 210] }),
      { shadow: { shape: { kind: "round", rect: [18, 18, 46, 46], radius: 8 },
                  distance: 12, amount: 0.7, colour: [10, 8, 24] } },
      sPlate({ kind: "round", rect: [18, 18, 46, 46], radius: 8 },
             { kind: "flat", colour: [74, 128, 176] })]),
    damageSample("feather", [sBg, sPlate(sChamfer, {
      kind: "checker", cells: 4, colour: [30, 60, 100],
      colour2: [180, 210, 230] }),
      sPlate({ kind: "round", rect: [12, 12, 52, 52], radius: 12 },
             { kind: "flat", colour: [230, 190, 90] }),
      { feather: { shape: { kind: "round", rect: [12, 12, 52, 52], radius: 12 },
                   radius: 2, width: 5, amount: 0.95 } }]),
    sample("starfield", [sPlate({ kind: "whole" }, {
      kind: "nebula", colour: [4, 4, 12], colour2: [40, 20, 70],
      colour3: [120, 70, 150], cells: 4, seed: 5 }),
      { starfield: { count: 220, seed: 23, dim_share: 0.55,
                     mid_share: 0.3, warm_share: 0.45, flare_share: 0.35 } }]),
    sample("bezel", [sPlate({ kind: "whole" }, {
      kind: "concrete", colour: [86, 92, 100], colour2: [132, 140, 148],
      colour3: [54, 58, 64], cells: 10, contrast: 0.45 }),
      { bezel: { strength: 0.5, edge: 3, highlight: 0.4,
                 highlight2: 0.2, shadow: 0.3 } }]),
    damageSample("blood", [sBg, sPlate(sChamfer, {
      kind: "concrete", colour: [158, 156, 148], colour2: [194, 192, 184],
      colour3: [126, 124, 118], cells: 10, contrast: 0.45 }),
      { blood: { count: 3, size: 7, spread: 2.8, splat: 0.9,
                 droplets: 0.95, angle: 35, seed: 13 } }]),
    sample("lens and nebula", [sPlate({ kind: "whole" }, {
      kind: "nebula", colour: [4, 4, 12], colour2: [42, 20, 68],
      colour3: [128, 64, 148], cells: 4, warp: 0.55, seed: 7 }),
      sPlate({ kind: "ellipse", rect: [12, 12, 52, 52] }, {
        kind: "lens", colour: [255, 244, 214], colour2: [255, 74, 38],
        colour3: [36, 4, 10], accent: [255, 214, 176], cells: 5,
        contrast: 1.0, angle: -39 })]),
    sample("scanner", [sPlate({ kind: "whole" }, {
      kind: "scanner", colour: [24, 140, 36], colour2: [180, 255, 190],
      colour3: [0, 0, 0], motion: "wrap", cells: 14, aspect: 1,
      trail: 22, levels: [0.1, 0.28, 0.46, 0.64, 0.82, 0.0] })], 6),
    sample("alpha corners", [
      sPlate({ kind: "rect", rect: [8, 8, 56, 56] },
             { kind: "gradient", colour: [40, 90, 140],
               colour2: [230, 170, 80], angle: 45 }),
      { alpha: { index: 255, rects: [[8, 8, 18, 18], [46, 8, 56, 18],
                                     [8, 46, 18, 56], [46, 46, 56, 56]] } },
    ]),
    { label: "explosion ring", manifest: {
      canvas: { width: 64, height: 64 },
      palette: { file: "misc-palette.256", bits: 6 },
      textures: { demo: { frames: 7, alpha_index: 255, ops: [
        { explosion: { kind: "ring", radius: 0.72, thickness: 0.34,
                       fade: 0.35, debris: 10, seed: 4 } },
      ] } },
    } },
    { label: "spark flash", manifest: {
      canvas: { width: 64, height: 64 },
      palette: { file: "misc-palette.256", bits: 6 },
      textures: { demo: { frames: 4, alpha_index: 255, ops: [
        { spark: { rays: 14, radius: 0.46, core: 0.08,
                   style: "flash", seed: 5 } },
      ] } },
    } },
  ],
};
