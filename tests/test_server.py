from __future__ import annotations

import base64

import pytest
from fastapi.testclient import TestClient

from texgen.server import create_app

COLOURS = [[0, 0, 0]] + [[63, 63, 63]] * 255
MANIFEST = """// keep this comment
{
  version: 1,
  canvas: { width: 8, height: 8 },
  palette: { colours: %s, bits: 6 },
  textures: {
    box: {
      frames: 1,
      seed: "box",
      ops: [
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "flat", colour: [63, 63, 63] } } },
      ],
    },
  },
}
""" % COLOURS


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


def test_schema_and_textures(client):
    api, _ = client
    assert "textures" in api.get("/api/schema").json()["properties"]
    names = [t["name"] for t in api.get("/api/textures").json()["textures"]]
    assert names == ["box"]


def test_llms_txt(client):
    api, _ = client
    response = api.get("/llms.txt")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/plain")
    assert "# classic-param-texgen" in response.text

    full = api.get("/llms-full.txt")
    assert full.status_code == 200
    assert full.headers["content-type"].startswith("text/plain")
    assert "# classic-param-texgen" in full.text
    assert "reference/ops.md" in full.text

    markdown = api.get("/markdown/ai.md")
    assert markdown.status_code == 200
    assert markdown.headers["content-type"].startswith("text/markdown")
    assert "# AI / LLM guide" in markdown.text


def test_server_is_read_only(client):
    """Stateless editor: no endpoint writes the manifest."""
    api, path = client
    before = path.read_text()
    for route in ("/api/edit", "/api/undo", "/api/redo", "/api/restore",
                  "/api/reload"):
        response = api.post(route, json={})
        assert response.status_code in (404, 405), route
    assert path.read_text() == before


def test_manifest_is_not_modified_by_reading(client):
    api, path = client
    before = path.read_text()
    body = api.get("/api/manifest").json()
    assert body["text"] == before
    assert "can_undo" not in body
    assert path.read_text() == before


VIRTUAL_MANIFEST = """{
  version: 1,
  canvas: { width: 8, height: 8 },
  palette: { colours: %s, bits: 6 },
  textures: {
    base: {
      virtual: true,
      frames: 1,
      seed: "base",
      ops: [
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "flat", colour: [63, 0, 0] } } },
      ],
    },
    variant: {
      frames: 1,
      seed: "base",
      ops: [
        { reference: "base" },
        { contrast: { amount: 0.2 } },
      ],
    },
  },
}
""" % COLOURS


def test_virtual_textures_listed_and_previewable(tmp_path):
    path = tmp_path / "virtual.json5"
    path.write_text(VIRTUAL_MANIFEST)
    api = TestClient(create_app(path))
    listed = api.get("/api/textures").json()["textures"]
    assert [(t["name"], t["virtual"]) for t in listed] == [
        ("base", True), ("variant", False)]
    preview = api.get("/api/render/base/0.png")
    assert preview.status_code == 200
    assert preview.content[:8] == b"\x89PNG\r\n\x1a\n"
    variant = api.get("/api/render/variant/0.idx")
    assert variant.status_code == 200
    assert len(variant.content) == 64
