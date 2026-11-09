"""Resolve HII_HOME for standalone skill scripts.

Skill scripts may run outside the hii process (system Python, nix env,
CI) where ``hii_constants`` is not importable.  This module provides the
same ``get_hii_home()`` contract without requiring it on ``sys.path``.

When ``hii_constants`` IS available it is used directly so profile
resolution and any future enhancements are picked up automatically.
"""

from __future__ import annotations

import os
from pathlib import Path

try:
    from hii_constants import get_hii_home
except (ModuleNotFoundError, ImportError):

    def get_hii_home() -> Path:
        """Return the hii home directory (default: ``~/.hii``)."""
        val = os.environ.get("HII_HOME", "").strip()
        return Path(val) if val else Path.home() / ".hii"
