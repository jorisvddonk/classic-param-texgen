"""Comment-preserving JSON5 edits.

The editor must not reformat a hand-written manifest: comments, ordering and
formatting are the author's. So instead of "load -> mutate -> dump", we parse
the source with spans, and splice only the values that actually change.

Supported edits:

    set_value(source, path, value)
    insert_value(source, path, index, value)
    delete_value(source, path, index)

`path` is a tuple of keys and indices, e.g.
("textures", "panel", "ops", 2, "paint", "fill", "colour").
"""

from __future__ import annotations

import json
import re  # used by the writer helpers
from dataclasses import dataclass


class JSON5Error(ValueError):
    pass


@dataclass
class Parsed:
    value: object
    spans: dict[tuple, tuple[int, int]]
    source: str
    key_spans: dict[tuple, tuple[int, int]] = None  # type: ignore[assignment]


_WS = " \t\r\n\f\v\u00a0\ufeff"


class _Parser:
    def __init__(self, text: str):
        self.text = text
        self.i = 0
        self.spans: dict[tuple, tuple[int, int]] = {}
        self.key_spans: dict[tuple, tuple[int, int]] = {}
        self.path: list = []

    def error(self, message: str) -> JSON5Error:
        line = self.text.count("\n", 0, self.i) + 1
        column = self.i - self.text.rfind("\n", 0, self.i)
        return JSON5Error(f"{message} at line {line}, column {column}")

    # -- scanning ---------------------------------------------------------
    def skip(self) -> None:
        text = self.text
        length = len(text)
        i = self.i
        while i < length:
            char = text[i]
            if char in _WS:
                i += 1
                continue
            if char == "/" and i + 1 < length:
                if text[i + 1] == "/":
                    end = text.find("\n", i + 2)
                    i = length if end < 0 else end + 1
                    continue
                if text[i + 1] == "*":
                    end = text.find("*/", i + 2)
                    if end < 0:
                        raise self.error("unterminated block comment")
                    i = end + 2
                    continue
            break
        self.i = i

    def peek(self) -> str:
        self.skip()
        return self.text[self.i] if self.i < len(self.text) else ""

    def expect(self, char: str) -> None:
        if self.peek() != char:
            raise self.error(f"expected {char!r}")
        self.i += 1

    # -- values -----------------------------------------------------------
    def parse_value(self):
        start = self.i
        self.skip()
        start = self.i
        char = self.text[self.i] if self.i < len(self.text) else ""
        if char == "{":
            value = self.parse_object()
        elif char == "[":
            value = self.parse_array()
        elif char in "\"'":
            value = self.parse_string()
        else:
            value = self.parse_scalar()
        self.spans[tuple(self.path)] = (start, self.i)
        return value

    def parse_object(self) -> dict:
        self.expect("{")
        result = {}
        while True:
            self.skip()
            if self.peek() == "}":
                self.i += 1
                return result
            key_start = self.i
            if self.peek() in "\"'":
                key = self.parse_string()
                key_end = self.i
            else:
                start = self.i
                text = self.text
                length = len(text)
                char = text[start] if start < length else ""
                if not (char.isalpha() or char in "_$"):
                    raise self.error("expected a key")
                end = start + 1
                while end < length:
                    char = text[end]
                    if char.isalnum() or char in "_$":
                        end += 1
                    else:
                        break
                key = text[start:end]
                self.i = end
                key_end = end
            if self.i == key_start:
                raise self.error("empty key")
            self.expect(":")
            self.key_spans[tuple(self.path + [key])] = (key_start, key_end)
            self.path.append(key)
            result[key] = self.parse_value()
            self.path.pop()
            self.skip()
            char = self.peek()
            if char == ",":
                self.i += 1
            elif char == "}":
                self.i += 1
                return result
            else:
                raise self.error("expected ',' or '}'")

    def parse_array(self) -> list:
        self.expect("[")
        result = []
        while True:
            self.skip()
            if self.peek() == "]":
                self.i += 1
                return result
            self.path.append(len(result))
            result.append(self.parse_value())
            self.path.pop()
            self.skip()
            char = self.peek()
            if char == ",":
                self.i += 1
            elif char == "]":
                self.i += 1
                return result
            else:
                raise self.error("expected ',' or ']'")

    def parse_string(self) -> str:
        quote = self.text[self.i]
        self.i += 1
        out = []
        while self.i < len(self.text):
            char = self.text[self.i]
            if char == quote:
                self.i += 1
                return "".join(out)
            if char == "\\":
                self.i += 1
                escape = self.text[self.i]
                mapping = {"n": "\n", "t": "\t", "r": "\r", "b": "\b",
                           "f": "\f", "v": "\v", "0": "\0"}
                out.append(mapping.get(escape, escape))
                self.i += 1
                continue
            out.append(char)
            self.i += 1
        raise self.error("unterminated string")

    def parse_scalar(self):
        for literal, value in (("true", True), ("false", False), ("null", None)):
            if self.text.startswith(literal, self.i):
                self.i += len(literal)
                return value
        text = self.text
        length = len(text)
        start = self.i
        i = start
        if i < length and text[i] in "+-":
            i += 1
        if i + 1 < length and text[i] == "0" and text[i + 1] in "xX":
            i += 2
            digits = i
            while i < length and text[i] in "0123456789abcdefABCDEF":
                i += 1
            if i == digits:
                raise self.error("bad hex number")
            token = text[start:i]
            self.i = i
            return int(token, 16)
        digits = False
        while i < length and text[i].isdigit():
            i += 1
            digits = True
        if i < length and text[i] == ".":
            i += 1
            while i < length and text[i].isdigit():
                i += 1
                digits = True
        if not digits:
            raise self.error("expected a value")
        is_float = False
        if i < length and text[i] in "eE":
            j = i + 1
            if j < length and text[j] in "+-":
                j += 1
            if j < length and text[j].isdigit():
                is_float = True
                i = j
                while i < length and text[i].isdigit():
                    i += 1
        if "." in text[start:i]:
            is_float = True
        token = text[start:i]
        self.i = i
        return float(token) if is_float else int(token)


