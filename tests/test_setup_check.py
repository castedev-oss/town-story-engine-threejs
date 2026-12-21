import os
import shutil
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
for p in (ROOT, os.path.join(ROOT, "bounce", "render")):
    if p not in sys.path:
        sys.path.insert(0, p)

import browser  # noqa: E402
import setup_check  # noqa: E402


@pytest.fixture(autouse=True)
def clean_problems():
    setup_check.problems.clear()
    yield
    setup_check.problems.clear()


def fake_chrome(tmp_path):
    p = tmp_path / "chrome"
    p.write_text("x")
    return str(p)


def no_launch(monkeypatch, renderer="ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro)"):
    class FakeBrowser:
        def __init__(self, exe, w, h):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def gpu(self, timeout=30):
            return renderer

    monkeypatch.setattr(browser, "Browser", FakeBrowser)


def test_check_browser_found(monkeypatch, tmp_path, capsys):
    exe = fake_chrome(tmp_path)
    monkeypatch.setattr(browser, "find_browser", lambda: exe)
    no_launch(monkeypatch)
    assert setup_check.check_browser(False) is True
    out = capsys.readouterr().out
    assert "Chrome/Edge: " + exe in out
    assert "(GPU: ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro))" in out
    assert not setup_check.problems


def test_check_browser_software_gl_is_a_note_not_a_failure(monkeypatch, tmp_path, capsys):
    monkeypatch.setattr(browser, "find_browser", lambda: fake_chrome(tmp_path))
    no_launch(monkeypatch, renderer="ANGLE (Google, Vulkan, SwiftShader Device)")
    assert setup_check.check_browser(False) is True
    out = capsys.readouterr().out
    assert "[OPTIONAL]" in out and "slow" in out
    assert not setup_check.problems


def test_check_browser_launch_failure_still_passes(monkeypatch, tmp_path, capsys):
    exe = fake_chrome(tmp_path)
    monkeypatch.setattr(browser, "find_browser", lambda: exe)

    class Broken:
        def __init__(self, *a):
            pass

        def __enter__(self):
            raise browser.BrowserError("nope")

        def __exit__(self, *a):
            return False

    monkeypatch.setattr(browser, "Browser", Broken)
    assert setup_check.check_browser(False) is True
    assert "(GPU: unknown)" in capsys.readouterr().out
    assert not setup_check.problems


def test_check_browser_missing_no_fix(monkeypatch, capsys):
    monkeypatch.setattr(browser, "find_browser", lambda: None)
    assert setup_check.check_browser(False) is False
    out = capsys.readouterr().out
    assert "google.com/chrome" in out
    assert "python setup_check.py --fix" in out
    assert len(setup_check.problems) == 1


def test_check_browser_fix_on_mac_runs_brew(monkeypatch, capsys):
    monkeypatch.setattr(browser, "find_browser", lambda: None)
    monkeypatch.setattr(setup_check, "WIN", False)
    monkeypatch.setattr(setup_check, "MAC", True)
    monkeypatch.setattr(setup_check.shutil, "which", lambda n: "/opt/homebrew/bin/brew" if n == "brew" else None)
    ran = []
    monkeypatch.setattr(setup_check, "run", lambda cmd, **kw: ran.append(cmd) or True)
    assert setup_check.check_browser(True) is False
    assert ran == [["brew", "install", "--cask", "google-chrome"]]


def test_check_browser_fix_on_windows_runs_winget(monkeypatch, capsys):
    monkeypatch.setattr(browser, "find_browser", lambda: None)
    monkeypatch.setattr(setup_check, "WIN", True)
    monkeypatch.setattr(setup_check, "MAC", False)
    monkeypatch.setattr(setup_check.shutil, "which", lambda n: "C:/winget.exe" if n == "winget" else None)
    ran = []
    monkeypatch.setattr(setup_check, "run", lambda cmd, **kw: ran.append(cmd) or True)
    setup_check.check_browser(True)
    assert ran == [["winget", "install", "-e", "--id", "Google.Chrome", "--accept-source-agreements",
                    "--accept-package-agreements"]]


def test_check_browser_fix_on_linux_prints_link_only(monkeypatch, capsys):
    monkeypatch.setattr(browser, "find_browser", lambda: None)
    monkeypatch.setattr(setup_check, "WIN", False)
    monkeypatch.setattr(setup_check, "MAC", False)
    monkeypatch.setattr(setup_check, "run", lambda *a, **k: pytest.fail("must not install on Linux"))
    assert setup_check.check_browser(True) is False
    assert "google.com/chrome" in capsys.readouterr().out


def test_check_browser_fix_on_linux_prints_apt_command(monkeypatch, capsys):
    monkeypatch.setattr(browser, "find_browser", lambda: None)
    monkeypatch.setattr(setup_check, "WIN", False)
    monkeypatch.setattr(setup_check, "MAC", False)
    monkeypatch.setattr(shutil, "which", lambda n: "/usr/bin/" + n if n == "apt-get" else None)
    monkeypatch.setattr(setup_check, "run", lambda *a, **k: pytest.fail("must not run sudo"))
    assert setup_check.check_browser(True) is False
    assert "sudo apt-get install -y chromium" in capsys.readouterr().out


def test_check_browser_without_webgl2_is_a_problem(monkeypatch, tmp_path, capsys):
    monkeypatch.setattr(browser, "find_browser", lambda: fake_chrome(tmp_path))
    no_launch(monkeypatch, renderer="")
    setup_check.check_browser(False)
    out = capsys.readouterr().out
    assert "WebGL 2" in out and setup_check.problems


def test_check_browser_software_gl_note_says_how_long(monkeypatch, tmp_path, capsys):
    monkeypatch.setattr(browser, "find_browser", lambda: fake_chrome(tmp_path))
    no_launch(monkeypatch, renderer="ANGLE (Google, Vulkan, SwiftShader Device)")
    setup_check.check_browser(False)
    assert "minutes" in capsys.readouterr().out


def test_packages_include_websockets():
    assert ("websockets", "websockets", "talks to Chrome, which draws the video") in setup_check.PACKAGES


def test_no_blender_mentions():
    with open(os.path.join(ROOT, "setup_check.py"), encoding="utf-8") as fh:
        assert "blender" not in fh.read().lower()
