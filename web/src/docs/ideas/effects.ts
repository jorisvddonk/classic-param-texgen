// Animated sprite effect idea builders: explosions and sparks.

import { EFFECT_THEMES } from "./themes";

export function buildEffectIdeas(startId: number): any[] {
  const ideas: any[] = [];
  EFFECT_THEMES.forEach((theme, themeIndex) => {
    for (let n = 0; n < 10; n++) {
      const id = startId + themeIndex * 10 + n;
      const name = `${theme.adjectives[n % 5]} ${theme.nouns[Math.floor(n / 5) % 2]}`;
      const ramp = theme.ramps[n % theme.ramps.length];
      let width = 64;
      let height = 64;
      let frames: number;
      let spec: any;

      if (theme.kind === "fireball") {
        frames = [7, 6, 8, 7, 9, 6, 8, 7, 9, 8][n];
        spec = {
          kind: "fireball", colours: ramp,
          radius: 0.38 + (n % 5) * 0.045,
          particles: [22, 28, 34, 18, 40, 26, 32, 24, 36, 30][n],
          debris: [10, 16, 14, 20, 12, 18, 22, 8, 16, 14][n],
          cooling: [1.0, 0.9, 1.1, 0.75, 1.2, 0.85, 1.05, 0.7, 1.15, 0.95][n],
          scale: [0.85, 0.95, 1.0, 0.9, 1.1, 0.8, 1.05, 0.95, 1.0, 0.9][n],
          seed: id,
        };
      } else if (theme.kind === "ring") {
        frames = [7, 6, 8, 7, 9, 6, 8, 7, 9, 8][n];
        spec = {
          kind: "ring", colours: ramp,
          radius: 0.30 + (n % 5) * 0.05,
          thickness: [0.18, 0.26, 0.34, 0.12, 0.22, 0.30, 0.16, 0.38, 0.24, 0.28][n],
          fade: [0.30, 0.40, 0.25, 0.55, 0.35, 0.50, 0.20, 0.45, 0.60, 0.32][n],
          curve: [1.25, 1.35, 1.20, 1.40, 1.30, 1.15, 1.45, 1.28, 1.38, 1.22][n],
          debris: [12, 18, 10, 22, 14, 20, 8, 16, 24, 12][n],
          seed: id,
        };
      } else if (theme.kind === "pulse") {
        frames = [5, 4, 6, 5, 7, 4, 6, 5, 7, 6][n];
        const size = [32, 32, 36, 40, 40, 32, 48, 36, 44, 48][n];
        width = size;
        height = Math.max(28, size - (n % 3) * 2);
        spec = {
          colours: ramp,
          rays: [10, 8, 12, 14, 9, 11, 16, 7, 13, 10][n],
          radius: 0.28 + (n % 5) * 0.04,
          core: 0.05 + (n % 5) * 0.01,
          style: "pulse",
          seed: id,
        };
      } else {
        frames = [3, 2, 4, 3, 2, 4, 3, 2, 4, 3][n];
        const size = [64, 64, 48, 64, 56, 64, 48, 64, 60, 64][n];
        width = size;
        height = size;
        spec = {
          colours: ramp,
          rays: [10, 12, 8, 14, 10, 16, 9, 11, 13, 10][n],
          radius: 0.34 + (n % 5) * 0.05,
          core: 0.08 + (n % 5) * 0.015,
          style: "flash",
          seed: id,
        };
      }

      const op = theme.kind === "fireball" || theme.kind === "ring"
        ? { explosion: spec } : { spark: spec };
      const manifest = {
        canvas: { width: 64, height: 64 },
        name: `${theme.name} — ${name}`,
        textures: {
          effect: {
            frames,
            width,
            height,
            seed: `${theme.name}-${name}-${id}`,
            alpha_index: 255,
            ops: [op],
          },
        },
      };
      ideas.push({
        id, name, theme: theme.name,
        description: `${theme.label} · ${width}x${height} · ${frames}f`,
        manifest, source: JSON.stringify(manifest, null, 2),
      });
    }
  });
  return ideas;
}
