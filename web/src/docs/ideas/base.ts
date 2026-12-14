// Procedural 25-theme idea builder (the first 500 vault entries).

import { mulberry32 } from "./random";
import { THEMES } from "./themes";

export function buildBaseIdeas(): any[] {
  const ideas: any[] = [];
  THEMES.forEach((theme, themeIndex) => {
    for (let n = 0; n < 20; n++) {
      const index = themeIndex * 20 + n;
      const random = mulberry32(0x9E3779B9 ^ (index * 2654435761));
      const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)];
      const int = (lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1));
      const name = `${theme.adjectives[n % 5]} ${theme.nouns[Math.floor(n / 5) % 4]}`;
      const palette = theme.palette;
      const base = palette[0], accent = palette[1], bright = palette[2], dark = palette[3];
      const inset = int(5, 10);
      const rect: [number, number, number, number] = [inset, inset, 64 - inset, 64 - inset];
      const shapeKind = pick(theme.shapes);
      const shape: any = { kind: shapeKind, rect };
      if (["star", "gear"].includes(shapeKind)) {
        shape.teeth = int(5, 12); shape.depth = int(35, 75);
      }
      if (shapeKind === "regular") { shape.sides = int(3, 9); shape.angle = -90; }
      if (shapeKind === "grid") { shape.spacing = int(6, 12); shape.thickness = int(10, 40); }
      if (shapeKind === "stripes") { shape.spacing = int(6, 12); shape.thickness = int(10, 40); shape.angle = int(0, 90); }
      if (shapeKind === "checker") shape.spacing = int(6, 12);
      if (shapeKind === "waveplate") { shape.waves = int(2, 6); shape.amplitude = int(2, 7); }
      if (shapeKind === "arrow") { shape.thickness = int(25, 60); shape.direction = pick(["left", "right", "up", "down"]); }
      if (shapeKind === "chevron") { shape.thickness = int(20, 60); shape.direction = pick(["up", "down"]); }
      if (shapeKind === "ring") shape.thickness = int(4, 14);
      if (shapeKind === "cross") shape.thickness = int(20, 50);
      if (shapeKind === "blob") shape.power = 0.6 + random() * 4;
      if (shapeKind === "frame") shape.thickness = int(8, 30);

      const fillKind = pick(theme.fills);
      const fill: any = {
        kind: fillKind, colour: accent, colour2: bright,
        cells: int(4, 12), angle: int(0, 90), contrast: 1.2 + random() * 2,
        scale: 0.8 + random() * 1.4, speed: 0.4 + random() * 1.8,
      };

      const ops: any[] = [];
      const backgroundFill = random() < 0.28
        ? { kind: pick(["checker", "dots", "scanlines", "carbon"]), colour: base,
            colour2: dark, cells: int(4, 10) }
        : { kind: "flat", colour: base };
      ops.push({ paint: { shape: { kind: "whole" }, fill: backgroundFill } });
      const main: any = { shape, fill };
      const trimMode = int(0, 4);
      if (trimMode === 1) {
        main.border = { width: int(2, 6), style: pick(["raised", "inset", "none"]),
                        colour: dark, highlight: bright, shadow: base };
      } else if (trimMode === 2) {
        main.trim = [
          { side: "in", size: 64, colour: dark },
          { side: "in", size: int(2, 4), colour: accent },
          { side: "out", size: int(2, 4), colour: bright, style: "raised" },
        ];
      } else if (trimMode === 3) {
        main.trim = [
          { side: "in", size: int(2, 5), colour: accent },
          { side: "in", size: int(1, 2), colour: bright },
        ];
      }
      ops.push({ paint: main });

      let frames = 1;
      if (random() < 0.58) {
        const contentKind = pick(theme.contents);
        const content: any = {
          kind: contentKind, ink: bright, ink2: accent,
          speed: 0.6 + random() * 1.8, scale: 0.8 + random() * 0.8,
          rows: int(3, 8),
          lines: contentKind === "menu" ? ["START", "LOAD", "OPTIONS", "QUIT"]
            : contentKind === "terminal" ? ["> BOOT", "> LINK OK", "READY"]
            : contentKind === "marquee" ? [`${name.toUpperCase()}  LIVE`]
            : contentKind === "score" ? [String(int(100, 9999))]
            : contentKind === "mail" ? ["INBOX " + int(1, 9)]
            : contentKind === "countdown" ? [String(int(0, 99)).padStart(2, "0")]
            : [],
        };
        const screenInset = int(10, 16);
        const screen: any = {
          shape: { kind: random() < 0.4 ? "round" : "rect", rect: [screenInset, screenInset, 64 - screenInset, 64 - screenInset], radius: 5 },
          fill: { kind: "flat", colour: dark },
          border: { width: 2, style: "inset", colour: base },
          content,
        };
        ops.push({ paint: screen });
        frames = ["terminal", "dashboard", "menu", "login", "barcode", "gauge",
                  "score", "compass", "scope", "telemetry", "mail", "chat",
                  "sheet", "media", "settings", "status", "keypad"].includes(contentKind) ? 2 : int(3, 8);
      }

      if (random() < 0.5) ops.push({ [theme.effect]: theme.effect === "bevel"
        ? { strength: 0.04 + random() * 0.06 }
        : theme.effect === "grain" ? { amount: 0.01 + random() * 0.06 }
        : { shade: -int(10, 40) } });

      if (random() < 0.22) {
        ops.push({ paint: {
          shape: { kind: pick(["arrow", "star", "cross", "diamond"]),
                   rect: [int(2, 10), int(2, 10), int(50, 62), int(50, 62)],
                   thickness: int(20, 50) },
          fill: { kind: "flat", colour: bright },
          trim: [{ side: "in", size: 2, colour: base }],
        } });
      }

      const manifest = {
        canvas: { width: 64, height: 64 },
        name: `${theme.name} — ${name}`,
        textures: {
          idea: { frames, seed: `${theme.name}-${name}-${index}`, ops },
        },
      };
      ideas.push({
        id: index,
        name,
        theme: theme.name,
        description: `${shapeKind} · ${fillKind}${frames > 1 ? ` · ${frames}f` : ""}`,
        manifest,
        source: JSON.stringify(manifest, null, 2),
      });
    }
  });
  return ideas;
}
