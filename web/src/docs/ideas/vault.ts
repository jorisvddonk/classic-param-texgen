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
// show all 25 themes before the second variant of any theme
IDEAS.sort((a, b) => ((a.id % 20) * 25 + Math.floor(a.id / 20))
  - ((b.id % 20) * 25 + Math.floor(b.id / 20)));
export const IDEA_BY_ID = new Map(IDEAS.map(idea => [idea.id, idea]));
(window as any).__tgIdeas = IDEAS;
