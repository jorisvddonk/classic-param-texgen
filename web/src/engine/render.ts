// Manifest -> frames, ported 1:1 from src/texgen/render.py.

import { ColourTable, Field, bevel, bevelTilesEffect, gridTilesEffect, hexTilesEffect, bbox, blurEffect, contrast, dither,
         dilate, duotone, edges, emboss, glow, grain, guideLines, paintBorder,
         paintFill, paintTrim, seedOf, sharpen, shapeMask, tint,
         vignette, shade, warpEffect, reliefEffect, striateEffect, raysEffect, scanlinesEffect,
         glitchEffect, shadowEffect, featherEffect, starfieldEffect, bezelEffect,
         softenEffect, sourceEffect, cracksEffect, veinsEffect,
         erodeEffect, oxideEffect, speckleEffect, facetEffect, shotsEffect, impactEffect,
         scratchesEffect, stainsEffect, bloodEffect, tileEffect, isTransparent,
         paletteShiftIndices, paletteRampEffect, rivetsEffect,
         greebleEffect, explosionEffect, sparkEffect } from "./core";
import { paintContent } from "./content";
import { prepareMask } from "./masks";
import type { Manifest, Op, Rect, Rendered, Texture, Transparent } from "./types";

function effectiveOps(texture: Texture, frame: number): Op[] {
  const override = texture.frame_ops?.[String(frame)];
  if (override) return [...override];
  const ops = [...(texture.ops ?? [])];
  const patches = texture.frame_patches?.[String(frame)];
  if (patches) {
    for (const [index, replacement] of Object.entries(patches)) {
      const at = Number(index);
      if (at >= 0 && at < ops.length) ops[at] = replacement;
    }
  }
  return ops;
}

function expandOps(ops: Op[], texture: Texture, manifest: Manifest,
                   frame: number, stack: Set<string>): Op[] {
  const out: Op[] = [];
  for (const op of ops) {
    if (!("reference" in op)) {
      out.push(op);
      continue;
    }
    const source = manifest.textures[op.reference];
    if (!source) throw new Error(`unknown reference ${JSON.stringify(op.reference)}`);
    if (stack.has(op.reference)) {
      throw new Error(`reference cycle: ${[...stack, op.reference].join(" -> ")}`);
    }
    let ref = source;
    if (source.animate?.length) {
      ref = JSON.parse(JSON.stringify(source)) as Texture;
      applyTweens(ref, frame);
    }
    const next = new Set(stack);
    next.add(op.reference);
    out.push(...expandOps(effectiveOps(ref, frame), ref, manifest, frame, next));
  }
  return out;
}

function paintAlpha(indices: Uint8Array, rects: Rect[], index: number, width: number): void {
  for (const [x0, y0, x1, y1] of rects) {
    for (let y = y0; y < y1; y++) {
      const base = y * width;
      for (let x = x0; x < x1; x++) indices[base + x] = index;
    }
  }
}

function transparencyMask(layer: Field, spec: Transparent,
                          width: number, height: number): Float32Array {
  const out = new Float32Array(width * height);
  for (let i = 0; i < out.length; i++) {
    const at = i * 3;
    if (layer.rgb[at] < 0) continue;
    if (isTransparent([layer.rgb[at], layer.rgb[at + 1], layer.rgb[at + 2]],
                      spec)) out[i] = 1;
  }
  return out;
}

function publishedMask(layer: Field, spec: Transparent,
                       width: number, height: number): Float32Array {
  const out = new Float32Array(width * height);
  const opaque = (spec.publish ?? "keyed") === "opaque";
  for (let i = 0; i < out.length; i++) {
    const at = i * 3;
    if (layer.rgb[at] < 0) continue;
    const keyed = isTransparent([layer.rgb[at], layer.rgb[at + 1], layer.rgb[at + 2]],
                                spec);
    if (keyed !== opaque) out[i] = 1;
  }
  return out;
}

