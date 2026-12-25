// Shared low-level scene helpers for the first 500 vault examples.

export type RGB = [number, number, number];
export type TextureOp = any;
export type Scene = {
  name: string;
  description: string;
  frames: number;
  ops: TextureOp[];
  guides?: [number, number, number, number][];
};

export const P = (shape: any, fill: any, extra: any = {}) => ({
  paint: {
    shape,
    fill: Array.isArray(fill) ? { kind: "flat", colour: fill } : fill,
    ...extra,
  },
});

export const R = (x: number, y: number, w: number, h: number):
  [number, number, number, number] => [x, y, x + w, y + h];

export const rect = (x: number, y: number, w: number, h: number) =>
  ({ kind: "rect", rect: R(x, y, w, h) });

export const shape = (kind: string, x: number, y: number, w: number, h: number,
                      extra: any = {}) =>
  ({ kind, rect: R(x, y, w, h), ...extra });

export const box = (x: number, y: number, w: number, h: number,
                   colour: RGB | any, extra: any = {}) =>
  P(rect(x, y, w, h),
    Array.isArray(colour) ? { kind: "flat", colour } : colour, extra);

export const flat = (colour: RGB, extra: any = {}) =>
  ({ kind: "flat", colour, ...extra });

export const fill = (kind: string, colour: RGB, colour2?: RGB,
                    extra: any = {}) => ({
  kind,
  colour,
  colour2: colour2 ?? colour,
  colour3: extra.colour3 ?? [4, 6, 8],
  ...extra,
});

export const edge = (lo: RGB, hi: RGB, style = "raised", width = 2) => ({
  width,
  style,
  colour: lo,
  highlight: hi,
  shadow: [4, 6, 8] as RGB,
});

export const band = (side: string, size: number, colour: RGB,
                     hi: RGB, lo: RGB, style = "groove") => ({
  side,
  size,
  colour,
  style,
  highlight: hi,
  shadow: lo,
});

export const C = (kind: string, ink: RGB, ink2: RGB, extra: any = {}) => ({
  kind,
  ink,
  ink2,
  speed: extra.speed ?? 1,
  scale: extra.scale ?? 1,
  ...extra,
});

export const glass = (x: number, y: number, w: number, h: number,
                      content: any, opts: any = {}) => {
  const sh = opts.shape ? opts.shape :
    shape("rect", x, y, w, h, opts.shapeExtra ?? {});
  const border = opts.noBorder ? undefined :
    edge(opts.lo ?? [28, 32, 36], opts.hi ?? [125, 130, 134],
         opts.style ?? "inset", opts.bw ?? 2);
  const paintExtra: any = {};
  if (!opts.noBorder) paintExtra.border = border;
  if (opts.trim) paintExtra.trim = opts.trim;
  if (opts.clip) paintExtra.clip = opts.clip;
  if (opts.transparent) paintExtra.transparent = opts.transparent;
  return P(sh, opts.bg ?? [4, 8, 12], {
    ...paintExtra,
    ...(content ? { content } : {}),
  });
};

export const mask = (rects: number[][], colour: RGB,
                     extra: any = {}) =>
  P({ kind: "mask", rects }, { kind: "flat", colour }, extra);

export const ledRow = (x: number, y: number, count: number, step: number,
                      colour: RGB, size = 2) => {
  const rects: number[][] = [];
  for (let i = 0; i < count; i++) {
    rects.push([x + i * step, y, x + i * step + size, y + size]);
  }
  return mask(rects, colour);
};

export const dots = (points: [number, number][], colour: RGB,
                     size = 1) => {
  const rects = points.map(([x, y]) => [x, y, x + size, y + size]);
  return mask(rects, colour);
};

export const borderBox = (x: number, y: number, w: number, h: number,
                          fillC: RGB, lo: RGB, hi: RGB,
                          style = "raised", bw = 2, extra: any = {}) =>
  P(rect(x, y, w, h), { kind: "flat", colour: fillC },
    { border: edge(lo, hi, style, bw), ...extra });

export const vgn = (amount: number, colour: RGB) =>
  ({ vignette: { amount, colour } });
export const grainOp = (amount: number) => ({ grain: { amount } });
export const glowOp = (radius: number, amount: number, colour: RGB,
                       extra: any = {}) =>
  ({ glow: { radius, amount, colour, ...extra } });
export const paletteCycle = (rects?: number[][], speed = 0.7,
                            mode = "pingpong") => ({
  paletteShift: {
    start: 0, length: 256, step: 1, speed, direction: 1, mode,
    ...(rects ? { rects } : {}),
  },
});

export const S = (name: string, description: string, frames: number,
                  ops: TextureOp[], guides?: [number, number, number, number][]):
  Scene => ({ name, description, frames, ops, ...(guides ? { guides } : {}) });

export const term = (x: number, y: number, w: number, h: number,
                     kind: string, ink: RGB, ink2: RGB,
                     extra: any = {}, opts: any = {}) =>
  glass(x, y, w, h, C(kind, ink, ink2, extra), opts);
