from __future__ import annotations

import re
from pathlib import Path
from typing import get_args

from texgen.model import OpUnion

ROOT = Path(__file__).resolve().parent.parent


def op_keys() -> list[str]:
    keys: list[str] = []
    for cls in get_args(OpUnion):
        keys.extend(name for name in cls.model_fields if name != "name")
    return keys


def test_every_op_has_its_own_documented_example():
    """Each model op needs a `## `op`` section with a live gallery example."""
    keys = op_keys()
    assert len(keys) == 46
    docs = (ROOT / "docs" / "src" / "reference" / "ops.md").read_text()
    sections = {}
    for part in re.split(r"(?m)^## ", docs)[1:]:
        lines = part.splitlines(keepends=True)
        sections[lines[0].strip()] = "".join(lines[1:])
    for key in keys:
        heading = f"`{key}`"
        assert heading in sections, f"ops.md has no `## {heading}` section"
        assert f'data-gallery="ops" data-op="{key}"' in sections[heading], (
            f"ops.md `{key}` section has no live gallery example")


def test_every_op_has_a_tailored_gallery_entry():
    """The ops gallery must contain at least one example labelled for each op."""
    keys = op_keys()
    gallery = (ROOT / "web" / "src" / "docs" / "galleries.ts").read_text()
    gallery = gallery.split("const OPS_GALLERY = [", 1)[1]
    gallery = gallery.split("const GALLERIES", 1)[0]
    labels = re.findall(r'label:\s*"([^"]+)"', gallery)
    for key in keys:
        matches = [label for label in labels
                   if label == key or label.startswith(f"{key} ")]
        assert matches, f"OPS_GALLERY has no example for `{key}`"
