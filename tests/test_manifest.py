from __future__ import annotations

import json
from pathlib import Path

from texgen import load
from texgen.manifest import dumps

ROOT = Path(__file__).resolve().parent.parent
EXAMPLE = ROOT / "manifests" / "example.json5"


def test_load_fills_defaults():
    manifest = load(EXAMPLE)
    assert manifest.name == "example"
    panel = manifest.textures["panel"]
    assert panel.name == "panel"
    assert (panel.width, panel.height) == (64, 64)
    assert panel.frames == 6
    assert panel.alpha_index == 255


def test_round_trip():
    manifest = load(EXAMPLE)
    again = load_text(dumps(manifest))
    assert again.model_dump() == manifest.model_dump()


def load_text(text: str):
    path = ROOT / "tests" / "_tmp_manifest.json5"
    path.write_text(text)
    try:
        return load(path)
    finally:
        path.unlink()


def test_schema_mentions_ops():
    from texgen.model import Manifest

    schema = Manifest.model_json_schema()
    assert "textures" in schema["properties"]
    text = json.dumps(schema)
    for kind in ("chamfer", "polygon", "chart", "grain", "alpha"):
        assert kind in text
