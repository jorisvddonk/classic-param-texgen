#!/usr/bin/env node
// Node CLI for classic-param-texgen. Uses the same TypeScript engine that
// powers the browser editor and validates byte-for-byte against the Python one.

import {
  cpSync, existsSync, mkdirSync, readFileSync, writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import {
  renderAll, type Manifest,
} from "../web/src/engine/index";
import * as json5edit from "../web/src/json5edit";
import schema from "./schema.json";
import { renderedFramePng } from "./png";
import {
  PKG_ROOT, loadManifest, palettePathFor, registerManifestSources,
} from "./common";
import { serve } from "./server";

const VERSION = "0.1.0";

function usage(): string {
  return `usage: classic-param-texgen <command> [options]

commands:
  render <manifest> [--out out] [--png] [--no-metadata] [--texture NAME ...]
      render every texture to out/raw/<name>.<frame>.idx (and PNGs with --png)
  check <manifest>
      validate and render every frame in memory
  schema
      print the manifest JSON Schema
  bundle <manifest> [--out dist-web] [--golden FILE]
      write a static, server-free copy of the editor plus its data
  serve <manifest> [--host 127.0.0.1] [--port 8765]
      run the local editor server and render API
`;
}

interface Args {
  positional: string[];
  values: Record<string, string[]>;
  booleans: Set<string>;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { positional: [], values: {}, booleans: new Set() };
  const valueFlags = new Set(["out", "texture", "host", "port", "golden"]);
  const boolFlags = new Set(["png", "no-metadata", "help", "version"]);
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const eq = token.indexOf("=");
      const name = eq >= 0 ? token.slice(2, eq) : token.slice(2);
      if (valueFlags.has(name)) {
        const value = eq >= 0 ? token.slice(eq + 1) : argv[++i];
        if (value === undefined) throw new Error(`--${name} needs a value`);
        (args.values[name] ??= []).push(value);
      } else if (boolFlags.has(name)) {
        args.booleans.add(name);
      } else {
        throw new Error(`unknown option --${name}`);
      }
    } else {
      args.positional.push(token);
    }
  }
  return args;
}

function cmdRender(args: Args): number {
  const manifestPath = resolve(args.positional[0]);
  const { manifest, table } = loadManifest(manifestPath);
  registerManifestSources(manifest, manifestPath);
  const out = resolve(args.values.out?.[0] ?? "out");
  const wantPng = args.booleans.has("png");
  const wanted = new Set(args.values.texture ?? []);
  const rendered = renderAll(manifest, table);
  const rawDir = join(out, "raw");
  const pngDir = join(out, "png");
  mkdirSync(rawDir, { recursive: true });
  if (wantPng) mkdirSync(pngDir, { recursive: true });
  for (const [name, texture] of Object.entries(rendered)) {
    if (wanted.size && !wanted.has(name)) continue;
    for (let frame = 0; frame < texture.frames.length; frame++) {
      writeFileSync(join(rawDir, `${name}.${String(frame).padStart(2, "0")}.idx`),
                    texture.frames[frame]);
      if (wantPng) {
        writeFileSync(join(pngDir, `${name}.${String(frame).padStart(2, "0")}.png`),
                      renderedFramePng(texture, frame, table));
      }
    }
    console.log(`${name}: ${texture.frames.length} frame(s) ` +
                `${texture.width}x${texture.height}`);
  }
  return 0;
}

function cmdCheck(args: Args): number {
  const manifestPath = resolve(args.positional[0]);
  const { manifest, table } = loadManifest(manifestPath);
  registerManifestSources(manifest, manifestPath);
  const rendered = renderAll(manifest, table);
  const missing: string[] = [];
  for (const [name, texture] of Object.entries(rendered)) {
    if (!texture.frames.length) { missing.push(name); continue; }
    for (let frame = 0; frame < texture.frames.length; frame++) {
      if (texture.frames[frame].length !== texture.width * texture.height) {
        throw new Error(`${name} frame ${frame}: ` +
                        `${texture.frames[frame].length} bytes`);
      }
    }
  }
  const virtual = Object.values(manifest.textures ?? {})
    .filter((texture: any) => texture.virtual).length;
  console.log(`${Object.keys(rendered).length} textures ok`
    + (virtual ? `, ${virtual} virtual` : "")
    + (missing.length ? `, ${missing.length} empty` : ""));
  return 0;
}

function cmdSchema(): number {
  console.log(JSON.stringify(schema, null, 2));
  return 0;
}

function cmdBundle(args: Args): number {
  const manifestPath = resolve(args.positional[0]);
  const out = resolve(args.values.out?.[0] ?? "dist-web");
  const webDist = join(PKG_ROOT, "web", "dist");
  if (!existsSync(join(webDist, "index.html"))) {
    throw new Error("build the web UI first: (cd web && npm run build)");
  }
  const { manifest, text } = loadManifest(manifestPath);
  void manifest;
  mkdirSync(out, { recursive: true });
  cpSync(webDist, out, { recursive: true });
  const data = join(out, "data");
  mkdirSync(data, { recursive: true });
  let manifestText = text;
  const paletteSource = palettePathFor(manifest, manifestPath);
  if ((manifest as any).palette?.file) {
    writeFileSync(join(data, "palette.256"), readFileSync(paletteSource));
    manifestText = json5edit.setValue(text, ["palette", "file"], "palette.256");
  }
  writeFileSync(join(data, "manifest.json5"), manifestText);
  let golden = manifestPath.replace(/\.json5?$/, "") + ".golden.json";
  if (args.values.golden?.[0]) golden = resolve(args.values.golden[0]);
  if (existsSync(golden)) {
    writeFileSync(join(data, "golden.json"), readFileSync(golden));
  }
  console.log(`static bundle -> ${out} (open index.html from any static server)`);
  return 0;
}

function cmdServe(args: Args): number {
  const manifestPath = resolve(args.positional[0]);
  const host = args.values.host?.[0] ?? "127.0.0.1";
  const port = Number(args.values.port?.[0] ?? "8765");
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`invalid port: ${args.values.port?.[0]}`);
  }
  serve(manifestPath, host, port);
  return 0;
}

export function main(argv = process.argv.slice(2)): number {
  try {
    const args = parseArgs(argv);
    if (args.booleans.has("version")) {
      console.log(`classic-param-texgen ${VERSION}`);
      return 0;
    }
    if (!args.positional.length || args.booleans.has("help")
        || args.positional[0] === "help") {
      console.log(usage());
      return 0;
    }
    const [command, ...rest] = args.positional;
    const commandArgs: Args = { ...args, positional: rest };
    if (command === "render") return cmdRender(commandArgs);
    if (command === "check") return cmdCheck(commandArgs);
    if (command === "schema") return cmdSchema();
    if (command === "bundle") return cmdBundle(commandArgs);
    if (command === "serve") return cmdServe(commandArgs);
    console.error(`classic-param-texgen: unknown command '${command}'`);
    console.error(usage());
    return 2;
  } catch (error: any) {
    console.error(`classic-param-texgen: ${error?.message ?? error}`);
    return 2;
  }
}

process.exitCode = main();
