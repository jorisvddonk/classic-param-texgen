// Public API of the browser engine: parse a JSON5 manifest, build a palette
// table, render every texture, and get pixels out for a canvas.

import JSON5 from "json5";
import { ColourTable, type Tri } from "./core";
import { renderManifest, renderTexture } from "./render";
import type { Manifest, Rendered } from "./types";

export * from "./types";
export { ColourTable, seedOf, pyRound, shapeMask, decodeMaskBits,
         encodeMaskBits, registerSource } from "./core";
export { renderTexture, renderManifest } from "./render";

export function parseManifest(text: string): Manifest {
  let data: any;
  try {
    // generated manifests are strict JSON: native parsing is an order of
    // magnitude faster on multi-megabyte files
    data = JSON.parse(text);
  } catch {
    data = JSON5.parse(text);
  }
  return normalise(data);
}

export function normalise(data: any): Manifest {
  const manifest: Manifest = data as Manifest;
  const width = manifest.canvas?.width ?? 64;
  const height = manifest.canvas?.height ?? 64;
  for (const [name, texture] of Object.entries(manifest.textures ?? {})) {
    texture.name = name;
    texture.frames = Math.max(1, texture.frames ?? 1);
    texture.width = texture.width ?? width;
    texture.height = texture.height ?? height;
  }
  manifest.canvas = { width, height };
  return manifest;
}

export function tableFromColours(colours: Tri[], bits = 6): ColourTable {
  if (colours.length !== 256) {
    throw new Error(`expected 256 colours, got ${colours.length}`);
  }
  return new ColourTable(colours, bits);
}

export function tableFromBytes(bytes: Uint8Array, bits = 6): ColourTable {
  if (bytes.length < 768) throw new Error(`palette is ${bytes.length} bytes`);
  const colours: Tri[] = [];
  for (let i = 0; i < 256; i++) {
    colours.push([bytes[i * 3], bytes[i * 3 + 1], bytes[i * 3 + 2]]);
  }
  return new ColourTable(colours, bits);
}

export function renderAll(manifest: Manifest, table: ColourTable): Record<string, Rendered> {
  return renderManifest(manifest, table);
}

/** RGBA pixels for a canvas; alpha index becomes transparent. */
export function frameRgba(rendered: Rendered, table: ColourTable,
                          frame: number): Uint8ClampedArray {
  const indices = rendered.frames[frame];
  const out = new Uint8ClampedArray(rendered.width * rendered.height * 4);
  for (let i = 0; i < indices.length; i++) {
    const [r, g, b] = table.toRgb(indices[i]);
    out[i * 4] = r; out[i * 4 + 1] = g; out[i * 4 + 2] = b;
    out[i * 4 + 3] = indices[i] === rendered.alphaIndex ? 0 : 255;
  }
  return out;
}

export async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}
