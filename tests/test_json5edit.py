from __future__ import annotations

from texgen import json5edit

SOURCE = """// top comment
{
  version: 1,   // keep me
  name: "demo",
  canvas: { width: 8, height: 8 },
  palette: { colours: [[0, 0, 0]], bits: 6 },
  textures: {
    /* one texture */
    panel: {
      frames: 1,
      seed: "panel",
      ops: [
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "flat", colour: [1, 2, 3] } } },  // first op
        { bevel: { strength: 0.06 } },
      ],
    },
  },
}
"""


def test_parse_paths_and_values():
    parsed = json5edit.parse(SOURCE)
    assert parsed.value["textures"]["panel"]["frames"] == 1
    assert ("textures", "panel", "ops", 1, "bevel", "strength") in parsed.spans


def test_set_value_keeps_comments_and_layout():
    out = json5edit.set_value(SOURCE, ("textures", "panel", "ops", 0,
                                      "paint", "fill", "colour"), [9, 9, 9])
    assert out.count("//") == 3
    assert "/* one texture */" in out
    assert "[9, 9, 9]" in out
    assert json5edit.parse(out).value["textures"]["panel"]["ops"][0]["paint"]["fill"]["colour"] == [9, 9, 9]


def test_set_scalar_keeps_inline_comment():
    out = json5edit.set_value(SOURCE, ("version",), 2)
    assert out.count("// keep me") == 1
    assert json5edit.parse(out).value["version"] == 2
    assert "version: 1" not in out


def test_insert_and_delete_keep_comments():
    added = json5edit.insert_value(
        SOURCE, ("textures", "panel", "ops"), 2, {"grain": {"amount": 0.1}})
    assert "/* one texture */" in added
    assert json5edit.parse(added).value["textures"]["panel"]["ops"][2]["grain"]["amount"] == 0.1
    removed = json5edit.delete_value(added, ("textures", "panel", "ops"), 1)
    ops = json5edit.parse(removed).value["textures"]["panel"]["ops"]
    assert len(ops) == 2 and "bevel" not in ops[1]
    assert "// first op" in removed


def test_apply_several_edits():
    out = json5edit.set_values(SOURCE, [
        (("name",), "renamed"),
        (("textures", "panel", "frames"), 4),
    ])
    parsed = json5edit.parse(out)
    assert parsed.value["name"] == "renamed"
    assert parsed.value["textures"]["panel"]["frames"] == 4
    assert "// top comment" in out


def test_comments_helper_ignores_strings():
    assert json5edit.comments('{"a": "// not a comment"} // yes') == ["// yes"]


def test_move_value_carries_comments():
    # move the last op ("bevel") before the first ("paint", which has a comment)
    moved = json5edit.move_value(SOURCE, ("textures", "panel", "ops"), 1, 0)
    ops = json5edit.parse(moved).value["textures"]["panel"]["ops"]
    assert "bevel" in ops[0]
    assert "paint" in ops[1]
    assert "// first op" in moved
    assert "/* one texture */" in moved


def test_move_value_noop():
    assert json5edit.move_value(SOURCE, ("textures", "panel", "ops"), 0, 0) == SOURCE
