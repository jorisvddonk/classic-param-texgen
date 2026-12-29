"""Content generators: what a screen shows.

Each generator paints into a field that is already clipped to the screen's
shape mask, inside the shape's box. Nothing here knows about slots or games;
the manifest picks a kind and its parameters.
"""

from __future__ import annotations

import math

from ..field import Field, luma, mix, rnd, wave
from ..model import RGB, Content, FontDef, Rect
from ..shapes import decode_bits

FONT = {
    "A": "01110 10001 10001 11111 10001 10001 10001",
    "B": "11110 10001 10001 11110 10001 10001 11110",
    "C": "01110 10001 10000 10000 10000 10001 01110",
    "D": "11110 10001 10001 10001 10001 10001 11110",
    "E": "11111 10000 10000 11110 10000 10000 11111",
    "F": "11111 10000 10000 11110 10000 10000 10000",
    "G": "01110 10001 10000 10111 10001 10001 01111",
    "H": "10001 10001 10001 11111 10001 10001 10001",
    "I": "11111 00100 00100 00100 00100 00100 11111",
    "J": "00111 00010 00010 00010 00010 10010 01100",
    "K": "10001 10010 10100 11000 10100 10010 10001",
    "L": "10000 10000 10000 10000 10000 10000 11111",
    "M": "10001 11011 10101 10101 10001 10001 10001",
    "N": "10001 11001 10101 10011 10001 10001 10001",
    "O": "01110 10001 10001 10001 10001 10001 01110",
    "P": "11110 10001 10001 11110 10000 10000 10000",
    "Q": "01110 10001 10001 10001 10101 10010 01101",
    "R": "11110 10001 10001 11110 10100 10010 10001",
    "S": "01111 10000 10000 01110 00001 00001 11110",
    "T": "11111 00100 00100 00100 00100 00100 00100",
    "U": "10001 10001 10001 10001 10001 10001 01110",
    "V": "10001 10001 10001 10001 10001 01010 00100",
    "W": "10001 10001 10001 10101 10101 11011 10001",
    "X": "10001 10001 01010 00100 01010 10001 10001",
    "Y": "10001 10001 01010 00100 00100 00100 00100",
    "Z": "11111 00001 00010 00100 01000 10000 11111",
    "0": "01110 10001 10011 10101 11001 10001 01110",
    "1": "00100 01100 00100 00100 00100 00100 01110",
    "2": "01110 10001 00001 00010 00100 01000 11111",
    "3": "11111 00010 00100 00010 00001 10001 01110",
    "4": "00010 00110 01010 10010 11111 00010 00010",
    "5": "11111 10000 11110 00001 00001 10001 01110",
    "6": "00110 01000 10000 11110 10001 10001 01110",
    "7": "11111 00001 00010 00100 01000 01000 01000",
    "8": "01110 10001 10001 01110 10001 10001 01110",
    "9": "01110 10001 10001 01111 00001 00010 01100",
    "-": "00000 00000 00000 11111 00000 00000 00000",
    ":": "00000 01100 01100 00000 01100 01100 00000",
    "!": "00100 00100 00100 00100 00100 00000 00100",
    ".": "00000 00000 00000 00000 00000 01100 01100",
    " ": "00000 00000 00000 00000 00000 00000 00000",
}


def darken(field: Field, box: Rect, amount: float) -> None:
    x0, y0, x1, y1 = box
    for y in range(y0, y1):
        for x in range(x0, x1):
            rgb = field.get(x, y)
            field.set(x, y, [rgb[0] * (1 - amount), rgb[1] * (1 - amount),
                             rgb[2] * (1 - amount)])


def text(field: Field, x: int, y: int, value: str, rgb, scale: int = 1,
         clip: Rect | None = None, advance: int = 6) -> int:
    cursor = x
    shade = (rgb[0] * 0.15, rgb[1] * 0.15, rgb[2] * 0.15)
    for ch in value.upper():
        rows = FONT.get(ch, FONT[" "]).split()
        # shadow pass, then ink pass, per glyph: a glyph's ink must sit on top
        # of its own shadow but not of the next glyph's
        for gy, row in enumerate(rows):
            for gx, bit in enumerate(row):
                if bit != "1":
                    continue
                for sy in range(scale):
                    for sx in range(scale):
                        px = cursor + gx * scale + sx
                        py = y + gy * scale + sy
                        if clip and not (clip[0] <= px < clip[2] and clip[1] <= py < clip[3]):
                            continue
                        field.set(px + 1, py + 1, shade)
        for gy, row in enumerate(rows):
            for gx, bit in enumerate(row):
                if bit != "1":
                    continue
                for sy in range(scale):
                    for sx in range(scale):
                        px = cursor + gx * scale + sx
                        py = y + gy * scale + sy
                        if clip and not (clip[0] <= px < clip[2] and clip[1] <= py < clip[3]):
                            continue
                        field.set(px, py, rgb)
        cursor += advance * scale
    return cursor - x


def text_centre(field: Field, cx: int, y: int, value: str, rgb, scale: int = 1,
                clip: Rect | None = None, advance: int = 6) -> None:
    text(field, int(cx - (len(value) * advance * scale - scale) / 2), y, value,
         rgb, scale, clip, advance)


def glyphs(field: Field, x0: int, y0: int, cols: int, rows: int, cw: int, ch: int,
           rgb, seed: int, scroll: int = 0, sparse: float = 0.0) -> None:
    dim = mix(rgb, (0, 0, 0), 0.55)
    for row in range(rows):
        for col in range(cols):
            key = seed * 977 + row * 131 + col * 17
            if rnd(key, 3) < sparse:
                continue
            gx = x0 + col * cw + (scroll % cw if cw else 0)
            gy = y0 + row * ch
            for s in range(3 + int(rnd(key, 1) * 2)):
                lx = int(rnd(key, s * 7 + 2) * max(1, cw - 3))
                ly = int(rnd(key, s * 7 + 3) * max(1, ch - 2))
                for i in range(1 + int(rnd(key, s * 7 + 4) * 2)):
                    field.set(gx + lx + i, gy + ly,
                              rgb if rnd(key, s * 7 + i) > 0.35 else dim)
                if rnd(key, s * 7 + 5) > 0.6:
                    field.set(gx + lx, gy + ly + 1, dim)


