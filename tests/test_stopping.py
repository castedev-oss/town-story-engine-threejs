"""Stopping a render by any means (Ctrl-C, kill, closed window, a parent that gives up) leaves no Chrome and no
temporary folder behind."""
import glob
import json
import os
import signal
import subprocess
import sys
import threading
import time

import pytest

from conftest import ROOT

for _p in (ROOT / "bounce", ROOT / "bounce" / "render", ROOT):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))
import browser  # noqa: E402
import run  # noqa: E402

posix_only = pytest.mark.skipif(sys.platform == "win32", reason="POSIX signals")
SETTEST = str(ROOT / "bounce" / "scenes" / "settest.py")
RENDER = str(ROOT / "bounce" / "render" / "render.py")


def _no_leftover_processes(profile):
    out = subprocess.run(["pgrep", "-f", profile], capture_output=True, text=True).stdout.strip()
    return out == ""


def _profiles_of(owner):
    """Chrome profiles (from their .pid files) started by the process `owner`."""
    found = []
    for f in glob.glob(os.path.join(browser.PROFILES_DIR, "tse_chrome_*.pid")):
        try:
            with open(f, encoding="utf-8") as fh:
                if json.load(fh).get("owner") == owner:
                    found.append(f[:-len(".pid")])
        except (OSError, ValueError):
            pass
    return found


def _wait_for(cond, seconds, what):
    end = time.time() + seconds
    while time.time() < end:
        got = cond()
        if got:
            return got
        time.sleep(0.1)
    raise AssertionError("timed out waiting for " + what)


def _long_bake(tmp_path, monkeypatch):
    """The settest bake made 30 times longer, so a render is surely still drawing when we stop it."""
    monkeypatch.setenv("SET", "school_front")
    monkeypatch.delenv("LOOK", raising=False)
    monkeypatch.delenv("ANGLES", raising=False)
    data = run.load_scene(SETTEST).bake(24)
    data["frames"] = data["frames"] * 30
    path = tmp_path / "bake.json"
    path.write_text(json.dumps(data))
    return str(path)


def _assert_clean(profile):
    time.sleep(0.5)
    assert _no_leftover_processes(profile), "Chrome is still running for " + profile
    assert not os.path.exists(profile) and not os.path.exists(profile + ".pid")


