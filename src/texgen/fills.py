"""Fills: flat colour, measured profiles and brushed metal."""

from __future__ import annotations

import math

from .field import Field, clamp, luma, mix, rnd
from .model import Fill, Rect, Transparent, WeightedColour


def expand_colours(entries) -> list[tuple[int, int, int]]:
    """Flatten a weighted colour list into a palette of repeated colours."""
    out: list[tuple[int, int, int]] = []
    for entry in entries or []:
        if isinstance(entry, WeightedColour):
            out.extend([tuple(entry.colour)] * entry.weight)
        else:
            out.append(tuple(entry))
    return out


def pick_weighted(entries, t: float) -> tuple[int, int, int]:
    """Pick from a weighted colour list; ``t`` in [0,1) is the uniform draw."""
    total = sum(weight for _, weight in entries)
    target = int(t * total)
    acc = 0
    for colour, weight in entries:
        acc += weight
        if target < acc:
            return colour
    return entries[-1][0]


_BLOCK_TILES: dict = {}
_QUILT_CACHE: dict = {}


def _quilt_field(fill, seed, box, table):
    """Block-sequential quilting over the tile dictionary, cached per render."""
    size = max(1, fill.patch_size)
    ov = max(0, min(size - 1, fill.patch_overlap))
    stride = max(1, size - ov)
    indices = fill.patch_indices
    tiles = fill.patches
    count = len(indices) or len(tiles)
    weights = fill.patch_weights or [1] * count
    topk = max(1, fill.patch_topk)
    x0, y0, x1, y1 = box
    w, h = max(1, x1 - x0), max(1, y1 - y0)
    key = (seed, (x0, y0, w, h), size, stride, topk, count, fill.patch_quota,
           tuple(weights[:3]),
           tuple((indices[0][:6] if indices else tiles[0][:3])))
    cached = _QUILT_CACHE.get(key)
    if cached is not None:
        return cached
    canvas = [[None] * w for _ in range(h)]
    filled = [[False] * w for _ in range(h)]
    quota = fill.patch_quota > 0 and table is not None
    if quota:
        ncol = len(table.colours)
        tile_counts = []
        for ti in range(count):
            tile = indices[ti] if indices else tiles[ti]
            cc = [0] * ncol
            for v in tile:
                if indices:
                    cc[v] += 1
                else:
                    cc[int(table.nearest(tuple(v)))] += 1
            tile_counts.append(cc)
        target = [0.0] * ncol
        wsum = sum(weights) or 1
        for ti in range(count):
            for c, v in enumerate(tile_counts[ti]):
                target[c] += weights[ti] * v / (wsum * size * size)
        running = [0] * ncol
        placed = 0

        def coverage_error(counts, total):
            if not total:
                return 0.0
            return sum(abs(counts[c] / total - target[c]) for c in range(ncol))
    starts_y = list(range(0, h - size + 1, stride)) if h >= size else [0]
    starts_x = list(range(0, w - size + 1, stride)) if w >= size else [0]
    for gy in starts_y:
        for gx in starts_x:
            mask_count = 0
            for ly in range(size):
                for lx in range(size):
                    if gy + ly < h and gx + lx < w and filled[gy + ly][gx + lx]:
                        mask_count += 1
            if mask_count == 0:
                total = sum(weights) or 1
                pick = _hash01(seed + 85, gx, gy) * total
                acc = 0
                ti = count - 1
                for i, wgt in enumerate(weights):
                    acc += wgt
                    if pick < acc:
                        ti = i
                        break
            else:
                scored = []
                for ti in range(count):
                    tile = indices[ti] if indices else tiles[ti]
                    ssd = 0
                    for ly in range(size):
                        yy = gy + ly
                        if yy >= h:
                            break
                        for lx in range(size):
                            xx = gx + lx
                            if xx >= w or not filled[yy][xx]:
                                continue
                            at = ly * size + lx
                            if indices:
                                idx = tile[at] if at < len(tile) else tile[0]
                                tc = table.colours[idx] if table is not None else (0, 0, 0)
                            else:
                                tc = tile[at] if at < len(tile) else tile[0]
                            px = canvas[yy][xx]
                            ssd += (tc[0]-px[0])**2 + (tc[1]-px[1])**2 + (tc[2]-px[2])**2
                    scored.append((ssd, ti))
                scored.sort()
                top = scored[:topk]
                if quota:
                    base_err = coverage_error(running, placed)
                    kept = []
                    for ssd, ti in top:
                        proj = [running[c] + tile_counts[ti][c] for c in range(ncol)]
                        if coverage_error(proj, placed + size * size) <= base_err + 1e-9:
                            kept.append((ssd, ti))
                    if kept:
                        top = kept
                total = sum(weights[ti] for _, ti in top) or 1
                pick = _hash01(seed + 85, gx, gy) * total
                acc = 0
                ti = top[0][1]
                for _, cand in top:
                    acc += weights[cand]
                    if pick < acc:
                        ti = cand
                        break
                if fill.patch_merge > 0:
                    # post-pass on the chosen tile: cap merges into existing
                    # same-colour components, try the next candidate otherwise
                    ranked = [cand for _, cand in top]
                    try_order = [ti] + [c for c in ranked if c != ti]
                    for cand in try_order:
                        tile_c = indices[cand] if indices else tiles[cand]
                        merges = 0
                        for ly in range(size):
                            yy = gy + ly
                            if yy >= h:
                                break
                            for lx in range(size):
                                xx = gx + lx
                                if xx >= w or filled[yy][xx]:
                                    continue
                                at = ly * size + lx
                                if indices:
                                    idx = tile_c[at] if at < len(tile_c) else tile_c[0]
                                    cc = table.colours[idx] if table is not None else (0, 0, 0)
                                else:
                                    cc = tile_c[at] if at < len(tile_c) else tile_c[0]
                                for ny, nx in ((yy-1, xx), (yy+1, xx), (yy, xx-1), (yy, xx+1)):
                                    if 0 <= ny < h and 0 <= nx < w and filled[ny][nx] and canvas[ny][nx] == tuple(cc):
                                        merges += 1
                                        break
                        if merges <= fill.patch_merge:
                            ti = cand
                            break
            tile = indices[ti] if indices else tiles[ti]
            for ly in range(size):
                yy = gy + ly
                if yy >= h:
                    break
                for lx in range(size):
                    xx = gx + lx
                    if xx >= w:
                        break
                    if filled[yy][xx]:
                        continue
                    at = ly * size + lx
                    if indices:
                        idx = tile[at] if at < len(tile) else tile[0]
                        canvas[yy][xx] = tuple(table.colours[idx]) if table is not None else tuple(fill.colour)
                    else:
                        canvas[yy][xx] = tuple(tile[at]) if at < len(tile) else tuple(tile[0])
                    filled[yy][xx] = True
            if quota:
                for c in range(ncol):
                    running[c] += tile_counts[ti][c]
                placed += size * size
            for ly in range(size):
                for lx in range(size):
                    if gy + ly < h and gx + lx < w:
                        filled[gy + ly][gx + lx] = True
    if len(_QUILT_CACHE) > 8:
        _QUILT_CACHE.clear()
    _QUILT_CACHE[key] = canvas
    return canvas


def _seam_tile(field, seed, bx, by, size, stride, weights, indices, tiles, table,
               x0, y0, topk=4, greedy=0.0):
    """Choose a tile whose overlap matches the already-placed neighbours.

    Blocks are processed in raster order, so the overlapping pixels come from
    earlier blocks; their colours are read from those blocks' cached tile
    choices (the raster field is not yet painted there).
    """
    key = (seed, bx, by)
    cached = _BLOCK_TILES.get(key)
    if cached is not None:
        return cached
    ov = size - stride
    offs = [(ly, lx) for ly in range(size) for lx in range(size)
            if (by > 0 and ly < ov) or (bx > 0 and lx < ov)]
    if not offs:
        choice = int(_hash01(seed + 85, bx, by) * len(weights)) % len(weights)
        _BLOCK_TILES[key] = choice
        return choice
    canvas = []
    for ly, lx in offs:
        if by > 0 and ly < ov and bx > 0 and lx < ov:
            nb, ny, nx = (bx - 1, by - 1), ly + stride, lx + stride
        elif by > 0 and ly < ov:
            nb, ny, nx = (bx, by - 1), ly + stride, lx
        else:
            nb, ny, nx = (bx - 1, by), ly, lx + stride
        ti_nb = _BLOCK_TILES.get((seed, nb[0], nb[1]), 0)
        if indices:
            idx = indices[ti_nb][ny * size + nx]
            canvas.append(tuple(table.colours[idx]) if table is not None else (0, 0, 0))
        else:
            canvas.append(tuple(tiles[ti_nb][ny * size + nx]))
    cache_key = (seed, bx, by)
    scored = []
    for ti in range(len(weights)):
        tile = indices[ti] if indices else tiles[ti]
        ssd = 0
        for (ly, lx), px in zip(offs, canvas):
            at = ly * size + lx
            if indices:
                idx = tile[at] if at < len(tile) else tile[0]
                tc = table.colours[idx] if table is not None else (0, 0, 0)
            else:
                tc = tile[at] if at < len(tile) else tile[0]
            ssd += (tc[0]-px[0])**2 + (tc[1]-px[1])**2 + (tc[2]-px[2])**2
        scored.append((ssd, ti))
    scored.sort()
    top = scored[:max(1, topk)]
    if greedy > 0 and len(top) > 1 and top[0][0] <= greedy * max(1.0, top[1][0]):
        _BLOCK_TILES[key] = top[0][1]
        return top[0][1]
    total = sum(weights[ti] for _, ti in top) or 1
    pick = _hash01(seed + 85, bx, by) * total
    acc = 0
    choice = top[0][1]
    for _, ti in top:
        acc += weights[ti]
        if pick < acc:
            choice = ti
            break
    if len(_BLOCK_TILES) > 8192:
        _BLOCK_TILES.clear()
    _BLOCK_TILES[cache_key] = choice
    return choice


# R2 low-discrepancy sequence: two irrational strides that spread points evenly
R2_ALPHA = 0.7548776662466927
R2_BETA = 0.5698402909980532


