// Palette tables embedded into the static docs bundle at build time.

import { tableFromBytes, tableFromColours } from "../engine/index";

declare const __PALETTE_B64__: string;
declare const __GREY_PALETTE_B64__: string;
declare const __SLATE_PALETTE_B64__: string;
declare const __MISC_PALETTE_B64__: string;
declare const __LQ_PALETTE_B64__: string;

export type Tri = [number, number, number];

// ---------------------------------------------------------------- palette ----

function bytesFromBase64(text: string): Uint8Array {
  const raw = atob(text);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export const DEFAULT_BITS = 6;
export const DEFAULT_TABLE = tableFromBytes(bytesFromBase64(__PALETTE_B64__), DEFAULT_BITS);
const GREY_TABLE = tableFromBytes(bytesFromBase64(__GREY_PALETTE_B64__), 6);
const SLATE_TABLE = tableFromBytes(bytesFromBase64(__SLATE_PALETTE_B64__), 6);
const MISC_TABLE = tableFromBytes(bytesFromBase64(__MISC_PALETTE_B64__), 6);
const LQ_TABLE = tableFromBytes(bytesFromBase64(__LQ_PALETTE_B64__), 8);

export function tableFor(manifest: any) {
  const file = String(manifest?.palette?.file ?? "");
  if (file.includes("misc-slots-palette")) return MISC_TABLE;
  if (file.includes("d2-palette")) return SLATE_TABLE;
  if (file.includes("d1-palette")) return GREY_TABLE;
  if (file.includes("example-palette")) return LQ_TABLE;
  const colours = manifest?.palette?.colours;
  if (Array.isArray(colours) && colours.length === 256) {
    return tableFromColours(colours as Tri[], manifest.palette.bits ?? DEFAULT_BITS);
  }
  return DEFAULT_TABLE;
}

export function css(rgb: ArrayLike<number>): string {
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}

export function hex(rgb: ArrayLike<number>): string {
  return "#" + [0, 1, 2]
    .map(i => Math.max(0, Math.min(255, rgb[i] | 0)).toString(16).padStart(2, "0"))
    .join("");
}
