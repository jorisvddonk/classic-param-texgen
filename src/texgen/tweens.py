"""Generic numeric tweens.

A tween is a path into the texture plus from/to values; paths use dots and may
address list indices or dict keys, e.g. ``ops.1.fill.scale`` or
``ops.2.shape.rect.0``. Integers stay integers, floats stay floats.
"""

from __future__ import annotations

import math

from .model import Texture, Tween


def _ease(kind: str, u: float) -> float:
    if kind == "linear":
        return u
    if kind == "sine":
        return 0.5 - 0.5 * math.cos(math.pi * u)
    if kind == "quad":
        return u * u
    if kind == "cubic":
        return u * u * u
    return 0.0 if u < 1.0 else 1.0


def _progress(tween: Tween, frame: int, frames: int) -> float:
    total = tween.duration if tween.duration > 0 else max(1, frames - 1)
    local = frame - tween.delay
    if tween.loop:
        local %= total
    else:
        local = max(0, min(total, local))
    u = local / total
    if tween.pingpong:
        u = u * 2.0 if u < 0.5 else 2.0 - u * 2.0
    return _ease(tween.ease, u)


def _set_in(container, parts: list[str], value: float):
    part = parts[0]
    rest = parts[1:]
    if isinstance(container, list):
        index = int(part)
        if not rest:
            current = container[index]
            container[index] = (int(round(value)) if isinstance(current, int)
                                and not isinstance(current, bool) else value)
            return container
        container[index] = _set_in(container[index], rest, value)
        return container
    if isinstance(container, tuple):
        items = list(container)
        index = int(part)
        if not rest:
            current = items[index]
            items[index] = (int(round(value)) if isinstance(current, int)
                            and not isinstance(current, bool) else value)
        else:
            items[index] = _set_in(items[index], rest, value)
        return tuple(items)
    if isinstance(container, dict):
        key = int(part) if part.lstrip("-").isdigit() and int(part) in container else part
        if not rest:
            current = container[key]
            container[key] = (int(round(value)) if isinstance(current, int)
                              and not isinstance(current, bool) else value)
        else:
            container[key] = _set_in(container[key], rest, value)
        return container
    # pydantic model
    name = part
    child = getattr(container, name)
    if not rest:
        current = child
        setattr(container, name, (int(round(value)) if isinstance(current, int)
                                  and not isinstance(current, bool) else value))
    else:
        setattr(container, name, _set_in(child, rest, value))
    return container


def apply(texture: Texture, frame: int) -> None:
    for tween in texture.animate:
        u = _progress(tween, frame, texture.frames)
        value = tween.from_value + (tween.to_value - tween.from_value) * u
        try:
            _set_in(texture, tween.path.split("."), value)
        except (AttributeError, IndexError, KeyError, TypeError, ValueError):
            continue
