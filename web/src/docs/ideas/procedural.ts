// Material, natural, mechanical and surface idea builders.

import { mulberry32 } from "./random";
import {
  MATERIALS, NATURAL_THEMES, MECH_THEMES, SURFACE_THEMES, GREY_PALETTE,
} from "./themes";

export function buildMaterialIdeas(startId: number): any[] {
  const ideas: any[] = [];
  const metal = new Set(["Rusted Metal", "Brushed Steel", "Cast Iron", "Copper",
                         "Chrome", "Carbon Fibre", "Circuit Plate"]);
  const rock = new Set(["Pitted Rock", "Basalt Columns", "Concrete",
                        "Sandstone", "Bone", "Scorched Earth"]);
  const fluid = new Set(["Lava Flow", "Magma Crust", "Toxic Sludge",
                         "Alien Flesh", "Fungal", "Blood Stone", "Ice",
                         "Crystal", "Obsidian", "Marble"]);

  MATERIALS.forEach((theme, themeIndex) => {
    for (let n = 0; n < 40; n++) {
      const id = startId + themeIndex * 40 + n;
      const random = mulberry32(0x85EBCA6B ^ (id * 2246822519));
      const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)];
      const int = (lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1));
      const name = `${theme.adjectives[n % 8]} ${theme.nouns[Math.floor(n / 8) % 5]}`;
      const palette = theme.palette;
      const base = palette[0], mid = palette[1], bright = palette[2], dark = palette[3];
      const isMetal = metal.has(theme.name);
      const isRock = rock.has(theme.name);
      const isFluid = fluid.has(theme.name);
      const isLava = /lava|magma/i.test(theme.name);

      const fillSpec = (kind: string, colour: any, colour2: any) => ({
        kind, colour, colour2,
        cells: isRock ? int(2, 6) : int(3, 14), angle: int(0, 90),
        contrast: isRock ? 0.9 + random() * 1.1 : 1.1 + random() * 2.8,
        scale: 0.6 + random() * 1.8, speed: 0.35 + random() * 1.8,
        // Lava/magma breathe their hot pixels; the crust stays still.
        // Keep this draw-free: consuming an extra random value here shifts
        // every later effect choice and changes the whole generated surface.
        ...(isLava ? { pulse: 0.55 + ((id * 17) % 9) * 0.04 } : {}),
      });
      const baseKind = pick(theme.fills);
      const ops: any[] = [{
        paint: { shape: { kind: "whole" },
                 fill: fillSpec(baseKind,
                                random() < 0.18 ? dark : (random() < 0.65 ? mid : base),
                                random() < 0.55 ? mid : bright) },
      }];

      // Surface-first: no polygonal overlay patches. Random angular cut-outs
      // read as icons/decals rather than material, so the old material batch
      // gets its detail from the fills, rivets, veins and damage instead.
      const patches = 0;

      // riveted sheet-metal details (never screens or content)
      if (isMetal && random() < 0.8) {
        const rivets: [number, number, number, number][] = [];
        const step = int(10, 20);
        for (let y = int(4, 10); y < 61; y += step) {
          for (let x = int(4, 10); x < 61; x += step) {
            if (random() < 0.75) {
              const size = int(1, 3);
              rivets.push([x, y, x + size, y + size]);
            }
          }
        }
        if (rivets.length) {
          ops.push({ paint: {
            shape: { kind: "mask", rects: rivets },
            fill: { kind: "flat", colour: random() < 0.7 ? mid : bright },
          } });
        }
      }

      // No random bright vein masks either: on these surface studies the
      // 1px streaks read as stray scratches rather than material detail.

      const guides: [number, number, number, number][] = [];
      if ((isRock || isMetal) && random() < 0.7) {
        const cracks = int(1, 4);
        for (let c = 0; c < cracks; c++) {
          const x0 = int(0, 63), y0 = int(0, 63);
          guides.push([
            x0, y0,
            Math.max(0, Math.min(63, x0 + int(-30, 30))),
            Math.max(0, Math.min(63, y0 + int(-30, 30))),
          ]);
        }
        ops.push({ lines: { shade: -int(5, 28), shade_dark: -int(3, 18) } });
      }

      const effectPool = isMetal
        ? ["sharpen", "contrast", "emboss", "grain", "tint"]
        : isRock
          ? ["emboss", "grain", "contrast", "sharpen"]
          : ["glow", "contrast", "emboss", "grain", "tint", "sharpen"];
      const effects = [...new Set([...effectPool,
        ...theme.effects.filter(effect => effectPool.includes(effect))])];
      const chosen = new Set<string>();
      while (chosen.size < int(2, 4)) chosen.add(pick(effects));
      if (isFluid) chosen.add("glow");
      if (isMetal) chosen.add(pick(["sharpen", "contrast", "emboss"]));
      if (isRock) chosen.add(pick(["emboss", "grain"]));
      for (const effect of chosen) {
        const params: any = {};
        if (effect === "emboss") params.strength = isRock
          ? 0.4 + random() * 0.9 : 0.5 + random() * 1.6;
        if (effect === "contrast") params.amount = isRock
          ? 0.08 + random() * 0.28
          : isMetal ? 0.1 + random() * 0.4 : 0.1 + random() * 0.7;
        if (effect === "grain") params.amount = 0.01 + random() * 0.05;
        if (effect === "glow") {
          params.radius = int(1, 3); params.amount = 0.25 + random() * 0.8;
          params.colour = bright;
        }
        if (effect === "vignette") {
          params.amount = 0.15 + random() * 0.55; params.colour = base;
        }
        if (effect === "sharpen") params.amount = 0.25 + random() * 0.8;
        if (effect === "dither") params.levels = int(3, 8);
        if (effect === "tint") {
          params.colour = pick([mid, bright]); params.amount = 0.05 + random() * 0.18;
        }
        if (effect === "duotone") { params.colour = base; params.colour2 = bright; }
        if (effect === "blur") { params.radius = 1; params.passes = 1; }
        ops.push({ [effect]: params });
      }

      const frames = theme.animated ? (isLava ? 8 : int(4, 8)) : 1;
      const manifest = {
        canvas: { width: 64, height: 64 },
        name: `${theme.name} — ${name}`,
        textures: {
          material: {
            frames,
            seed: `${theme.name}-${name}-${id}`,
            guides,
            ops,
          },
        },
      };
      ideas.push({
        id, name, theme: theme.name,
        description: `${baseKind} surface${patches ? ` · ${patches} patch${patches === 1 ? "" : "es"}` : ""}${frames > 1 ? ` · ${frames}f` : ""}`,
        manifest, source: JSON.stringify(manifest, null, 2),
      });
    }
  });
  return ideas;
}

