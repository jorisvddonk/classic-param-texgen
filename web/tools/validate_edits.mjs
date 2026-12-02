// Validate the TypeScript span editor against the Python one.
//
//   node tools/validate_edits.mjs
//
// Applies the batches in manifests/edits.json with the TS editor and compares
// the resulting text (sha256 + length) with manifests/edits.golden.json,
// produced by tools/make_edit_fixtures.py. Comments and formatting must
// survive identically, not just "the edit worked".

import { build } from "esbuild";
import { createHash } from "node:crypto";
import { readFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const web = resolve(here, "..");
const root = resolve(web, "..");

const work = await mkdtemp(join(tmpdir(), "texgen-edits-"));
const bundle = join(work, "json5edit.mjs");
await build({
  entryPoints: [join(web, "src", "json5edit.ts")],
  bundle: true,
  format: "esm",
  outfile: bundle,
  logLevel: "warning",
});
const edit = await import(bundle);

const spec = JSON.parse(await readFile(join(root, "manifests", "edits.json"), "utf8"));
const golden = JSON.parse(await readFile(join(root, "manifests", "edits.golden.json"), "utf8"));

function apply(text, batch) {
  for (const [path, value] of batch.updates ?? []) text = edit.setValue(text, path, value);
  for (const [path, index, value] of batch.inserts ?? []) text = edit.insertValue(text, path, index, value);
  for (const [path, index] of batch.deletes ?? []) text = edit.deleteValue(text, path, index);
  for (const [path, from, to] of batch.moves ?? []) text = edit.moveValue(text, path, from, to);
  for (const [path, key, value] of batch.insertKeys ?? []) text = edit.insertKey(text, path, key, value);
  for (const [path, newKey] of batch.renames ?? []) text = edit.renameKey(text, path, newKey);
  for (const path of batch.deleteKeys ?? []) text = edit.deleteKey(text, path);
  return text;
}

let failures = 0;
for (const [relative, batches] of Object.entries(spec.manifests)) {
  const expected = golden.manifests[relative];
  let text = await readFile(join(root, relative), "utf8");
  try {
    for (const batch of batches) text = apply(text, batch);
  } catch (error) {
    console.log(`FAIL ${relative}: ${error.message}`);
    failures++;
    continue;
  }
  const digest = createHash("sha256").update(text).digest("hex");
  const ok = digest === expected.sha256 && text.length === expected.length;
  console.log(`${ok ? "PASS" : "FAIL"} ${relative} ` +
              `(${batches.length} edits, ${text.length} bytes)`);
  if (!ok) {
    console.log(`  expected ${expected.length} bytes ${expected.sha256.slice(0, 12)}…`);
    console.log(`  got      ${text.length} bytes ${digest.slice(0, 12)}…`);
    failures++;
  }
}
process.exitCode = failures ? 1 : 0;
