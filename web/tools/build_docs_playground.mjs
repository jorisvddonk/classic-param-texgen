// Bundle the live documentation components into docs/src/playground.js.
//
//   cd web && node tools/build_docs_playground.mjs
//
// The book loads that file on every page. It imports the real TypeScript
// engine, so every gallery tile and playground is rendered exactly like the
// CLI preview.

import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generateLqIdeaData } from "./generate_docs_idea_data.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const web = resolve(here, "..");
const root = resolve(web, "..");

// Keep the compact Example vault data in sync with the manifests and source index.
await generateLqIdeaData();

const palette = await readFile(join(root, "manifests", "example-palette.256"));
const paletteB64 = palette.toString("base64");
const d1Palette = await readFile(join(root, "manifests", "grey-palette.256"));
const d1PaletteB64 = d1Palette.toString("base64");
const d2Palette = await readFile(join(root, "manifests", "slate-palette.256"));
const d2PaletteB64 = d2Palette.toString("base64");
const d2MiscPaletteRaw = await readFile(join(root, "manifests", "misc-palette.256"));
const d2MiscPaletteB64 = d2MiscPaletteRaw.subarray(0, 768).toString("base64");
const lqPalette = await readFile(join(root, "manifests", "example-palette.256"));
const lqPaletteB64 = lqPalette.toString("base64");

await build({
  entryPoints: [join(web, "src", "docs", "playground.ts")],
  bundle: true,
  format: "iife",
  target: "es2020",
  minify: true,
  legalComments: "none",
  define: {
    __PALETTE_B64__: JSON.stringify(paletteB64),
    __GREY_PALETTE_B64__: JSON.stringify(d1PaletteB64),
    __SLATE_PALETTE_B64__: JSON.stringify(d2PaletteB64),
    __MISC_PALETTE_B64__: JSON.stringify(d2MiscPaletteB64),
    __LQ_PALETTE_B64__: JSON.stringify(lqPaletteB64),
  },
  outfile: join(root, "docs", "src", "playground.js"),
  logLevel: "warning",
});

console.log(`docs playground -> docs/src/playground.js (${palette.length} byte palette)`);
