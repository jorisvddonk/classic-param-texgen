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

from .field import Field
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


def paint(field: Field, mask: bytearray, trims: list[Trim]) -> None:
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

        colour = list(trim.colour)
        for index in range(total):
            if band[index]:
                field.rgb[index] = colour

        if trim.style == "none":
            continue

        # shade the outermost edge of the band, like `borders.paint` does for
        # an outline: raised lights the top/left, inset lights the bottom/right
        region = mask
        if trim.side == "out":
            region = bytearray(1 if mask[i] or band[i] else 0 for i in range(total))
        highlight = list(trim.highlight)
        shadow = list(trim.shadow)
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
                if trim.style == "inset":
                    if up or left:
                        field.rgb[index] = shadow
                    elif down or right:
                        field.rgb[index] = highlight
                else:
                    if up or left:
                        field.rgb[index] = highlight
                    elif down or right:
                        field.rgb[index] = shadow