export function buildNaturalIdeas(startId: number): any[] {
  const ideas: any[] = [];
  NATURAL_THEMES.forEach((theme, themeIndex) => {
    for (let n = 0; n < 10; n++) {
      const id = startId + themeIndex * 10 + n;
      const random = mulberry32(0xC2B2AE35 ^ (id * 2246822519));
      const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)];
      const int = (lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1));
      const name = `${theme.adjectives[n % 5]} ${theme.nouns[Math.floor(n / 5) % 2]}`;
      const palette = theme.palette;
      const base = palette[0], mid = palette[1], bright = palette[2], dark = palette[3];
      const fillSpec = (kind: string, colour: any, colour2: any, colour3: any) => ({
        kind, colour, colour2, colour3, cells: int(3, 12),
        angle: int(0, 90), contrast: 1.2 + random() * 2.4,
        octaves: int(3, 6), roughness: 0.35 + random() * 0.4,
        warp: 0.15 + random() * 0.7, scale: 0.7 + random() * 1.4,
        speed: 0.4 + random() * 1.4,
      });
      const baseKind = pick(theme.fills);
      const ops: any[] = [{
        paint: { shape: { kind: "whole" },
                 fill: fillSpec(baseKind, random() < 0.35 ? dark : base,
                                mid, bright) },
      }];
      const isLava = /lava|magma|volcanic|caldera/i.test(theme.name);
      const patches = isLava ? 0 : int(1, 2);
      for (let p = 0; p < patches; p++) {
        const cx = int(18, 46), cy = int(18, 46);
        const points: [number, number][] = [];
        const vertices = int(8, 14);
        const radius = int(8, 22);
        for (let v = 0; v < vertices; v++) {
          const angle = (Math.PI * 2 * v) / vertices + random() * 0.45;
          const r = radius * (0.4 + random() * 0.7);
          points.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
        }
        ops.push({ paint: {
          shape: { kind: "polygon", points },
          fill: fillSpec(pick(theme.fills), pick([mid, bright]),
                         random() < 0.5 ? bright : mid, base),
        } });
      }
      if (!isLava && random() < 0.7) {
        ops.push({ veins: { amount: 0.5 + random() * 0.5,
                            colour: pick([bright, mid]), cells: int(5, 11),
                            seed: id } });
      }
      if (!isLava && random() < 0.6) {
        ops.push({ cracks: { amount: 0.4 + random() * 0.6,
                             colour: dark, cells: int(6, 13), seed: id + 1 } });
      }
      const naturalEffect = pick(["warp", "relief", "erode", "oxide",
                                  "speckle", "facet"]);
      let naturalParams: any;
      if (naturalEffect === "warp") naturalParams = { amount: int(2, 7), scale: int(5, 14), seed: id };
      else if (naturalEffect === "relief") naturalParams = { strength: 0.5 + random() * 1.2, angle: int(0, 360) };
      else if (naturalEffect === "erode") naturalParams = { amount: 0.15 + random() * 0.45, scale: int(3, 12), seed: id };
      else if (naturalEffect === "oxide") naturalParams = { amount: 0.2 + random() * 0.5, colour: pick([mid, bright]), scale: int(4, 12), seed: id };
      else if (naturalEffect === "speckle") naturalParams = { amount: 0.04 + random() * 0.14, light: bright, dark: base, seed: id };
      else naturalParams = { cells: int(6, 13), strength: 0.3 + random() * 0.7, seed: id };
      ops.push({ [naturalEffect]: naturalParams });
      if (random() < 0.8) {
        ops.push({ glow: { radius: int(1, 3), amount: 0.15 + random() * 0.65,
                           colour: bright } });
      }
      ops.push({ contrast: { amount: 0.1 + random() * 0.5 } });
      if (random() < 0.38) {
        ops.push({ shots: { count: int(3, 10), size: int(3, 7),
                            colour: dark, rim: mid, seed: id } });
      }
      if (!isLava && random() < 0.3) {
        ops.push({ scratches: { count: int(6, 20), length: int(8, 24),
                                colour: bright, seed: id } });
      }
      if (random() < 0.22) {
        ops.push({ stains: { count: int(2, 6), size: int(7, 16),
                             colour: mid, amount: 0.35 + random() * 0.4,
                             seed: id } });
      }
      if (random() < 0.55) {
        ops.push({ tile: { blend: int(4, 12) } });
      }
      const frames = theme.animated ? int(4, 8) : 1;
      const manifest = {
        canvas: { width: 64, height: 64 },
        name: `${theme.name} — ${name}`,
        textures: { natural: { frames, seed: `${theme.name}-${name}-${id}`, ops } },
      };
      ideas.push({
        id, name, theme: theme.name,
        description: `${baseKind} natural surface${frames > 1 ? ` · ${frames}f` : ""}`,
        manifest, source: JSON.stringify(manifest, null, 2),
      });
    }
  });
  return ideas;
}

