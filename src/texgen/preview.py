"""PNG output. Pillow is optional; rendering itself does not need it."""

from __future__ import annotations

import struct
import zlib


def _png(width: int, height: int, rgb: bytes, alpha: bytes | None = None,
         metadata: dict[str, str] | None = None) -> bytes:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))

    colour_type = 6 if alpha is not None else 2
    if alpha is not None:
        pixels = bytearray()
        for i in range(width * height):
            pixels += bytes((rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], alpha[i]))
    else:
        pixels = bytearray(rgb)
    raw = b"".join(b"\x00" + bytes(pixels[y * width * (4 if alpha is not None else 3):
                                         (y + 1) * width * (4 if alpha is not None else 3)])
                   for y in range(height))
    text = b""
    for key in sorted(metadata or {}):
        value = metadata[key]
        text += chunk(b"tEXt", key.encode("latin-1") + b"\x00"
                      + value.encode("latin-1", "replace"))
    return (b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, colour_type, 0, 0, 0))
            + text
            + chunk(b"IDAT", zlib.compress(bytes(raw), 9))
            + chunk(b"IEND", b""))


def frames_to_png(rendered, frame: int, table, metadata: bool = True) -> bytes:
    indices = rendered.frames[frame]
    rgb = bytearray()
    alpha = bytearray()
    transparent = rendered.alpha_index
    for value in indices:
        r, g, b = table.to_rgb(value)
        rgb += bytes((r, g, b))
        alpha.append(0 if value == transparent else 255)
    info = getattr(rendered, "metadata", None) if metadata else None
    if transparent is not None:
        return _png(rendered.width, rendered.height, bytes(rgb), bytes(alpha),
                    info)
    return _png(rendered.width, rendered.height, bytes(rgb), metadata=info)


def sheet(pngs: list[bytes]) -> bytes:
    return b"".join(pngs)
