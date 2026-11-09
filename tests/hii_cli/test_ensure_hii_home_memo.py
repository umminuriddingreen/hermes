"""ensure_hii_home is memoized per home path (perf: it runs on every
load_config), but a deleted home must still be recreated on the next call."""

import shutil

from hii_cli import config as cfg


def test_repeat_calls_are_memoized_but_deleted_home_is_recreated(tmp_path, monkeypatch):
    home = tmp_path / ".hii"
    monkeypatch.setenv("HII_HOME", str(home))

    cfg.ensure_hii_home()
    assert (home / "sessions").is_dir()

    # Memoized: a second call must not recreate a removed SUBDIR (the fast
    # path only re-checks the home root)…
    shutil.rmtree(home / "sessions")
    cfg.ensure_hii_home()
    assert not (home / "sessions").exists()

    # …but a vanished HOME re-runs the full walk and restores the skeleton.
    shutil.rmtree(home)
    cfg.ensure_hii_home()
    assert (home / "sessions").is_dir()


def test_distinct_home_paths_each_get_the_skeleton(tmp_path, monkeypatch):
    first = tmp_path / "a" / ".hii"
    second = tmp_path / "b" / ".hii"

    monkeypatch.setenv("HII_HOME", str(first))
    cfg.ensure_hii_home()

    # Profile switch: HII_HOME moves → the new path is ensured too.
    monkeypatch.setenv("HII_HOME", str(second))
    cfg.ensure_hii_home()

    assert (first / "logs").is_dir()
    assert (second / "logs").is_dir()
