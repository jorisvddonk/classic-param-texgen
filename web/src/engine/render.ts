// Manifest -> frames, ported 1:1 from src/texgen/render.py.

import { ColourTable, Field, bevel, bbox, blurEffect, contrast, dither,
         duotone, edges, emboss, glow, grain, guideLines, paintBorder,
         paintFill, paintTrim, seedOf, sharpen, shapeMask, tint,
         vignette, warpEffect, reliefEffect, cracksEffect, veinsEffect,
         erodeEffect, oxideEffect, speckleEffect, facetEffect, shotsEffect,
         scratchesEffect, stainsEffect, tileEffect,
         paletteShiftIndices } from "./core";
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
  const paletteSpecs: any[] = [];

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
    } else if ("warp" in op) {
      warpEffect(field, op.warp.amount ?? 4, op.warp.scale ?? 10,
                 op.warp.seed ?? 0);
    } else if ("relief" in op) {
      reliefEffect(field, op.relief.strength ?? 1, op.relief.angle ?? 45);
    } else if ("cracks" in op) {
      cracksEffect(field, op.cracks.amount ?? 0.8,
                   op.cracks.colour ?? [4, 4, 4], op.cracks.cells ?? 8,
                   op.cracks.seed ?? 0);
    } else if ("veins" in op) {
      veinsEffect(field, op.veins.amount ?? 0.8,
                  op.veins.colour ?? [240, 220, 140], op.veins.cells ?? 8,
                  op.veins.seed ?? 0);
    } else if ("erode" in op) {
      erodeEffect(field, op.erode.amount ?? 0.35, op.erode.scale ?? 7,
                  op.erode.seed ?? 0);
    } else if ("oxide" in op) {
      oxideEffect(field, op.oxide.amount ?? 0.5,
                  op.oxide.colour ?? [150, 70, 30], op.oxide.scale ?? 8,
                  op.oxide.seed ?? 0);
    } else if ("speckle" in op) {
      speckleEffect(field, op.speckle.amount ?? 0.12,
                    op.speckle.light ?? [220, 220, 210],
                    op.speckle.dark ?? [8, 8, 8], op.speckle.seed ?? 0);
    } else if ("facet" in op) {
      facetEffect(field, op.facet.cells ?? 9, op.facet.strength ?? 0.6,
                  op.facet.seed ?? 0);
    } else if ("shots" in op) {
      shotsEffect(field, op.shots.count ?? 6, op.shots.size ?? 5,
                  op.shots.colour ?? [6, 4, 3],
                  op.shots.rim ?? [220, 210, 190], op.shots.seed ?? 0);
    } else if ("scratches" in op) {
      scratchesEffect(field, op.scratches.count ?? 12,
                      op.scratches.length ?? 16,
                      op.scratches.colour ?? [220, 220, 210],
                      op.scratches.seed ?? 0);
    } else if ("stains" in op) {
      stainsEffect(field, op.stains.count ?? 4, op.stains.size ?? 12,
                   op.stains.colour ?? [80, 10, 12],
                   op.stains.amount ?? 0.6, op.stains.seed ?? 0);
    } else if ("tile" in op) {
      tileEffect(field, op.tile.blend ?? 8);
    } else if ("paletteShift" in op) {
      paletteSpecs.push(op.paletteShift);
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
  for (const spec of paletteSpecs) {
    paletteShiftIndices(indices, spec, frame, width, height);
  }
  if (alphaRects) paintAlpha(indices, alphaRects, alphaIndex ?? 255, width);
  return indices;
}

function easeTween(kind: string, u: number): number {
  if (kind === "linear") return u;
  if (kind === "sine") return 0.5 - 0.5 * Math.cos(Math.PI * u);
  if (kind === "quad") return u * u;
  if (kind === "cubic") return u * u * u;
  return u < 1 ? 0 : 1;
}

function setTweenPath(container: any, parts: string[], value: number): void {
  const part = parts[0];
  const rest = parts.slice(1);
  if (Array.isArray(container)) {
    const index = Number(part);
    if (!rest.length) {
      const old = container[index];
      container[index] = Number.isInteger(old) ? Math.round(value) : value;
    } else setTweenPath(container[index], rest, value);
    return;
  }
  if (container && typeof container === "object") {
    const key = part in container ? part : Number(part) as any;
    if (!(key in container)) return;
    if (!rest.length) {
      const old = container[key];
      container[key] = Number.isInteger(old) ? Math.round(value) : value;
    } else setTweenPath(container[key], rest, value);
  }
}

function applyTweens(texture: Texture, frame: number): void {
  for (const tween of texture.animate ?? []) {
    const total = (tween.duration ?? 0) > 0
      ? tween.duration! : Math.max(1, (texture.frames ?? 1) - 1);
    let local = frame - (tween.delay ?? 0);
    if (tween.loop ?? true) local = ((local % total) + total) % total;
    else local = Math.max(0, Math.min(total, local));
    let u = local / total;
    if (tween.pingpong) u = u < 0.5 ? u * 2 : 2 - u * 2;
    u = easeTween(tween.ease ?? "sine", u);
    const value = tween.from + (tween.to - tween.from) * u;
    try {
      setTweenPath(texture, tween.path.split("."), value);
    } catch { /* invalid path: ignore, like Python */ }
  }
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
    const tex = texture.animate?.length
      ? JSON.parse(JSON.stringify(texture)) as Texture : texture;
    if (tex.animate?.length) applyTweens(tex, frame);
    rendered.frames.push(textFrame(tex, table, manifest, frame));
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
