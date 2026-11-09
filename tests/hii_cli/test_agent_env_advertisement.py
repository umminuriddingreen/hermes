"""Tests for the AI_AGENT / HII_AGENT harness-attribution env vars.

Port of earendil-works/pi#7493: entry points advertise the agent harness to
child processes via the cross-agent ``AI_AGENT`` standard plus a
hii-specific marker, without clobbering an outer harness.

The AI_AGENT value must equal hii' id in the public agent-harness
registry (``hii-agent`` in huggingface.js ``agent-harnesses.ts``) —
standard-var matching there is exact, so any other value is attributed to
"unknown".

The terminal backends additionally export both vars inside every wrapped
shell command (``BaseEnvironment._wrap_command``) so the marker reaches
REMOTE backends (Docker/SSH/Modal/Daytona/Vercel, remote plugin backends) whose exec
environment does not inherit the hii process env, and survives the
cross-session leak guard that strips ``HII_SESSION_*`` from subprocess
envs in engaged multi-session hosts.
"""

import os
import subprocess

from hii_cli.main import _advertise_agent_env

# Registry id — must stay in sync with huggingface.js agent-harnesses.ts.
HARNESS_ID = "hii-agent"


class TestAdvertiseAgentEnv:
    def test_sets_both_vars_when_unset(self, monkeypatch):
        monkeypatch.delenv("AI_AGENT", raising=False)
        monkeypatch.delenv("HII_AGENT", raising=False)
        _advertise_agent_env()
        assert os.environ["AI_AGENT"] == HARNESS_ID
        assert os.environ["HII_AGENT"] == "true"

    def test_does_not_clobber_outer_harness(self, monkeypatch):
        monkeypatch.setenv("AI_AGENT", "pi")
        monkeypatch.delenv("HII_AGENT", raising=False)
        _advertise_agent_env()
        assert os.environ["AI_AGENT"] == "pi"
        assert os.environ["HII_AGENT"] == "true"



class TestWrapCommandAdvertisesHarness:
    """The shell-level export in BaseEnvironment._wrap_command."""

    def _wrap(self, command: str) -> str:
        from tools.environments.local import LocalEnvironment

        env = LocalEnvironment.__new__(LocalEnvironment)
        env._snapshot_ready = False
        env._session_id = "testsession0"
        env._cwd_marker = "__HII_CWD_testsession0__"
        env._snapshot_path = "/tmp/hii-snap-testsession0.sh"
        env._snapshot_passthrough_names = set()
        return env._wrap_command(command, "/tmp")



    def test_shell_sets_default_and_preserves_outer(self):
        """Run the wrapped script through real bash both ways."""
        wrapped = self._wrap('echo "AI=$AI_AGENT HII=$HII_AGENT"')

        clean_env = {k: v for k, v in os.environ.items()
                     if k not in ("AI_AGENT", "HII_AGENT")}
        out = subprocess.run(
            ["bash", "-c", wrapped], capture_output=True, text=True,
            env=clean_env, timeout=30,
            check=False,
        )
        assert f"AI={HARNESS_ID} HII=true" in out.stdout

        outer_env = dict(clean_env, AI_AGENT="pi", HII_AGENT="false")
        out = subprocess.run(
            ["bash", "-c", wrapped], capture_output=True, text=True,
            env=outer_env, timeout=30,
            check=False,
        )
        assert "AI=pi HII=false" in out.stdout
