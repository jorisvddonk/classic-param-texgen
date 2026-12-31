// Bundle the Node CLI (cli/index.ts) into dist/cli.js for npm publishing.
//
//   npm run build:cli

import { chmodSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const outfile = join(root, "dist", "cli.js");

rmSync(join(root, "dist"), { recursive: true, force: true });
mkdirSync(join(root, "dist"), { recursive: true });

await build({
  entryPoints: [join(root, "cli", "index.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node18",
  outfile,
  legalComments: "none",
  logLevel: "warning",
});

chmodSync(outfile, 0o755);
console.log(`cli -> ${outfile}`);