export function buildMechIdeas(startId: number): any[] {
  const ideas: any[] = [];
  MECH_THEMES.forEach((theme, themeIndex) => {
    for (let n = 0; n < 10; n++) {
      const id = startId + themeIndex * 10 + n;
      const random = mulberry32(0xA5A5A5A5 ^ (id * 2246822519));
      const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)];
      const int = (lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1));
      const name = `${theme.adjectives[n % 5]} ${theme.nouns[Math.floor(n / 5) % 2]}`;
      const palette = theme.palette;
      const base = palette[0], mid = palette[1], bright = palette[2], dark = palette[3];
      const fillKind = pick(theme.fills);
      const fill = { kind: fillKind, colour: base, colour2: mid,
                     colour3: dark, cells: int(6, 12), contrast: 1.2 + random(),
                     octaves: 4, roughness: 0.5, offset_x: 0, offset_y: 0 };
      const ops: any[] = [{ paint: { shape: { kind: "whole" }, fill } }];
      if (random() < 0.85) ops.push({ greeble: { count: int(10, 30),
        size: int(3, 7), colour: mid, highlight: bright, seed: id } });
      if (random() < 0.75) ops.push({ rivets: { spacing: int(8, 18),
        size: int(1, 3), colour: bright, shadow: dark, seed: id } });
      if (random() < 0.55) ops.push({ scratches: { count: int(8, 24),
        length: int(8, 26), colour: mixColour(mid, bright, 0.4), seed: id } });
      if (random() < 0.45) ops.push({ oxide: { amount: 0.25 + random() * 0.45,
        colour: theme.name === "Mining Rig" ? [168, 82, 26] : [116, 62, 32],
        scale: int(4, 12), seed: id } });
      if (random() < 0.35) ops.push({ stains: { count: int(2, 5), size: int(6, 14),
        colour: dark, amount: 0.35 + random() * 0.35, seed: id } });
      if (random() < 0.35) ops.push({ shots: { count: int(2, 7), size: int(2, 5),
        colour: dark, rim: mid, seed: id } });
      ops.push({ relief: { strength: 0.5 + random() * 0.7, angle: int(0, 360) } });
      ops.push({ contrast: { amount: 0.12 + random() * 0.35 } });
      if (random() < 0.6) ops.push({ tile: { blend: int(4, 12) } });
      const manifest = {
        canvas: { width: 64, height: 64 },
        name: `${theme.name} — ${name}`,
        textures: { mech: { frames: 1, seed: `${theme.name}-${name}-${id}`, ops } },
      };
      ideas.push({ id, name, theme: theme.name,
        description: `${fillKind} mech surface`,
        manifest, source: JSON.stringify(manifest, null, 2) });
    }
  });
  return ideas;
}

