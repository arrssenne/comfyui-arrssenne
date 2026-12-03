"""Top-level package for comfyui-Arrssenne."""

__all__ = [
    "NODE_CLASS_MAPPINGS",
    "NODE_DISPLAY_NAME_MAPPINGS",
    "WEB_DIRECTORY",
]

__author__ = "arrssenne"
__email__ = "duneimf@gmail.com"
__version__ = "0.0.1"

from .src.comfyui_arrssenne.nodes import NODE_CLASS_MAPPINGS
from .src.comfyui_arrssenne.nodes import NODE_DISPLAY_NAME_MAPPINGS

# JS du pack (web/) : vue compacte du chat Ziggart (arrssenne_compact_chat.js).
WEB_DIRECTORY = "./web"
