// Small helpers shared by the inspector components.

export function nearest(colours, rgb) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < colours.length; i++) {
    const c = colours[i];
    const d = (c[0] - rgb[0]) ** 2 + (c[1] - rgb[1]) ** 2 + (c[2] - rgb[2]) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, colour: colours[best], distance: Math.sqrt(bestD) };
}

export function css(rgb) {
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}

export const SHAPES = ["whole", "rect", "chamfer", "round", "polygon", "mask"];
export const FILLS = ["flat", "profile", "brushed", "none"];
export const CONTENT = ["none", "text", "glyphs", "wave", "bars", "chart",
  "keys", "fire", "static", "broken", "crest", "window", "camera"];
export const STYLES = ["raised", "inset", "none"];
