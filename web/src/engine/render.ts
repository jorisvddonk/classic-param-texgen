// Manifest -> frames, ported 1:1 from src/texgen/render.py.

import { ColourTable, Field, bevel, bbox, blurEffect, contrast, dither,
         duotone, edges, emboss, glow, grain, guideLines, paintBorder,
         paintFill, paintTrim, seedOf, sharpen, shapeMask, tint,
         vignette } from "./core";
import { paintContent } from "./content";
import type { Manifest, Rect, Rendered, Texture } from "./types";

function paintAlpha(indices: Uint8Array, rects: Rect[], index: number, width: number): void {
  for (const [x0, y0, x1, y1] of rects) {
    for (let y = y0; y < y1; y++) {
      const base = y * width;
      for (let x = x0; x < x1; x++) indices[base + x] = index;
    }
  }
}

function textFrame(texture: Texture, table: ColourTable, manifest: Manifest,
                   frame: number): Uint8Array {
  const width = texture.width ?? manifest.canvas.width;
  const height = texture.height ?? manifest.canvas.height;
  const seed = seedOf(texture.seed ?? texture.name);
  const field = new Field(width, height);
  let alphaRects: Rect[] | null = null;
  let alphaIndex: number | null = texture.alpha_index ?? null;

  let ops = texture.frame_ops?.[String(frame)];
  if (!ops) {
    ops = [...(texture.ops ?? [])];
    const patches = texture.frame_patches?.[String(frame)];
    if (patches) {
      for (const [index, replacement] of Object.entries(patches)) {
        const at = Number(index);
        if (at >= 0 && at < ops.length) ops[at] = replacement;
      }
    }
  }
  for (const op of ops) {
    if ("paint" in op) {
      const paint = op.paint;
      let mask = shapeMask(width, height, paint.shape);
      let box: Rect | null = null;
      if (paint.clip) {
        const clip = shapeMask(width, height, paint.clip);
        const combined = new Uint8Array(mask.length);
        for (let i = 0; i < mask.length; i++) combined[i] = mask[i] && clip[i] ? 1 : 0;
        mask = combined;
        box = bbox(clip, width, height);
      }
      if (!box) box = bbox(mask, width, height);
      if (box[2] <= box[0]) continue;
      paintFill(field, mask, paint.fill ?? { kind: "flat" }, box, seed,
                frame, Math.max(1, texture.frames ?? 1));
      if (paint.border) paintBorder(field, mask, paint.border, box);
      if (paint.trim?.length) paintTrim(field, mask, paint.trim, frame,
                                        Math.max(1, texture.frames ?? 1));
      if (paint.content && paint.content.kind !== "none") {
        field.withMask(mask, () => {
          paintContent(field, paint.content!, box, frame,
                       Math.max(1, texture.frames ?? 1), seed);
        });
      }
    } else if ("bevel" in op) {
      bevel(field, op.bevel.strength ?? 0.06, op.bevel.clamp ?? 10,
            op.bevel.gap ?? 110);
    } else if ("lines" in op) {
      guideLines(field, op.lines.shade ?? -22, op.lines.shade_dark ?? -14,
                 texture.guides ?? []);
    } else if ("grain" in op) {
      grain(field, op.grain.amount ?? 0, op.grain.clean_above ?? 232, seed);
    } else if ("blur" in op) {
      blurEffect(field, op.blur.radius ?? 1, op.blur.passes ?? 1);
    } else if ("sharpen" in op) {
      sharpen(field, op.sharpen.amount ?? 0.6);
    } else if ("tint" in op) {
      tint(field, op.tint.colour ?? [40, 80, 140], op.tint.amount ?? 0.35);
    } else if ("duotone" in op) {
      duotone(field, op.duotone.colour ?? [10, 20, 50],
              op.duotone.colour2 ?? [220, 200, 120]);
    } else if ("contrast" in op) {
      contrast(field, op.contrast.amount ?? 0.3);
    } else if ("emboss" in op) {
      emboss(field, op.emboss.strength ?? 0.8);
    } else if ("edges" in op) {
      edges(field, op.edges.threshold ?? 28, op.edges.colour ?? [220, 240, 255]);
    } else if ("dither" in op) {
      dither(field, op.dither.levels ?? 4);
    } else if ("vignette" in op) {
      vignette(field, op.vignette.amount ?? 0.55, op.vignette.colour ?? [0, 0, 0]);
    } else if ("glow" in op) {
      glow(field, op.glow.radius ?? 2, op.glow.amount ?? 0.5,
           op.glow.colour ?? [120, 180, 255]);
    } else if ("alpha" in op) {
      alphaRects = op.alpha.rects ?? [];
      alphaIndex = op.alpha.index ?? 255;
    }
  }

  const indices = new Uint8Array(width * height);
  for (let i = 0; i < indices.length; i++) {
    const base = i * 3;
    indices[i] = table.nearest([field.rgb[base], field.rgb[base + 1], field.rgb[base + 2]],
                               alphaIndex ?? -1);
  }
  if (alphaRects) paintAlpha(indices, alphaRects, alphaIndex ?? 255, width);
  return indices;
}

export function renderTexture(texture: Texture, table: ColourTable,
                              manifest: Manifest): Rendered {
  const frames = Math.max(1, texture.frames ?? 1);
  const rendered: Rendered = {
    name: texture.name,
    width: texture.width ?? manifest.canvas.width,
    height: texture.height ?? manifest.canvas.height,
    alphaIndex: texture.alpha_index ?? null,
    frames: [],
  };
  for (let frame = 0; frame < frames; frame++) {
    rendered.frames.push(textFrame(texture, table, manifest, frame));
  }
  return rendered;
}

export function renderManifest(manifest: Manifest,
                               table: ColourTable): Record<string, Rendered> {
  const out: Record<string, Rendered> = {};
  for (const [name, texture] of Object.entries(manifest.textures)) {
    texture.name = name;
    out[name] = renderTexture(texture, table, manifest);
  }
  return out;
}