def parse(source: str) -> Parsed:
    parser = _Parser(source)
    value = parser.parse_value()
    parser.skip()
    if parser.i != len(source):
        raise parser.error("trailing content")
    parsed = Parsed(value=value, spans=parser.spans, source=source)
    parsed.key_spans = parser.key_spans
    return parsed


# ------------------------------------------------------------------ writing


def _indent_of(source: str, position: int) -> str:
    line_start = source.rfind("\n", 0, position) + 1
    match = re.match(r"[ \t]*", source[line_start:])
    return match.group(0) if match else ""


def _format(value, indent: str) -> str:
    text = json.dumps(value, ensure_ascii=False)
    if len(indent) + len(text) <= 76:
        return text
    nested = json.dumps(value, ensure_ascii=False, indent=2)
    return nested.replace("\n", "\n" + indent)


def set_value(source: str, path: tuple, value) -> str:
    parsed = parse(source)
    span = parsed.spans.get(tuple(path))
    if span is None:
        raise JSON5Error(f"no value at {path}")
    start, end = span
    return source[:start] + _format(value, _indent_of(source, start)) + source[end:]


def set_values(source: str, updates: list[tuple[tuple, object]]) -> str:
    """Apply several edits, keeping earlier offsets valid."""
    parsed = parse(source)
    splices = []
    for path, value in updates:
        span = parsed.spans.get(tuple(path))
        if span is None:
            raise JSON5Error(f"no value at {path}")
        splices.append((span[0], span[1], _format(value, _indent_of(source, span[0]))))
    for start, end, text in sorted(splices, reverse=True):
        source = source[:start] + text + source[end:]
    return source


def delete_key(source: str, path: tuple) -> str:
    """Remove an object key (and its value), keeping the rest byte-identical."""
    parsed = parse(source)
    key_span = parsed.key_spans.get(tuple(path))
    value_span = parsed.spans.get(tuple(path))
    if key_span is None or value_span is None:
        raise JSON5Error(f"no key at {path}")
    start, value_end = key_span[0], value_span[1]
    tail = source[value_end:]
    comma = re.match(r"\s*,", tail)
    if comma:
        return source[:start] + source[value_end + comma.end():]
    head = source[:start]
    previous = re.search(r",\s*$", head)
    if previous:
        return source[:previous.start()] + source[value_end:]
    return source[:start] + source[value_end:]


def rename_key(source: str, path: tuple, new_key: str) -> str:
    """Rename an object key, leaving the value text (and comments) in place."""
    parsed = parse(source)
    span = parsed.key_spans.get(tuple(path))
    if span is None:
        raise JSON5Error(f"no key at {path}")
    start, end = span
    return source[:start] + json.dumps(new_key) + source[end:]


def insert_key(source: str, path: tuple, key: str, value) -> str:
    """Add a new key to an object, keeping the existing formatting."""
    parsed = parse(source)
    span = parsed.spans.get(tuple(path))
    if span is None:
        raise JSON5Error(f"no object at {path}")
    start, end = span
    depth = len(path)
    children = sorted(
        (key for key in parsed.spans
         if len(key) == depth + 1 and key[:depth] == tuple(path)
         and isinstance(key[-1], str)),
        key=lambda k: parsed.spans[k][0])
    indent = _indent_of(source, start) + "  "
    text = f"{json.dumps(key)}: {_format(value, indent)}"
    if not children:
        return (source[:start + 1] + f"\n{indent}{text}\n"
                + _indent_of(source, start) + source[end - 1:])
    last_end = parsed.spans[children[-1]][1]
    return source[:last_end] + f",\n{indent}{text}" + source[last_end:]