function paintFootprint(mask: Uint8Array, paint: any,
                        width: number, height: number): Uint8Array {
  let touched = mask;
  const border = paint.border;
  if (border) {
    const borderWidth = Math.max(0, border.width ?? 2);
    if (borderWidth > 0 && (border.style ?? "raised") !== "none") {
      const outer = dilate(mask, width, height, borderWidth);
      if (border.clip) {
        const [cx0, cy0, cx1, cy1] = border.clip;
        for (let y = 0; y < height; y++) {
          const base = y * width;
          for (let x = 0; x < width; x++) {
            if (outer[base + x]
                && !(x >= cx0 && x < cx1 && y >= cy0 && y < cy1)) {
              outer[base + x] = 0;
            }
          }
        }
      }
      const union = new Uint8Array(mask.length);
      for (let i = 0; i < union.length; i++) {
        union[i] = touched[i] || outer[i] ? 1 : 0;
      }
      touched = union;
    }
  }
  let maxOut = 0;
  for (const trim of paint.trim ?? []) {
    if ((trim.side ?? "in") === "out") {
      maxOut = Math.max(maxOut, Math.max(0, Math.trunc(trim.size ?? 2)));
    }
  }
  if (maxOut > 0) {
    const outer = dilate(mask, width, height, maxOut);
    const union = new Uint8Array(mask.length);
    for (let i = 0; i < union.length; i++) {
      union[i] = touched[i] || outer[i] ? 1 : 0;
    }
    touched = union;
  }
  return touched;
}

function resolveNamedMask(name: string, currentMasks: Map<string, Float32Array>,
                          manifest: Manifest, width: number, height: number,
                          previousMask: Uint8Array | null = null): Float32Array {
  if (name === "@previous") {
    if (!previousMask)
      throw new Error("no previous paint shape for mask '@previous'");
    const ref = new Float32Array(previousMask.length);
    for (let i = 0; i < previousMask.length; i++) {
      ref[i] = previousMask[i] ? 1 : 0;
    }
    return ref;
  }
  let ref = currentMasks.get(name);
  if (!ref && manifest.masks?.[name]) {
    const bits = shapeMask(width, height, { kind: "mask", ref: name }, manifest);
    ref = new Float32Array(bits.length);
    for (let i = 0; i < bits.length; i++) ref[i] = bits[i] ? 1 : 0;
    currentMasks.set(name, ref);
  }
  if (!ref) throw new Error(`unknown mask ${JSON.stringify(name)}`);
  return ref;
}

