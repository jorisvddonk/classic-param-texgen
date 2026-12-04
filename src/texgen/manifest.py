"""Read and write manifests (JSON5: comments, trailing commas, bare keys)."""

from __future__ import annotations

from pathlib import Path

import json5

from . import json5edit
from .model import Manifest


class ManifestError(ValueError):
    pass


def loads(text: str, source: str = "<manifest>") -> Manifest:
    """Parse JSON5 with the span parser, then validate with the models."""
    try:
        data = json5edit.parse(text).value
    except Exception as error:
        raise ManifestError(f"{source}: {error}") from error
    try:
        return Manifest.model_validate(data)
    except Exception as error:
        raise ManifestError(f"{source}: {error}") from error


def load(path: str | Path) -> Manifest:
    path = Path(path)
    return loads(path.read_text(), str(path))


def dumps(manifest: Manifest) -> str:
    """Canonical JSON5. Comments in hand-written files are not preserved."""
    data = manifest.model_dump(exclude_none=True, by_alias=True)
    return json5.dumps(data, indent=2, sort_keys=False, quote_keys=True,
                       trailing_commas=False) + "\n"


def save(manifest: Manifest, path: str | Path) -> None:
    Path(path).write_text(dumps(manifest))
