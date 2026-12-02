from __future__ import annotations

import base64
import json

import pytest
from fastapi.testclient import TestClient

from texgen.server import create_app

COLOURS = [[0, 0, 0]] + [[63, 63, 63]] * 255
MANIFEST = "// keep this comment\n" + json.dumps({
    "version": 1,
    "canvas": {"width": 8, "height": 8},
    "palette": {"colours": COLOURS, "bits": 6},
    "textures": {
        "box": {
            "frames": 1,
            "seed": "box",
            "ops": [
                {"paint": {"shape": {"kind": "whole"},
                           "fill": {"kind": "flat", "colour": [63, 63, 63]}}},
            ],
        },
    },
}, indent=2) + "\n"


@pytest.fixture()
def client(tmp_path):
    path = tmp_path / "manifest.json5"
    path.write_text(MANIFEST)
    return TestClient(create_app(path)), path


def test_render_png_and_indices(client):
    api, _ = client
    png = api.get("/api/render/box/0.png")
    assert png.status_code == 200
    assert png.headers["content-type"] == "image/png"
    assert png.content[:8] == b"\x89PNG\r\n\x1a\n"

    idx = api.get("/api/render/box/0.idx")
    assert idx.status_code == 200
    assert idx.headers["x-width"] == "8"
    assert len(idx.content) == 64


def test_render_both(client):
    api, _ = client
    body = api.get("/api/render/box/0.json").json()
    assert len(base64.b64decode(body["indices"])) == 64
    assert base64.b64decode(body["png"])[:4] == b"\x89PNG"


def test_edit_keeps_comments(client):
    api, path = client
    response = api.post("/api/edit", json={
        "updates": [[["textures", "box", "ops", 0, "paint", "fill", "colour"],
                     [0, 0, 0]]],
    })
    assert response.status_code == 200, response.text
    text = path.read_text()
    assert "// keep this comment" in text
    # and the change took effect: the render is now black
    idx = api.get("/api/render/box/0.idx").content
    assert set(idx) == {0}


def test_schema_and_textures(client):
    api, _ = client
    assert "textures" in api.get("/api/schema").json()["properties"]
    names = [t["name"] for t in api.get("/api/textures").json()["textures"]]
    assert names == ["box"]


def test_move_ops(client):
    api, path = client
    api.post("/api/edit", json={"inserts": [
        [["textures", "box", "ops"], 1,
         {"bevel": {"strength": 0.1}}],
        [["textures", "box", "ops"], 2,
         {"grain": {"amount": 0.05}}],
    ]})
    response = api.post("/api/edit", json={
        "moves": [[["textures", "box", "ops"], 2, 0]],
    })
    assert response.status_code == 200, response.text
    from texgen import json5edit as edit

    ops = edit.parse(path.read_text()).value["textures"]["box"]["ops"]
    assert "grain" in ops[0]
    assert "// keep this comment" in path.read_text()
