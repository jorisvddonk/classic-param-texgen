// Check that the book is actually graphical.
//
//   cd web && npm run docs:check
//
// Fails when a chapter has no live visual (gallery, playground, diagram,
// terminal or screenshot), when a gallery name is unknown, or when a
// playground has no embedded JSON5 source.

import { readdir, readFile, stat } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const src = join(root, "docs", "src");

const GALLERIES = new Set(["shapes", "fills", "borders", "trims", "content",
  "animations", "screens", "ops", "palette"]);
const VISUAL = /texgen-gallery|texgen-playground|texgen-examples|tg-diagram|tg-terminal|tg-shot|tg-hero/;

async function markdown(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await markdown(path));
    else if (entry.name.endsWith(".md")) out.push(path);
  }
  return out;
}

const failures = [];
const files = (await markdown(src))
  .filter(path => !path.endsWith("SUMMARY.md"));

let galleries = 0, playgrounds = 0, diagrams = 0;
for (const path of files) {
  const text = await readFile(path, "utf8");
  const rel = relative(root, path);
  if (!VISUAL.test(text)) {
    failures.push(`${rel}: no visual component`);
    continue;
  }
  for (const match of text.matchAll(/data-gallery="([^"]+)"/g)) {
    galleries++;
    if (!GALLERIES.has(match[1])) {
      failures.push(`${rel}: unknown gallery "${match[1]}"`);
    }
  }
  const playgroundCount = (text.match(/class="texgen-playground"/g) ?? []).length;
  const sourceCount = (text.match(/class="texgen-source"/g) ?? []).length;
  const sampleCount = (text.match(/data-samples="[^"]+"/g) ?? []).length;
  playgrounds += playgroundCount;
  if (sourceCount < playgroundCount) {
    failures.push(`${rel}: ${playgroundCount} playground(s) but ${sourceCount} source block(s)`);
  }
  if (sampleCount < playgroundCount) {
    failures.push(`${rel}: ${playgroundCount} playground(s) but ${sampleCount} sample set(s)`);
  }
  diagrams += (text.match(/class="tg-diagram"/g) ?? []).length;
}

const examples = join(src, "examples.md");
try {
  const text = await readFile(examples, "utf8");
  if (!text.includes("texgen-examples")) failures.push("examples.md has no 500-idea container");
  if (!text.includes("2070")) failures.push("examples.md does not advertise 2070 ideas");
} catch {
  failures.push("examples.md is missing");
}

const bundle = join(src, "playground.js");
try {
  const info = await stat(bundle);
  if (info.size < 10_000) failures.push("docs/src/playground.js looks empty");
} catch {
  failures.push("docs/src/playground.js is missing (run npm run docs:playground)");
}

const css = join(src, "playground.css");
try {
  await stat(css);
} catch {
  failures.push("docs/src/playground.css is missing");
}

for (const failure of failures) console.log(`FAIL ${failure}`);
console.log(`${failures.length ? "FAIL" : "PASS"} ${files.length} chapters · ` +
            `${galleries} galleries · ${playgrounds} playgrounds · ${diagrams} diagrams`);
process.exitCode = failures.length ? 1 : 0;
