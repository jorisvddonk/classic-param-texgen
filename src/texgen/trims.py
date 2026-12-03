"""Edge trims: coloured bands inside (`in`) or outside (`out`) a silhouette.

A trim is a distance band measured from the shape's edge, so it follows any
outline (polygons, chamfers, masks). Trims are applied in order, which makes it
possible to build layered borders from a single paint op:

    trim: [
      { side: "in",  size: 40, colour: [0, 0, 0] },    // fill the interior
      { side: "in",  size: 2,  colour: [48, 0, 0] },   // red inner edge
      { side: "out", size: 2,  colour: [0, 0, 48] },   // blue outer edge
    ]

Distances use the same 4-neighbour steps as `dilate`/`erode`, so a band of
`size: N` is exactly `N` pixels thick (Manhattan distance on diagonals).
"""

from __future__ import annotations

from .field import Field, mix
from .model import Trim


def _distances(mask: bytearray, width: int, height: int, from_inside: bool,
               limit: int) -> list[int]:
    """Distance from every pixel to the nearest seed pixel, capped at `limit`.

    Seeds are the inside pixels (`from_inside`) or the outside pixels. -1 means
    the pixel was not reached within the cap.
    """
    total = width * height
    dist = [-1] * total
    queue: list[int] = []
    for index in range(total):
        if bool(mask[index]) == from_inside:
            dist[index] = 0
            queue.append(index)
    head = 0
    while head < len(queue):
        index = queue[head]
        head += 1
        current = dist[index]
        if current >= limit:
            continue
        x = index % width
        if x > 0:
            neighbour = index - 1
            if dist[neighbour] < 0:
                dist[neighbour] = current + 1
                queue.append(neighbour)
        if x + 1 < width:
            neighbour = index + 1
            if dist[neighbour] < 0:
                dist[neighbour] = current + 1
                queue.append(neighbour)
        if index >= width:
            neighbour = index - width
            if dist[neighbour] < 0:
                dist[neighbour] = current + 1
                queue.append(neighbour)
        if index + width < total:
            neighbour = index + width
            if dist[neighbour] < 0:
                dist[neighbour] = current + 1
                queue.append(neighbour)
    return dist


def paint(field: Field, mask: bytearray, trims: list[Trim],
          frame: int = 0, frames: int = 1) -> None:
    width, height = field.width, field.height
    total = width * height
    for trim in trims:
        size = max(0, int(trim.size))
        if size == 0:
            continue
        from_inside = trim.side == "out"
        dist = _distances(mask, width, height, from_inside, size)
        band = bytearray(total)
        # `in` bands are made of shape pixels, `out` bands of outside pixels
        wanted = 0 if trim.side == "out" else 1
        for index in range(total):
            if mask[index] == wanted and 0 < dist[index] <= size:
                band[index] = 1
        if not any(band):
            continue

        region = mask
        if trim.side == "out":
            region = bytearray(1 if mask[i] or band[i] else 0 for i in range(total))
        highlight = list(trim.highlight)
        shadow = list(trim.shadow)
        colour = list(trim.colour)
        style = trim.style

        if style in ("none", "raised", "inset"):
            for index in range(total):
                if band[index]:
                    field.rgb[index] = colour
            if style == "none":
                continue
            # shade the outermost edge of the band, like `borders.paint` does
            for y in range(height):
                base = y * width
                for x in range(width):
                    index = base + x
                    if not band[index]:
                        continue
                    up = y == 0 or not region[index - width]
                    left = x == 0 or not region[index - 1]
                    down = y == height - 1 or not region[index + width]
                    right = x == width - 1 or not region[index + 1]
                    if style == "inset":
                        if up or left:
                            field.rgb[index] = shadow
                        elif down or right:
                            field.rgb[index] = highlight
                    else:
                        if up or left:
                            field.rgb[index] = highlight
                        elif down or right:
                            field.rgb[index] = shadow
            continue

        # extended styles paint the band in one pass so they can skip pixels
        for y in range(height):
            base = y * width
            for x in range(width):
                index = base + x
                if not band[index]:
                    continue
                up = y == 0 or not region[index - width]
                left = x == 0 or not region[index - 1]
                down = y == height - 1 or not region[index + width]
                right = x == width - 1 or not region[index + 1]
                edge = up or left or down or right
                distance = dist[index]
                rgb = colour
                paint = True
                if style == "bevel":
                    if up or left:
                        rgb = highlight
                    elif down or right:
                        rgb = shadow
                    else:
                        rgb = list(mix(trim.colour, trim.highlight, 0.25))
                elif style == "groove":
                    if up or left:
                        rgb = shadow
                    elif down or right:
                        rgb = highlight
                    else:
                        rgb = list(mix(trim.colour, trim.shadow, 0.30))
                elif style == "ridge":
                    rgb = highlight if edge else colour
                elif style == "outline":
                    paint = edge
                    rgb = highlight
                elif style == "double":
                    paint = distance == 1 or distance == size
                    rgb = highlight if distance == 1 else colour
                elif style == "dashed":
                    paint = (x + y) // 2 % 3 != 0
                elif style == "dotted":
                    paint = (x + y) % 4 == 0
                    rgb = highlight
                elif style == "glow":
                    rgb = list(mix(trim.highlight, trim.colour,
                                   0.15 + 0.65 * distance / max(1, size)))
                elif style == "gradient":
                    rgb = list(mix(trim.colour, trim.highlight,
                                   distance / max(1, size)))
                elif style == "pulse":
                    on = (frame + distance + x // 2) % 2 == 0
                    rgb = highlight if on else colour
                if paint:
                    field.rgb[index] = rgb
