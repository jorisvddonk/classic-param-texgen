"""classic-param-texgen: parameterised, palette-indexed texture generation.

Manifest in, frames out. No detection, no engine formats.
"""

from .manifest import load, dumps
from .model import Manifest
from .palette import ColourTable, load_palette
from .render import Rendered, render, render_texture

__all__ = ["Manifest", "ColourTable", "load_palette", "Rendered", "render",
           "render_texture", "load", "dumps"]
__version__ = "0.1.0"
