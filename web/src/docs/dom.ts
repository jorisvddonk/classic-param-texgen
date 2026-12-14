// DOM, canvas and seed helpers shared by the docs playground components.

import { parseManifest, renderAll, frameRgba } from "../engine/index";
import { css, tableFor } from "./palette";

// ------------------------------------------------------------------ shared ----

export function make<T extends HTMLElement>(tag: string, cls?: string, text?: string): T {
  const node = document.createElement(tag) as T;
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function drawFrame(canvas: HTMLCanvasElement, rendered: any, table: any, frame: number) {
  const f = Math.max(0, Math.min(frame, rendered.frames.length - 1));
  if (canvas.width !== rendered.width) canvas.width = rendered.width;
  if (canvas.height !== rendered.height) canvas.height = rendered.height;
  const ctx = canvas.getContext("2d")!;
  ctx.putImageData(new ImageData(frameRgba(rendered, table, f),
                                 rendered.width, rendered.height), 0, 0);
}

export function drawPreview(canvas: HTMLCanvasElement, rendered: any, table: any,
                     frame: number, tiled: boolean) {
  const f = Math.max(0, Math.min(frame, rendered.frames.length - 1));
  const reps = tiled ? 3 : 1;
  const width = rendered.width, height = rendered.height;
  // Reassigning width/height resets the bitmap and can reflow a live
  // preview; only touch them when the texture dimensions really change.
  if (canvas.width !== width * reps) canvas.width = width * reps;
  if (canvas.height !== height * reps) canvas.height = height * reps;
  const ctx = canvas.getContext("2d")!;
  const image = new ImageData(frameRgba(rendered, table, f), width, height);
  for (let ty = 0; ty < reps; ty++) {
    for (let tx = 0; tx < reps; tx++) {
      ctx.putImageData(image, tx * width, ty * height);
    }
  }
}

export function drawMask(canvas: HTMLCanvasElement, bitmap: Uint8Array,
                   width: number, height: number) {
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < bitmap.length; i++) {
    const value = bitmap[i];
    data[i * 4] = value;
    data[i * 4 + 1] = value;
    data[i * 4 + 2] = value;
    data[i * 4 + 3] = 255;
  }
  ctx.putImageData(new ImageData(data, width, height), 0, 0);
}

const hoverTimers = new WeakMap<HTMLElement, number>();

function stopHoverPlay(node: HTMLElement) {
  const timer = hoverTimers.get(node);
  if (timer !== undefined) {
    clearInterval(timer);
    hoverTimers.delete(node);
  }
}

export function attachHoverPlay(node: HTMLElement, canvas: HTMLCanvasElement,
                         rendered: any, table: any, restFrame: number) {
  if (!rendered.frames || rendered.frames.length < 2) return;
  (node as any).__tgDetachHover?.();
  const count = rendered.frames.length;
  let frame = Math.max(0, Math.min(restFrame, count - 1));
  const play = () => {
    stopHoverPlay(node);
    frame = (frame + 1) % count;
    drawFrame(canvas, rendered, table, frame);
    const timer = window.setInterval(() => {
      frame = (frame + 1) % count;
      drawFrame(canvas, rendered, table, frame);
    }, 110);
    hoverTimers.set(node, timer);
  };
  const stop = () => {
    stopHoverPlay(node);
    frame = Math.max(0, Math.min(restFrame, count - 1));
    drawFrame(canvas, rendered, table, frame);
  };
  const detach = () => {
    stopHoverPlay(node);
    node.removeEventListener("pointerenter", play);
    node.removeEventListener("pointerleave", stop);
    node.removeEventListener("focus", play);
    node.removeEventListener("blur", stop);
  };
  (node as any).__tgStopHover = stop;
  (node as any).__tgDetachHover = detach;
  node.addEventListener("pointerenter", play);
  node.addEventListener("pointerleave", stop);
  node.addEventListener("focus", play);
  node.addEventListener("blur", stop);
  // Re-rendering while the cursor is already over the card must resume
  // playback immediately; pointerenter will not fire again.
  if (node.matches(":hover") || node.contains(document.activeElement)) play();
}

function randomSeed(): number {
  return (Math.random() * 0xFFFFFFFF) >>> 0;
}

export function hasSeeds(node: any): boolean {
  if (!node || typeof node !== "object") return false;
  for (const [key, value] of Object.entries(node)) {
    if (key === "seed") return true;
    if (hasSeeds(value)) return true;
  }
  return false;
}

export function randomizeSeeds(manifest: any): any {
  const copy = JSON.parse(JSON.stringify(manifest));
  const walk = (node: any) => {
    if (!node || typeof node !== "object") return;
    for (const key of Object.keys(node)) {
      if (key === "seed") {
        node[key] = typeof node[key] === "string"
          ? `rnd-${randomSeed()}` : randomSeed();
      } else {
        walk(node[key]);
      }
    }
  };
  walk(copy);
  return copy;
}

export function makeRandomButton(onClick: () => void): HTMLElement {
  const button = make("span", "tg-random", "🎲 randomize");
  button.setAttribute("role", "button");
  button.tabIndex = 0;
  button.title = "randomize seeds";
  const fire = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
    onClick();
  };
  button.addEventListener("click", fire);
  button.addEventListener("keydown", (event) => {
    if ((event as KeyboardEvent).key === "Enter"
        || (event as KeyboardEvent).key === " ") fire(event);
  });
  return button;
}

export function paintIdeaCard(idea: any, card: HTMLElement, canvas: HTMLCanvasElement) {
  const manifest = parseManifest(idea.source);
  const table = tableFor(manifest);
  const rendered = renderAll(manifest, table);
  const texture = rendered[Object.keys(rendered)[0]];
  if (!texture) throw new Error("manifest has no texture");
  let best = 0, bestLuma = -1;
  for (let f = 0; f < texture.frames.length; f++) {
    const data = texture.frames[f];
    let luma = 0;
    for (let i = 0; i < data.length; i += 4) {
      const rgb = table.toRgb(data[i]);
      luma += 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
    }
    if (luma > bestLuma) { bestLuma = luma; best = f; }
  }
  (card as any).__tgStopHover?.();
  drawFrame(canvas, texture, table, best);
  attachHoverPlay(card, canvas, texture, table, best);
  card.title = "hover to play · click to edit";
}

export function drawStrip(canvas: HTMLCanvasElement, table: any) {
  canvas.width = 256;
  canvas.height = 10;
  const ctx = canvas.getContext("2d")!;
  for (let i = 0; i < 256; i++) {
    ctx.fillStyle = css(table.toRgb(i));
    ctx.fillRect(i, 0, 1, 10);
  }
}

export function fmtMs(value: number): string {
  return value < 10 ? value.toFixed(1) : value.toFixed(0);
}