def bars(field: Field, x0: int, y0: int, x1: int, y1: int, rgb, seed: int,
         phase: float) -> None:
    n = max(4, (x1 - x0) // 4)
    slot = (x1 - x0) / n
    for i in range(n):
        height = 0.22 + 0.68 * abs(math.sin(i * 1.9 + phase * 4 + seed % 13))
        top = int(y1 - (y1 - y0) * height)
        bx0 = int(x0 + i * slot)
        bx1 = max(bx0 + 1, int(x0 + (i + 1) * slot) - 1)
        field.rect(bx0, top, bx1, y1, rgb)
        field.rect(bx0, top, bx1, top + 1, mix(rgb, (255, 255, 255), 0.55))


def static(field: Field, box: Rect, seed: int, amount: float) -> None:
    if amount <= 0:
        return
    levels = [(6, 6, 8), (16, 17, 19), (28, 29, 31), (40, 41, 43)]
    x0, y0, x1, y1 = box
    for y in range(y0, y1):
        for x in range(x0, x1):
            if rnd(seed + x * 13, y * 7) < amount:
                field.set(x, y, levels[int(rnd(seed + y, x) * 3.99)])


def fire(field: Field, box: Rect, seed: int, phase: float) -> None:
    x0, y0, x1, y1 = box
    for x in range(x0, x1):
        u = (x - x0) / max(1, x1 - x0)
        h = 0.25 + 0.7 * (0.5 + 0.5 * math.sin(u * 11 + phase * 7 + seed % 5)) \
            * (0.6 + 0.4 * rnd(seed, x))
        top = int(y1 - (y1 - y0) * h)
        for y in range(top, y1):
            f = (y - top) / max(1, y1 - top)
            rgb = mix((255, 232, 150), (255, 120, 20), f / 0.25) if f < 0.25 \
                else mix((255, 120, 20), (120, 12, 6), (f - 0.25) / 0.75)
            field.set(x, y, rgb)


def waveform(field: Field, box: Rect, rgb, seed: int, phase: float) -> None:
    x0, y0, x1, y1 = box
    mid = (y0 + y1) / 2
    amp = (y1 - y0) / 2 - 1
    prev = None
    for x in range(x0, x1):
        u = (x - x0) / max(1, x1 - x0)
        y = int(mid + wave(u, phase, seed) * amp)
        if prev is not None:
            field.line(prev[0], prev[1], x, y, rgb)
            if abs(y - prev[1]) > 2:
                for yy in range(min(y, prev[1]), max(y, prev[1])):
                    field.set(x, yy, rgb)
        field.set(x, y, mix(rgb, (255, 255, 255), 0.35))
        prev = (x, y)


def _bitmap_text(field: Field, content: Content, font: FontDef,
                 x0: int, y0: int, x1: int, y1: int, ink: RGB) -> None:
    """Render custom bitmap-font lines from a left-to-right glyph sheet."""
    widths = font.widths
    sheet_w = sum(max(0, w) for w in widths)
    sheet = decode_bits(font.bits, max(1, sheet_w), max(1, font.height))
    offsets = []
    cursor = 0
    for w in widths:
        offsets.append(cursor)
        cursor += max(0, w)
    scale = max(1, int(content.text_scale))
    spacing = max(0, int(font.spacing))
    gap = max(0, int(content.text_gap)) * scale
    line_h = max(1, font.height) * scale
    lines = content.lines
    block_h = (len(lines) * line_h + max(0, len(lines) - 1) * gap
               if lines else 0)
    y = y0 if content.valign == "top" else y0 + (y1 - y0 - block_h) // 2
    shade = (ink[0] * 0.15, ink[1] * 0.15, ink[2] * 0.15)
    for line in lines:
        codes = []
        line_w = 0
        for ch in line:
            index = ord(ch) - font.first_char
            if 0 <= index < len(widths) and widths[index] > 0:
                codes.append((index, widths[index]))
                line_w += (widths[index] + spacing) * scale
        x = x0 + (x1 - x0 - line_w) // 2
        for index, gw in codes:
            ox = offsets[index]
            if content.shadow:
                for gy in range(font.height):
                    for gx in range(gw):
                        if not sheet[gy * sheet_w + ox + gx]:
                            continue
                        for sy in range(scale):
                            for sx in range(scale):
                                field.set(x + gx * scale + sx + 1,
                                          y + gy * scale + sy + 1, shade)
            for gy in range(font.height):
                for gx in range(gw):
                    if not sheet[gy * sheet_w + ox + gx]:
                        continue
                    for sy in range(scale):
                        for sx in range(scale):
                            field.set(x + gx * scale + sx,
                                      y + gy * scale + sy, ink)
            x += (gw + spacing) * scale
        y += line_h + gap


def paint(field: Field, content: Content, box: Rect, frame: int, frames: int,
          seed: int, fonts: dict[str, FontDef] | None = None) -> None:
    kind = content.kind
    if kind == "none":
        return
    x0, y0, x1, y1 = box
    w, h = max(1, x1 - x0), max(1, y1 - y0)
    t = frame / (frames - 1) if frames > 1 else 0.5
    speed = max(0.0, content.speed)
    ink: RGB = content.ink
    ink2: RGB = content.ink2

    if kind == "text":
        if content.font:
            if content.plate:
                field.rect(x0, y0, x1, y1, (10, 10, 9))
            font = (fonts or {}).get(content.font)
            if font is None:
                raise ValueError(f"unknown font {content.font!r}")
            _bitmap_text(field, content, font, x0, y0, x1, y1, ink)
            if content.decay:
                static(field, box, seed + frame * 91,
                       max(0.0, min(1.0, (t - 0.45) / 0.45)))
            return
        if content.plate:
            field.rect(x0, y0, x1, y1, (10, 10, 9))
        y = y0 + (h - len(content.lines) * 9) // 2
        if content.valign == "top":
            y = y0
        for line in content.lines:
            advance = 6 if len(line) * 6 - 1 <= w else 5
            text_centre(field, (x0 + x1) // 2, y, line, ink, clip=box,
                        advance=advance)
            y += 9
        if content.decay:
            static(field, box, seed + frame * 91,
                   max(0.0, min(1.0, (t - 0.45) / 0.45)))
        return

    if kind == "glyphs":
        field.rect(x0, y0, x1, y1, (7, 8, 9))
        rows = content.rows or max(1, (h - 4) // 8)
        glyphs(field, x0 + 2, y0 + 3, max(1, (w - 4) // 6), rows, 6,
               max(6, h // max(1, rows)), ink, seed, int(t * w / 3 * speed))
        return

    if kind == "wave":
        field.rect(x0, y0, x1, y1, (7, 8, 9))
        waveform(field, (x0 + 2, y0 + 3, x1 - 2, y1 - 7), ink, seed, t * speed)
        glyphs(field, x0 + 2, y1 - 8, max(1, w // 6), 1, 6, 7, content.ink2,
               seed + 3, int(t * 6 * speed))
        return

    if kind == "bars":
        field.rect(x0, y0, x1, y1, (7, 8, 9))
        inset = max(2, int(w * 0.22))
        bars(field, x0 + inset, y0 + int(h * 0.38), x1 - inset,
             y0 + int(h * 0.74), ink, seed, t)
        return

    if kind == "chart":
        field.rect(x0, y0, x1, y1, (7, 8, 9))
        top = y0 + int(h * 0.62)
        bars(field, x0 + 3, y0 + int(h * 0.38), x0 + int(w * 0.60), top,
             ink, seed, t)
        dx = x0 + int(w * 0.72)
        dy = y0 + int(h * 0.34)
        bulb = mix(ink, (255, 255, 255), 0.35)
        field.disc(dx, dy, 2.4, bulb)
        field.disc(dx, dy - 1, 1.2, mix(bulb, (255, 255, 255), 0.6))
        field.rect(dx - 1, dy + 2, dx + 1, dy + 7, mix(ink, (0, 0, 0), 0.35))
        glyphs(field, x0 + 2, top + 3, max(1, (w - 4) // 6),
               max(1, (y1 - top - 4) // 7), 6, 7, content.ink2, seed + 5,
               int(t * 6))
        return

    if kind == "keys":
        field.rect(x0, y0, x1, y1, (26, 8, 8))
        rows = 2
        key_h = max(4, h // rows - 1)
        for row in range(rows):
            y = y0 + row * (key_h + 1)
            for col in range(max(1, w // 6)):
                x = x0 + 1 + col * 6
                field.rect(x, y, x + 4, min(y1, y + key_h), (86, 16, 12))
                field.rect(x, y, x + 4, min(y1, y + 2), (150, 30, 20))
        return

    if kind == "fire":
        field.rect(x0, y0, x1, y1, (34, 6, 6))
        glyphs(field, x0 + 2, y0 + 2, max(1, w // 6), max(1, h // 10), 6, 7,
               (230, 40, 30), seed, int(t * 6), 0.3)
        fire(field, (x0, max(y0, y1 - h // 2), x1, y1), seed, t * 2)
        return

    if kind == "static":
        static(field, box, seed + frame * 37, 0.55)
        return

    if kind == "broken":
        field.rect(x0, y0, x1, y1, (8, 8, 9))
        glyphs(field, x0 + 2, y0 + 2, max(1, w // 6), max(1, h // 9), 6, 8,
               ink, seed, 0, 0.6)
        static(field, box, seed, 0.10)
        hot = (255, 240, 180)
        for k in range(3):
            px = x0 + rnd(seed, k * 11 + 1) * w
            py = y0 + rnd(seed, k * 11 + 2) * h
            angle = rnd(seed, k * 11 + 3) * math.pi
            for step in range(int(w * 0.8)):
                angle += (rnd(seed, k * 100 + step) - 0.5) * 0.8
                nx, ny = px + math.cos(angle) * 1.4, py + math.sin(angle) * 1.4
                if not (x0 <= nx < x1 and y0 <= ny < y1):
                    break
                field.line(int(px), int(py), int(nx), int(ny), (24, 22, 18))
                field.set(int(nx), int(ny), hot)
                px, py = nx, ny
        for i in range(10):
            a = 2 * math.pi * (rnd(seed, i * 3) + t * 2)
            r0 = min(w, h) * (0.10 + 0.2 * rnd(seed, i * 3 + 1))
            r1 = min(w, h) * (0.35 + 0.3 * rnd(seed, i * 3 + 2))
            field.line(int((x0 + x1) / 2 + math.cos(a) * r0),
                       int((y0 + y1) / 2 + math.sin(a) * r0),
                       int((x0 + x1) / 2 + math.cos(a) * r1),
                       int((y0 + y1) / 2 + math.sin(a) * r1), (250, 220, 120))
        field.disc((x0 + x1) / 2, (y0 + y1) / 2, 1.6, hot)
        return

    if kind == "crest":
        field.rect(x0, y0, x1, y1, (10, 11, 12))
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        r = min(w, h) * 0.36
        field.disc(cx, cy, r + 2, (150, 152, 140))
        field.disc(cx, cy, r, (26, 28, 30))
        text_centre(field, int(cx), int(cy) - 7, "--", ink, 2, clip=box)
        return

    if kind == "plasma":
        from ..fills import plasma_colour

        t = frame / (frames - 1) if frames > 1 else 0.5
        for y in range(y0, y1):
            for x in range(x0, x1):
                u = (x - x0) / w * 6.28 * max(0.01, content.scale)
                v = (y - y0) / h * 6.28 * max(0.01, content.scale)
                field.set(x, y, mix(content.ink, content.ink2,
                                    plasma_colour(u, v, t, content.speed,
                                                  content.terms, content.freq_x,
                                                  content.freq_y, content.phase)))
        return

    if kind == "window":
        field.rect(x0, y0, x1, y1, (8, 10, 18))
        cx = (x0 + x1) / 2
        for y in range(y0, y1):
            band = 0.75 + 0.25 * math.sin(y * 0.35 - t * 8)
            for x in range(x0, x1):
                f = (1.0 - 0.55 * ((x - cx) / max(1, w / 2)) ** 2) * band
                field.set(x, y, mix((20, 30, 60), (120, 140, 165), f))
        return

    if kind == "camera":
        for y in range(y0, y1):
            f = 1.0 - (y - y0) / max(1, h)
            field.rect(x0, y, x1, y + 1, mix((8, 2, 4), (26, 4, 4), f * 0.8))
        for y in range(y0, y1, 3):
            field.rect(x0, y, x1, y + 1, (5, 1, 2))
        cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0 + 1
        angle = t * 2 * math.pi
        hull, hull_hi = (96, 20, 22), (150, 44, 40)
        body = w * (0.16 + 0.20 * abs(math.cos(angle)))
        ry = h * 0.30
        for y in range(int(cy - ry), int(cy + ry) + 1):
            f = (y - (cy - ry)) / max(1, 2 * ry)
            half = body * math.sqrt(max(0.0, 1.0 - (2 * f - 1) ** 2))
            field.rect(int(cx - half), y, int(cx + half), y + 1, hull)
            field.rect(int(cx - half), y, int(cx - half) + 2, y + 1, hull_hi)
        for y in range(int(cy - ry - h * 0.18), int(cy - ry)):
            f = (y - (cy - ry - h * 0.18)) / max(1, h * 0.18)
            half = (w * 0.10) * math.sqrt(max(0.0, 1.0 - (1 - f) ** 2))
            field.rect(int(cx - half), y, int(cx + half), y + 1, hull_hi)
        for side in (-1, 1):
            px = cx + side * body
            field.disc(px, cy + 3, 2.4, (44, 8, 9))
            field.disc(px, cy + 3, 1.2, (240, 190, 120))
        ex = 3 * math.cos(angle)
        for side in (-1, 1):
            field.disc(cx + ex + side * 2.5, cy + 1, 1.4, (250, 230, 180))
        return

    # ------------------------------------------------------------- animations
    ink_dim = mix(ink, (0, 0, 0), 0.62)
    cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0

    if kind == "rain":
        field.rect(x0, y0, x1, y1, (5, 7, 10))
        for col in range(x0 + 2, x1, 6):
            phase = (t * speed * (0.6 + rnd(seed, col) * 1.4)
                     + rnd(seed, col + 1)) % 1.0
            head = y0 + int(phase * (h + 10)) - 5
            for k in range(7):
                y = head - k * 3
                if y0 <= y < y1:
                    field.set(col, y, ink if k == 0 else ink_dim)
        return

    if kind == "warp":
        field.rect(x0, y0, x1, y1, (4, 6, 12))
        maxr = min(w, h) * 0.55
        for i in range(80):
            a = 6.283185307179586 * rnd(seed, i)
            r = ((rnd(seed, i + 100) + t * speed * (0.3 + rnd(seed, i + 200)))
                 * maxr) % maxr
            for k in range(3):
                rr = r - k * 2
                if rr > 0:
                    field.set(int(cx + math.cos(a) * rr),
                              int(cy + math.sin(a) * rr),
                              ink if k == 0 else ink_dim)
        return

    if kind == "orbit":
        field.rect(x0, y0, x1, y1, (6, 8, 10))
        for i in range(7):
            a = t * 6.283185307179586 * speed + i * 6.283185307179586 / 7
            radius = min(w, h) * (0.12 + 0.18 * ((i % 3) + 1) / 3)
            field.disc(cx + math.cos(a) * radius, cy + math.sin(a) * radius,
                       1.8 if i % 2 else 2.6, ink if i % 2 else ink2)
        return

    if kind == "pulse":
        field.rect(x0, y0, x1, y1, (6, 8, 10))
        for i in range(3):
            phase = (t * speed + i / 3) % 1.0
            radius = phase * min(w, h) * 0.55
            for a in range(0, 360, 8):
                field.set(int(cx + math.cos(math.radians(a)) * radius),
                          int(cy + math.sin(math.radians(a)) * radius),
                          mix(ink2, ink, (i / 3 + phase) % 1.0))
        return

    if kind == "heartbeat":
        field.rect(x0, y0, x1, y1, (6, 8, 10))
        for x in range(x0, x1):
            u = ((x - x0) / w + t * speed) % 1.0
            if u < 0.02:
                v = -0.35
            elif u < 0.06:
                v = 0.15
            elif u < 0.09:
                v = -0.55
            elif u < 0.12:
                v = 0.30
            else:
                v = 0.02 * math.sin(u * 100)
            y = int(cy - v * h)
            field.set(x, y, ink)
            field.set(x, y + 1, ink2)
        return

    if kind == "equalizer":
        field.rect(x0, y0, x1, y1, (6, 8, 10))
        n = max(4, content.rows or 9)
        slot = w / n
        for i in range(n):
            level = 0.18 + 0.72 * abs(math.sin(i * 1.7 + t * speed * 4 + seed % 5))
            top = int(y1 - level * h)
            bx0 = int(x0 + i * slot)
            bx1 = max(bx0 + 1, int(x0 + (i + 1) * slot) - 1)
            field.rect(bx0, top, bx1, y1, ink)
            field.rect(bx0, top, bx1, top + 2, ink2)
        return

    if kind == "matrix":
        field.rect(x0, y0, x1, y1, (4, 8, 6))
        for col in range(x0 + 1, x1, 5):
            head = y0 + int(((t * speed * 0.8 + rnd(seed, col)) * (h + 20)) % (h + 20)) - 10
            for k in range(12):
                y = head - k * 4
                if y0 <= y < y1:
                    field.set(col, y, ink if k < 2 else ink_dim)
        return

    if kind == "tunnel":
        field.rect(x0, y0, x1, y1, (6, 8, 12))
        for i in range(5):
            phase = (t * speed + i / 5) % 1.0
            inset = int(phase * min(w, h) * 0.45)
            col = mix(ink2, ink, phase)
            field.rect(x0 + inset, y0 + inset, x1 - inset, y0 + inset + 1, col)
            field.rect(x0 + inset, y1 - inset - 1, x1 - inset, y1 - inset, col)
            field.rect(x0 + inset, y0 + inset, x0 + inset + 1, y1 - inset, col)
            field.rect(x1 - inset - 1, y0 + inset, x1 - inset, y1 - inset, col)
        return

    if kind == "ripple":
        field.rect(x0, y0, x1, y1, (6, 8, 10))
        for i in range(6):
            phase = (t * speed + i / 6) % 1.0
            radius = phase * min(w, h) * 0.6
            col = mix(ink, ink2, 1.0 - phase)
            for a in range(0, 360, 10):
                field.set(int(cx + math.cos(math.radians(a)) * radius),
                          int(cy + math.sin(math.radians(a)) * radius), col)
        return

    if kind == "sparkle":
        field.rect(x0, y0, x1, y1, (6, 8, 10))
        for i in range(60):
            px = x0 + int(rnd(seed, i) * w)
            py = y0 + int(rnd(seed, i + 100) * h)
            spark = 0.5 + 0.5 * math.sin(t * 6.283185307179586 * 2 + i * 1.3)
            if spark > 0.78:
                field.disc(px, py, 0.8, ink)
            elif spark > 0.52:
                field.set(px, py, ink_dim)
        return

    if kind == "comet":
        field.rect(x0, y0, x1, y1, (5, 7, 12))
        phase = (t * speed) % 1.0
        hx = x0 + int(phase * w)
        hy = int(cy + math.sin(phase * 6.283185307179586) * h * 0.2)
        for k in range(12):
            field.set(hx - k * 2, hy - k // 3,
                      mix(ink2, ink, k / 12.0))
        field.disc(hx, hy, 1.8, ink2)
        return

    if kind == "bounce":
        field.rect(x0, y0, x1, y1, (6, 8, 10))
        px = x0 + int((t * speed % 1.0) * w)
        py = y1 - int(abs(math.sin(t * speed * 6.283185307179586 * 2)) * h * 0.8) - 2
        for k in range(6):
            field.set(px - k * 2, py, mix(ink2, ink, k / 6.0))
        field.disc(px, py, 2.0, ink)
        return

    if kind == "spin":
        field.rect(x0, y0, x1, y1, (6, 8, 10))
        radius = min(w, h) * 0.5
        for i in range(10):
            a = t * 6.283185307179586 * speed + i * 6.283185307179586 / 10
            field.line(int(cx), int(cy), int(cx + math.cos(a) * radius),
                       int(cy + math.sin(a) * radius), ink if i % 2 else ink2)
        field.disc(cx, cy, 2.4, ink2)
        return

    if kind == "marquee":
        field.rect(x0, y0, x1, y1, (6, 8, 10))
        message = " ".join(content.lines) if content.lines else "TEXGEN LIVE"
        width = len(message) * 6
        offset = int((t * speed % 1.0) * width)
        text(field, x0 - offset, int(cy) - 3, message, ink, clip=box)
        text(field, x0 - offset + width, int(cy) - 3, message, ink, clip=box)
        return

    if kind == "glitch":
        field.rect(x0, y0, x1, y1, (5, 7, 10))
        for band in range(y0, y1, 4):
            shift = int((rnd(seed + band, frame) - 0.5) * w * 0.3)
            field.rect(x0, band, x1, min(y1, band + 2),
                       mix(ink, ink2, rnd(seed + band, frame + 1)))
            for k in range(x0, x1, 7):
                if rnd(seed + band + k, frame) > 0.55:
                    field.rect(k + shift, band, k + shift + 3, min(y1, band + 2), ink)
        return

    if kind == "vortex":
        field.rect(x0, y0, x1, y1, (5, 7, 12))
        for i in range(100):
            a = i * 0.25 + t * 6.283185307179586 * speed
            r = i / 100.0 * min(w, h) * 0.55
            field.set(int(cx + math.cos(a) * r), int(cy + math.sin(a) * r),
                      mix(ink, ink2, i / 100.0))
        return

    if kind == "wavebars":
        field.rect(x0, y0, x1, y1, (6, 8, 10))
        rows = max(2, content.rows or 5)
        for r in range(rows):
            base = y0 + int((r + 0.5) * h / rows)
            for x in range(x0, x1):
                y = base + int(math.sin((x - x0) / w * 6.283185307179586 * 2
                                        + t * 6.283185307179586 * speed + r)
                               * h / rows * 0.22)
                field.set(x, y, ink if r % 2 == 0 else ink2)
        return

    if kind == "waterfall":
        field.rect(x0, y0, x1, y1, (5, 7, 10))
        for x in range(x0, x1, 2):
            phase = (rnd(seed, x) + t * speed) % 1.0
            for k in range(8):
                y = y0 + int((phase * h + k * 3) % h)
                field.set(x, y, ink if k < 2 else ink_dim)
        return

    if kind == "radar":
        field.rect(x0, y0, x1, y1, (4, 8, 6))
        for ring in (0.2, 0.35, 0.5):
            radius = min(w, h) * ring
            for a in range(0, 360, 15):
                field.set(int(cx + math.cos(math.radians(a)) * radius),
                          int(cy + math.sin(math.radians(a)) * radius), ink_dim)
        angle = t * 6.283185307179586 * speed
        for k in range(12):
            a = angle - k * 0.06
            field.line(int(cx), int(cy),
                       int(cx + math.cos(a) * min(w, h) * 0.5),
                       int(cy + math.sin(a) * min(w, h) * 0.5),
                       mix(ink2, ink, k / 12.0))
        for i in range(6):
            field.disc(cx + (rnd(seed, i) - 0.5) * w * 0.8,
                       cy + (rnd(seed, i + 10) - 0.5) * h * 0.8, 0.8, ink2)
        return

    if kind == "fireflies":
        field.rect(x0, y0, x1, y1, (4, 6, 8))
        for i in range(14):
            px = x0 + int((rnd(seed, i) + 0.25 * math.sin(t * 6.283185307179586 + i)) * w) % w
            py = y0 + int((rnd(seed, i + 20) + 0.25 * math.cos(t * 6.283185307179586 + i)) * h) % h
            field.disc(px, py, 0.9, ink if i % 2 else ink2)
        return

    # ---------------------------------------------------------------- screens
    if kind == "terminal":
        field.rect(x0, y0, x1, y1, (5, 7, 9))
        shown = content.lines or ["READY"]
        for i, line in enumerate(shown[:8]):
            text(field, x0 + 2, y0 + 3 + i * 9, line, ink, clip=box)
        if frame % 2 == 0:
            cursor_y = y0 + 3 + min(7, len(shown)) * 9
            field.rect(x0 + 2, cursor_y, x0 + 5, cursor_y + 5, ink2)
        return

    if kind == "dashboard":
        field.rect(x0, y0, x1, y1, (6, 8, 12))
        for i in range(4):
            bx = x0 + 2 + (i % 2) * (w // 2)
            by = y0 + 2 + (i // 2) * (h // 2)
            bw, bh = w // 2 - 4, h // 2 - 4
            field.rect(bx, by, bx + bw, by + 1, ink_dim)
            field.rect(bx, by, bx + 1, by + bh, ink_dim)
            level = 0.25 + 0.65 * rnd(seed, i)
            field.rect(bx + 2, by + bh - int(level * (bh - 3)), bx + bw - 2, by + bh - 1, ink2)
            text(field, bx + 3, by + 2, str(int(level * 99)), ink, clip=box)
        return

    if kind == "map":
        field.rect(x0, y0, x1, y1, (5, 8, 10))
        for gx in range(x0, x1, 8):
            field.rect(gx, y0, gx + 1, y1, ink_dim)
        for gy in range(y0, y1, 8):
            field.rect(x0, gy, x1, gy + 1, ink_dim)
        for i in range(9):
            bx = x0 + int(rnd(seed, i) * (w - 6))
            by = y0 + int(rnd(seed, i + 10) * (h - 6))
            field.rect(bx, by, bx + 5, by + 4, ink if i % 2 else ink2)
        mx = x0 + int((0.5 + 0.18 * math.sin(t * 6.283185307179586 * speed)) * w)
        my = y0 + int((0.5 + 0.18 * math.cos(t * 6.283185307179586 * speed)) * h)
        field.disc(mx, my, 2.2, ink2)
        return

    if kind == "menu":
        field.rect(x0, y0, x1, y1, (6, 8, 11))
        items = content.lines or ["START", "LOAD", "OPTIONS", "QUIT"]
        selected = int(t * speed * len(items)) % len(items)
        for i, item in enumerate(items[:8]):
            y = y0 + 3 + i * 9
            if i == selected:
                field.rect(x0 + 1, y - 1, x1 - 1, y + 7, ink2)
            text(field, x0 + 3, y, item, ink, clip=box)
        return

    if kind == "login":
        field.rect(x0, y0, x1, y1, (6, 8, 12))
        text(field, x0 + 3, y0 + 3, "USER", ink2, clip=box)
        field.rect(x0 + 3, y0 + 12, x1 - 3, y0 + 20, ink_dim)
        text(field, x0 + 5, y0 + 14, "ADMIN", ink, clip=box)
        text(field, x0 + 3, y0 + 25, "PASS", ink2, clip=box)
        field.rect(x0 + 3, y0 + 34, x1 - 3, y0 + 42, ink_dim)
        for i in range(4):
            field.disc(x0 + 6 + i * 3, y0 + 38, 0.8, ink)
        field.rect(x0 + 3, y1 - 12, x1 - 3, y1 - 5, ink2)
        text(field, x0 + 9, y1 - 10, "LOGIN", ink, clip=box)
        return

    if kind == "barcode":
        field.rect(x0, y0, x1, y1, (8, 10, 12))
        cursor = x0 + 2
        i = 0
        while cursor < x1 - 2:
            width = 1 + int(rnd(seed, i) * 3)
            if rnd(seed, i + 50) > 0.35:
                field.rect(cursor, y0 + 6, cursor + width, y1 - 6, ink)
            cursor += width + 1
            i += 1
        return

    if kind == "gauge":
        field.rect(x0, y0, x1, y1, (6, 8, 11))
        radius = min(w, h) * 0.4
        gx, gy = cx, y1 - max(3, h * 0.14)
        for a in range(180, 361, 6):
            field.set(int(gx + math.cos(math.radians(a)) * radius),
                      int(gy + math.sin(math.radians(a)) * radius), ink_dim)
        angle = math.pi + (0.1 + 0.8 * abs(math.sin(t * speed * 3))) * math.pi
        field.line(int(gx), int(gy), int(gx + math.cos(angle) * radius * 0.85),
                   int(gy + math.sin(angle) * radius * 0.85), ink)
        field.disc(gx, gy, 1.8, ink2)
        text(field, x0 + 3, y0 + 3, str(int(abs(math.sin(t * speed * 3)) * 99)), ink2, clip=box)
        return

    if kind == "score":
        field.rect(x0, y0, x1, y1, (6, 8, 11))
        value = content.lines[0] if content.lines else "1337"
        text_centre(field, int(cx), int(cy) - 6, value, ink2, 2, clip=box)
        text_centre(field, int(cx), y1 - 12, "SCORE", ink, 1, clip=box)
        return

    if kind == "compass":
        field.rect(x0, y0, x1, y1, (5, 8, 10))
        radius = min(w, h) * 0.42
        for a in range(0, 360, 10):
            field.set(int(cx + math.cos(math.radians(a)) * radius),
                      int(cy + math.sin(math.radians(a)) * radius), ink_dim)
        field.rect(int(cx - radius), int(cy), int(cx + radius) + 1, int(cy) + 1, ink_dim)
        field.rect(int(cx), int(cy - radius), int(cx) + 1, int(cy + radius) + 1, ink_dim)
        angle = t * 6.283185307179586 * speed
        field.line(int(cx), int(cy), int(cx + math.cos(angle) * radius * 0.85),
                   int(cy + math.sin(angle) * radius * 0.85), ink2)
        field.disc(cx, cy, 1.8, ink)
        return

    if kind == "scope":
        field.rect(x0, y0, x1, y1, (4, 7, 8))
        for gx in range(x0, x1, 8):
            field.rect(gx, y0, gx + 1, y1, ink_dim)
        for gy in range(y0, y1, 8):
            field.rect(x0, gy, x1, gy + 1, ink_dim)
        for x in range(x0, x1):
            y = cy + math.sin((x - x0) / w * 6.283185307179586 * 3 + t * speed * 6.283185307179586) * h * 0.3
            field.set(x, int(y), ink)
            field.set(x, int(y) + 1, ink2)
        return

    if kind == "telemetry":
        field.rect(x0, y0, x1, y1, (5, 8, 8))
        for col in range(3):
            for row in range(6):
                value = int(rnd(seed + col, row + frame) * 99)
                text(field, x0 + 2 + col * (w // 3), y0 + 3 + row * 8,
                     str(value).rjust(2, "0"), ink if col != 1 else ink2, clip=box)
        return

    if kind == "mail":
        field.rect(x0, y0, x1, y1, (7, 9, 12))
        field.rect(x0, y0, x1, y0 + 9, ink_dim)
        text(field, x0 + 3, y0 + 2, (content.lines[0] if content.lines else "INBOX"), ink2, clip=box)
        for i in range(5):
            field.rect(x0 + 3, y0 + 14 + i * 6, x0 + 3 + int(rnd(seed, i) * (w - 10)),
                       y0 + 16 + i * 6, ink)
        return

    if kind == "chat":
        field.rect(x0, y0, x1, y1, (7, 9, 12))
        for i in range(5):
            left = i % 2 == 0
            bx = x0 + 3 if left else x1 - 3 - w // 2
            by = y0 + 3 + i * 10
            field.rect(bx, by, bx + w // 2, by + 7, ink_dim)
            field.rect(bx + 1, by + 1, bx + 1 + int(rnd(seed, i) * (w // 2 - 4)),
                       by + 3, ink if left else ink2)
        return

    if kind == "sheet":
        field.rect(x0, y0, x1, y1, (8, 10, 10))
        cell = max(4, w // 8)
        for gx in range(x0, x1, cell):
            field.rect(gx, y0, gx + 1, y1, ink_dim)
        for gy in range(y0, y1, cell // 2):
            field.rect(x0, gy, x1, gy + 1, ink_dim)
        for i in range(10):
            bx = x0 + (int(rnd(seed, i) * 7) + 1) * cell
            by = y0 + (int(rnd(seed, i + 9) * 9) + 1) * (cell // 2)
            field.rect(bx + 1, by + 1, bx + cell - 1, by + cell // 2 - 1, ink2)
        return

    if kind == "media":
        field.rect(x0, y0, x1, y1, (6, 8, 12))
        text(field, x0 + 4, int(cy) - 6, ">", ink2, 2, clip=box)
        field.rect(x0 + 3, y1 - 12, x1 - 3, y1 - 9, ink_dim)
        field.rect(x0 + 3, y1 - 12, x0 + 3 + int((0.2 + 0.6 * abs(math.sin(t * speed * 2))) * (w - 6)),
                   y1 - 9, ink2)
        for i in range(16):
            level = 0.2 + 0.7 * abs(math.sin(i * 1.3 + t * speed * 4))
            bx = x0 + 3 + int(i * (w - 6) / 16)
            field.rect(bx, y1 - 9 - int(level * 8), bx + 2, y1 - 9, ink)
        return

    if kind == "settings":
        field.rect(x0, y0, x1, y1, (6, 8, 11))
        for i in range(4):
            y = y0 + 4 + i * 10
            text(field, x0 + 3, y, ["AUDIO", "VIDEO", "INPUT", "NET"][i], ink, clip=box)
            on = i % 2 == 0
            field.rect(x1 - 18, y, x1 - 5, y + 6, ink2 if on else ink_dim)
            field.disc(x1 - 9 if on else x1 - 14, y + 3, 2.2, ink)
        return

    if kind == "status":
        field.rect(x0, y0, x1, y1, (5, 8, 9))
        for i in range(4):
            y = y0 + 4 + i * 10
            on = rnd(seed, i + frame) > 0.3
            field.disc(x0 + 5, y + 2, 2.0, ink2 if on else ink_dim)
            text(field, x0 + 10, y, ["POWER", "LINK", "CORE", "ARM"][i], ink, clip=box)
        return

    if kind == "countdown":
        field.rect(x0, y0, x1, y1, (6, 8, 12))
        value = content.lines[0] if content.lines else str(max(0, 9 - int(t * speed * 10)))
        text_centre(field, int(cx), int(cy) - 9, value, ink2, 3, clip=box)
        text_centre(field, int(cx), y1 - 11, "T-MINUS", ink, clip=box)
        return

    if kind == "progress":
        field.rect(x0, y0, x1, y1, (6, 8, 11))
        for i in range(3):
            y = y0 + 5 + i * 11
            text(field, x0 + 2, y - 1, ["CPU", "MEM", "DSK"][i], ink, clip=box)
            field.rect(x0 + 16, y, x1 - 3, y + 4, ink_dim)
            level = 0.15 + 0.8 * abs(math.sin(seed + i + t * speed * 3))
            field.rect(x0 + 16, y, x0 + 16 + int(level * (w - 20)), y + 4, ink2)
        return

    if kind == "keypad":
        field.rect(x0, y0, x1, y1, (7, 9, 12))
        keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"]
        for i, key in enumerate(keys):
            col, row = i % 3, i // 3
            bx = x0 + 2 + col * (w // 3)
            by = y0 + 2 + row * (h // 4)
            field.rect(bx, by, bx + w // 3 - 2, by + h // 4 - 2, ink_dim)
            text(field, bx + 3, by + 2, key, ink, clip=box)
        return

    # ------------------------------------------------ hazard / guidance ----
    if kind == "paletteBars":
        field.rect(x0, y0, x1, y1, (8, 10, 14))
        width = max(2, w // 9)
        offset = int(t * speed * 20)
        for x in range(x0, x1):
            band = ((x - x0 + offset) // width) % 3
            col = [ink, ink2, mix(ink, ink2, 0.5)][band]
            field.rect(x, y0, x + 1, y1, col)
        return

    if kind == "paletteChase":
        field.rect(x0, y0, x1, y1, (5, 8, 10))
        n = 28
        for i in range(n):
            along = int(((i / n + t * speed) % 1.0) * (2 * (w + h)))
            if along < w:
                px, py = x0 + along, y0 + 2
            elif along < w + h:
                px, py = x1 - 2, y0 + (along - w)
            elif along < 2 * w + h:
                px, py = x1 - (along - w - h), y1 - 2
            else:
                px, py = x0 + 2, y1 - (along - 2 * w - h)
            col = [ink, ink2, mix(ink, ink2, 0.5)][(i + int(t * speed * 12)) % 3]
            field.disc(px, py, 1.8, col)
        return

    if kind == "colorRings":
        field.rect(x0, y0, x1, y1, (6, 8, 12))
        phase = int(t * speed * 14)
        for r in range(2, int(min(w, h) / 2), 3):
            col = ink if ((r + phase) // 3) % 2 == 0 else ink2
            for a in range(0, 360, 12):
                field.set(int(cx + math.cos(math.radians(a)) * r),
                          int(cy + math.sin(math.radians(a)) * r), col)
        return

    if kind == "shiftGrid":
        field.rect(x0, y0, x1, y1, (6, 8, 12))
        cell = 8
        phase = int(t * speed * 8)
        for gy in range(y0, y1, cell):
            for gx in range(x0, x1, cell):
                idx = ((gx // cell + gy // cell + phase) % 3)
                col = [ink, ink2, mix(ink, ink2, 0.5)][idx]
                field.rect(gx + 1, gy + 1, min(x1, gx + cell - 1),
                           min(y1, gy + cell - 1), col)
        return

    if kind == "hueSpiral":
        field.rect(x0, y0, x1, y1, (6, 8, 12))
        phase = t * speed * 6.283185307179586
        for i in range(140):
            a = i * 0.22 + phase
            r = i / 140.0 * min(w, h) * 0.55
            col = [ink, ink2, mix(ink, ink2, 0.5)][i % 3]
            field.disc(cx + math.cos(a) * r, cy + math.sin(a) * r, 0.9, col)
        return

    if kind == "paletteWipe":
        field.rect(x0, y0, x1, y1, (6, 8, 12))
        phase = int(t * speed * w)
        for x in range(x0, x1):
            band = ((x - x0 + phase) // max(2, w // 8)) % 3
            field.rect(x, y0, x + 1, y1,
                       [ink, ink2, mix(ink, ink2, 0.5)][band])
        return

    if kind == "chevronWipe":
        field.rect(x0, y0, x1, y1, (5, 8, 12))
        for k in range(7):
            x = x0 + int(((t * speed + k / 7) % 1.0) * (w + 20)) - 10
            field.line(x, y0, x + 24, int(cy), ink)
            field.line(x + 24, int(cy), x, y1, ink2)
        return

    if kind == "groundLights":
        field.rect(x0, y0, x1, y1, (4, 8, 10))
        for i in range(9):
            phase = (t * speed + i / 9) % 1.0
            y = y1 - int(phase * h)
            spread = 0.08 + phase * 0.38
            for side in (-1, 1):
                field.disc(cx + side * w * spread, y, 1.7,
                           ink if i % 2 else ink2)
        return

    if kind == "dangerStrobe":
        field.rect(x0, y0, x1, y1, (18, 4, 4))
        phase = int(t * speed * 4) % 2
        for y in range(y0, y1, 8):
            if (y // 8 + phase) % 2 == 0:
                field.rect(x0, y, x1, y + 4, ink if phase else ink2)
        text_centre(field, int(cx), int(cy) - 3, "DANGER", ink2, 1, box)
        return

    if kind == "exitArrow":
        field.rect(x0, y0, x1, y1, (4, 10, 8))
        pulse = int(2 + 2 * abs(math.sin(t * speed * 3.141592653589793)))
        tip = x1 - 8
        for offset in range(0, pulse * 3, 3):
            yy = int(cy) + offset - pulse
            field.line(x0 + 8, yy, tip - 10, yy, ink)
            field.line(tip - 10, yy - 8, tip, yy, ink2)
            field.line(tip, yy, tip - 10, yy + 8, ink2)
        text_centre(field, int(cx), y1 - 12, "EXIT", ink2, 1, box)
        return

    if kind == "runway":
        field.rect(x0, y0, x1, y1, (5, 8, 10))
        scroll = int(t * speed * 48) % 12
        for i in range(-1, h // 12 + 2):
            y = y0 + i * 12 + scroll
            if y0 <= y < y1:
                field.rect(int(cx) - 1, y, int(cx) + 2, min(y1, y + 6), ink)
        for i in range(-1, h // 12 + 2):
            y = y0 + i * 12 + scroll
            for side in (-1, 1):
                field.disc(cx + side * w * 0.30, y, 1.2, ink2)
        return

    if kind == "beacon":
        field.rect(x0, y0, x1, y1, (4, 6, 12))
        angle = t * speed * 6.283185307179586
        for k in range(4):
            a = angle - k * 0.05
            field.line(int(cx), int(cy), int(cx + math.cos(a) * w * 0.55),
                       int(cy + math.sin(a) * h * 0.55),
                       mix(ink2, ink, k / 4.0))
        field.disc(cx, cy, 2.6, ink)
        return

    if kind == "chaseLights":
        field.rect(x0, y0, x1, y1, (4, 8, 10))
        n = 24
        for i in range(n):
            phase = (i / n + t * speed) % 1.0
            along = int(phase * (2 * (w + h)))
            if along < w:
                px, py = x0 + along, y0 + 2
            elif along < w + h:
                px, py = x1 - 2, y0 + (along - w)
            elif along < 2 * w + h:
                px, py = x1 - (along - w - h), y1 - 2
            else:
                px, py = x0 + 2, y1 - (along - 2 * w - h)
            field.disc(px, py, 1.4, ink if along % 12 < 6 else ink2)
        return

    if kind == "warningTriangles":
        field.rect(x0, y0, x1, y1, (20, 12, 2))
        scroll = int(t * speed * 34)
        for i in range(5):
            x = x0 + ((i * 18 - scroll) % (w + 18)) - 9
            field.line(x, y0 + 4, x + 8, y0 + 20, ink)
            field.line(x + 8, y0 + 20, x + 16, y0 + 4, ink)
            field.line(x + 16, y0 + 4, x, y0 + 4, ink2)
        for y in range(y0 + 28, y1, 8):
            field.rect(x0, y, x1, y + 2, ink2)
        return

    if kind == "ladderLights":
        field.rect(x0, y0, x1, y1, (4, 6, 10))
        n = max(4, content.rows or 8)
        for i in range(n):
            y = y0 + int((i + 0.5) * h / n)
            on = abs(math.sin(i * 0.9 + t * speed * 4))
            col = ink if on > 0.55 else ink2
            field.rect(x0 + 4, y, x1 - 4, y + 2, col)
            field.disc(x0 + 4, y + 1, 1.2, col)
            field.disc(x1 - 5, y + 1, 1.2, col)
        return

    if kind == "hazardTape":
        field.rect(x0, y0, x1, y1, (24, 18, 4))
        offset = int(t * speed * 32)
        for y in range(y0, y1):
            for x in range(x0, x1):
                if (x + y + offset) % 12 < 6:
                    field.set(x, y, ink)
        return

    if kind == "scanGate":
        field.rect(x0, y0, x1, y1, (4, 8, 10))
        y = y0 + int((t * speed % 1.0) * h)
        field.rect(x0, y, x1, y + 2, ink)
        field.rect(x0, max(y0, y - 4), x1, y, ink2)
        field.rect(x0, y + 2, x1, min(y1, y + 5), ink2)
        return

    if kind == "laneMarkers":
        field.rect(x0, y0, x1, y1, (6, 8, 10))
        scroll = int(t * speed * 28) % 14
        for lane in (0.33, 0.66):
            x = x0 + int(w * lane)
            for i in range(-1, h // 14 + 2):
                y = y0 + i * 14 + scroll
                if y0 <= y < y1:
                    field.rect(x, y, x + 2, min(y1, y + 7), ink)
        return

    if kind == "siren":
        phase = int(t * speed * 4) % 2
        field.rect(x0, y0, int(cx), y1, ink if phase else (16, 4, 6))
        field.rect(int(cx), y0, x1, y1, ink2 if phase else (4, 8, 20))
        text_centre(field, int(cx), int(cy) - 3, "ALERT", ink2 if phase else ink, 1, box)
        return

    if kind == "lockOn":
        field.rect(x0, y0, x1, y1, (4, 8, 10))
        pulse = int(t * speed * 2) % 2
        inset = 4 + pulse * 3
        size = 10
        for sx, sy in ((1, 1), (-1, 1), (1, -1), (-1, -1)):
            px = x0 + inset if sx > 0 else x1 - inset
            py = y0 + inset if sy > 0 else y1 - inset
            field.line(px, py, px + sx * size, py, ink2)
            field.line(px, py, px, py + sy * size, ink2)
        field.disc(cx, cy, 2.0, ink)
        return

    if kind == "trafficLights":
        field.rect(x0, y0, x1, y1, (5, 6, 8))
        cycle = int(t * speed * 3) % 3
        colours = [(60, 6, 6), (60, 48, 4), (6, 48, 10)]
        for i in range(3):
            x = x0 + int((i + 0.5) * w / 3)
            col = (200, 20, 16) if i == cycle else colours[i]
            field.disc(x, cy, 4.0, col)
        return

    if kind == "edgeChase":
        field.rect(x0, y0, x1, y1, (4, 8, 10))
        n = 32
        for i in range(n):
            along = int(((i / n + t * speed) % 1.0) * (2 * (w + h)))
            if along < w:
                px, py = x0 + along, y0 + 1
            elif along < w + h:
                px, py = x1 - 1, y0 + (along - w)
            elif along < 2 * w + h:
                px, py = x1 - (along - w - h), y1 - 1
            else:
                px, py = x0 + 1, y1 - (along - 2 * w - h)
            field.disc(px, py, 1.2, ink if i % 3 else ink2)
        return

    if kind == "pulseGrid":
        field.rect(x0, y0, x1, y1, (4, 7, 10))
        cell = 8
        for gy in range(y0, y1, cell):
            for gx in range(x0, x1, cell):
                phase = ((gx - x0 + gy - y0) / (w + h) * 3 + t * speed) % 1.0
                if phase < 0.28:
                    field.rect(gx, gy, min(x1, gx + cell - 1), min(y1, gy + cell - 1), ink)
                elif phase < 0.42:
                    field.rect(gx, gy, min(x1, gx + cell - 1), min(y1, gy + cell - 1), ink2)
        return

    if kind == "threshold":
        field.rect(x0, y0, x1, y1, (4, 8, 10))
        pulse = 0.5 + 0.5 * math.sin(t * speed * 6.283185307179586)
        thick = 2 + int(pulse * 3)
        field.rect(x0 + 2, y0, x0 + 2 + thick, y1, ink)
        field.rect(x1 - 2 - thick, y0, x1 - 2, y1, ink)
        field.rect(x0, y0 + 2, x1, y0 + 2 + thick, ink2)
        text_centre(field, int(cx), int(cy), "THRESHOLD", ink, 1, box)
        return

    if kind == "bulletLights":
        field.rect(x0, y0, x1, y1, (4, 7, 10))
        for row in range(3):
            y = y0 + int((row + 0.5) * h / 3)
            for i in range(10):
                phase = (i / 10 - t * speed * (1 + row * 0.2)) % 1.0
                x = x0 + int(phase * w)
                field.rect(x, y, x + 3, y + 2, ink if row != 1 else ink2)
        return

    if kind == "landingStrip":
        field.rect(x0, y0, x1, y1, (5, 8, 10))
        scroll = int(t * speed * 40) % 10
        for i in range(-1, h // 10 + 2):
            y = y0 + i * 10 + scroll
            if y0 <= y < y1:
                field.rect(int(cx) - 1, y, int(cx) + 2, min(y1, y + 5), ink)
        for side in (-1, 1):
            x = int(cx + side * w * 0.34)
            for i in range(0, h, 8):
                field.disc(x, y0 + i, 1.0, ink2)
        return

    if kind == "ticker":
        field.rect(x0, y0, x1, y1, (6, 8, 10))
        message = (" ".join(content.lines) if content.lines else "TEXGEN TICKER")
        message = message.upper() + "   "
        width = len(message) * 6
        offset = int((t * speed % 1.0) * width)
        text(field, x0 - offset, int(cy) - 3, message, ink, clip=box)
        text(field, x0 - offset + width, int(cy) - 3, message, ink, clip=box)
        return
