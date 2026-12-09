"""Terminal preview features: image display, markdown rendering, interactive block exploration."""

import base64
import logging
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Optional

logger = logging.getLogger(__name__)


# ── Terminal graphics capability detection ───────────────────────────────

def detect_terminal_graphics() -> dict:
    """Detect what graphics protocols the terminal supports.
    
    Returns dict with:
        - inline: bool — can display inline images
        - protocol: str — 'kitty', 'iterm2', 'sixel', or None
        - external_viewer: bool — can open external viewer
    """
    caps = {"inline": False, "protocol": None, "external_viewer": True}
    
    # iTerm2 (macOS)
    if os.environ.get("ITERM_SESSION_ID"):
        caps["inline"] = True
        caps["protocol"] = "iterm2"
        return caps
    
    # Kitty
    if os.environ.get("TERM") == "xterm-kitty":
        caps["inline"] = True
        caps["protocol"] = "kitty"
        return caps
    
    # WezTerm
    if os.environ.get("TERM_PROGRAM") == "WezTerm":
        caps["inline"] = True
        caps["protocol"] = "sixel"  # WezTerm supports sixel
        return caps
    
    # Windows Terminal — limited support, use external viewer
    if os.environ.get("WT_SESSION"):
        # Windows Terminal doesn't support inline images well
        # Could try sixel but support is spotty
        return caps
    
    # Linux with various terminals
    term = os.environ.get("TERM", "")
    if "sixel" in term.lower():
        caps["inline"] = True
        caps["protocol"] = "sixel"
        return caps
    
    return caps


def display_image_inline(image_path: Path, max_width: int = 80, max_height: int = 24) -> bool:
    """Display image inline if terminal supports it.
    
    Tries protocols in order: kitty, iterm2, sixel.
    Returns True if displayed inline, False otherwise.
    """
    if not image_path.exists():
        logger.error("Image not found: %s", image_path)
        return False
    
    caps = detect_terminal_graphics()
    if not caps["inline"]:
        return False
    
    try:
        with open(image_path, "rb") as f:
            data = f.read()
        
        if caps["protocol"] == "kitty":
            return _display_kitty(data, max_width, max_height)
        elif caps["protocol"] == "iterm2":
            return _display_iterm2(data)
        elif caps["protocol"] == "sixel":
            return _display_sixel(data, max_width, max_height)
    except Exception as e:
        logger.error("Inline image display failed: %s", e)
    
    return False


def _display_kitty(data: bytes, max_width: int, max_height: int) -> bool:
    """Display image using kitty graphics protocol."""
    # Kitty protocol: ESC_G<base64 data>ESC\
    # For simplicity, send full image (kitty handles scaling)
    b64 = base64.b64encode(data).decode("ascii")
    # Control: a=t (transmit), f=100 (PNG), q=2 (suppress response)
    seq = f"\x1bGa=t,f=100,q=2,{b64}\x1b\\"
    sys.stdout.write(seq)
    sys.stdout.flush()
    return True


def _display_iterm2(data: bytes) -> bool:
    """Display image using iTerm2 inline image protocol."""
    # iTerm2: ESC]1337;File=inline=1:<base64>ESC\
    b64 = base64.b64encode(data).decode("ascii")
    seq = f"\x1b]1337;File=inline=1:{b64}\x07"
    sys.stdout.write(seq)
    sys.stdout.flush()
    return True


def _display_sixel(data: bytes, max_width: int, max_height: int) -> bool:
    """Display image using sixel graphics.
    
    Note: sixel encoding is complex. This is a placeholder that would need
    a proper sixel encoder (e.g., using Pillow + custom encoder).
    """
    # Sixel encoding is non-trivial. For now, return False to fall back.
    logger.debug("Sixel encoding not yet implemented")
    return False


def open_in_external_viewer(image_path: Path) -> bool:
    """Open image in external viewer (default system application)."""
    if not image_path.exists():
        logger.error("Image not found: %s", image_path)
        return False
    
    try:
        if sys.platform == "win32":
            os.startfile(str(image_path))
        elif sys.platform == "darwin":
            subprocess.run(["open", str(image_path)], check=True)
        else:
            # Linux: try xdg-open, then feh, then eog
            for cmd in (["xdg-open", str(image_path)], 
                       ["feh", str(image_path)],
                       ["eog", str(image_path)]):
                try:
                    subprocess.run(cmd, check=True, 
                                 stdout=subprocess.DEVNULL,
                                 stderr=subprocess.DEVNULL)
                    return True
                except (FileNotFoundError, subprocess.CalledProcessError):
                    continue
            return False
        return True
    except Exception as e:
        logger.error("Failed to open external viewer: %s", e)
        return False


def display_image(image_path: Path, prefer_inline: bool = True) -> bool:
    """Display image using best available method.
    
    Args:
        image_path: Path to image file
        prefer_inline: Try inline display first, fall back to external viewer
    
    Returns:
        True if displayed (inline or external), False otherwise
    """
    if prefer_inline:
        caps = detect_terminal_graphics()
        if caps["inline"] and display_image_inline(image_path):
            return True
    
    # Fall back to external viewer
    return open_in_external_viewer(image_path)