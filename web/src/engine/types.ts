// Manifest types. These mirror src/texgen/model.py exactly; `texgen schema`
// is the source of truth and this file is kept in step with it.

export type RGB = [number, number, number];
export type Rect = [number, number, number, number];
export type Point = [number, number];

export type ShapeKind = "whole" | "rect" | "chamfer" | "round" | "polygon" | "mask";
export type FillKind = "flat" | "profile" | "brushed" | "plasma" | "none";
export type BorderStyle = "raised" | "inset" | "none";
export type ContentKind =
  | "none" | "text" | "glyphs" | "wave" | "bars" | "chart" | "keys"
  | "fire" | "static" | "broken" | "crest" | "window" | "camera" | "plasma";

export interface Shape {
  kind: ShapeKind;
  rect?: Rect;
  corner?: number;
  radius?: number;
  points?: Point[];
  rects?: Rect[];
  inset?: number;
}

export interface Fill {
  kind: FillKind;
  colour?: RGB;
  colour2?: RGB;
  stops?: [number, RGB][];
  brushed?: number;
  scale?: number;
  speed?: number;
  seed?: number;
}

export interface Border {
  width?: number;
  style?: BorderStyle;
  colour?: RGB;
  highlight?: RGB;
  shadow?: RGB;
  clip?: Rect;
}

/** A coloured distance band inside (`in`) or outside (`out`) a shape. */
export interface Trim {
  side?: "in" | "out";
  size?: number;
  colour?: RGB;
  style?: BorderStyle;
  highlight?: RGB;
  shadow?: RGB;
}

export interface Content {
  kind: ContentKind;
  ink?: RGB;
  ink2?: RGB;
  lines?: string[];
  speed?: number;
  scale?: number;
  rows?: number | null;
  decay?: boolean;
  darken?: number;
}

export interface Paint {
  shape: Shape;
  fill?: Fill;
  border?: Border | null;
  // distance bands applied after the border, in list order
  trim?: Trim[];
  content?: Content | null;
  clip?: Shape | null;
}

export type Op =
  | { paint: Paint }
  | { bevel: { strength?: number; clamp?: number; gap?: number } }
  | { lines: { width?: number; shade?: number; shade_dark?: number } }
  | { grain: { amount?: number; clean_above?: number } }
  | { alpha: { index?: number; rects?: Rect[] } };

export interface Texture {
  name: string;
  frames?: number;
  seed?: string | null;
  width?: number | null;
  height?: number | null;
  alpha_index?: number | null;
  guides?: [number, number, number, number][];
  ops?: Op[];
  // per-frame override op lists: a frame present here renders from its own
  // list instead of `ops` (copy-on-write; absent = fully procedural)
  frame_ops?: Record<string, Op[]>;
  // per-frame single-op overrides: frame -> { op index: replacement op };
  // applied on top of `ops` when the frame has no full frame_ops entry
  frame_patches?: Record<string, Record<string, Op>>;
}

export interface Manifest {
  version: number;
  name: string;
  canvas: { width: number; height: number };
  palette: { file?: string; bits?: number; colours?: RGB[] };
  textures: Record<string, Texture>;
}

export interface Rendered {
  name: string;
  width: number;
  height: number;
  alphaIndex: number | null;
  frames: Uint8Array[];
}