function textFrame(texture: Texture, table: ColourTable, manifest: Manifest,
                   frame: number,
                   tileCuts: Map<number, [number, number]> = new Map(),
                   stableMasks: Map<string, Float32Array> = new Map(),
                   stablePublished: Map<string, Float32Array> = new Map(),
                   maskStore?: Record<string, Uint8Array[]>): Uint8Array {
  const width = texture.width ?? manifest.canvas.width;
  const height = texture.height ?? manifest.canvas.height;
  const seed = seedOf(texture.seed ?? texture.name);
  const field = new Field(width, height);
  const currentMasks = new Map<string, Float32Array>();
  let lastPaintMask: Uint8Array | null = null;
  let alphaIndex: number | null = texture.alpha_index ?? null;
  const alphaSpecs: Array<{ rects: Rect[]; index: number;
                             mask: Float32Array | null; invert: boolean }> = [];
  const paletteSpecs: any[] = [];
  const rampSpecs: any[] = [];

  const ops = expandOps(effectiveOps(texture, frame), texture, manifest,
                        frame, new Set([texture.name]));
  for (let opIndex = 0; opIndex < ops.length; opIndex++) {
    const op = ops[opIndex];
    if ("paint" in op) {
      const paint = op.paint;
      let mask = shapeMask(width, height, paint.shape, manifest);
      let box: Rect | null = null;
      if (paint.clip) {
        const clip = shapeMask(width, height, paint.clip, manifest);
        const combined = new Uint8Array(mask.length);
        for (let i = 0; i < mask.length; i++) combined[i] = mask[i] && clip[i] ? 1 : 0;
        mask = combined;
        box = bbox(clip, width, height);
      }
      if (paint.mask) {
        const ref = resolveNamedMask(paint.mask, currentMasks, manifest,
                                     width, height, lastPaintMask);
        for (let i = 0; i < mask.length; i++) {
          if (!mask[i]) continue;
          let on = ref[i] > 0.5;
          if (paint.mask_invert) on = !on;
          if (!on) mask[i] = 0;
        }
      }
      const footprint = paintFootprint(mask, paint, width, height);
      lastPaintMask = footprint;
      if (op.name) {
        const weights = new Float32Array(footprint.length);
        for (let i = 0; i < footprint.length; i++) {
          weights[i] = footprint[i] ? 1 : 0;
        }
        currentMasks.set(op.name, weights);
      }
      if (!box) box = bbox(mask, width, height);
      if (box[2] <= box[0]) continue;
      let layer: Field | null = null;
      let target = field;
      if (paint.transparent) {
        // Paint into a separate buffer; untouched pixels stay at -1 so
        // borders/content can extend past the shape without covering the
        // layers underneath.
        layer = new Field(width, height);
        layer.rgb.fill(-1);
        target = layer;
      }
      paintFill(target, mask, paint.fill ?? { kind: "flat" }, box, seed,
                frame, Math.max(1, texture.frames ?? 1), table);
      if (paint.border) paintBorder(target, mask, paint.border, box);
      if (paint.trim?.length) paintTrim(target, mask, paint.trim, frame,
                                        Math.max(1, texture.frames ?? 1));
      if (paint.content && paint.content.kind !== "none") {
        target.withMask(mask, () => {
          paintContent(target, paint.content!, box, frame,
                       Math.max(1, texture.frames ?? 1), seed,
                       manifest.fonts ?? {});
        });
      }
      if (layer && paint.transparent) {
        const key = paint.transparent;
        const name = key.as ?? null;
        const stable = key.sample === "first" && name !== null;
        let weights: Float32Array;
        if (stable) {
          const saved = stableMasks.get(name!);
          if (frame === 0 || !saved) {
            weights = transparencyMask(layer, key, width, height);
            stableMasks.set(name!, weights);
            stablePublished.set(name!, publishedMask(layer, key, width, height));
          } else {
            weights = saved;
          }
          if (name !== null) currentMasks.set(name, stablePublished.get(name!)!);
        } else {
          weights = transparencyMask(layer, key, width, height);
          if (name !== null) currentMasks.set(name,
            publishedMask(layer, key, width, height));
        }
        for (let i = 0; i < weights.length; i++) {
          if (layer.rgb[i * 3] < 0 || weights[i] > 0.5) continue;
          const at = i * 3;
          field.rgb[at] = layer.rgb[at];
          field.rgb[at + 1] = layer.rgb[at + 1];
          field.rgb[at + 2] = layer.rgb[at + 2];
        }
      }
    } else if ("bevel" in op) {
      bevel(field, op.bevel.strength ?? 0.06, op.bevel.clamp ?? 10,
            op.bevel.gap ?? 110);
    } else if ("bevelTiles" in op) {
      let weights: Float32Array | null = null;
      if (op.bevelTiles.mask) {
        const ref = resolveNamedMask(op.bevelTiles.mask, currentMasks,
                                     manifest, width, height, lastPaintMask);
        weights = prepareMask(ref, width, height, op.bevelTiles.grow ?? 0,
                              op.bevelTiles.feather ?? 0,
                              op.bevelTiles.infill ?? 1,
                              op.bevelTiles.outfill ?? 0);
      }
      bevelTilesEffect(field, op.bevelTiles.period ?? 32,
                       op.bevelTiles.offset_a ?? 16,
                       op.bevelTiles.offset_b ?? 15,
                       op.bevelTiles.base ?? 54,
                       op.bevelTiles.strength ?? 1, weights);
    } else if ("gridTiles" in op) {
      gridTilesEffect(field, op.gridTiles.period_x ?? 64,
                      op.gridTiles.period_y ?? 32,
                      op.gridTiles.offset_x ?? 34,
                      op.gridTiles.offset_y ?? 19,
                      op.gridTiles.groove_x ?? 3,
                      op.gridTiles.groove_y ?? 4,
                      op.gridTiles.strength ?? 1);
    } else if ("hexTiles" in op) {
      hexTilesEffect(field, op.hexTiles.period_x ?? 24,
                     op.hexTiles.period_y ?? 16,
                     op.hexTiles.offset_x ?? 0,
                     op.hexTiles.offset_y ?? 0,
                     op.hexTiles.groove ?? 0.6,
                     op.hexTiles.inner ?? 1.8,
                     op.hexTiles.outer ?? 2.9,
                     op.hexTiles.strength ?? 1,
                     op.hexTiles.highlight ?? 1,
                     op.hexTiles.shadow ?? 1);
    } else if ("lines" in op) {
      guideLines(field, op.lines.shade ?? -22, op.lines.shade_dark ?? -14,
                 texture.guides ?? []);
    } else if ("grain" in op) {
      grain(field, op.grain.amount ?? 0, op.grain.clean_above ?? 232, seed);
    } else if ("blur" in op) {
      let weights: Float32Array | null = null;
      if (op.blur.mask) {
        const ref = resolveNamedMask(op.blur.mask, currentMasks, manifest,
                                     width, height, lastPaintMask);
        weights = prepareMask(ref, width, height, op.blur.grow ?? 0,
                              op.blur.feather ?? 0,
                              op.blur.infill ?? 1,
                              op.blur.outfill ?? 0);
      }
      blurEffect(field, op.blur.radius ?? 1, op.blur.passes ?? 1, weights);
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
    } else if ("shade" in op) {
      shade(field, op.shade.amount ?? 0.55, op.shade.falloff ?? 0.62,
            op.shade.power ?? 1.4, op.shade.colour ?? [0, 0, 0],
            op.shade.edge ?? "top");
    } else if ("glow" in op) {
      let weights: Float32Array | null = null;
      if (op.glow.mask) {
        const ref = resolveNamedMask(op.glow.mask, currentMasks, manifest,
                                     width, height, lastPaintMask);
        weights = prepareMask(ref, width, height, op.glow.grow ?? 0,
                              op.glow.feather ?? 0,
                              op.glow.infill ?? 1,
                              op.glow.outfill ?? 0);
      }
      glow(field, op.glow.radius ?? 2, op.glow.amount ?? 0.5,
           op.glow.colour ?? [120, 180, 255], weights,
           op.glow.threshold ?? 110, op.glow.falloff ?? 145);
    } else if ("warp" in op) {
      warpEffect(field, op.warp.amount ?? 4, op.warp.scale ?? 10,
                 op.warp.seed ?? 0);
    } else if ("relief" in op) {
      reliefEffect(field, op.relief.strength ?? 1, op.relief.angle ?? 45);
    } else if ("striate" in op) {
      striateEffect(field, op.striate.amount ?? 10, op.striate.period ?? 8,
                    op.striate.angle ?? 0, op.striate.scale ?? 0.4,
                    op.striate.contrast ?? 1, op.striate.seed ?? 0);
    } else if ("rays" in op) {
      raysEffect(field, op.rays);
    } else if ("scanlines" in op) {
      scanlinesEffect(field, op.scanlines);
    } else if ("glitch" in op) {
      glitchEffect(field, op.glitch);
    } else if ("shadow" in op) {
      const mask = shapeMask(width, height, op.shadow.shape, manifest);
      shadowEffect(field, op.shadow, mask);
    } else if ("feather" in op) {
      const mask = shapeMask(width, height, op.feather.shape, manifest);
      featherEffect(field, op.feather, mask);
    } else if ("starfield" in op) {
      starfieldEffect(field, op.starfield);
    } else if ("bezel" in op) {
      bezelEffect(field, op.bezel);
    } else if ("soften" in op) {
      softenEffect(field, op.soften.amount ?? 0.5, op.soften.passes ?? 1);
    } else if ("source" in op) {
      sourceEffect(field, op.source, table);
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
    } else if ("impact" in op) {
      impactEffect(field, op.impact.count ?? 3, op.impact.size ?? 8,
                   op.impact.colour ?? [10, 8, 7],
                   op.impact.rim ?? [205, 195, 175],
                   op.impact.dirt ?? [42, 34, 28],
                   op.impact.scorch ?? 0.55, op.impact.core ?? 0.85,
                   op.impact.splat ?? 0.5, op.impact.pits ?? 0.35,
                   op.impact.cracks ?? 0.3, op.impact.chipped ?? 0.55,
                   op.impact.spread ?? 2.2, op.impact.angle ?? 0,
                   op.impact.wrap ?? true, op.impact.seed ?? 0,
                   op.impact.origin ?? null);
    } else if ("scratches" in op) {
      scratchesEffect(field, op.scratches.count ?? 12,
                      op.scratches.length ?? 16,
                      op.scratches.colour ?? [220, 220, 210],
                      op.scratches.seed ?? 0);
    } else if ("stains" in op) {
      stainsEffect(field, op.stains.count ?? 4, op.stains.size ?? 12,
                   op.stains.colour ?? [80, 10, 12],
                   op.stains.amount ?? 0.6, op.stains.seed ?? 0);
    } else if ("blood" in op) {
      bloodEffect(field, op.blood.count ?? 1, op.blood.size ?? 7,
                  op.blood.colour ?? [160, 8, 0],
                  op.blood.bright ?? [200, 8, 0],
                  op.blood.dark ?? [92, 0, 0],
                  op.blood.edge ?? [86, 32, 26],
                  op.blood.spread ?? 2.4, op.blood.splat ?? 0.8,
                  op.blood.droplets ?? 0.8, op.blood.angle ?? 0,
                  op.blood.wrap ?? true, op.blood.seed ?? 0,
                  op.blood.origin ?? null);
    } else if ("tile" in op) {
      tileCuts.set(opIndex, tileEffect(field, op.tile.blend ?? 8,
                                       tileCuts.get(opIndex),
                                       op.tile.force ?? false));
    } else if ("paletteShift" in op) {
      paletteSpecs.push(op.paletteShift);
    } else if ("paletteRamp" in op) {
      rampSpecs.push(op.paletteRamp);
    } else if ("rivets" in op) {
      rivetsEffect(field, op.rivets.spacing ?? 12, op.rivets.size ?? 2,
                   op.rivets.colour ?? [150, 150, 145],
                   op.rivets.shadow ?? [20, 20, 22], op.rivets.seed ?? 0);
    } else if ("greeble" in op) {
      greebleEffect(field, op.greeble.count ?? 18, op.greeble.size ?? 5,
                    op.greeble.colour ?? [90, 90, 88],
                    op.greeble.highlight ?? [190, 190, 180],
                    op.greeble.seed ?? 0);
    } else if ("explosion" in op) {
      explosionEffect(field, op.explosion, frame,
                      Math.max(1, texture.frames ?? 1), seed);
    } else if ("spark" in op) {
      sparkEffect(field, op.spark, frame,
                  Math.max(1, texture.frames ?? 1), seed);
    } else if ("alpha" in op) {
      const spec = op.alpha;
      alphaIndex = spec.index ?? 255;
      const mask = spec.mask
        ? resolveNamedMask(spec.mask, currentMasks, manifest,
                           width, height, lastPaintMask)
        : null;
      alphaSpecs.push({ rects: spec.rects ?? [], index: spec.index ?? 255,
                        mask, invert: !!spec.mask_invert });
    }
  }

  let hasFxAlpha = false;
  for (let i = 0; i < field.alpha.length; i++) {
    if (field.alpha[i]) { hasFxAlpha = true; break; }
  }
  let exclude = alphaIndex ?? -1;
  if (hasFxAlpha && alphaIndex === null) exclude = 255;
  for (const spec of rampSpecs) paletteRampEffect(field, spec, table);
  const indices = new Uint8Array(width * height);
  for (let i = 0; i < indices.length; i++) {
    const base = i * 3;
    indices[i] = table.nearest([field.rgb[base], field.rgb[base + 1], field.rgb[base + 2]],
                               exclude);
  }
  for (const spec of paletteSpecs) {
    paletteShiftIndices(indices, spec, frame, width, height);
  }
  for (const spec of alphaSpecs) {
    paintAlpha(indices, spec.rects, spec.index, width);
    if (spec.mask) {
      for (let i = 0; i < indices.length; i++) {
        let on = spec.mask[i] > 0.5;
        if (spec.invert) on = !on;
        if (on) indices[i] = spec.index;
      }
    }
  }
  if (hasFxAlpha) {
    const key = alphaIndex ?? 255;
    for (let i = 0; i < indices.length; i++) {
      if (field.alpha[i]) indices[i] = key;
    }
  }
  if (maskStore) {
    for (const [name, weights] of currentMasks) {
      const bitmap = new Uint8Array(width * height);
      for (let i = 0; i < bitmap.length; i++) {
        bitmap[i] = weights[i] > 0.5 ? 255 : 0;
      }
      (maskStore[name] ??= []).push(bitmap);
    }
  }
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

function resolveTweenPath(texture: Texture, parts: string[]): string[] {
  if (parts.length > 1 && parts[0] === "ops" && !/^-?\d+$/.test(parts[1])) {
    const index = (texture.ops ?? []).findIndex(op => op.name === parts[1]);
    if (index >= 0) return ["ops", String(index), ...parts.slice(2)];
  }
  if (parts.length > 2 && parts[0] === "frame_ops") {
    const frame = Number(parts[1]);
    const ops = texture.frame_ops?.[String(frame)] ?? [];
    if (!/^-?\d+$/.test(parts[2])) {
      const index = ops.findIndex(op => op.name === parts[2]);
      if (index >= 0) return ["frame_ops", parts[1], String(index), ...parts.slice(3)];
    }
  }
  if (parts.length > 2 && parts[0] === "frame_patches") {
    const frame = Number(parts[1]);
    const patches = texture.frame_patches?.[String(frame)] ?? {};
    for (const [index, op] of Object.entries(patches)) {
      if (op.name === parts[2]) return ["frame_patches", parts[1], index, ...parts.slice(3)];
    }
  }
  return parts;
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
      setTweenPath(texture, resolveTweenPath(texture, tween.path.split(".")), value);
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
  const tileCuts = new Map<number, [number, number]>();
  const stableMasks = new Map<string, Float32Array>();
  const stablePublished = new Map<string, Float32Array>();
  const masks: Record<string, Uint8Array[]> = {};
  for (let frame = 0; frame < frames; frame++) {
    const tex = texture.animate?.length
      ? JSON.parse(JSON.stringify(texture)) as Texture : texture;
    if (tex.animate?.length) applyTweens(tex, frame);
    rendered.frames.push(textFrame(tex, table, manifest, frame, tileCuts,
                                   stableMasks, stablePublished, masks));
  }
  if (Object.keys(masks).length) rendered.masks = masks;
  return rendered;
}

export function renderManifest(manifest: Manifest,
                               table: ColourTable): Record<string, Rendered> {
  const out: Record<string, Rendered> = {};
  for (const [name, texture] of Object.entries(manifest.textures)) {
    texture.name = name;
    if (texture.virtual) continue;
    out[name] = renderTexture(texture, table, manifest);
  }
  return out;
}