@posix_only
@pytest.mark.browser
@pytest.mark.parametrize("sig", ["SIGTERM", "SIGHUP"])
def test_render_stopped_by_signal_cleans_up(tmp_path, monkeypatch, sig):
    bake = _long_bake(tmp_path, monkeypatch)
    out = tmp_path / "frames"
    p = subprocess.Popen([sys.executable, RENDER, bake, str(out), "--res", "270x480"],
                         stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    try:
        _wait_for(lambda: (out / "0001.png").exists(), 180, "the first frame")     # mid-render
        profiles = _profiles_of(p.pid)
        assert len(profiles) == 1
        p.send_signal(getattr(signal, sig))
        stdout, stderr = p.communicate(timeout=60)
    finally:
        if p.poll() is None:
            p.kill()
    assert p.returncode == 130, stdout + stderr
    assert stdout.strip().splitlines()[-1] == "Stopped."
    assert "Traceback" not in stdout + stderr
    _assert_clean(profiles[0])


STUBBORN = """import signal, sys, time
sys.path[:0] = [%r, %r]
import browser
signal.signal(signal.SIGTERM, signal.SIG_IGN)           # a render.py that will not stop when asked
with browser.Browser(browser.find_browser(), 160, 90) as b:
    time.sleep(600)
"""


@posix_only
@pytest.mark.browser
def test_run_kills_renderer_and_its_chrome_after_the_grace(monkeypatch):
    """run.py asks render.py to stop; if it is still running after the grace, it kills it, then its Chrome."""
    started = {}
    real_popen = subprocess.Popen

    def popen(*a, **kw):
        p = real_popen(*a, **kw)
        started.setdefault("p", p)                     # the renderer; later Popens are ps calls of the sweep
        return p
    monkeypatch.setattr(run.subprocess, "Popen", popen)
    cmd = [sys.executable, "-c", STUBBORN % (str(ROOT), str(ROOT / "bounce" / "render"))]

    def ctrl_c_when_ready():
        _wait_for(lambda: "p" in started and _profiles_of(started["p"].pid), 60, "Chrome to start")
        os.kill(os.getpid(), signal.SIGINT)           # Ctrl-C in run.py (this test process) only
    t = threading.Thread(target=ctrl_c_when_ready, daemon=True)
    t.start()
    profile_box = {}
    real_kill = run._kill_renderer_chrome

    def kill_chrome(pid):
        profile_box["profiles"] = _profiles_of(pid)
        real_kill(pid)
    monkeypatch.setattr(run, "_kill_renderer_chrome", kill_chrome)
    with pytest.raises(KeyboardInterrupt):
        run._run_renderer(cmd, grace=2)
    t.join(5)
    assert started["p"].poll() is not None
    assert len(profile_box["profiles"]) == 1
    _assert_clean(profile_box["profiles"][0])


STORY = """import os, time
FPS = 24
SEGMENTS = [("a", 0, 1, "school_front", None), ("b", 1, 2, "school_front", None),
            ("c", 2, 3, "school_front", None), ("d", 3, 4, "school_front", None)]
def frames_of(t0, t1):
    return int(t0 * FPS), int(t1 * FPS)
def build(index=None):
    here = os.path.dirname(os.path.abspath(__file__))
    open(os.path.join(here, "started_" + os.environ.get("SEG", "?")), "w").close()
    time.sleep(600)                                    # a segment that is still being made
"""


@posix_only
def test_story_render_stop_stops_every_segment(tmp_path):
    clip = tmp_path / "clip"
    clip.mkdir()
    (clip / "story.py").write_text(STORY)
    p = subprocess.Popen([sys.executable, str(ROOT / "bounce" / "tools" / "story_render.py"), str(clip),
                          "--jobs", "3"], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    try:
        _wait_for(lambda: len(list(clip.glob("started_*"))) == 3, 60, "three segments to start")
        assert not _no_leftover_processes(str(clip / "story.py"))
        p.send_signal(signal.SIGTERM)
        stdout, stderr = p.communicate(timeout=60)
    finally:
        if p.poll() is None:
            p.kill()
    assert p.returncode == 130, stdout + stderr
    assert stdout.strip().splitlines()[-1] == "Stopped."
    assert "Traceback" not in stdout + stderr
    time.sleep(0.5)
    assert _no_leftover_processes(str(clip / "story.py")), "a run.py segment is still running"
    assert sorted(f.name for f in clip.glob("started_*")) == ["started_0", "started_1", "started_2"]


DIES_AT_ONCE = """import sys, time
sys.path[:0] = [%r, %r]
import browser
with browser.Browser(browser.find_browser(), 160, 90) as b:   # no stop handler: SIGTERM ends it with no cleanup
    time.sleep(600)
"""


@posix_only
@pytest.mark.browser
def test_run_stops_chrome_of_a_renderer_that_died_without_cleanup(monkeypatch):
    started = {}
    real_popen = subprocess.Popen

    def popen(*a, **kw):
        p = real_popen(*a, **kw)
        started.setdefault("p", p)                     # the renderer; later Popens are ps calls of the sweep
        return p
    monkeypatch.setattr(run.subprocess, "Popen", popen)
    profiles = []

    def ctrl_c_when_ready():
        profiles.extend(_wait_for(lambda: "p" in started and _profiles_of(started["p"].pid), 60, "Chrome"))
        os.kill(os.getpid(), signal.SIGINT)
    t = threading.Thread(target=ctrl_c_when_ready, daemon=True)
    t.start()
    with pytest.raises(KeyboardInterrupt):
        run._run_renderer([sys.executable, "-c", DIES_AT_ONCE % (str(ROOT), str(ROOT / "bounce" / "render"))],
                          grace=30)
    t.join(5)
    assert started["p"].returncode == -signal.SIGTERM        # it died at once, well inside the grace
    assert len(profiles) == 1
    _assert_clean(profiles[0])
