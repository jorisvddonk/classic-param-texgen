"""Keep the npm CLI package metadata in sync with the Python package."""

from __future__ import annotations

import json
from pathlib import Path

from texgen.model import Manifest

ROOT = Path(__file__).resolve().parent.parent


def test_npm_schema_is_current():
    schema = json.loads((ROOT / "cli" / "schema.json").read_text())
    assert schema == Manifest.model_json_schema()


def test_npm_package_metadata():
    package = json.loads((ROOT / "package.json").read_text())
    assert package["name"] == "classic-param-texgen"
    assert package["license"] == "MIT-0"
    assert "dist/cli.js" in package["bin"].values()
    schema = json.loads((ROOT / "cli" / "schema.json").read_text())
    assert schema["title"] == "Manifest"
