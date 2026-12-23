// Animated pulseWave reactor-indicator trace idea builder.

import { PULSEWAVE_THEMES } from "./themes";

const LEFT_TRACE = { kind: "arrow", rect: [8, 14, 56, 50], thickness: 36,
                     direction: "left" };
const RIGHT_TRACE = { kind: "arrow", rect: [8, 14, 56, 50], thickness: 36,
                      direction: "right" };
const UP_TRACE = { kind: "arrow", rect: [14, 8, 50, 56], thickness: 36,
                   direction: "up" };
const DOWN_TRACE = { kind: "arrow", rect: [14, 8, 50, 56], thickness: 36,
                     direction: "down" };

const QUADRANT_TRACE = { kind: "mask", rects: [
  [8, 30, 28, 34], [36, 30, 56, 34], [30, 8, 34, 28], [30, 36, 34, 56],
  [18, 18, 24, 24], [40, 18, 46, 24], [18, 40, 24, 46], [40, 40, 46, 46],
] };

const DIAGONAL_TRACE = { kind: "mask", rects: [
  [8, 12, 18, 20], [16, 20, 26, 28], [24, 28, 34, 36],
  [32, 36, 42, 44], [40, 44, 50, 52], [48, 52, 58, 60],
] };

const STROBE_TRACE = { kind: "mask", rects: [
  [22, 8, 42, 12], [22, 52, 42, 56], [8, 22, 12, 42], [52, 22, 56, 42],
  [16, 14, 22, 18], [42, 14, 48, 18], [16, 46, 22, 50], [42, 46, 48, 50],
] };

const CROSS_TRACE = { kind: "mask", rects: [
  [8, 10, 16, 18], [14, 16, 22, 24], [20, 22, 28, 30], [26, 28, 34, 36],
  [32, 34, 40, 42], [38, 40, 46, 48], [44, 46, 52, 54], [50, 52, 58, 60],
  [48, 10, 56, 18], [42, 16, 50, 24], [36, 22, 44, 30], [30, 28, 38, 36],
  [24, 34, 32, 42], [18, 40, 26, 48], [12, 46, 20, 54], [6, 52, 14, 60],
] };

const TWIN_TRACE = { kind: "mask", rects: [
  [8, 14, 56, 20], [8, 30, 56, 36], [8, 46, 56, 52],
  [10, 14, 14, 24], [50, 14, 54, 24], [10, 26, 14, 36], [50, 26, 54, 36],
  [10, 38, 14, 48], [50, 38, 54, 48],
] };

const LEVELS = [
  [0.887, 0.859, 0.884, 0.944, 0.971, 1.0, 0.994, 0.936],
  [0.92, 0.97, 0.99, 1.0, 0.96, 0.91, 0.88, 0.9],
  [0.82, 0.9, 0.98, 1.0, 0.94, 0.86, 0.83, 0.88],
  [0.86, 0.84, 0.9, 0.96, 0.99, 1.0, 0.95, 0.9],
  [0.55, 0.75, 1.0, 0.85, 0.6, 0.9, 1.0, 0.8],
];

export function buildPulseWaveIdeas(startId: number): any[] {
  const ideas: any[] = [];
  PULSEWAVE_THEMES.forEach((theme, themeIndex) => {
    for (let n = 0; n < 10; n++) {
      const id = startId + themeIndex * 10 + n;
      const name = `${theme.adjectives[n]} `
        + `${theme.nouns[Math.floor(n / 5) % theme.nouns.length]}`;
      const frames = n === 8 ? 10 : 8;
      const colour = theme.traceColours[n % theme.traceColours.length];
      const plate = theme.plates[n % theme.plates.length];
      const ops: any[] = [
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "brushedMetal", colour: plate, angle: 0,
                           cells: 8, contrast: 1.15 } } },
      ];
      let description = "";
      const fill = (extra: any) => ({
        kind: "pulseWave", colour, colour2: theme.crest,
        waves: 1, speed: 1, peak: 0.85, ...extra,
      });

      if (n < 4) {
        const directions = [
          { shape: LEFT_TRACE, angle: 180, label: "left" },
          { shape: RIGHT_TRACE, angle: 0, label: "right" },
          { shape: UP_TRACE, angle: 270, label: "up" },
          { shape: DOWN_TRACE, angle: 90, label: "down" },
        ];
        const item = directions[n];
        ops.push({ paint: { shape: item.shape,
                            fill: fill({ angle: item.angle,
                                         levels: LEVELS[n] }) } });
        description = `pulseWave trace · angle ${item.angle} (${item.label})`
          + ` · ${frames}f`;
      } else if (n === 4) {
        ops.push({ paint: { shape: QUADRANT_TRACE,
                            fill: fill({ scan: "quadrant" }) } });
        description = `pulseWave quadrant strobe · scan: "quadrant" · ${frames}f`;
      } else if (n === 5) {
        ops.push({ paint: { shape: DIAGONAL_TRACE,
                            fill: fill({ angle: 45, speed: 1.25 }) } });
        description = `pulseWave diagonal trace · angle 45 · ${frames}f`;
      } else if (n === 6) {
        ops.push({ paint: { shape: STROBE_TRACE,
                            fill: fill({ scan: "quadrant",
                                         levels: LEVELS[4] }) } });
        description = `pulseWave quadrant strobe · segmented ring · ${frames}f`;
      } else if (n === 7) {
        ops.push({ paint: { shape: CROSS_TRACE,
                            fill: fill({ angle: 135, speed: 0.85 }) } });
        description = `pulseWave crosswise trace · angle 135 · ${frames}f`;
      } else if (n === 8) {
        ops.push({ paint: { shape: TWIN_TRACE,
                            fill: fill({ angle: 0, waves: 2,
                                         levels: LEVELS[3] }) } });
        description = `pulseWave twin-crest trace · waves: 2, angle: 0`
          + ` · ${frames}f`;
      } else {
        ops.push({ paint: {
          shape: { kind: "rect", rect: [4, 6, 30, 58] },
          fill: { kind: "flat", colour: [12, 16, 22] } } });
        ops.push({ paint: {
          shape: { kind: "rect", rect: [34, 6, 60, 58] },
          fill: { kind: "flat", colour: [12, 16, 22] } } });
        ops.push({ paint: {
          shape: { kind: "arrow", rect: [6, 18, 29, 46], thickness: 42,
                   direction: "left" },
          fill: { kind: "pulseWave", colour: color(theme, 0),
                  colour2: theme.crest, angle: 180, waves: 1, speed: 1,
                  peak: 0.85 } } });
        ops.push({ paint: {
          shape: { kind: "arrow", rect: [35, 18, 58, 46], thickness: 42,
                   direction: "right" },
          fill: { kind: "pulseWave", colour: color(theme, 4),
                  colour2: theme.crest, angle: 0, waves: 1, speed: 1,
                  peak: 0.85 } } });
        description = `pulseWave split-panel pair · opposing left/right`
          + ` traces · ${frames}f`;
      }

      const manifest = {
        version: 1,
        canvas: { width: 64, height: 64 },
        name: `${theme.name} — ${name}`,
        textures: {
          trace: {
            frames,
            seed: `${theme.name}-${name}-${id}`,
            ops,
          },
        },
      };
      ideas.push({
        id, name, theme: theme.name,
        description,
        manifest, source: JSON.stringify(manifest, null, 2),
      });
    }
  });
  return ideas;
}

function color(theme: any, index: number): number[] {
  return theme.traceColours[index % theme.traceColours.length];
}
