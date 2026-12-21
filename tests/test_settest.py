import os
import subprocess
import sys

import pytest

from conftest import ROOT

RUN = str(ROOT / "bounce" / "run.py")
SETTEST = str(ROOT / "bounce" / "scenes" / "settest.py")


def run_settest(set_name, out, env_extra=None):
    env = dict(os.environ, SET=set_name)
    env.update(env_extra or {})
    return subprocess.run([sys.executable, RUN, SETTEST, "--sheet-only", "--out", str(out)],
                          capture_output=True, text=True, env=env, timeout=600)


@pytest.mark.browser
def test_settest_clean_set_prints_flicker_none(tmp_path):
    r = run_settest("school_front", tmp_path / "o")
    assert r.returncode == 0, r.stdout + r.stderr
    assert r.stdout.count("flicker: none") == 6, r.stdout


@pytest.mark.browser
def test_settest_coplanar_boxes_exit_1_after_stills(tmp_path):
    r = run_settest("flickerbox", tmp_path / "o", {"TSE_SETLIB": str(ROOT / "tests" / "fixtures" / "flicker_set")})
    assert r.returncode == 1, r.stdout + r.stderr
    assert "areas at frame" in r.stdout or "area at frame" in r.stdout, r.stdout
    assert list((tmp_path / "o").glob("sheet_*.jpg")), r.stdout          # the stills were saved first
