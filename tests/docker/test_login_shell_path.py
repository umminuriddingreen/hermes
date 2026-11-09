"""Login shells in the image keep hii' own dirs on PATH.

Debian's ``/etc/profile`` resets PATH for every login shell, so without
``/etc/profile.d/hii.sh`` a ``bash -l`` (``docker exec <c> bash -l``, ssh, the
terminal tool's background ``bash -lic``) lost ``/opt/hii/bin`` and bare
``hii`` exited 127 (#56634).
"""
from __future__ import annotations

import subprocess


def test_login_shell_resolves_hii_to_the_image_shim(built_image: str) -> None:
    r = subprocess.run(
        ["docker", "run", "--rm", "-u", "hii", "--entrypoint", "bash", built_image,
         "-lc", 'echo "hii=$(command -v hii)"; echo "path=$PATH"'],
        capture_output=True, text=True, timeout=60, check=False,
    )
    assert r.returncode == 0, r.stderr
    lines = dict(line.split("=", 1) for line in r.stdout.splitlines() if "=" in line)
    assert lines["hii"] == "/opt/hii/bin/hii"
    entries = lines["path"].split(":")
    assert entries.index("/opt/hii/bin") < entries.index("/opt/hii/.venv/bin")
    assert entries.count("/opt/hii/bin") == 1