def _confetti_sub(entries, fill, seed, xx, yy, x0, y0, ss):
    """One subpixel of the supersampled confetti field."""
    cell = max(1, fill.cells) * ss
    gx = (xx - x0) // cell
    gy = (yy - y0) // cell
    if fill.sequence == "r2":
        phase = _hash01(seed, 3, 5)
        jitter = _hash01(seed + 31, gx // (8 * ss), gy // (8 * ss))
        t = (gx * R2_ALPHA + gy * R2_BETA + phase + jitter) % 1.0
    else:
        t = _hash01(seed + 17, gx, gy)
    colour = pick_weighted(entries, t)
    if fill.lump > 0 and _hash01(seed + 19, gx, gy) < fill.lump:
        lump_cell = max(1, fill.lump_cells) * ss
        warp_scale = max(1.0, lump_cell * fill.lump_warp)
        wx = (_fbm(seed + 43, xx, yy, warp_scale, 2, 0.5) - 0.5) * fill.lump_jitter * lump_cell
        wy = (_fbm(seed + 47, xx, yy, warp_scale, 2, 0.5) - 0.5) * fill.lump_jitter * lump_cell
        lx = int((xx - x0 + wx) // lump_cell)
        ly = int((yy - y0 + wy) // lump_cell)
        colour = pick_weighted(entries, _hash01(seed + 23, lx, ly))
    return colour


def is_transparent(rgb, spec: Transparent) -> bool:
    """True when this pixel should be keyed out of the painted layer."""
    if spec.luma is not None:
        value = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]
        if spec.luma[0] <= value <= spec.luma[1]:
            return True
    tolerance = max(0, spec.tolerance)
    for colour in spec.colours:
        if (abs(rgb[0] - colour[0]) <= tolerance
                and abs(rgb[1] - colour[1]) <= tolerance
                and abs(rgb[2] - colour[2]) <= tolerance):
            return True
    for low, high in spec.ranges:
        if (low[0] <= rgb[0] <= high[0]
                and low[1] <= rgb[1] <= high[1]
                and low[2] <= rgb[2] <= high[2]):
            return True
    return False


def profile_colour(stops: list[tuple[float, tuple[int, int, int]]], y: float,
                   height: int) -> tuple[float, float, float]:
    if not stops:
        return (0, 0, 0)
    position = y / max(1, height)
    if position <= stops[0][0]:
        return tuple(stops[0][1])
    for (p0, c0), (p1, c1) in zip(stops, stops[1:]):
        if position <= p1:
            f = (position - p0) / max(1e-6, p1 - p0)
            return mix(c0, c1, f)
    return tuple(stops[-1][1])


def plasma_colour(u: float, v: float, t: float, speed: float,
                  terms: int = 15, freq_x: float = 1.0,
                  freq_y: float = 1.3, phase: float = 0.0) -> float:
    """Demoscene plasma with selectable sine terms."""
    wave = t * speed * 6.283185307179586 + phase
    value = 0.0
    count = 0
    if terms & 1:
        value += math.sin(u * freq_x + wave)
        count += 1
    if terms & 2:
        value += math.sin(v * freq_y - wave * 0.8)
        count += 1
    if terms & 4:
        value += math.sin((u + v) * 0.7 + wave * 1.4)
        count += 1
    if terms & 8:
        value += math.sin(math.hypot(u - 4.0, v - 4.0) * 1.2 - wave)
        count += 1
    if count == 0:
        return 0.5
    return (value / count + 1.0) / 2.0


def _noise2(seed: int, x: float, y: float) -> float:
    ix, iy = int(math.floor(x)), int(math.floor(y))
    fx, fy = x - ix, y - iy
    sx, sy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a = rnd(seed + ix * 374761, iy * 668265)
    b = rnd(seed + (ix + 1) * 374761, iy * 668265)
    c = rnd(seed + ix * 374761, (iy + 1) * 668265)
    d = rnd(seed + (ix + 1) * 374761, (iy + 1) * 668265)
    return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy


def _fbm(seed: int, x: float, y: float, scale: float, octaves: int,
         roughness: float) -> float:
    total, amplitude, norm = 0.0, 1.0, 0.0
    frequency = 1.0
    for _ in range(max(1, octaves)):
        total += _noise2(seed, x / scale * frequency, y / scale * frequency) * amplitude
        norm += amplitude
        amplitude *= max(0.05, min(0.95, roughness))
        frequency *= 2.0
    return total / max(1e-6, norm)


def _noise2_periodic(seed: int, x: float, y: float,
                     period_x: int, period_y: int) -> float:
    ix, iy = int(math.floor(x)), int(math.floor(y))
    fx, fy = x - ix, y - iy
    sx, sy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    px, py = max(1, period_x), max(1, period_y)

    def at(a: int, b: int) -> float:
        return rnd(seed + (a % px) * 374761, (b % py) * 668265)

    a = at(ix, iy)
    b = at(ix + 1, iy)
    c = at(ix, iy + 1)
    d = at(ix + 1, iy + 1)
    return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy


def _fbm_periodic(seed: int, x: float, y: float, w: float, h: float,
                  scale: float, octaves: int, roughness: float) -> float:
    """Periodic fBm over [0, w) x [0, h); x/y are in pixels."""
    periods_x = max(1, int(round(w / max(1e-6, scale))))
    periods_y = max(1, int(round(h / max(1e-6, scale))))
    total, amplitude, norm = 0.0, 1.0, 0.0
    frequency = 1.0
    for _ in range(max(1, octaves)):
        nx = max(1, int(round(periods_x * frequency)))
        ny = max(1, int(round(periods_y * frequency)))
        u = (x / max(1e-6, w)) * nx
        v = (y / max(1e-6, h)) * ny
        total += _noise2_periodic(seed, u, v, nx, ny) * amplitude
        norm += amplitude
        amplitude *= max(0.05, min(0.95, roughness))
        frequency *= 2.0
    return total / max(1e-6, norm)


def _voronoi(seed: int, x: float, y: float, scale: float):
    gx, gy = math.floor(x / scale), math.floor(y / scale)
    best, second, best_id = 1e9, 1e9, 0
    for oy in (-1, 0, 1):
        for ox in (-1, 0, 1):
            cx, cy = gx + ox, gy + oy
            px = (cx + rnd(seed + cx * 31, cy * 17 + 3)) * scale
            py = (cy + rnd(seed + cx * 17, cy * 31 + 7)) * scale
            d = math.hypot(x - px, y - py)
            if d < best:
                second, best, best_id = best, d, cx * 92821 + cy * 68917
            elif d < second:
                second = d
    return best, second, best_id


def _mod(value: float, step: float) -> float:
    return value - math.floor(value / step) * step


def _hash01(seed: int, a: int, b: int = 0) -> float:
    return rnd(seed + a * 7919, b * 104729)


def _ramp_colour(ramp, colour, table):
    start = max(0, min(255, ramp.start))
    length = max(1, min(256 - start, ramp.length))
    t = max(0.0, min(1.0, luma(colour) / 255.0))
    first = table.to_rgb(start)
    last = table.to_rgb(start + length - 1)
    if luma(first) >= luma(last):
        t = 1.0 - t
    if ramp.reverse:
        t = 1.0 - t
    index = start + int(round(t * (length - 1)))
    return table.to_rgb(max(0, min(255, index)))


def paint(field: Field, mask: bytearray, fill: Fill, box: Rect, seed: int,
          frame: int = 0, frames: int = 1, table=None) -> None:
    if fill.kind == "none":
        return
    if fill.seed:
        seed = fill.seed
    x0, y0, x1, y1 = box
    w = max(1, x1 - x0)
    h = max(1, y1 - y0)
    colour2 = fill.colour2
    colour3 = fill.colour3
    t = frame / (frames - 1) if frames > 1 else 0.5
    pulse_span = max(1.0, float(max(field.width, field.height)))
    pulse_angle = math.radians(fill.angle)
    pulse_sx, pulse_sy = math.cos(pulse_angle), math.sin(pulse_angle)
    pulse_phase = fill.speed * frame / max(1, frames)
    pulse_level = (fill.levels[frame % len(fill.levels)]
                   if fill.levels else 1.0)

    if fill.kind == "flat" and not fill.brushed:
        for y in range(y0, y1):
            base = y * field.width
            for x in range(x0, x1):
                if mask[base + x]:
                    field.rgb[base + x] = [clamp(fill.colour[0]),
                                           clamp(fill.colour[1]),
                                           clamp(fill.colour[2])]
        return

    for y in range(max(0, y0), min(field.height, y1)):
        base = y * field.width
        for x in range(max(0, x0), min(field.width, x1)):
            if not mask[base + x]:
                continue
            if fill.kind == "nebula":
                span = max(w, h)
                base_scale = max(2.0, span / max(1, fill.cells)
                                 * max(0.1, fill.scale))
                px = x + fill.offset_x - x0
                py = y + fill.offset_y - y0
                warp_scale = base_scale * 1.7
                wx = (_fbm(seed + 71, px, py, warp_scale, 3, 0.55) - 0.5) \
                    * fill.warp * base_scale
                wy = (_fbm(seed + 73, px, py, warp_scale, 3, 0.55) - 0.5) \
                    * fill.warp * base_scale
                n = _fbm(seed + 77, px + wx, py + wy, base_scale,
                         fill.octaves, fill.roughness)
                n = max(0.0, min(1.0, (n - 0.5) * fill.contrast + 0.5))
                haze = n * n * (3.0 - 2.0 * n)
                colour = mix(fill.colour, colour2, haze)
                if n > fill.split:
                    core = (n - fill.split) / max(1e-6, 1.0 - fill.split)
                    colour = mix(colour, fill.colour3,
                                 min(1.0, core * core * 1.4))
            elif fill.kind == "plasma":
                t = frame / (frames - 1) if frames > 1 else 0.5
                u = (x - x0) / w * 6.283185307179586 * max(0.01, fill.scale)
                v = (y - y0) / h * 6.283185307179586 * max(0.01, fill.scale)
                colour = mix(fill.colour, fill.colour2,
                             plasma_colour(u, v, t, fill.speed, fill.terms,
                                           fill.freq_x, fill.freq_y,
                                           fill.phase))
            elif fill.kind == "panels":
                cell = max(4, fill.cells)
                px, py = x + fill.offset_x, y + fill.offset_y
                row = py // cell
                shift = cell // 2 if row % 2 else 0
                col = (px + shift) // cell
                lx, ly = (px + shift) % cell, py % cell
                shade = rnd(seed + col * 13, row * 29)
                colour = mix(fill.colour, colour2, 0.22 + shade * 0.72)
                if lx < 1 or ly < 1:
                    colour = mix(colour, fill.colour3, 0.8)
                elif lx < 2 or ly < 2:
                    colour = mix(colour, colour2, 0.4)
                if (lx - 2) ** 2 + (ly - 2) ** 2 <= 1.5:
                    colour = mix(colour, colour2, 0.85)
                elif (lx - (cell - 3)) ** 2 + (ly - (cell - 3)) ** 2 <= 1.5:
                    colour = mix(colour, colour3, 0.6)
            elif fill.kind == "vent":
                cell = max(4, fill.cells)
                px, py = x + fill.offset_x, y + fill.offset_y
                band = py % cell
                if band < cell * 0.58:
                    f = 0.35 + 0.4 * (1.0 - band / (cell * 0.58))
                    colour = mix(fill.colour, colour2, f)
                    if band < 1:
                        colour = mix(colour, colour2, 0.6)
                    elif band > cell * 0.45:
                        colour = mix(colour, fill.colour3, 0.45)
                else:
                    colour = mix(fill.colour3, fill.colour, 0.35)
                if px % max(cell * 2, 8) < 2:
                    colour = mix(colour, fill.colour3, 0.7)
            elif fill.kind == "pipes":
                cell = max(4, fill.cells)
                px, py = x + fill.offset_x, y + fill.offset_y
                period = cell * 2
                local = px % period
                if local < cell:
                    f = local / max(1, cell - 1)
                    shade = math.sin(f * 3.141592653589793)
                    colour = mix(fill.colour, colour2, 0.18 + shade * 0.8)
                    if 0.25 < f < 0.4:
                        colour = mix(colour, colour3, 0.55)
                    elif f > 0.82:
                        colour = mix(colour, fill.colour3, 0.6)
                else:
                    colour = mix(fill.colour3, fill.colour, 0.3)
                if py % max(cell * 3, 10) < 2:
                    colour = mix(colour, colour2, 0.55)
            elif fill.kind == "grate":
                cell = max(4, fill.cells)
                px, py = x + fill.offset_x, y + fill.offset_y
                lx, ly = px % cell, py % cell
                if lx < 2 or ly < 2:
                    colour = mix(fill.colour, colour2, 0.55)
                    if lx == 0 or ly == 0:
                        colour = mix(colour, colour2, 0.75)
                else:
                    colour = mix(fill.colour3, fill.colour, 0.25)
            elif fill.kind == "hexPlate":
                cell = max(4, fill.cells)
                px, py = x + fill.offset_x, y + fill.offset_y
                row = py // cell
                offset = cell // 2 if row % 2 else 0
                col = (px + offset) // cell
                cx = col * cell - offset + cell / 2
                cy = row * cell + cell / 2
                radius = math.hypot(px + 0.5 - cx, py + 0.5 - cy)
                shade = rnd(seed + col * 11, row * 23)
                colour = mix(fill.colour, colour2, 0.2 + shade * 0.75)
                if radius > cell * 0.43:
                    colour = mix(colour, fill.colour3, 0.8)
                elif radius > cell * 0.35:
                    colour = mix(colour, colour2, 0.35)
                if radius < 1.8:
                    colour = mix(colour, colour2, 0.8)
            elif fill.kind == "concrete":
                px, py = x + fill.offset_x, y + fill.offset_y
                n = _fbm(seed + 81, px, py, max(2.0, fill.cells), fill.octaves,
                         fill.roughness)
                colour = mix(fill.colour, colour2,
                             max(0.0, min(1.0, n * fill.contrast)))
                pores = _fbm(seed + 83, px, py, max(2.0, fill.cells) * 1.9,
                             2, 0.6)
                if pores > 0.72:
                    colour = mix(colour, fill.colour3, 0.7)
                elif pores < 0.16:
                    colour = mix(colour, colour2, 0.35)
                cracks = _fbm(seed + 85, px, py, max(2.0, fill.cells) * 3.1,
                              2, 0.55)
                if abs(cracks - 0.5) < 0.025:
                    colour = mix(colour, fill.colour3, 0.75)
            elif fill.kind == "steel":
                px, py = x + fill.offset_x, y + fill.offset_y
                grain = _fbm(seed + 87, px, py, max(1.0, fill.cells), 3, 0.5)
                streak = 0.5 + 0.5 * math.sin((py + grain * 5.0) * 0.75)
                colour = mix(fill.colour, colour2,
                             0.18 + streak * 0.58 + grain * 0.18)
                scuff = rnd(seed + px * 13, py * 29)
                if scuff > 0.965:
                    colour = mix(colour, fill.colour3, 0.65)
            elif fill.kind == "paletteBands":
                cell = max(2, fill.cells)
                offset = int(t * fill.speed * cell * 4)
                band = ((x + fill.offset_x + y + fill.offset_y + offset) // cell) % 3
                colour = [fill.colour, colour2, fill.colour3][band]
            elif fill.kind == "colorPulse":
                pulse = 0.5 + 0.5 * math.sin(t * fill.speed * 6.283185307179586 + fill.phase)
                colour = mix(fill.colour, colour2, pulse)
            elif fill.kind == "pulseWave":
                waves = max(0.01, fill.waves)
                if fill.scan == "quadrant":
                    dx = 1.0 if x + 0.5 < field.width / 2.0 else -1.0
                    dy = -1.0 if y + 0.5 < field.height / 2.0 else 1.0
                    projection = ((x + 0.5) * dx + (y + 0.5) * dy) / pulse_span
                else:
                    projection = ((x + 0.5) * pulse_sx
                                  + (y + 0.5) * pulse_sy) / pulse_span
                wave = 0.5 + 0.5 * math.sin(
                    6.283185307179586 * (projection * waves - pulse_phase)
                    + fill.phase)
                shade = 0.3 + 0.7 * wave
                wave2 = wave * wave
                hot = wave2 * wave2 * fill.peak
                colour = [shade * fill.colour[c] * pulse_level
                          + hot * colour2[c] for c in range(3)]
            elif fill.kind == "scanner":
                bg = fill.colour3
                dim = fill.colour
                bright = colour2
                orb_cells = max(2, fill.cells)
                ry = orb_cells * 0.5
                rx = max(1.0, ry * max(0.2, fill.aspect))
                trail_len = max(0.0, float(fill.trail))
                lx = float(x - x0)
                ly = float(y - y0)
                dy = ly - max(0.0, h - 1.0) * 0.5
                levels = fill.levels
                lv = levels[frame % len(levels)] if levels else None
                core = min(0.95, max(0.0, float(fill.core)))
                falloff = max(0.0, float(fill.falloff))
                power = max(0.2, float(fill.power))
                direction = 1.0
                if fill.motion == "mirror":
                    tile = max(2, fill.tile if fill.tile > 0 else w)
                    if lv is not None:
                        shift = lv * tile
                    else:
                        shift = (fill.offset_x + frame * fill.speed) % tile
                    rel = min(lx, (w - 1.0) - lx)
                    u = (rel - shift) % tile
                    head_u = tile * 2.0 / 3.0
                    dx = u - head_u
                    behind = -dx
                else:
                    if lv is not None:
                        cx = lv * w
                        prev_lv = levels[(frame - 1) % len(levels)]
                        if fill.motion == "wrap":
                            delta = (lv - prev_lv) % 1.0
                            direction = 1.0 if delta < 0.5 else -1.0
                        else:
                            diff = lv - prev_lv
                            direction = 1.0 if diff > 0.0 else (
                                -1.0 if diff < 0.0 else 1.0)
                    elif fill.motion == "bounce":
                        span = max(1.0, w - 1.0)
                        period = 2.0 * span

                        def bounce_pos(pos):
                            m = pos % period
                            return m if m <= span else period - m

                        cx = bounce_pos(fill.offset_x + frame * fill.speed)
                        prev_cx = bounce_pos(
                            fill.offset_x + (frame - 1) * fill.speed)
                        direction = 1.0 if cx >= prev_cx else -1.0
                    else:
                        cx = (fill.offset_x + frame * fill.speed) % w
                        direction = 1.0 if fill.speed >= 0.0 else -1.0
                    dx = lx - cx
                    behind = (cx - lx) * direction
                    if fill.motion == "wrap":
                        behind = behind % w
                def orb_value(rr_):
                    if rr_ >= 1.0:
                        return 0.0
                    if rr_ <= core:
                        return 1.0
                    q = (rr_ - core) / max(1e-6, 1.0 - core)
                    return max(0.0, 1.0 - falloff * q ** power)

                rr = math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2)
                v = orb_value(rr)
                echo_step = max(0.0, float(fill.echo_step))
                if (fill.echo_levels and echo_step > 0.0
                        and fill.motion != "mirror"):
                    for k, level in enumerate(fill.echo_levels, 1):
                        edx = (echo_step * k - behind) * direction
                        err = math.sqrt((edx / rx) ** 2 + (dy / ry) ** 2)
                        ev = orb_value(err) * float(level)
                        if ev > v:
                            v = ev
                if trail_len > 0.0 and 0.0 <= behind <= trail_len:
                    far = behind - (trail_len - ry)
                    if far > 0.0:
                        halfy = math.sqrt(max(0.0, ry * ry - far * far))
                    else:
                        halfy = ry
                    if abs(dy) <= halfy:
                        fade = 1.0 - 0.55 * (behind / max(1e-6, trail_len))
                        bx = int(behind // 2.0)
                        by = int((dy + ry) // 2.0)
                        jitter = rnd(seed + 211 + bx * 17, by * 23 + 5)
                        shade = 0.72 + (jitter - 0.5) * 0.28
                        edge_fade = (1.0 if halfy <= 0.0 else
                                     max(0.0, 1.0 - 0.35
                                         * (abs(dy) / halfy) ** 2))
                        vt = 0.50 * fade * shade * edge_fade
                        if vt > v:
                            v = vt
                if v <= 0.0:
                    colour = bg
                elif v <= 0.55:
                    colour = mix(bg, dim, v / 0.55)
                else:
                    colour = mix(dim, bright,
                                 min(1.0, (v - 0.55) / 0.45))
            elif fill.kind == "mosaicShift":
                cell = max(2, fill.cells)
                sx = x + fill.offset_x + int(t * fill.speed * cell * 2)
                sy = y + fill.offset_y - int(t * fill.speed * cell * 2)
                pick = int(_fbm(seed + 71, sx // cell, sy // cell, 1.0, 1, 0.5) * 3) % 3
                colour = [fill.colour, colour2, fill.colour3][pick]
            elif fill.kind == "hatchFlow":
                cell = max(2, fill.cells)
                band = ((x + fill.offset_x + y + fill.offset_y
                         + int(t * fill.speed * 24)) // cell) % 3
                colour = [fill.colour, colour2, fill.colour3][band]
            elif fill.kind == "dotWave":
                cell = max(2, fill.cells)
                cx = (x + fill.offset_x - x0) % cell - cell / 2.0
                cy = (y + fill.offset_y - y0) % cell - cell / 2.0
                phase = 0.5 + 0.5 * math.sin((x + fill.offset_x + y + fill.offset_y) * 0.2
                                             + t * fill.speed * 6.283185307179586)
                radius = cell * (0.12 + phase * 0.32)
                colour = colour2 if cx * cx + cy * cy <= radius * radius else fill.colour
            elif fill.kind == "paletteNoise":
                n = _fbm(seed + 73, x + fill.offset_x + t * fill.speed * 20,
                         y + fill.offset_y, max(2.0, fill.cells),
                         fill.octaves, fill.roughness)
                index = 0 if n < 0.36 else 1 if n < 0.66 else 2
                colour = [fill.colour, colour2, fill.colour3][index]
            elif fill.kind == "damage":
                n = _fbm(seed + 61, x, y, max(1.0, fill.cells), fill.octaves,
                         fill.roughness)
                damaged = mix(fill.colour, colour2, n)
                pits = _fbm(seed + 67, x, y, max(1.0, fill.cells) * 1.8,
                            fill.octaves, fill.roughness)
                if pits > 0.62:
                    damaged = mix(damaged, fill.colour3, 0.85)
                elif pits > 0.55:
                    damaged = mix(damaged, colour2, 0.55)
                colour = damaged
            elif fill.kind == "planet":
                cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
                rx, ry = max(1.0, w / 2.0), max(1.0, h / 2.0)
                nx = (x + 0.5 - cx) / rx
                ny = (y + 0.5 - cy) / ry
                rr = nx * nx + ny * ny
                if rr >= 1.0:
                    continue
                nz = math.sqrt(max(0.0, 1.0 - rr))
                lon = math.atan2(nx, nz)
                lat = math.asin(max(-1.0, min(1.0, ny)))
                sx = (lon / math.pi + 0.5) * 64.0
                sy = (lat / (math.pi / 2.0) + 1.0) * 32.0
                cells = max(2.0, float(fill.cells) * max(0.1, fill.scale) * 4.0)
                sea = max(0.0, min(1.0, fill.split))
                accent = fill.accent if max(fill.accent) > 0 else (220, 232, 238)
                land_field = _fbm(seed + 101, sx, sy, cells, fill.octaves,
                                  fill.roughness)
                detail = _fbm(seed + 103, sx + 11.0, sy - 7.0,
                              max(2.0, cells * 0.5), fill.octaves,
                              fill.roughness)
                coast = (land_field - sea) * max(0.5, fill.contrast) + detail * 0.08
                if fill.ice and abs(ny) > 0.72 + 0.08 * detail:
                    surface = accent
                elif coast > 0.0:
                    land_t = max(0.0, min(1.0, 0.5 + detail * 1.4 + coast * 0.8))
                    surface = mix(fill.colour2, fill.colour3, land_t)
                else:
                    sea_t = max(0.0, min(1.0, 0.35 - coast * 1.7))
                    surface = mix(fill.colour, mix(fill.colour, fill.colour3, 0.18),
                               sea_t)
                cloud = max(0.0, min(1.0, fill.cloud))
                if cloud > 0.0:
                    cw = _fbm(seed + 107, sx * 1.25 + 19.0, sy * 1.25 - 13.0,
                              max(2.0, cells * 0.7), 3, 0.55)
                    cover = max(0.0, min(1.0, (cw - (0.62 - 0.36 * cloud))
                                         * (2.0 + 1.5 * cloud)))
                    surface = mix(surface, accent, cover * cloud)
                lx, ly, lz = -0.46, -0.50, 0.73
                length = math.sqrt(lx * lx + ly * ly + lz * lz)
                diff = max(0.0, (nx * lx + ny * ly + nz * lz) / length)
                shade = 0.13 + 0.87 * (diff ** 0.78) + 0.10 * (1.0 - nz)
                surface = (surface[0] * shade, surface[1] * shade,
                           surface[2] * shade)
                edge = max(0.0, 1.0 - nz) ** 2
                limb = (70, 140, 210) if cloud > 0.2 else fill.colour
                colour = mix(surface, limb, edge * 0.45)
            elif fill.kind == "rock":
                scale = max(1.0, fill.cells)
                n = _fbm(seed, x, y, scale, fill.octaves, fill.roughness)
                n = max(0.0, min(1.0, (n - 0.5) * fill.contrast + 0.5))
                colour = mix(fill.colour, colour2, n)
                crack = abs(_fbm(seed + 31, x, y,
                                 scale * fill.rock_crack_scale,
                                 fill.octaves, fill.roughness) - 0.5)
                if crack < fill.rock_crack * 0.52:
                    colour = mix(colour, fill.colour3, fill.rock_crack_amount)
                elif crack < fill.rock_crack:
                    colour = mix(colour, fill.colour3,
                                 fill.rock_crack_amount * 0.45)
                if n > 0.82:
                    colour = mix(colour, fill.colour3, 0.35)
                if fill.rock_relief:
                    hx = (_fbm(seed, x + 1, y, scale, fill.octaves,
                               fill.roughness)
                          - _fbm(seed, x - 1, y, scale, fill.octaves,
                                 fill.roughness))
                    hy = (_fbm(seed, x, y + 1, scale, fill.octaves,
                               fill.roughness)
                          - _fbm(seed, x, y - 1, scale, fill.octaves,
                                 fill.roughness))
                    shade = max(0.35, min(1.35,
                                          0.86 - (hx * 6.5 + hy * 5.2)
                                          * fill.rock_relief))
                    colour = (colour[0] * shade, colour[1] * shade,
                              colour[2] * shade)
            elif fill.kind == "cobbles":
                cell = max(3.0, max(2, fill.cells) * max(0.25, fill.scale))
                entries = expand_colours(fill.colours)
                if not entries:
                    entries = [tuple(fill.colour), tuple(fill.colour2)]
                entries2 = expand_colours(fill.colours2)
                wrap = bool(fill.wrap)
                if wrap:
                    nx = max(1, int(round(w / cell)))
                    ny = max(1, int(round(h / cell)))
                    cell_x, cell_y = w / nx, h / ny
                    px = (x + fill.offset_x - x0) % w
                    py = (y + fill.offset_y - y0) % h
                else:
                    nx = ny = 1
                    cell_x = cell_y = cell
                    px = x + fill.offset_x - x0
                    py = y + fill.offset_y - y0
                rough = fill.roughness
                jitter = max(0.0, min(1.0, fill.jitter))
                wscale = max(2.0, cell * 1.8)
                if wrap:
                    wx = _fbm_periodic(seed + 301, px, py, w, h,
                                       wscale, 2, rough) - 0.5
                    wy = _fbm_periodic(seed + 303, px, py, w, h,
                                       wscale, 2, rough) - 0.5
                else:
                    wx = _fbm(seed + 301, px, py, wscale, 2, rough) - 0.5
                    wy = _fbm(seed + 303, px, py, wscale, 2, rough) - 0.5
                fx = px + wx * cell * fill.warp
                fy = py + wy * cell * fill.warp
                if wrap:
                    fx %= w
                    fy %= h
                gx, gy = math.floor(fx / cell_x), math.floor(fy / cell_y)
                best, second = 1e9, 1e9
                bx = by = 0.0
                bcx = bcy = 0
                bdx = bdy = 0.0
                for oy in (-1, 0, 1):
                    for ox in (-1, 0, 1):
                        cx, cy = gx + ox, gy + oy
                        if wrap:
                            cxw, cyw = cx % nx, cy % ny
                        else:
                            cxw, cyw = cx, cy
                        jx = _hash01(seed + 101, cxw, cyw)
                        jy = _hash01(seed + 103, cxw, cyw)
                        spx = (cxw + 0.5 + (jx - 0.5) * jitter) * cell_x
                        spy = (cyw + 0.5 + (jy - 0.5) * jitter) * cell_y
                        dx, dy = fx - spx, fy - spy
                        if wrap:
                            if dx > w * 0.5:
                                dx -= w
                            elif dx < -w * 0.5:
                                dx += w
                            if dy > h * 0.5:
                                dy -= h
                            elif dy < -h * 0.5:
                                dy += h
                        d2 = dx * dx + dy * dy
                        if d2 < best:
                            second = best
                            best = d2
                            bx, by = spx, spy
                            bcx, bcy = cxw, cyw
                            bdx, bdy = dx, dy
                        elif d2 < second:
                            second = d2
                edge = math.sqrt(second) - math.sqrt(best)
                if wrap:
                    sn = _fbm_periodic(seed + 307, px, py, w, h,
                                       max(2.0, cell * 0.9), 2, rough)
                else:
                    sn = _fbm(seed + 307, px, py, max(2.0, cell * 0.9), 2, rough)
                seam = max(1.0, cell * max(0.0, fill.seam)) * (0.78 + 0.44 * sn)
                hx = (int(px) % int(w)) if wrap else int(px)
                hy = (int(py) % int(h)) if wrap else int(py)
                if edge <= seam:
                    v = 0.85 + 0.3 * _hash01(seed + 311, hx, hy)
                    colour = (fill.colour3[0] * v, fill.colour3[1] * v,
                              fill.colour3[2] * v)
                else:
                    active = entries
                    if entries2:
                        if wrap:
                            region = _fbm_periodic(
                                seed + 71, bx % w, by % h, w, h,
                                max(2.0, cell * 3.2), 2, 0.5)
                        else:
                            region = _fbm(seed + 71, bx, by,
                                          max(2.0, cell * 3.2), 2, 0.5)
                        if region > fill.split:
                            active = entries2
                    sh = _hash01(seed + 313, bcx, bcy)
                    stone = active[int(sh * len(active)) % len(active)]
                    h2 = _hash01(seed + 317, bcx, bcy)
                    tone = 0.85 + 0.34 * h2
                    if wrap:
                        light = -(bdx + bdy) * 0.7071067811865476
                    else:
                        light = ((bx - fx) + (by - fy)) * 0.7071067811865476
                    light = max(-1.2, min(1.2, light / max(1.0, cell * 0.85)))
                    rim = min(1.0, max(0.0,
                                      (edge - seam) / max(0.8, cell * 0.30)))
                    shade = ((1.0 + fill.contrast * 0.35 * light)
                             * (0.72 + 0.28 * rim))
                    shade += (_hash01(seed + 331, hx, hy) - 0.5) * 0.10
                    colour = (stone[0] * tone * shade, stone[1] * tone * shade,
                              stone[2] * tone * shade)
            elif fill.kind == "masonry":
                cell = max(4, int(fill.cells * max(0.25, fill.scale)))
                brick_w = max(4, int(round(cell * max(0.25, fill.aspect))))
                rough = max(0.0, min(1.0, fill.roughness))
                joint = max(1, min(fill.joint, max(1, cell // 2)))
                entries = expand_colours(fill.colours)
                if not entries:
                    entries = [tuple(fill.colour), tuple(fill.colour2)]
                entries2 = expand_colours(fill.colours2)
                px = x + fill.offset_x - x0
                py = y + fill.offset_y - y0
                row = 0
                ystart = 0
                while True:
                    if rough <= 0.001:
                        rh = cell
                    else:
                        h = _hash01(seed + 501, row, 0)
                        rh = max(4, int(round(
                            cell * (1.0 + (h - 0.5) * rough * 0.7))))
                    if py < ystart + rh:
                        break
                    ystart += rh
                    row += 1
                ly = py - ystart
                if rough <= 0.001:
                    roff = (brick_w // 2) if row % 2 else 0
                else:
                    roff = int(_hash01(seed + 503, row, 1)
                               * brick_w * (0.4 + rough * 0.8))
                xa = px + roff
                col = 0
                xstart = 0
                while True:
                    if rough <= 0.001:
                        bw = brick_w
                    else:
                        h = _hash01(seed + 509, row * 131 + col, 7)
                        bw = max(4, int(round(
                            brick_w * (1.0 + (h - 0.5) * rough * 1.1))))
                    if xa < xstart + bw:
                        break
                    xstart += bw
                    col += 1
                lx = xa - xstart
                if ly < joint or lx < joint:
                    v = 0.9 + 0.2 * _hash01(seed + 531, px, py)
                    colour = (fill.colour3[0] * v, fill.colour3[1] * v,
                              fill.colour3[2] * v)
                else:
                    bid = row * 131 + col
                    h = _hash01(seed + 521, bid, 3)
                    stone = entries[int(h * len(entries)) % len(entries)]
                    tone = 0.86 + 0.28 * _hash01(seed + 523, bid, 5)
                    colour = (stone[0] * tone, stone[1] * tone, stone[2] * tone)
                    if entries2:
                        region = _fbm(seed + 541, px, py,
                                      max(2.0, cell * 0.65), 2, 0.5)
                        if region > fill.split:
                            h2 = _hash01(seed + 547, bid, 9)
                            alt = entries2[int(h2 * len(entries2)) % len(entries2)]
                            f = min(1.0, (region - fill.split)
                                    / max(0.01, 1.0 - fill.split)) * 0.85
                            colour = (colour[0] + (alt[0] - colour[0]) * f,
                                      colour[1] + (alt[1] - colour[1]) * f,
                                      colour[2] + (alt[2] - colour[2]) * f)
            elif fill.kind == "rockFace":
                cell = max(4.0, max(2, fill.cells)
                           * max(0.25, fill.scale))
                rough = max(0.0, min(1.0, fill.roughness))
                jitter = max(0.0, min(1.0, fill.jitter))
                contrast = fill.contrast
                entries = expand_colours(fill.colours)
                if not entries:
                    entries = [tuple(fill.colour), tuple(fill.colour2)]
                entries = sorted(entries, key=luma)
                entries2 = sorted(expand_colours(fill.colours2), key=luma)
                c3 = fill.colour3
                px = x + fill.offset_x - x0
                py = y + fill.offset_y - y0
                ws = max(2.0, cell * 1.6)
                wx = _fbm(seed + 401, px, py, ws, 3, rough) - 0.5
                wy = _fbm(seed + 403, px, py, ws, 3, rough) - 0.5
                wx += (_fbm(seed + 405, px, py,
                            max(2.0, cell * 0.45), 2, 0.5) - 0.5) * 0.35
                wy += (_fbm(seed + 406, px, py,
                            max(2.0, cell * 0.45), 2, 0.5) - 0.5) * 0.35
                fx = px + wx * cell * fill.warp
                fy = py + wy * cell * fill.warp
                gx, gy = math.floor(fx / cell), math.floor(fy / cell)
                best, second = 1e9, 1e9
                bx = by = 0.0
                bcx = bcy = 0
                for oy in (-1, 0, 1):
                    for ox in (-1, 0, 1):
                        cx, cy = gx + ox, gy + oy
                        jx = _hash01(seed + 101, cx, cy)
                        jy = _hash01(seed + 103, cx, cy)
                        spx = (cx + 0.5 + (jx - 0.5) * jitter) * cell
                        spy = (cy + 0.5 + (jy - 0.5) * jitter) * cell
                        dx, dy = fx - spx, fy - spy
                        d2 = dx * dx + dy * dy
                        if d2 < best:
                            second, best = best, d2
                            bx, by = spx, spy
                            bcx, bcy = cx, cy
                        elif d2 < second:
                            second = d2
                edge = math.sqrt(second) - math.sqrt(best)
                sn = _fbm(seed + 407, px, py, max(2.0, cell * 0.8),
                          3, rough)
                seam = cell * max(0.0, fill.seam) * max(0.0, sn * 2.4 - 0.72)
                crack_w = max(0.0, fill.crack)
                crack = 1.0
                if crack_w > 0:
                    crack = abs(_fbm(seed + 411, px, py,
                                     max(2.0, cell * 1.1), 3, rough) - 0.5)
                in_crack = ((seam > 0.55 and edge <= seam)
                            or (crack_w > 0 and crack < crack_w))
                if in_crack:
                    v = 0.68 + 0.38 * _hash01(seed + 311, px, py)
                    colour = (c3[0] * v, c3[1] * v, c3[2] * v)
                else:
                    active = entries
                    accent_f = 0.0
                    if entries2:
                        region = _fbm(seed + 71, px, py,
                                      max(2.0, cell * 3.0), 2, 0.5)
                        region += (_fbm(seed + 73, px, py,
                                        max(2.0, cell * 0.7), 2, 0.5)
                                   - 0.5) * 0.30
                        sp = fill.split
                        if region > sp:
                            active = entries2
                        band = 0.06
                        accent = fill.accent
                        if max(accent) > 0 and abs(region - sp) < band:
                            accent_f = (1.0 - abs(region - sp) / band) * 0.75
                    ms = max(2.0, cell * 0.95)
                    n = _fbm(seed + 421, px, py, ms, 3, rough)
                    n2 = _fbm(seed + 423, px, py,
                              max(2.0, cell * 0.35), 2, 0.5)
                    nn = 0.7 * n + 0.3 * n2
                    nn = max(0.0, min(1.0,
                                      0.5 + (nn - 0.5) * contrast))
                    stone = active[int(nn * len(active)) % len(active)]
                    if accent_f > 0:
                        accent = fill.accent
                        stone = (stone[0] + (accent[0] - stone[0]) * accent_f,
                                 stone[1] + (accent[1] - stone[1]) * accent_f,
                                 stone[2] + (accent[2] - stone[2]) * accent_f)
                    hs = max(2.0, cell * 0.75)
                    hl = _fbm(seed + 431, px - 1, py, hs, 4, rough)
                    hr = _fbm(seed + 431, px + 1, py, hs, 4, rough)
                    hu = _fbm(seed + 431, px, py - 1, hs, 4, rough)
                    hd = _fbm(seed + 431, px, py + 1, hs, 4, rough)
                    hs2 = max(2.0, cell * 0.3)
                    h2l = _fbm(seed + 437, px - 1, py, hs2, 2, 0.5)
                    h2r = _fbm(seed + 437, px + 1, py, hs2, 2, 0.5)
                    h2u = _fbm(seed + 437, px, py - 1, hs2, 2, 0.5)
                    h2d = _fbm(seed + 437, px, py + 1, hs2, 2, 0.5)
                    slope = (((hl - hr) + (hu - hd)) * 4.5
                             + ((h2l - h2r) + (h2u - h2d)) * 2.0)
                    light = max(-1.2, min(1.2, slope))
                    shade = 1.0 + contrast * 0.34 * light
                    facet = max(0.0, min(1.0, fill.facet))
                    if facet > 0:
                        cl = ((bx - fx) + (by - fy)) * 0.7071067811865476
                        cl = max(-1.2, min(1.2, cl / max(1.0, cell * 0.85)))
                        ft = 0.84 + 0.32 * _hash01(seed + 451, bcx, bcy)
                        fshade = ft * (1.0 + contrast * 0.22 * cl)
                        shade = shade * (1.0 - facet) + fshade * facet
                    if seam > 0.2:
                        soft = min(1.0, max(0.0,
                                            (edge - seam)
                                            / max(0.8, cell * 0.22)))
                        shade *= 0.78 + 0.22 * soft
                    if crack_w > 0:
                        soft = min(1.0, max(0.0,
                                            (crack - crack_w)
                                            / max(0.01, crack_w * 1.6)))
                        shade *= 0.82 + 0.18 * soft
                    colour = (stone[0] * shade, stone[1] * shade,
                              stone[2] * shade)
            elif fill.kind == "lava":
                phase = t * fill.speed * 6.283185307179586
                warp = _fbm(seed + 5, x, y, max(1.0, fill.cells) * 2.0,
                            fill.octaves, fill.roughness) * fill.warp * 10.0
                u = x / max(1.0, fill.cells) + warp
                v = y / max(1.0, fill.cells) - warp * 0.7
                n = (math.sin(u + phase) + math.sin(v * 1.4 - phase * 0.8)
                     + math.sin((u + v) * 0.7 + phase * 1.5)) / 3.0
                n = max(0.0, min(1.0, (n + 1.0) / 2.0))
                colour = mix(fill.colour, colour2, n ** 1.4)
                if n > 0.72:
                    colour = mix(colour, fill.colour3,
                                 min(1.0, (n - 0.72) * 3.2))
            elif fill.kind == "magma":
                n = _fbm(seed + 9, x, y, max(1.0, fill.cells), fill.octaves,
                         fill.roughness)
                crust = max(0.0, min(1.0, (n - 0.5) * fill.contrast + 0.5))
                colour = mix(fill.colour, colour2, crust * 0.55)
                crack = abs(_fbm(seed + 19, x, y, max(1.0, fill.cells) * 3.0,
                                 fill.octaves, fill.roughness) - 0.5)
                if crack < 0.028 + 0.006 * math.sin(t * fill.speed * 6.283185307179586):
                    colour = mix(fill.colour3, colour2, 0.35 + 0.65 * crust)
            elif fill.kind == "ice":
                d1, d2, cid = _voronoi(seed + 3, x, y, max(2.0, fill.cells))
                facet = rnd(seed + 23, cid)
                colour = mix(fill.colour, colour2, 0.25 + facet * 0.65)
                edge = d2 - d1
                if edge < 0.8:
                    colour = mix(colour, fill.colour3, 0.8 - edge * 0.7)
            elif fill.kind == "crystal":
                d1, d2, cid = _voronoi(seed + 7, x, y, max(2.0, fill.cells))
                facet = rnd(seed + 41, cid)
                band = 0.5 + 0.5 * math.sin(facet * 24.0 + (x + y) * 0.08)
                colour = mix(fill.colour, colour2, 0.2 + band * 0.75)
                if d2 - d1 < 0.9:
                    colour = mix(colour, fill.colour3, 0.85)
            elif fill.kind == "metal":
                grain = _fbm(seed + 13, x, y, max(1.0, fill.cells),
                             fill.octaves, fill.roughness)
                streak = 0.5 + 0.5 * math.sin((y + grain * 12.0) * 0.9)
                f = streak * 0.65 + grain * 0.35
                colour = mix(fill.colour, colour2, f)
                if grain > 0.78:
                    colour = mix(colour, fill.colour3, 0.35)
            elif fill.kind == "brushedMetal":
                # classic brushed metal brushed-metal reference-style brushed metal: anisotropic fBm
                # streaks stretched along the brush direction, a column tone
                # bias, broad cloudy bands and a subtle row dither.
                angle = math.radians(fill.angle)
                ca, sa = math.cos(angle), math.sin(angle)
                px = x + fill.offset_x - x0
                py = y + fill.offset_y - y0
                u = px * ca + py * sa
                v = -px * sa + py * ca
                cells = max(1.0, float(fill.cells))
                scale = max(1.0, cells * 0.125)
                stretch = max(2.0, cells * 1.9)
                column = _fbm(seed + 11, u, 0.0, scale, 3, 0.55)
                wave = _fbm(seed + 23, u, v / stretch, scale, 3, 0.55)
                band = _fbm(seed + 37, u / (cells * 3.0), v / (cells * 2.0),
                            1.0, 2, 0.5)
                f = 0.40 * column + 0.30 * wave + 0.35 * band
                dither = _noise2(seed + 303, u, v / max(2.0, cells * 1.5))
                f += (0.15 if math.floor(v) & 1 else -0.15) * (dither - 0.5) * 2.0
                f += (_hash01(seed + 404, math.floor(u), math.floor(v)) - 0.5) * 0.04
                t = max(0.0, min(1.0, 0.5 + (f - 0.53) * fill.contrast))
                factor = 0.80 + 0.40 * t
                colour = (fill.colour[0] * factor, fill.colour[1] * factor,
                          fill.colour[2] * factor)
            elif fill.kind == "rust":
                grain = _fbm(seed + 17, x, y, max(1.0, fill.cells),
                             fill.octaves, fill.roughness)
                streak = 0.5 + 0.5 * math.sin((y + grain * 9.0) * 0.8)
                rust_colour = mix(fill.colour, colour2,
                                  streak * 0.55 + grain * 0.25)
                patch = _fbm(seed + 29, x, y, max(1.0, fill.cells) * 1.7,
                             fill.octaves, fill.roughness)
                if patch > 0.58:
                    rust_colour = mix(rust_colour, fill.colour3,
                                      min(1.0, (patch - 0.58) * 2.4))
                colour = rust_colour
            elif fill.kind == "sand":
                n = _fbm(seed + 37, x, y, max(1.0, fill.cells), fill.octaves,
                         fill.roughness)
                ridge = 0.5 + 0.5 * math.sin((x * 0.08 + n * 8.0) * 3.0)
                f = 0.35 + n * 0.5 + ridge * 0.15
                colour = mix(fill.colour, colour2, max(0.0, min(1.0, f)))
            elif fill.kind == "marble":
                n = _fbm(seed + 43, x, y, max(1.0, fill.cells), fill.octaves,
                         fill.roughness)
                warp = _fbm(seed + 47, x * 0.5, y * 0.5, max(1.0, fill.cells),
                            fill.octaves, fill.roughness) * 12.0
                vein = abs(math.sin((x + y * 0.45 + warp) * 0.12 + n * 4.0))
                colour = mix(fill.colour, colour2, vein ** 3)
                if vein < 0.10:
                    colour = mix(colour, fill.colour3, 0.8)
            elif fill.kind == "water":
                phase = t * fill.speed * 6.283185307179586
                u = x / max(1.0, fill.cells)
                v = y / max(1.0, fill.cells)
                n = (math.sin(u * 2.2 + phase) + math.sin(v * 2.7 - phase * 0.8)
                     + math.sin((u + v) * 1.7 + phase * 1.3)) / 3.0
                f = 0.5 + 0.5 * n
                colour = mix(fill.colour, colour2, f)
                if abs(n) > 0.72:
                    colour = mix(colour, fill.colour3, 0.55)
            elif fill.kind == "checker":
                cell = max(1, fill.cells)
                cell_colour = (colour2 if ((x + fill.offset_x - x0) // cell
                                           + (y + fill.offset_y - y0) // cell) % 2
                               else fill.colour)
                colour = cell_colour
            elif fill.kind == "stripes":
                angle = math.radians(fill.angle)
                u = ((x + fill.offset_x - x0) * math.cos(angle)
                     + (y + fill.offset_y - y0) * math.sin(angle))
                step = max(1, fill.cells)
                colour = colour2 if int(math.floor(u / step)) % 2 else fill.colour
            elif fill.kind == "lattice":
                # Tileable diamond lattice in normalised coordinates.  Both
                # diagonal families are integer bands, so a full wrap shifts
                # them by whole periods and the lines meet at the seam.
                nx = max(2, fill.cells)
                ny = max(2, int(round(nx * h / max(1, w))))
                u = (x + fill.offset_x - x0) / max(1, w) * nx
                v = (y + fill.offset_y - y0) / max(1, h) * ny
                d1 = abs((u + v) % 1.0)
                d1 = min(d1, 1.0 - d1)
                d2 = abs((u - v) % 1.0)
                d2 = min(d2, 1.0 - d2)
                thickness = max(0.006, fill.scale * nx * 0.70710678 / max(1, w))
                colour = colour2 if min(d1, d2) < thickness else fill.colour
            elif fill.kind == "confetti":
                entries = [(tuple(c), 1) for c in expand_colours(fill.colours)]
                if not entries:
                    entries = [(fill.colour, 1), (fill.colour2, 1), (fill.colour3, 1)]
                if fill.colours2:
                    # spatially varying palette: a coarse field picks the region
                    region = _fbm(seed + 71, x, y, max(2.0, 8.0 * fill.scale), 2, 0.5)
                    if region > fill.split:
                        entries = [(tuple(c), 1) for c in expand_colours(fill.colours2)]
                cell = max(1, fill.cells)
                gx = (x + fill.offset_x - x0) // cell
                gy = (y + fill.offset_y - y0) // cell
                if fill.sequence == "r2":
                    phase = _hash01(seed, 3, 5)
                    # per-block phase jitter breaks up the R2 lattice repeats
                    jitter = _hash01(seed + 31, gx // 8, gy // 8)
                    t = (gx * R2_ALPHA + gy * R2_BETA + phase + jitter) % 1.0
                else:
                    t = _hash01(seed + 17, gx, gy)
                colour = pick_weighted(entries, t)
                if fill.lump > 0 and _hash01(seed + 19, gx, gy) < fill.lump:
                    lump_cell = max(1, fill.lump_cells)
                    # smooth domain warp bends the cell borders into organic blobs
                    warp_scale = max(1.0, lump_cell * fill.lump_warp)
                    wx = (_fbm(seed + 43, x, y, warp_scale, 2, 0.5) - 0.5) * fill.lump_jitter * lump_cell
                    wy = (_fbm(seed + 47, x, y, warp_scale, 2, 0.5) - 0.5) * fill.lump_jitter * lump_cell
                    lx = int((x + fill.offset_x - x0 + wx) // lump_cell)
                    ly = int((y + fill.offset_y - y0 + wy) // lump_cell)
                    colour = pick_weighted(entries, _hash01(seed + 23, lx, ly))
                if fill.markov > 0 and _hash01(seed + 67, x, y) < fill.markov:
                    # Markov persistence: copy an already-painted neighbour,
                    # which keeps the marginal distribution but grows clusters
                    if x > 0:
                        colour = tuple(field.rgb[base + x - 1])
                    elif y > 0:
                        colour = tuple(field.rgb[(y - 1) * field.width])
                if fill.transition and fill.transition_colours:
                    # measured first-order colour chain in raster order
                    k = len(fill.transition_colours)

                    def _nearest(rgb):
                        best, bi = 1 << 30, 0
                        for ci, cc in enumerate(fill.transition_colours):
                            dd = ((rgb[0] - cc[0]) ** 2 + (rgb[1] - cc[1]) ** 2
                                  + (rgb[2] - cc[2]) ** 2)
                            if dd < best:
                                best, bi = dd, ci
                        return bi

                    left = field.rgb[base + x - 1] if x > 0 else None
                    top = field.rgb[(y - 1) * field.width + x] if y > 0 else None
                    row = None
                    if left is not None and top is not None:
                        i1, i2 = _nearest(left), _nearest(top)
                        row = [(fill.transition[i1][j] + fill.transition[i2][j]) * 0.5
                               for j in range(k)]
                    elif left is not None:
                        row = fill.transition[_nearest(left)]
                    elif top is not None:
                        row = fill.transition[_nearest(top)]
                    if row is not None:
                        u = _hash01(seed + 71, x, y)
                        acc = 0.0
                        pick = k - 1
                        for j in range(k):
                            acc += row[j]
                            if u < acc:
                                pick = j
                                break
                        colour = tuple(fill.transition_colours[pick])
                if fill.lump2 > 0 and _hash01(seed + 37, gx, gy) < fill.lump2:
                    lump_cell = max(1, fill.lump2_cells)
                    warp_scale = max(1.0, lump_cell * fill.lump2_warp)
                    wx = (_fbm(seed + 43, x, y, warp_scale, 2, 0.5) - 0.5) * fill.lump_jitter * lump_cell
                    wy = (_fbm(seed + 47, x, y, warp_scale, 2, 0.5) - 0.5) * fill.lump_jitter * lump_cell
                    lx = int((x + fill.offset_x - x0 + wx) // lump_cell)
                    ly = int((y + fill.offset_y - y0 + wy) // lump_cell)
                    colour = pick_weighted(entries, _hash01(seed + 41, lx, ly))
                if fill.supersample > 1:
                    ss = fill.supersample
                    ar = ag = ab = 0.0
                    for sy in range(ss):
                        for sx in range(ss):
                            sc = _confetti_sub(entries, fill, seed, x * ss + sx,
                                               y * ss + sy, x0 * ss, y0 * ss, ss)
                            ar += sc[0]
                            ag += sc[1]
                            ab += sc[2]
                    colour = (ar / (ss * ss), ag / (ss * ss), ab / (ss * ss))
            elif fill.kind == "mottle":
                # smooth multi-octave field chooses from the weighted palette,
                # with a fine weighted dither breaking up the flat regions
                palette = expand_colours(fill.colours) or [fill.colour, fill.colour2, fill.colour3]
                entries = [(c, 1) for c in palette]
                ang = math.radians(fill.angle)
                stretch = max(0.05, fill.stretch)
                u = (x * math.cos(ang) + y * math.sin(ang)) * stretch
                v = (-x * math.sin(ang) + y * math.cos(ang)) / stretch
                n = _fbm(seed + 53, u, v, max(1.0, fill.cells), fill.octaves,
                         fill.roughness)
                n = min(1.0, max(0.0, 0.5 + (n - 0.5) * fill.contrast))
                if fill.families > 1:
                    # palette families at the coarse scale, a high-pass field
                    # picks the exact colour inside the chosen family
                    ordered = sorted(palette, key=lambda c: 0.299*c[0] + 0.587*c[1] + 0.114*c[2])
                    per = len(ordered) / fill.families
                    fi = min(fill.families - 1, int(n * fill.families))
                    fam = ordered[int(fi * per):int((fi + 1) * per)]
                    n2 = _fbm(seed + 57, u, v, max(1.0, fill.cells * 0.5),
                              fill.octaves, fill.roughness)
                    n2 = min(1.0, max(0.0, 0.5 + (n2 - 0.5) * fill.contrast))
                    colour = fam[min(len(fam) - 1, int(n2 * len(fam)))]
                else:
                    colour = pick_weighted(entries, n)
                if fill.dither > 0 and _hash01(seed + 59, x, y) < fill.dither:
                    colour = pick_weighted(entries, _hash01(seed + 61, x, y))
            elif fill.kind == "blobs":
                # stamp discs on a jittered grid, then dither their edges
                entries = [(tuple(c), 1) for c in expand_colours(fill.colours)]
                if not entries:
                    entries = [(fill.colour, 1), (fill.colour2, 1), (fill.colour3, 1)]
                cell = max(2, fill.cells)
                gx0 = x // cell
                gy0 = y // cell
                best_d = 1e9
                best_col = None
                best_r = 1.0
                for oy in (-1, 0, 1):
                    for ox in (-1, 0, 1):
                        cx = gx0 + ox + 128
                        cy = gy0 + oy + 128
                        px = (gx0 + ox + _hash01(seed + 101, cx, cy)) * cell
                        py = (gy0 + oy + _hash01(seed + 103, cx, cy)) * cell
                        radius = (0.35 + 0.65 * _hash01(seed + 107, cx, cy)) * cell * fill.scale
                        d = math.sqrt((x - px) ** 2 + (y - py) ** 2)
                        if d < radius and d < best_d:
                            best_d = d
                            best_r = radius
                            best_col = pick_weighted(entries, _hash01(seed + 109, cx, cy))
                if best_col is not None:
                    colour = best_col
                    speckle = fill.blend
                    if best_d > best_r * 0.7:
                        speckle = max(speckle, fill.dither)
                    if speckle > 0 and _hash01(seed + 113, x, y) < speckle:
                        colour = pick_weighted(entries, _hash01(seed + 61, x, y))
                elif fill.coverage:
                    colour = (255, 0, 255)
                else:
                    colour = pick_weighted(entries, _hash01(seed + 61, x, y))
            elif fill.kind == "patchdict":
                # tile a dictionary of small patches across the canvas
                size = max(1, fill.patch_size)
                count = len(fill.patches) or len(fill.patch_indices)
                if count:
                    overlap = max(0, min(size - 1, fill.patch_overlap))
                    stride = max(1, size - overlap)
                    blocks_x = max(1, (field.width - size) // stride + 1) if field.width > size else 1
                    blocks_y = max(1, (field.height - size) // stride + 1) if field.height > size else 1
                    # a pixel belongs to the earliest block that covers it, so the
                    # first block paints its full extent and later ones keep overlaps
                    px_ = x + fill.offset_x - x0
                    py_ = y + fill.offset_y - y0
                    bx = min(max(0, (px_ - size) // stride + 1) if px_ >= size else 0, blocks_x - 1)
                    by = min(max(0, (py_ - size) // stride + 1) if py_ >= size else 0, blocks_y - 1)
                    weights = fill.patch_weights or [1] * count
                    if overlap:
                        ti = _seam_tile(field, seed, bx, by, size, stride, weights,
                                        fill.patch_indices, fill.patches, table,
                                        x0, y0, fill.patch_topk, fill.patch_greedy)
                    else:
                        total = sum(weights) or 1
                        pick = int(_hash01(seed + 83, bx, by) * total)
                        acc = 0
                        ti = count - 1
                        for i, w in enumerate(weights):
                            acc += w
                            if pick < acc:
                                ti = i
                                break
                    lx = x + fill.offset_x - x0 - bx * stride
                    ly = y + fill.offset_y - y0 - by * stride
                    if overlap and ((bx > 0 and lx < overlap) or (by > 0 and ly < overlap)):
                        # keep the pixels placed by earlier blocks
                        colour = tuple(field.rgb[base + x])
                        continue
                    at = ly * size + lx
                    if fill.patch_indices:
                        tile_idx = fill.patch_indices[ti]
                        idx = tile_idx[at] if at < len(tile_idx) else tile_idx[0]
                        colour = tuple(table.colours[idx]) if table is not None else fill.colour
                    else:
                        tile = fill.patches[ti]
                        colour = tuple(tile[at]) if at < len(tile) else tuple(tile[0])
                else:
                    colour = fill.colour
            elif fill.kind == "quilt":
                box_key = (x0, y0, x1, y1)
                canvas = _quilt_field(fill, seed, box_key, table)
                colour = canvas[y - y0][x - x0] or fill.colour
            elif fill.kind == "streaks":
                # Soft parallel streaks: a sine profile across the stroke
                # direction, domain-warped by low-frequency noise.
                angle = math.radians(fill.angle)
                u = ((x + fill.offset_x - x0) * math.cos(angle)
                     + (y + fill.offset_y - y0) * math.sin(angle))
                period = max(2.0, fill.cells)
                wobble = _fbm(seed + 91, x, y, max(2.0, period * 0.5),
                              2, fill.roughness) - 0.5
                t = 0.5 + 0.5 * math.sin(
                    (u + wobble * period * max(0.0, fill.scale))
                    / period * 6.283185307179586)
                t = t ** max(0.2, fill.contrast)
                colour = mix(fill.colour, colour2, t)
            elif fill.kind == "hazard":
                # Tileable diagonal hazard bands.  The coordinate is
                # normalised per axis and multiplied by even integers, so a
                # full-texture wrap adds an even number of bands and the
                # stripe phase matches exactly on every edge.
                ax = max(2, (w // 64) * 2)
                ay = max(2, (h // 64) * 2)
                u = ((x + fill.offset_x - x0) / max(1, w) * ax
                     + (y + fill.offset_y - y0) / max(1, h) * ay)
                bands = max(1, fill.cells)
                duty = min(0.95, max(0.05, fill.duty))
                colour = (colour2 if (u * bands) % 1.0 < duty
                          else fill.colour)
            elif fill.kind == "dots":
                cell = max(2, fill.cells)
                dx = _mod(x - x0 + 0.5, cell) - cell / 2.0
                dy = _mod(y - y0 + 0.5, cell) - cell / 2.0
                radius = cell * (0.18 + 0.22 * (1.0 - (y - y0) / h))
                colour = colour2 if dx * dx + dy * dy <= radius * radius else fill.colour
            elif fill.kind == "grid":
                cell = max(2, fill.cells)
                line = max(1, cell // 4)
                colour = (colour2 if (x - x0) % cell < line or (y - y0) % cell < line
                          else fill.colour)
            elif fill.kind == "rings":
                cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
                radius = math.hypot(x - cx, y - cy) / max(1.0, min(w, h) / 2.0)
                wave = 0.5 + 0.5 * math.sin(radius * max(1, fill.cells) * 3.141592653589793
                                            - t * fill.speed * 6.283185307179586)
                colour = mix(fill.colour, colour2, wave)
            elif fill.kind == "radial":
                cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
                radius = min(1.0, math.hypot(x - cx, y - cy)
                             / max(1.0, math.hypot(w, h) / 2.0))
                colour = mix(fill.colour, colour2, radius * max(0.01, fill.scale))
            elif fill.kind == "lens":
                cx = (x0 + x1) / 2.0
                cy = (y0 + y1) / 2.0
                rx = max(1.0, w / 2.0)
                ry = max(1.0, h / 2.0)
                dx = (x + 0.5 - cx) / rx
                dy = (y + 0.5 - cy) / ry
                rad = math.hypot(dx, dy)
                t1 = max(0.0, min(1.0, rad / 0.46)) ** 1.4
                t2 = max(0.0, min(1.0, (rad - 0.40) / 0.60)) ** 1.4
                col = mix(fill.colour, colour2, t1)
                col = mix(col, colour3, t2)
                cells = max(1, min(16, fill.cells))
                depth = max(0.0, min(1.0, fill.contrast * 0.30))
                wd = 0.026
                if cells > 1:
                    for k in range(cells):
                        rr = 0.27 + 0.62 * k / (cells - 1)
                        d = abs(rad - rr)
                        if d < wd:
                            f = 1.0 - depth * (1.0 - d / wd)
                            col = (col[0] * f, col[1] * f, col[2] * f)
                        elif d < wd + 0.022:
                            col = mix(col, colour2, 0.18 * (1.0 - (d - wd) / 0.022))
                if 0.68 < rad < 0.95:
                    ang = math.atan2(dy, dx)
                    tick = abs(((ang / (2.0 * math.pi) * 32.0 + 0.5) % 1.0) - 0.5)
                    if tick < 0.055:
                        col = (col[0] * 0.55, col[1] * 0.55, col[2] * 0.55)
                hl = fill.accent if max(fill.accent) > 0 else (255, 224, 190)
                a = math.radians(fill.angle)
                ca, sa = math.cos(a), math.sin(a)
                ux, uy = dx + 0.29, dy + 0.33
                hx1 = ux * ca - uy * sa
                hy1 = ux * sa + uy * ca
                refl = math.exp(-((hx1 / 0.40) ** 2 + (hy1 / 0.145) ** 2))
                if rad < 0.94:
                    col = mix(col, hl, min(1.0, refl * 0.82))
                ux, uy = dx - 0.29, dy - 0.34
                hx2 = ux * ca - uy * sa
                hy2 = ux * sa + uy * ca
                refl2 = math.exp(-((hx2 / 0.21) ** 2 + (hy2 / 0.095) ** 2))
                if rad < 0.78:
                    col = mix(col, hl, refl2 * 0.25)
                colour = col
            elif fill.kind == "swirl":
                cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
                dx, dy = x - cx, y - cy
                radius = math.hypot(dx, dy) / max(1.0, min(w, h) / 2.0)
                angle = math.atan2(dy, dx) + radius * max(1, fill.cells) * 0.35
                wave = 0.5 + 0.5 * math.sin(angle * 3.0 + radius * 7.0
                                            + t * fill.speed * 6.283185307179586)
                colour = mix(fill.colour, colour2, wave)
            elif fill.kind == "noise":
                cell = max(1, fill.cells)
                gx, gy = (x - x0) // cell, (y - y0) // cell
                n = (_hash01(seed, gx, gy) * 0.6
                     + _hash01(seed + 17, gx * 3 + 1, gy * 5 + 2) * 0.4)
                n = min(1.0, max(0.0, (n - 0.5) * fill.contrast + 0.5))
                colour = mix(fill.colour, colour2, n)
            elif fill.kind == "scanlines":
                cell = max(2, fill.cells)
                band = 0 if (y - y0) % cell < max(1, cell // 2) else 1
                f = (x - x0) / w
                colour = mix(fill.colour, colour2, (0.2 if band == 0 else 0.7) + f * 0.1)
            elif fill.kind == "carbon":
                cell = max(2, fill.cells)
                a = int(math.floor((x - x0) / cell)) + int(math.floor((y - y0) / cell))
                b = int(math.floor((x - x0 - y + y0) / cell))
                colour = colour2 if (a + b) % 2 else fill.colour
            elif fill.kind == "hex":
                cell = max(3, fill.cells)
                row = int(math.floor((y - y0) / cell))
                offset = (cell // 2) if row % 2 else 0
                col = int(math.floor((x - x0 + offset) / cell))
                cx = x0 + col * cell - offset + cell / 2.0
                cy = y0 + row * cell + cell / 2.0
                radius = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
                colour = colour2 if radius > cell * 0.36 else fill.colour
            elif fill.kind == "bricks":
                cell = max(2, fill.cells)
                row = int(math.floor((y - y0) / cell))
                offset = (cell // 2) if row % 2 else 0
                mort = ((x - x0 + offset) % (cell * 2) < 1
                        or (y - y0) % cell < 1)
                colour = colour2 if mort else fill.colour
            elif fill.kind == "gradient":
                angle = math.radians(fill.angle)
                u = ((x - x0) / w) * math.cos(angle) + ((y - y0) / h) * math.sin(angle)
                v = min(1.0, max(0.0, (u + 1.0) / 2.0))
                colour = mix(fill.colour, colour2, v * max(0.01, fill.scale))
            elif fill.kind == "diamonds":
                cell = max(2, fill.cells)
                dx = abs((x - x0) % cell - cell / 2.0)
                dy = abs((y - y0) % cell - cell / 2.0)
                colour = colour2 if dx + dy < cell * 0.5 else fill.colour
            elif fill.kind == "waves":
                phase = t * fill.speed * 6.283185307179586
                u = (x - x0) / w * 3.141592653589793 * 2 * max(1, fill.cells)
                v = (y - y0) / h * 3.141592653589793 * 2
                colour = mix(fill.colour, colour2,
                             0.5 + 0.5 * math.sin(u + v + phase))
            elif fill.kind == "voronoi":
                cell = max(3, fill.cells)
                gx, gy = int(math.floor((x - x0) / cell)), int(math.floor((y - y0) / cell))
                best, best_id = 1e9, 0
                for oy in (-1, 0, 1):
                    for ox in (-1, 0, 1):
                        px = x0 + (gx + ox) * cell + _hash01(seed, gx + ox, gy + oy) * cell
                        py = y0 + (gy + oy) * cell + _hash01(seed + 3, gx + ox, gy + oy) * cell
                        d = (x - px) ** 2 + (y - py) ** 2
                        if d < best:
                            best = d
                            best_id = (gx + ox) * 31 + (gy + oy) * 17
                colour = mix(fill.colour, colour2, _hash01(seed + 9, best_id, 1))
            elif fill.kind == "circuit":
                cell = max(2, fill.cells)
                gx, gy = int(math.floor((x - x0) / cell)), int(math.floor((y - y0) / cell))
                trace = _hash01(seed, gx, gy)
                on_line = (x - x0) % cell < 1 or (y - y0) % cell < 1
                spark = trace > 0.86 and ((x - x0) % cell < 3 or (y - y0) % cell < 3)
                colour = colour2 if on_line or spark else fill.colour
            elif fill.kind == "halftone":
                cell = max(2, fill.cells)
                dx = abs((x - x0) % cell - cell / 2.0)
                dy = abs((y - y0) % cell - cell / 2.0)
                radius = cell * (0.10 + 0.40 * (1.0 - (y - y0) / h))
                colour = colour2 if dx * dx + dy * dy <= radius * radius else fill.colour
            elif fill.kind == "camo":
                cell = max(1, fill.cells)
                gx, gy = (x - x0) // cell, (y - y0) // cell
                n = (_hash01(seed, gx, gy) * 0.55
                     + _hash01(seed + 5, gx * 2, gy * 3) * 0.30
                     + _hash01(seed + 11, gx * 5, gy * 7) * 0.15)
                colour = mix(fill.colour, colour2, 1.0 if n > 0.58 else 0.0)
            elif fill.kind == "hologram":
                cell = max(2, fill.cells)
                scan = 0.25 if (y - y0) % cell < max(1, cell // 2) else 0.5
                shimmer = 0.5 + 0.5 * math.sin(
                    (x - x0) / w * 12.0 + (y - y0) / h * 5.0
                    + t * fill.speed * 6.283185307179586)
                colour = mix(fill.colour, colour2, min(1.0, scan + shimmer * 0.35))
            elif fill.kind == "profile":
                # stop positions are fractions of the canvas height, so a
                # profile stays registered even when the shape is a sub-rect
                colour = profile_colour(fill.stops, y, field.height)
            elif fill.kind == "brushed":
                # light from the top-left, plus jitter
                f = 0.80 + 0.34 * (1.0 - (y - y0) / h)
                f *= 0.94 + 0.12 * (1.0 - (x - x0) / w)
                f += (rnd(seed + x * 3, y * 29) - 0.5) * (fill.brushed or 0.10)
                colour = (fill.colour[0] * f, fill.colour[1] * f, fill.colour[2] * f)
            else:
                colour = fill.colour
            if fill.pulse:
                lum = max(0.0, min(1.0, (0.299 * colour[0] + 0.587 * colour[1]
                                         + 0.114 * colour[2]) / 255.0))
                wave = 0.5 + 0.5 * math.sin(
                    t * (0.5 + fill.speed * 0.25) * math.tau + fill.phase)
                colour = mix(colour, colour2, fill.pulse * wave * lum * lum)
            if fill.mode == "palette" and fill.palette is not None and table is not None:
                ramp = fill.palette
                if fill.palette2 is not None:
                    mask_n = _fbm(seed + 991, x, y,
                                  max(2.0, fill.cells) * 2.0, 2, 0.5)
                    if mask_n > fill.split:
                        ramp = fill.palette2
                colour = _ramp_colour(ramp, colour, table)
            if fill.brushed and fill.kind != "brushed":
                jitter = (rnd(seed + x * 7, y * 131) - 0.5) * fill.brushed * 255
                colour = (colour[0] + jitter, colour[1] + jitter, colour[2] + jitter)
            if fill.light_angle is not None:
                nx = (x + 0.5 - (x0 + x1) / 2.0) / max(1.0, w / 2.0)
                ny = (y + 0.5 - (y0 + y1) / 2.0) / max(1.0, h / 2.0)
                la = math.radians(fill.light_angle)
                lit = fill.light_ambient + fill.light_strength * max(
                    0.0, nx * math.cos(la) + ny * math.sin(la))
                colour = (colour[0] * lit, colour[1] * lit, colour[2] * lit)
            field.rgb[base + x] = [clamp(c) for c in colour]


def sample(field: Field, x: int, y: int) -> tuple[float, float, float]:
    px = field.get(x, y)
    return (px[0], px[1], px[2])


def is_light(rgb) -> bool:
    return luma(rgb) > 232
