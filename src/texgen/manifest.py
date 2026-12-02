"""Read and write manifests (JSON5: comments, trailing commas, bare keys)."""

from __future__ import annotations

from pathlib import Path

import json5

from .model import Manifest


class ManifestError(ValueError):
    pass


def load(path: str | Path) -> Manifest:
    path = Path(path)
    try:
        data = json5.loads(path.read_text())
    except Exception as error:  # json5 raises its own error types
        raise ManifestError(f"{path}: {error}") from error
    try:
        return Manifest.model_validate(data)
    except Exception as error:
        raise ManifestError(f"{path}: {error}") from error


def dumps(manifest: Manifest) -> str:
    """Canonical JSON5. Comments in hand-written files are not preserved."""
    data = manifest.model_dump(exclude_none=True)
    return json5.dumps(data, indent=2, sort_keys=False, quote_keys=True,
                       trailing_commas=False) + "\n"


def save(manifest: Manifest, path: str | Path) -> None:
    Path(path).write_text(dumps(manifest))
