"""Content generators: what a screen shows.

Each generator paints into a field that is already clipped to the screen's
shape mask, inside the shape's box. Nothing here knows about slots or games;
the manifest picks a kind and its parameters.
"""

from __future__ import annotations

import math

from ..field import Field, luma, mix, rnd, wave
from ..model import RGB, Content, Rect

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


def paint(field: Field, content: Content, box: Rect, frame: int, frames: int,
          seed: int) -> None:
    kind = content.kind
    if kind == "none":
        return
    x0, y0, x1, y1 = box
    w, h = max(1, x1 - x0), max(1, y1 - y0)
    t = frame / (frames - 1) if frames > 1 else 0.5
    speed = max(0.0, content.speed)
    ink: RGB = content.ink

    if kind == "text":
        field.rect(x0, y0, x1, y1, (10, 10, 9))
        y = y0 + (h - len(content.lines) * 9) // 2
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
                                    plasma_colour(u, v, t, content.speed)))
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