export function buildSurfaceIdeas(startId: number): any[] {
  const ideas: any[] = [];
  SURFACE_THEMES.forEach((theme, themeIndex) => {
    for (let n = 0; n < 10; n++) {
      const id = startId + themeIndex * 10 + n;
      const random = mulberry32(0x1B873593 ^ (id * 2246822519));
      const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)];
      const int = (lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1));
      const name = `${theme.adjectives[n % 5]} ${theme.nouns[Math.floor(n / 5) % 2]}`;
      const palette = theme.palette;
      const base = palette[0], mid = palette[1], bright = palette[2], dark = palette[3];
      const fillKind = pick(theme.fills);
      const ops: any[] = [{ paint: { shape: { kind: "whole" },
        fill: { kind: fillKind, colour: base, colour2: mid, colour3: dark,
                cells: int(5, 10), contrast: 1.2 + random(), octaves: 4,
                roughness: 0.5, offset_x: 0, offset_y: 0 } } }];
      if (theme.name === "Grey Concrete") {
        ops.push({ speckle: { amount: 0.05 + random() * 0.12, light: bright,
                              dark: dark, seed: id } });
        ops.push({ cracks: { amount: 0.25 + random() * 0.5, colour: dark,
                             cells: int(6, 14), seed: id } });
        ops.push({ stains: { count: int(2, 6), size: int(7, 16), colour: dark,
                             amount: 0.25 + random() * 0.3, seed: id } });
        ops.push({ relief: { strength: 0.4 + random() * 0.6, angle: int(0, 360) } });
        ops.push({ grain: { amount: 0.015 + random() * 0.035 } });
      } else {
        ops.push({ rivets: { spacing: int(10, 18), size: int(1, 3),
                             colour: bright, shadow: dark, seed: id } });
        ops.push({ greeble: { count: int(8, 22), size: int(3, 6),
                              colour: mid, highlight: bright, seed: id } });
        ops.push({ scratches: { count: int(8, 22), length: int(10, 24),
                                colour: mid, seed: id } });
        ops.push({ relief: { strength: 0.4 + random() * 0.7, angle: int(0, 360) } });
        ops.push({ contrast: { amount: 0.1 + random() * 0.3 } });
      }
      if (random() < 0.7) ops.push({ tile: { blend: int(4, 12) } });
      const manifest = {
        canvas: { width: 64, height: 64 },
        name: `${theme.name} — ${name}`,
        palette: { colours: GREY_PALETTE, bits: 8 },
        textures: { surface: { frames: 1, seed: `${theme.name}-${name}-${id}`, ops } },
      };
      ideas.push({ id, name, theme: theme.name,
        description: `${fillKind} surface`,
        manifest, source: JSON.stringify(manifest, null, 2) });
    }
  });
  return ideas;
}

function mixColour(a: any, b: any, t: number) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t,
          a[2] + (b[2] - a[2]) * t];
}
