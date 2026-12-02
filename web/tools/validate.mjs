// Validate the TypeScript engine against the Python golden hashes.
//
//   node tools/validate.mjs [manifest] [golden]
//
// Bundles web/src/engine with esbuild, renders every texture in Node, and
// compares per-frame SHA-256 with the golden file produced by
// tools/render_hashes.py. Exits non-zero on any mismatch.

import { build } from "esbuild";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import JSON5 from "json5";

const here = dirname(fileURLToPath(import.meta.url));
const web = resolve(here, "..");
const root = resolve(web, "..");

const manifestPath = process.argv[2] ?? join(root, "manifests", "misc-slots.json5");
const goldenPath = process.argv[3] ?? join(root, "manifests", "misc-slots.golden.json");

const work = await mkdtemp(join(tmpdir(), "texgen-validate-"));
const bundle = join(work, "engine.mjs");
await build({
  entryPoints: [join(web, "src", "engine", "index.ts")],
  bundle: true,
  format: "esm",
  outfile: bundle,
  logLevel: "warning",
});
const engine = await import(bundle);

const manifest = engine.parseManifest(await readFile(manifestPath, "utf8"));
const paletteBytes = new Uint8Array(
  await readFile(join(dirname(resolve(manifestPath)), manifest.palette.file)));
const table = engine.tableFromBytes(paletteBytes, manifest.palette.bits ?? 6);
const golden = JSON.parse(await readFile(goldenPath, "utf8"));

const started = performance.now();
const rendered = engine.renderAll(manifest, table);
const elapsed = performance.now() - started;

let frames = 0;
let mismatched = 0;
const problems = [];
for (const [name, texture] of Object.entries(rendered)) {
  const expected = golden.textures[name];
  if (!expected) {
    problems.push(`${name}: missing in golden`);
    mismatched++;
    continue;
  }
  const hash = createHash("sha256");
  for (let frame = 0; frame < texture.frames.length; frame++) {
    const indices = texture.frames[frame];
    frames++;
    hash.update(indices);
    const frameHash = createHash("sha256").update(indices).digest("hex");
    if (frameHash !== expected.frames[frame]) {
      problems.push(`${name}.${String(frame).padStart(2, "0")}: hash differs`);
      mismatched++;
    }
  }
  if (hash.digest("hex") !== expected.sha256) {
    problems.push(`${name}: texture hash differs`);
  }
}

const counts = { textures: Object.keys(rendered).length, frames };
const ok = mismatched === 0
  && counts.textures === golden.counts.textures
  && frames === golden.counts.frames;

console.log(`${ok ? "PASS" : "FAIL"} ${counts.textures} textures, ${frames} frames ` +
            `in ${elapsed.toFixed(0)} ms (${(elapsed / Math.max(1, frames)).toFixed(2)} ms/frame)`);
if (!ok) {
  console.log(problems.slice(0, 20).join("\n"));
  console.log(`${problems.length} problem(s)`);
  process.exitCode = 1;
}
