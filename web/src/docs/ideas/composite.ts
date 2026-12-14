// Composite lava-over-background idea builder.

import { COMPOSITE_THEMES } from "./themes";

export function buildCompositeIdeas(startId: number): any[] {
  const ideas: any[] = [];
  COMPOSITE_THEMES.forEach((theme, themeIndex) => {
    for (let n = 0; n < 10; n++) {
      const id = startId + themeIndex * 10 + n;
      const background = theme.backgrounds[n % theme.backgrounds.length];
      const lava = theme.lavas[n % theme.lavas.length];
      const key = theme.keys[n % theme.keys.length];
      const name = `${theme.adjectives[n % theme.adjectives.length]} ${theme.nouns[n % theme.nouns.length]}`;
      const frames = 8;
      const glowAmount = (theme as any).glowAmount ?? 0.45;
      const glowRadius = (theme as any).glowRadius ?? 2;
      const glowGrow = (theme as any).glowGrow ?? 1;
      const glowFeather = (theme as any).glowFeather ?? 1;
      const glowThreshold = (theme as any).glowThreshold ?? 110;
      const glowFalloff = (theme as any).glowFalloff ?? 145;
      const glowColour = (theme as any).glowFromLava
        ? lava.colour2 : background.bright;
      const glowWeights = theme.name === "Lava Over Rock"
        ? [[1, 0], [0, 1], [1, 0.65]]
        : [[1, 0]];
      const [glowInfill, glowOutfill] = glowWeights[n % glowWeights.length];
      const glowLabel = glowInfill === 0 ? "outfill"
        : glowOutfill > 0 ? "both" : "infill";
      const manifest = {
        canvas: { width: 64, height: 64 },
        name: `${theme.name} — ${name}`,
        textures: {
          composite: {
            frames,
            seed: `${theme.name}-${name}-${id}`,
            ops: [
              { paint: { shape: { kind: "whole" },
                         fill: { ...background.fill } } },
              { glow: { radius: 2, amount: 0.35,
                        colour: background.bright } },
              { paint: {
                  shape: { kind: "whole" },
                  fill: { kind: "damage", colour: lava.colour,
                          colour2: lava.colour2, colour3: [0, 0, 0],
                          cells: lava.cells, contrast: lava.contrast,
                          octaves: 3, roughness: 0.55,
                          speed: 0.7 + (n % 3) * 0.25,
                          pulse: 0.6 + (n % 4) * 0.08 },
                  transparent: { ...key, as: "holes", sample: "first" },
                } },
              { grain: { amount: 0.02 } },
              { glow: { radius: glowRadius, amount: glowAmount,
                        colour: glowColour, mask: "holes",
                        infill: glowInfill, outfill: glowOutfill,
                        grow: glowGrow, feather: glowFeather,
                        threshold: glowThreshold, falloff: glowFalloff } },
            ],
          },
        },
      };
      ideas.push({
        id, name, theme: theme.name,
        description: `stable-mask lava over ${background.label} · ${glowLabel} glow · ${frames}f`,
        manifest, source: JSON.stringify(manifest, null, 2),
      });
    }
  });
  return ideas;
}
