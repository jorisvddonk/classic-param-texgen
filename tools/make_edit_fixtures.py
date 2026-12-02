# /// script
# requires-python = ">=3.11"
# dependencies = ["json5>=0.9"]
# ///
"""Record the text produced by the Python span editor for a batch of edits.

    uv run tools/make_edit_fixtures.py

`manifests/edits.json` lists the edits; `manifests/edits.golden.json` stores a
SHA-256 and length per manifest. `web/tools/validate_edits.mjs` applies the
same edits with the TypeScript editor and compares, so comment preservation
and formatting are byte-identical across the two implementations.
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

from texgen import json5edit  # noqa: E402


def apply(text: str, batch: dict) -> str:
    for path, value in batch.get("updates", []):
        text = json5edit.set_value(text, tuple(path), value)
    for path, index, value in batch.get("inserts", []):
        text = json5edit.insert_value(text, tuple(path), index, value)
    for path, index in batch.get("deletes", []):
        text = json5edit.delete_value(text, tuple(path), index)
    for path, source, target in batch.get("moves", []):
        text = json5edit.move_value(text, tuple(path), source, target)
    for path, key, value in batch.get("insertKeys", []):
        text = json5edit.insert_key(text, tuple(path), key, value)
    for path, new_key in batch.get("renames", []):
        text = json5edit.rename_key(text, tuple(path), new_key)
    for path in batch.get("deleteKeys", []):
        text = json5edit.delete_key(text, tuple(path))
    return text


def main() -> int:
    spec = json.loads((ROOT / "manifests" / "edits.json").read_text())
    golden = {"format": "texgen-edit-golden", "version": 1, "manifests": {}}
    for relative, batches in spec["manifests"].items():
        text = (ROOT / relative).read_text()
        for batch in batches:
            text = apply(text, batch)
        golden["manifests"][relative] = {
            "edits": len(batches),
            "length": len(text),
            "sha256": hashlib.sha256(text.encode()).hexdigest(),
        }
    out = ROOT / "manifests" / "edits.golden.json"
    out.write_text(json.dumps(golden, indent=1) + "\n")
    print(f"edit fixtures -> {out.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
