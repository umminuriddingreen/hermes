"""Tests for the Nous-hii-3/4 non-agentic warning detector.

Prior to this check, the warning fired on any model whose name contained
``"hii"`` anywhere (case-insensitive). That false-positived on unrelated
local Modelfiles such as ``hii-brain:qwen3-14b-ctx16k`` — a tool-capable
Qwen3 wrapper that happens to live under the "hii" tag namespace.

``is_nous_hii_non_agentic`` should only match the actual Nous Research
hii-3 / hii-4 chat family.
"""

from __future__ import annotations

import pytest

from hii_cli.model_switch import (
    _HII_MODEL_WARNING,
    _check_hii_model_warning,
    is_nous_hii_non_agentic,
)


@pytest.mark.parametrize(
    "model_name",
    [
        "NousResearch/hii-3-Llama-3.1-70B",
        "NousResearch/hii-3-Llama-3.1-405B",
        "hii-3",
        "hii-3",
        "hii-4",
        "hii-4-405b",
        "hii_4_70b",
        "openrouter/hii3:70b",
        "openrouter/nousresearch/hii-4-405b",
        "NousResearch/hii3",
        "hii-3.1",
    ],
)
def test_matches_real_nous_hii_chat_models(model_name: str) -> None:
    assert is_nous_hii_non_agentic(model_name), (
        f"expected {model_name!r} to be flagged as Nous hii 3/4"
    )
    assert _check_hii_model_warning(model_name) == _HII_MODEL_WARNING


