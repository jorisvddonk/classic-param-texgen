// Assembler for the complete docs ideas vault.

import { buildBaseIdeas } from "./base";
import { buildMaterialIdeas, buildNaturalIdeas, buildMechIdeas, buildSurfaceIdeas } from "./procedural";
import { buildRockIdeas } from "./rock";
import { buildCompositeIdeas } from "./composite";
import { buildEffectIdeas } from "./effects";
import { buildPulseWaveIdeas } from "./pulsewave";
import { buildLQIdeas, buildLQMetalIdeas, buildLQTechIdeas,
         buildLQImprovedConcIdeas, buildLQImprovedMetalIdeas,
         buildLQImprovedTechIdeas } from "./lq";
import {
  THEMES, MATERIALS, NATURAL_THEMES, MECH_THEMES, SURFACE_THEMES,
  ROCK_THEMES, COMPOSITE_THEMES, EFFECT_THEMES, PULSEWAVE_THEMES,
} from "./themes";

export { ALL_THEMES } from "./themes";

function buildIdeas() {
  return [...buildBaseIdeas(),
          ...buildMaterialIdeas(500), ...buildNaturalIdeas(1500),
          ...buildMechIdeas(1600), ...buildSurfaceIdeas(1700),
          ...buildRockIdeas(1720), ...buildCompositeIdeas(1910),
          ...buildLQIdeas(2010), ...buildLQMetalIdeas(2020),
          ...buildLQTechIdeas(2030), ...buildLQImprovedConcIdeas(2040),
          ...buildLQImprovedMetalIdeas(2050),
          ...buildEffectIdeas(2060),
          ...buildLQImprovedTechIdeas(2100),
          ...buildPulseWaveIdeas(2110)];
}

export const IDEAS = buildIdeas();
// a handful of adjective/noun pairs repeat across themes; disambiguate them
const usedNames = new Set<string>();
for (const idea of IDEAS) {
  if (usedNames.has(idea.name)) idea.name = `${idea.name} (${idea.theme})`;
  usedNames.add(idea.name);
}

// Order the vault so the lead row contains one card from every category/theme,
// starting with the explosions and sparks, then the texture and material worlds,
// then the abstract scene worlds with a non-screen/non-animated card chosen to
// represent each theme. Only after every category has appeared do variants
// begin to repeat.
const hasKey = (value: any, key: string): boolean => {
  if (!value || typeof value !== "object") return false;
  if (Object.prototype.hasOwnProperty.call(value, key)) return true;
  return Object.values(value).some(child => hasKey(child, key));
};
const screenWords =
  /monitor|screen|console|terminal|crt|display|arcade|cabinet|radar|gauge|keypad|scoreboard|television|tv\b|computer|kiosk|vending|ui\b|hud/i;
const sceneScore = (idea: any): number => {
  const texture = idea.manifest?.textures?.idea;
  const frames = texture?.frames ?? 1;
  let score = 0;
  if (hasKey(idea.manifest, "content")) score += 100;
  if (frames > 1) score += frames * 2;
  if (screenWords.test(`${idea.name} ${idea.description}`)) score += 45;
  return score;
};

const unique = (names: string[]) =>
  [...new Set(names)].filter(name => IDEAS.some(idea => idea.theme === name));
const lqNames = [...new Set(IDEAS.filter(idea => idea.theme.startsWith("Example "))
  .map(idea => idea.theme))];
const effectNames = unique(EFFECT_THEMES.map((theme: any) => theme.name));
const textureNames = unique([
  ...MATERIALS.map((theme: any) => theme.name),
  ...NATURAL_THEMES.map((theme: any) => theme.name),
  ...MECH_THEMES.map((theme: any) => theme.name),
  ...SURFACE_THEMES.map((theme: any) => theme.name),
  ...ROCK_THEMES.map((theme: any) => theme.name),
  ...COMPOSITE_THEMES.map((theme: any) => theme.name),
  ...lqNames,
]);
const abstractNames = unique(THEMES.map((theme: any) => theme.name));
const pulseNames = unique(PULSEWAVE_THEMES.map((theme: any) => theme.name));
const orderedThemes = unique([
  ...effectNames, ...textureNames, ...abstractNames, ...pulseNames,
  ...IDEAS.map(idea => idea.theme),
]);

const buckets = new Map<string, any[]>();
for (const idea of IDEAS) {
  const list = buckets.get(idea.theme);
  if (list) list.push(idea);
  else buckets.set(idea.theme, [idea]);
}
const abstractSet = new Set(abstractNames);
for (const name of orderedThemes) {
  if (!abstractSet.has(name)) continue;
  const list = buckets.get(name)!;
  buckets.set(name, [...list].sort((a, b) => sceneScore(a) - sceneScore(b) || a.id - b.id));
}
const maxVariants = Math.max(...[...buckets.values()].map(list => list.length));
const ordered: any[] = [];
for (let variant = 0; variant < maxVariants; variant++) {
  for (const themeName of orderedThemes) {
    const idea = buckets.get(themeName)?.[variant];
    if (idea) ordered.push(idea);
  }
}
IDEAS.splice(0, IDEAS.length, ...ordered);

export const IDEA_BY_ID = new Map(IDEAS.map(idea => [idea.id, idea]));
(window as any).__tgIdeas = IDEAS;
