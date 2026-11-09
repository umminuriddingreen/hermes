"""Resolve HII_HOME for standalone skill scripts.

Skill scripts may run outside the hii process (e.g. system Python,
nix env, CI) where ``hii_constants`` is not importable.  This module
provides the same ``get_hii_home()`` and ``display_hii_home()``
contracts as ``hii_constants`` without requiring it on ``sys.path``.

When ``hii_constants`` IS available it is used directly so that any
future enhancements (profile resolution, Docker detection, etc.) are
picked up automatically.  The fallback path replicates the core logic
from ``hii_constants.py`` using only the stdlib.

All scripts under ``google-workspace/scripts/`` should import from here
instead of duplicating the ``HII_HOME = Path(os.getenv(...))`` pattern.
"""

from __future__ import annotations

import os
from pathlib import Path

try:
    from hii_constants import display_hii_home
    from hii_constants import get_hii_home
except (ModuleNotFoundError, ImportError):

    def get_hii_home() -> Path:
        """Return the hii home directory (default: ~/.hii).

        Mirrors ``hii_constants.get_hii_home()``."""
        val = os.environ.get("HII_HOME", "").strip()
        return Path(val) if val else Path.home() / ".hii"

    def display_hii_home() -> str:
        """Return a user-friendly ``~/``-shortened display string.

        Mirrors ``hii_constants.display_hii_home()``."""
        home = get_hii_home()
        try:
            return "~/" + home.relative_to(Path.home()).as_posix()
        except ValueError:
            return str(home)
