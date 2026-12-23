"""Shape rasterisers.

Every shape becomes a byte mask over the canvas; fills, borders and content all
consume that mask, so clipping has exactly one definition.
"""

from __future__ import annotations

import base64
import math

from .field import dilate, erode
from .model import Manifest, MaskDef, Point, Rect, Shape


def rect_mask(width: int, height: int, rect: Rect, corner: int = 0,
              radius: int = 0) -> bytearray:
    x0, y0, x1, y1 = rect
    mask = bytearray(width * height)
    for y in range(max(0, y0), min(height, y1)):
        inset = max(corner - (y - y0), corner - (y1 - 1 - y), 0)
        a = max(0, x0 + inset)
        b = min(width, x1 - inset)
        if b <= a:
            continue
        base = y * width
        for x in range(a, b):
            if radius:
                dx = min(x - x0, x1 - 1 - x)
                dy = min(y - y0, y1 - 1 - y)
                if dx < radius and dy < radius:
                    if (radius - dx) ** 2 + (radius - dy) ** 2 > radius * radius:
                        continue
            mask[base + x] = 1
    return mask


def poly_mask(width: int, height: int, points: list[Point]) -> bytearray:
    mask = bytearray(width * height)
    if len(points) < 3:
        return mask
    ys = [p[1] for p in points]
    xs = [p[0] for p in points]
    y0, y1 = max(0, int(min(ys))), min(height, int(max(ys)) + 1)
    x0, x1 = max(0, int(min(xs))), min(width, int(max(xs)) + 1)
    n = len(points)
    for y in range(y0, y1):
        base = y * width
        for x in range(x0, x1):
            inside = False
            j = n - 1
            for i in range(n):
                xi, yi = points[i]
                xj, yj = points[j]
                if (yi > y) != (yj > y):
                    if x < (xj - xi) * (y - yi) / (yj - yi) + xi:
                        inside = not inside
                j = i
            if inside:
                mask[base + x] = 1
    return mask


def decode_bits(text: str, width: int, height: int) -> bytearray:
    """Decode a base64 bit-packed mask (1 bit per pixel, LSB first)."""
    count = max(0, width * height)
    needed = (count + 7) // 8
    padded = text + "=" * ((4 - len(text) % 4) % 4)
    try:
        raw = base64.b64decode(padded, validate=True)
    except Exception as error:
        raise ValueError("invalid base64 mask bits") from error
    if len(raw) > needed:
        raise ValueError(
            f"mask bits: expected at most {needed} bytes for "
            f"{width}x{height}, got {len(raw)}")
    mask = bytearray(count)
    for index in range(count):
        if index >> 3 < len(raw) and raw[index >> 3] & (1 << (index & 7)):
            mask[index] = 1
    return mask


