// Minimal PNG encoder (RGB or RGBA, zlib built into Node). Mirrors the
// Python preview encoder from src/texgen/preview.py.

import { deflateSync } from "node:zlib";
import type { ColourTable, Rendered } from "../web/src/engine/index";

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(tag: string, data: Uint8Array): Buffer {
  const head = Buffer.alloc(8 + data.length + 4);
  head.writeUInt32BE(data.length, 0);
  head.write(tag, 4, "latin1");
  Buffer.from(data).copy(head, 8);
  head.writeUInt32BE(crc32(head.subarray(4, 8 + data.length)),
                    8 + data.length);
  return head;
}

export function encodePng(width: number, height: number,
                          rgb: Uint8Array, alpha: Uint8Array | null = null): Buffer {
  const channels = alpha ? 4 : 3;
  const stride = width * channels;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (stride + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 3;
      const dst = row + 1 + x * channels;
      raw[dst] = rgb[src];
      raw[dst + 1] = rgb[src + 1];
      raw[dst + 2] = rgb[src + 2];
      if (alpha) raw[dst + 3] = alpha[y * width + x];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = alpha ? 6 : 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", new Uint8Array(0)),
  ]);
}

export function renderedFramePng(rendered: Rendered, frame: number,
                                table: ColourTable): Buffer {
  const indices = rendered.frames[frame];
  const count = rendered.width * rendered.height;
  const rgb = new Uint8Array(count * 3);
  const alpha = rendered.alphaIndex === null ? null : new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const [r, g, b] = table.toRgb(indices[i]);
    rgb[i * 3] = r;
    rgb[i * 3 + 1] = g;
    rgb[i * 3 + 2] = b;
    if (alpha) alpha[i] = indices[i] === rendered.alphaIndex ? 0 : 255;
  }
  return encodePng(rendered.width, rendered.height, rgb, alpha);
}
