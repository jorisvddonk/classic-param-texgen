import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  parseManifest, registerSource, tableFromBytes, tableFromColours,
  type ColourTable, type Manifest,
} from "../web/src/engine/index";

export const PKG_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export function loadPalette(manifest: Manifest, manifestPath: string): ColourTable {
  const spec: any = manifest.palette ?? {};
  const bits = spec.bits ?? 6;
  if (Array.isArray(spec.colours) && spec.colours.length === 256) {
    return tableFromColours(spec.colours, bits);
  }
  if (!spec.file || typeof spec.file !== "string") {
    throw new Error("palette.file is required");
  }
  const palettePath = isAbsolute(spec.file)
    ? spec.file
    : resolve(dirname(manifestPath), spec.file);
  if (!existsSync(palettePath)) {
    throw new Error(`palette not found: ${palettePath}`);
  }
  return tableFromBytes(readFileSync(palettePath), bits);
}

export function palettePathFor(manifest: Manifest, manifestPath: string): string {
  const spec: any = manifest.palette ?? {};
  if (!spec.file) return resolve(dirname(manifestPath), "missing.256");
  return isAbsolute(spec.file)
    ? spec.file
    : resolve(dirname(manifestPath), spec.file);
}

export function loadManifest(manifestPath: string): {
  text: string; manifest: Manifest; table: ColourTable;
} {
  const text = readFileSync(manifestPath, "utf8");
  const manifest = parseManifest(text);
  const table = loadPalette(manifest, manifestPath);
  return { text, manifest, table };
}

/** Read every `source: { file }` referenced anywhere in the manifest and
 *  register it with the engine; resolution matches src/texgen/render.py. */
export function registerManifestSources(manifest: Manifest, manifestPath: string): void {
  const files = new Set<string>();
  const walk = (value: any): void => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) { value.forEach(walk); return; }
    if (value.source && typeof value.source === "object"
        && typeof value.source.file === "string") {
      files.add(value.source.file);
    }
    for (const child of Object.values(value)) walk(child);
  };
  walk(manifest);
  for (const file of files) {
    const candidates = [
      file,
      resolve(process.cwd(), file),
      resolve(PKG_ROOT, file),
      resolve(PKG_ROOT, "manifests", file),
      resolve(dirname(manifestPath), file),
    ];
    const found = candidates.find(candidate => existsSync(candidate));
    if (!found) throw new Error(`source not found: ${file}`);
    registerSource(file, new Uint8Array(readFileSync(found)));
  }
}

export function stripNulls(value: any): any {
  if (Array.isArray(value)) return value.map(stripNulls);
  if (value && typeof value === "object") {
    const out: Record<string, any> = {};
    for (const [key, child] of Object.entries(value)) {
      if (child !== null && child !== undefined) out[key] = stripNulls(child);
    }
    return out;
  }
  return value;
}

export function canonical(value: any): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort()
      .filter(key => value[key] !== undefined)
      .map(key => JSON.stringify(key) + ":" + canonical(value[key]))
      .join(",") + "}";
  }
  return JSON.stringify(value);
}