def encode_bits(mask: bytearray | bytes, width: int, height: int) -> str:
    """Encode a byte mask as base64 bits, trimming trailing zero bytes."""
    count = max(0, width * height)
    raw = bytearray((count + 7) // 8)
    for index in range(count):
        if mask[index]:
            raw[index >> 3] |= 1 << (index & 7)
    while raw and raw[-1] == 0:
        raw.pop()
    return base64.b64encode(bytes(raw)).decode("ascii")


def _overlay(dest: bytearray, dest_width: int, dest_height: int,
             src: bytearray, src_width: int, src_height: int) -> None:
    limit_x = min(dest_width, src_width)
    limit_y = min(dest_height, src_height)
    for y in range(limit_y):
        dest_base = y * dest_width
        src_base = y * src_width
        for x in range(limit_x):
            if src[src_base + x]:
                dest[dest_base + x] = 1


def _ellipse_into(mask: bytearray, width: int, height: int, rect: Rect) -> None:
    x0, y0, x1, y1 = rect
    cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
    rx, ry = max(0.5, (x1 - x0) / 2.0), max(0.5, (y1 - y0) / 2.0)
    for y in range(max(0, y0), min(height, y1)):
        dy = (y + 0.5 - cy) / ry
        base = y * width
        for x in range(max(0, x0), min(width, x1)):
            dx = (x + 0.5 - cx) / rx
            if dx * dx + dy * dy <= 1.0:
                mask[base + x] = 1


def _circle_into(mask: bytearray, width: int, height: int,
                 circle: tuple[float, float, float]) -> None:
    cx, cy, radius = circle
    if radius <= 0:
        return
    r2 = radius * radius
    x0 = max(0, int(math.floor(cx - radius)))
    x1 = min(width, int(math.ceil(cx + radius)))
    y0 = max(0, int(math.floor(cy - radius)))
    y1 = min(height, int(math.ceil(cy + radius)))
    for y in range(y0, y1):
        dy = (y + 0.5) - cy
        base = y * width
        for x in range(x0, x1):
            dx = (x + 0.5) - cx
            if dx * dx + dy * dy <= r2:
                mask[base + x] = 1


def _fill_mask_geometry(mask: bytearray, width: int, height: int,
                        geom: Shape | MaskDef, manifest: Manifest | None,
                        stack: tuple[str, ...]) -> None:
    for x0, y0, x1, y1 in geom.rects:
        for y in range(max(0, y0), min(height, y1)):
            base = y * width
            for x in range(max(0, x0), min(width, x1)):
                mask[base + x] = 1
    for rect in geom.ellipses:
        _ellipse_into(mask, width, height, rect)
    for circle in geom.circles:
        _circle_into(mask, width, height, circle)
    if geom.bits is not None:
        bw = geom.width or width
        bh = geom.height or height
        src = decode_bits(geom.bits, bw, bh)
        _overlay(mask, width, height, src, bw, bh)
    if geom.ref:
        if manifest is None:
            raise ValueError("mask reference needs a manifest context")
        src, sw, sh = _named_mask_mask(geom.ref, manifest, stack)
        _overlay(mask, width, height, src, sw, sh)


def _named_mask_mask(name: str, manifest: Manifest,
                     stack: tuple[str, ...]) -> tuple[bytearray, int, int]:
    if name in stack:
        chain = " -> ".join((*stack, name))
        raise ValueError(f"mask reference cycle: {chain}")
    definition = manifest.masks.get(name)
    if definition is None:
        raise ValueError(f"unknown mask {name!r}")
    mw = definition.width or manifest.canvas.width
    mh = definition.height or manifest.canvas.height
    mask = bytearray(mw * mh)
    _fill_mask_geometry(mask, mw, mh, definition, manifest, (*stack, name))
    if definition.inset > 0:
        mask = erode(mask, mw, mh, definition.inset)
    return mask, mw, mh


def mask_of(width: int, height: int, shape: Shape,
            manifest: Manifest | None = None) -> bytearray:
    extended = _extended_mask(width, height, shape)
    if extended is not None:
        mask = extended
        if shape.inset > 0:
            mask = erode(mask, width, height, shape.inset)
        return mask
    if shape.kind == "whole":
        mask = bytearray(b"\x01") * (width * height)
    elif shape.kind == "mask":
        mask = bytearray(width * height)
        _fill_mask_geometry(mask, width, height, shape, manifest, ())
    elif shape.kind == "polygon":
        mask = poly_mask(width, height, shape.points)
    else:
        # chamfer uses corner, round uses radius; a leftover value from the
        # other kind must not leak into the shape
        corner = shape.corner if shape.kind == "chamfer" else 0
        radius = shape.radius if shape.kind == "round" else 0
        mask = rect_mask(width, height, shape.rect, corner, radius)
    if shape.inset > 0:
        mask = erode(mask, width, height, shape.inset)
    return mask


def bbox(mask: bytearray, width: int, height: int) -> Rect:
    x0, y0, x1, y1 = width, height, 0, 0
    for y in range(height):
        base = y * width
        for x in range(width):
            if mask[base + x]:
                x0, y0 = min(x0, x), min(y0, y)
                x1, y1 = max(x1, x + 1), max(y1, y + 1)
    if x1 <= x0:
        return (0, 0, 0, 0)
    return (x0, y0, x1, y1)


def grow(mask: bytearray, width: int, height: int, steps: int) -> bytearray:
    return dilate(mask, width, height, steps)


def shrink(mask: bytearray, width: int, height: int, steps: int) -> bytearray:
    return erode(mask, width, height, steps)


# ---------------------------------------------------------------------------
# Extended geometry family. Everything below still returns a byte mask.

_UNIT = 6.283185307179586


def _ellipse_mask(width: int, height: int, rect: Rect) -> bytearray:
    mask = bytearray(width * height)
    _ellipse_into(mask, width, height, rect)
    return mask


def _poly_points(rect: Rect, count: int, angle: float = 0.0,
                 inner: float = 1.0, teeth: int = 0) -> list[Point]:
    import math

    x0, y0, x1, y1 = rect
    cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
    rx, ry = (x1 - x0) / 2.0, (y1 - y0) / 2.0
    points: list[Point] = []
    total = teeth * 2 if teeth > 0 else count
    for index in range(max(3, total)):
        if teeth > 0:
            radius = 1.0 if index % 2 == 0 else max(0.05, inner)
        else:
            radius = 1.0
        theta = math.radians(angle) + _UNIT * index / max(1, total)
        points.append((cx + rx * radius * math.cos(theta),
                       cy + ry * radius * math.sin(theta)))
    return points


def _ring_mask(width: int, height: int, rect: Rect, thickness: int) -> bytearray:
    outer = _ellipse_mask(width, height, rect)
    x0, y0, x1, y1 = rect
    inset = max(0, thickness)
    inner = (x0 + inset, y0 + inset, x1 - inset, y1 - inset)
    hole = _ellipse_mask(width, height, inner) if inset else bytearray(width * height)
    return bytearray(a and not b for a, b in zip(outer, hole))


def _frame_mask(width: int, height: int, rect: Rect, thickness: int) -> bytearray:
    x0, y0, x1, y1 = rect
    outer = bytearray(width * height)
    for y in range(max(0, y0), min(height, y1)):
        base = y * width
        for x in range(max(0, x0), min(width, x1)):
            if (x < x0 + thickness or x >= x1 - thickness
                    or y < y0 + thickness or y >= y1 - thickness):
                outer[base + x] = 1
    return outer


def _grid_mask(width: int, height: int, rect: Rect, spacing: int,
               thickness: int) -> bytearray:
    x0, y0, x1, y1 = rect
    step = max(2, spacing)
    mask = bytearray(width * height)
    for y in range(max(0, y0), min(height, y1)):
        base = y * width
        for x in range(max(0, x0), min(width, x1)):
            if (x - x0) % step < max(1, thickness) or (y - y0) % step < max(1, thickness):
                mask[base + x] = 1
    return mask


def _stripes_mask(width: int, height: int, rect: Rect, spacing: int,
                  thickness: int, angle: float) -> bytearray:
    import math

    x0, y0, x1, y1 = rect
    step = max(2, spacing)
    cos_a, sin_a = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    mask = bytearray(width * height)
    for y in range(max(0, y0), min(height, y1)):
        base = y * width
        for x in range(max(0, x0), min(width, x1)):
            u = x * cos_a + y * sin_a
            if u % step < max(1, thickness):
                mask[base + x] = 1
    return mask


def _checker_mask(width: int, height: int, rect: Rect, spacing: int) -> bytearray:
    x0, y0, x1, y1 = rect
    step = max(2, spacing)
    mask = bytearray(width * height)
    for y in range(max(0, y0), min(height, y1)):
        base = y * width
        for x in range(max(0, x0), min(width, x1)):
            if ((x - x0) // step + (y - y0) // step) % 2 == 0:
                mask[base + x] = 1
    return mask


def _cross_mask(width: int, height: int, rect: Rect, thickness: int) -> bytearray:
    x0, y0, x1, y1 = rect
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    arm_x = max(1, (y1 - y0) * max(1, thickness) // 200)
    arm_y = max(1, (x1 - x0) * max(1, thickness) // 200)
    mask = bytearray(width * height)
    for y in range(max(0, y0), min(height, y1)):
        base = y * width
        for x in range(max(0, x0), min(width, x1)):
            if abs(x - cx) < arm_y or abs(y - cy) < arm_x:
                mask[base + x] = 1
    return mask


def _arch_mask(width: int, height: int, rect: Rect) -> bytearray:
    x0, y0, x1, y1 = rect
    cy = (y0 + y1) // 2
    top = _ellipse_mask(width, height, (x0, y0, x1, cy + 1))
    mask = bytearray(width * height)
    for y in range(max(0, y0), min(height, y1)):
        base = y * width
        for x in range(max(0, x0), min(width, x1)):
            if (y >= cy and x0 <= x < x1) or top[base + x]:
                mask[base + x] = 1
    return mask


def _waveplate_mask(width: int, height: int, rect: Rect, waves: int,
                    amplitude: int) -> bytearray:
    import math

    x0, y0, x1, y1 = rect
    span = max(1, x1 - x0)
    mask = bytearray(width * height)
    for y in range(max(0, y0), min(height, y1)):
        base = y * width
        for x in range(max(0, x0), min(width, x1)):
            phase = _UNIT * max(1, waves) * (x - x0) / span
            offset = int(round(amplitude * (0.5 + 0.5 * math.sin(phase))))
            if y0 + offset <= y < y1 - offset:
                mask[base + x] = 1
    return mask


def _arrow_points(rect: Rect, thickness: int, direction: str) -> list[Point]:
    x0, y0, x1, y1 = rect
    w, h = x1 - x0, y1 - y0
    shaft = max(1.0, min(w, h) * max(1, thickness) / 200.0)
    head = min(w, h) * 0.38
    if direction in ("left", "right"):
        cy = y0 + h / 2.0
        if direction == "right":
            return [(x0, cy - shaft), (x1 - head, cy - shaft), (x1 - head, y0),
                    (x1, cy), (x1 - head, y1), (x1 - head, cy + shaft),
                    (x0, cy + shaft)]
        return [(x1, cy - shaft), (x0 + head, cy - shaft), (x0 + head, y0),
                (x0, cy), (x0 + head, y1), (x0 + head, cy + shaft),
                (x1, cy + shaft)]
    cx = x0 + w / 2.0
    if direction == "down":
        return [(cx - shaft, y0), (cx - shaft, y1 - head), (x0, y1 - head),
                (cx, y1), (x1, y1 - head), (cx + shaft, y1 - head),
                (cx + shaft, y0)]
    return [(cx - shaft, y1), (cx - shaft, y0 + head), (x0, y0 + head),
            (cx, y0), (x1, y0 + head), (cx + shaft, y0 + head),
            (cx + shaft, y1)]


def _segment_distance(px: float, py: float, ax: float, ay: float,
                      bx: float, by: float) -> float:
    import math

    dx, dy = bx - ax, by - ay
    length = dx * dx + dy * dy
    t = 0.0 if length == 0 else max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / length))
    qx, qy = ax + t * dx, ay + t * dy
    return math.hypot(px - qx, py - qy)


def _chevron_mask(width: int, height: int, rect: Rect, thickness: int,
                  direction: str) -> bytearray:
    x0, y0, x1, y1 = rect
    cx = (x0 + x1) / 2.0
    down = direction in ("down", "right")
    ay = y0 if down else y1
    by = y1 if down else y0
    half = max(0.5, thickness / 2.0)
    mask = bytearray(width * height)
    for y in range(max(0, y0), min(height, y1)):
        base = y * width
        for x in range(max(0, x0), min(width, x1)):
            px, py = x + 0.5, y + 0.5
            if (_segment_distance(px, py, x0, ay, cx, by) <= half
                    or _segment_distance(px, py, cx, by, x1, ay) <= half):
                mask[base + x] = 1
    return mask


def _blob_mask(width: int, height: int, rect: Rect, power: float) -> bytearray:
    x0, y0, x1, y1 = rect
    cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
    rx, ry = max(0.5, (x1 - x0) / 2.0), max(0.5, (y1 - y0) / 2.0)
    exponent = max(0.12, power)
    mask = bytearray(width * height)
    for y in range(max(0, y0), min(height, y1)):
        dy = abs((y + 0.5 - cy) / ry)
        base = y * width
        for x in range(max(0, x0), min(width, x1)):
            dx = abs((x + 0.5 - cx) / rx)
            if dx ** exponent + dy ** exponent <= 1.0:
                mask[base + x] = 1
    return mask


def _extended_mask(width: int, height: int, shape: Shape) -> bytearray | None:
    kind = shape.kind
    rect = shape.rect
    if kind == "ellipse":
        return _ellipse_mask(width, height, rect)
    if kind == "ring":
        return _ring_mask(width, height, rect, shape.thickness)
    if kind == "regular":
        return poly_mask(width, height,
                         _poly_points(rect, max(3, shape.sides), shape.angle))
    if kind == "star":
        teeth = shape.teeth or max(3, shape.sides or 5)
        return poly_mask(width, height,
                         _poly_points(rect, teeth * 2, shape.angle,
                                      shape.depth / 100.0, teeth))
    if kind == "gear":
        teeth = shape.teeth or max(3, shape.sides or 8)
        gear = poly_mask(width, height,
                         _poly_points(rect, teeth * 2, shape.angle,
                                      shape.depth / 100.0, teeth))
        x0, y0, x1, y1 = rect
        cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
        hole_r = max(1, min(x1 - x0, y1 - y0) * max(5, 100 - shape.depth) // 400)
        hole = _ellipse_mask(width, height,
                             (cx - hole_r, cy - hole_r, cx + hole_r, cy + hole_r))
        return bytearray(a and not b for a, b in zip(gear, hole))
    if kind == "cross":
        return _cross_mask(width, height, rect, shape.thickness)
    if kind == "capsule":
        x0, y0, x1, y1 = rect
        return rect_mask(width, height, rect,
                         radius=min(x1 - x0, y1 - y0) // 2)
    if kind == "arch":
        return _arch_mask(width, height, rect)
    if kind == "diamond":
        return poly_mask(width, height, _poly_points(rect, 4, shape.angle - 90))
    if kind == "triangle":
        return poly_mask(width, height, _poly_points(rect, 3, shape.angle - 90))
    if kind == "hexagon":
        return poly_mask(width, height, _poly_points(rect, 6, shape.angle))
    if kind == "octagon":
        return poly_mask(width, height, _poly_points(rect, 8, shape.angle + 22.5))
    if kind == "frame":
        return _frame_mask(width, height, rect, max(1, shape.thickness // 4))
    if kind == "grid":
        return _grid_mask(width, height, rect, shape.spacing, max(1, shape.thickness // 10))
    if kind == "stripes":
        return _stripes_mask(width, height, rect, shape.spacing,
                             max(1, shape.thickness // 10), shape.angle)
    if kind == "checker":
        return _checker_mask(width, height, rect, shape.spacing)
    if kind == "waveplate":
        return _waveplate_mask(width, height, rect, shape.waves, shape.amplitude)
    if kind == "arrow":
        return poly_mask(width, height,
                         _arrow_points(rect, shape.thickness, shape.direction))
    if kind == "blob":
        return _blob_mask(width, height, rect, shape.power)
    if kind == "chevron":
        return _chevron_mask(width, height, rect, max(2, shape.thickness // 5),
                             shape.direction)
    if kind in ("tshape", "lshape", "ushape", "hshape"):
        return _arm_mask(width, height, rect, shape.thickness, kind)
    if kind == "semicircle":
        return _half_mask(width, height, rect, shape.direction, False)
    if kind == "quarter":
        return _half_mask(width, height, rect, shape.direction, True)
    if kind == "pentagon":
        return poly_mask(width, height, _poly_points(rect, 5, shape.angle - 90))
    if kind == "heptagon":
        return poly_mask(width, height, _poly_points(rect, 7, shape.angle - 90))
    if kind == "nonagon":
        return poly_mask(width, height, _poly_points(rect, 9, shape.angle - 90))
    if kind == "decagon":
        return poly_mask(width, height, _poly_points(rect, 10, shape.angle - 90))
    return None


def _arm_mask(width: int, height: int, rect: Rect, thickness: int,
              kind: str) -> bytearray:
    x0, y0, x1, y1 = rect
    w, h = x1 - x0, y1 - y0
    bar = max(1, min(w, h) * max(4, thickness) // 100)
    mask = bytearray(width * height)
    for y in range(max(0, y0), min(height, y1)):
        base = y * width
        for x in range(max(0, x0), min(width, x1)):
            local_x, local_y = x - x0, y - y0
            if kind == "tshape":
                hit = local_y < bar or abs(local_x - w // 2) < bar // 2
            elif kind == "lshape":
                hit = local_x < bar or local_y >= h - bar
            elif kind == "ushape":
                hit = (local_x < bar or local_x >= w - bar
                       or local_y >= h - bar)
            else:  # hshape
                hit = local_x < bar or local_x >= w - bar or abs(local_y - h // 2) < bar // 2
            if hit:
                mask[base + x] = 1
    return mask


def _half_mask(width: int, height: int, rect: Rect, direction: str,
               quarter: bool) -> bytearray:
    full = _ellipse_mask(width, height, rect)
    x0, y0, x1, y1 = rect
    cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
    mask = bytearray(width * height)
    for y in range(max(0, y0), min(height, y1)):
        base = y * width
        for x in range(max(0, x0), min(width, x1)):
            if not full[base + x]:
                continue
            left = x + 0.5 <= cx
            top = y + 0.5 <= cy
            if quarter:
                keep = (left and top) if direction in ("up", "left") else \
                       (not left and top) if direction == "right" else \
                       (left and not top) if direction == "down" else \
                       (not left and not top)
                # explicit mapping: up=top-left, right=top-right,
                # down=bottom-left, left=bottom-right
                if direction == "up":
                    keep = left and top
                elif direction == "right":
                    keep = (not left) and top
                elif direction == "down":
                    keep = left and (not top)
                else:
                    keep = (not left) and (not top)
            else:
                if direction == "up":
                    keep = top
                elif direction == "down":
                    keep = not top
                elif direction == "left":
                    keep = left
                else:
                    keep = not left
            if keep:
                mask[base + x] = 1
    return mask