def _array_span(parsed: Parsed, path: tuple) -> tuple[int, int]:
    span = parsed.spans.get(tuple(path))
    if span is None:
        raise JSON5Error(f"no array at {path}")
    return span


def insert_value(source: str, path: tuple, index: int, value) -> str:
    parsed = parse(source)
    if not isinstance(_lookup(parsed.value, path), list):
        raise JSON5Error(f"{path} is not an array")
    start, end = _array_span(parsed, path)
    indent = _indent_of(source, start) + "  "
    body = source[start + 1:end - 1]
    items = [item for item in _children(parsed, path)]
    text = _format(value, indent)
    if not items:
        inner = f"\n{indent}{text},\n{_indent_of(source, start)}"
        return source[:start + 1] + inner + source[end - 1:]
    if index >= len(items):
        insert_at = items[-1][1]
        return source[:insert_at] + f",\n{indent}{text}" + source[insert_at:]
    insert_at = items[max(0, index)][0]
    return source[:insert_at] + f"{text},\n{indent}" + source[insert_at:]


def delete_value(source: str, path: tuple, index: int) -> str:
    parsed = parse(source)
    items = _children(parsed, path)
    if not isinstance(_lookup(parsed.value, path), list) or index >= len(items):
        raise JSON5Error(f"no item {index} at {path}")
    start, end = items[index]
    # take the following comma if present, else the preceding one
    tail = source[end:]
    comma = re.match(r"\s*,", tail)
    if comma:
        return source[:start] + source[end + comma.end():]
    head = source[:start]
    comma = re.search(r",\s*$", head)
    if comma:
        return source[:comma.start()] + source[end:]
    return source[:start] + source[end:]


def move_value(source: str, path: tuple, source_index: int, target: int) -> str:
    """Reorder an array item, carrying its text (and comments) with it."""
    if source_index == target:
        return source
    parsed = parse(source)
    items = _children(parsed, path)
    if not 0 <= source_index < len(items):
        raise JSON5Error(f"no item {source_index} at {path}")
    start, end = items[source_index]
    snippet = source[start:end]
    tail = source[end:]
    comma = re.match(r"\s*,", tail)
    if comma:
        trimmed = source[:start] + source[end + comma.end():]
    else:
        head = source[:start]
        previous = re.search(r",\s*$", head)
        if previous:
            trimmed = source[:previous.start()] + source[end:]
        else:
            trimmed = source[:start] + source[end:]
    return _insert_snippet(trimmed, path, target, snippet)


def _insert_snippet(source: str, path: tuple, index: int, snippet: str) -> str:
    parsed = parse(source)
    start, end = _array_span(parsed, path)
    items = _children(parsed, path)
    indent = _indent_of(source, start) + "  "
    if not items:
        return (source[:start + 1] + f"\n{indent}{snippet},\n"
                + _indent_of(source, start) + source[end - 1:])
    index = max(0, min(index, len(items) - 1))
    insert_at = items[index][0]
    return source[:insert_at] + f"{snippet},\n{indent}" + source[insert_at:]


def _children(parsed: Parsed, path: tuple) -> list[tuple[int, int]]:
    """Spans of the array's direct children, in order."""
    depth = len(path)
    items = [(tuple(key), span) for key, span in parsed.spans.items()
             if len(key) == depth + 1
             and key[:depth] == tuple(path)
             and isinstance(key[-1], int)]
    items.sort(key=lambda item: item[0][-1])
    return [span for _, span in items]


def _lookup(value, path: tuple):
    for key in path:
        value = value[key]
    return value


def comments(source: str) -> list[str]:
    """Every comment in the source, for tests and the editor's diff view."""
    found = []
    index = 0
    while index < len(source):
        if source.startswith("//", index):
            end = source.find("\n", index)
            found.append(source[index:len(source) if end < 0 else end])
            index = len(source) if end < 0 else end
        elif source.startswith("/*", index):
            end = source.find("*/", index + 2)
            if end < 0:
                break
            found.append(source[index:end + 2])
            index = end + 2
        elif source[index] in "\"'":
            quote = source[index]
            index += 1
            while index < len(source) and source[index] != quote:
                index += 2 if source[index] == "\\" else 1
            index += 1
        else:
            index += 1
    return found
