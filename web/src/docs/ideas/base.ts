// Procedural 25-theme idea builder (the first 500 vault entries).
//
// Each theme contributes twenty distinct, hand-composed scenes: bespoke
// hardware, landscaping, signage, creatures, objects and display pieces built
// from layered paints, named masks, keyed transparency and animated content.

import { THEMES } from "./themes";
import { SCENE_BUILDERS } from "./scenes";

export function buildBaseIdeas(): any[] {
  const ideas: any[] = [];
  THEMES.forEach((theme, themeIndex) => {
    const builder = SCENE_BUILDERS[themeIndex];
    if (!builder) return;
    const scenes = builder(theme, themeIndex);
    scenes.forEach((scene, n) => {
      const id = themeIndex * 20 + n;
      const manifest = {
        canvas: { width: 64, height: 64 },
        palette: { file: "grey-palette.256", bits: 6 },
        name: `${theme.name} — ${scene.name}`,
        textures: {
          idea: {
            frames: scene.frames,
            seed: `${theme.name}-${scene.name}-${id}`,
            ...(scene.guides ? { guides: scene.guides } : {}),
            ops: scene.ops,
          },
        },
      };
      ideas.push({
        id,
        name: scene.name,
        theme: theme.name,
        description: scene.description,
        manifest,
        source: JSON.stringify(manifest, null, 2),
      });
    });
  });
  return ideas;
}
