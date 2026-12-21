"""Run the JavaScript unit tests (bounce/render/web/tests/*.test.js) inside headless Chrome."""
import sys
import time
import urllib.parse

import pytest

from conftest import ROOT

sys.path.insert(0, str(ROOT / "bounce" / "render"))
sys.path.insert(0, str(ROOT))
import browser  # noqa: E402

WEB = ROOT / "bounce" / "render" / "web"
POLL_SECONDS = 60


def run_web_tests(files, extra_query=""):
    """Run the given test files (names under web/tests/) in Chrome; return {"passed": [...], "failed": [...]}."""
    setlib = ROOT / "bounce" / "render" / "setlib"
    setlib.mkdir(exist_ok=True)
    routes = {"/": str(WEB), "/assets/": str(ROOT / "assets"), "/setlib/": str(setlib)}
    query = "files=" + urllib.parse.quote(",".join(files), safe=",/.")
    if extra_query:
        query += "&" + extra_query
    server = browser.FileServer(routes)
    port = server.start()
    try:
        with browser.Browser(browser.find_browser(), 400, 400) as b:
            b.goto("http://127.0.0.1:%d/tests/run.html?%s" % (port, query))
            end = time.time() + POLL_SECONDS
            while time.time() < end:
                res = b.eval("window.testResults || null")
                if res is not None:
                    return res
                time.sleep(0.2)
            seen = b.eval("(window.testLog || []).join('\\n')") or ""
            raise AssertionError("The web tests did not finish within %d seconds. Page messages: %s"
                                 % (POLL_SECONDS, seen or "(none)"))
    finally:
        server.stop()


@pytest.mark.browser
def test_smoke():
    res = run_web_tests(["smoke.test.js"])
    assert not res["failed"], res["failed"]
    assert "three loads" in res["passed"]


@pytest.mark.browser
def test_failures_reported():
    res = run_web_tests(["smoke.test.js"], extra_query="fail=1")
    assert len(res["failed"]) == 1, res
    assert "three loads" in res["passed"]


@pytest.mark.browser
def test_looks():
    res = run_web_tests(["looks.test.js"])
    assert not res["failed"], res["failed"]
    assert len(res["passed"]) == 7, res


@pytest.mark.browser
def test_kit():
    res = run_web_tests(["kit.test.js"])
    assert not res["failed"], res["failed"]
    assert len(res["passed"]) == 26, res


@pytest.mark.browser
def test_camera():
    res = run_web_tests(["camera.test.js"])
    assert not res["failed"], res["failed"]
    assert len(res["passed"]) == 6, res


@pytest.mark.browser
def test_post():
    res = run_web_tests(["post.test.js"])
    assert not res["failed"], res["failed"]
    assert len(res["passed"]) == 12, res


@pytest.mark.browser
def test_avatar():
    res = run_web_tests(["avatar.test.js"])
    assert not res["failed"], res["failed"]
    assert len(res["passed"]) == 7, res


@pytest.mark.browser
def test_sets():
    res = run_web_tests(["sets.test.js"])
    assert not res["failed"], res["failed"]
    assert len(res["passed"]) == 15, res


@pytest.mark.browser
def test_blocks():
    res = run_web_tests(["blocks.test.js"])
    assert not res["failed"], res["failed"]
    assert len(res["passed"]) == 7, res


@pytest.mark.browser
def test_dof():
    res = run_web_tests(["dof.test.js"])
    assert not res["failed"], res["failed"]
    assert len(res["passed"]) == 6, res


@pytest.mark.browser
def test_blur():
    res = run_web_tests(["blur.test.js"])
    assert not res["failed"], res["failed"]
    assert len(res["passed"]) == 8, res


@pytest.mark.browser
def test_bounce():
    res = run_web_tests(["bounce.test.js"])
    assert not res["failed"], res["failed"]
    assert len(res["passed"]) == 5, res


@pytest.mark.browser
def test_flicker():
    res = run_web_tests(["flicker.test.js"])
    assert not res["failed"], res["failed"]
    assert len(res["passed"]) == 8, res


@pytest.mark.browser
def test_props():
    res = run_web_tests(["props.test.js"])
    assert not res["failed"], res["failed"]
    assert len(res["passed"]) == 7, res


def test_props_cover_propinfo():
    """Every propinfo prop has a builder in web/props.js, except the two the hand-item code builds."""
    import re
    from bounce.core import propinfo
    src = (WEB / "props.js").read_text()
    body = src[src.index("export const BUILDERS"):src.index("// A prop by name")]
    names = set(re.findall(r"(?:^|[\s{,])(\w+)(?=\s*[,:}])", body)) | {"console"}
    missing = set(propinfo.PROPS) - names - {"phone", "camera"}
    assert not missing, missing


@pytest.mark.browser
def test_creatures_and_saved_sets():
    res = run_web_tests(["creatures.test.js"])
    assert not res["failed"], res["failed"]


@pytest.mark.browser
def test_actor_extras():
    res = run_web_tests(["actorExtras.test.js"])
    assert not res["failed"], res["failed"]
    assert len(res["passed"]) == 7, res


@pytest.mark.browser
def test_effects_and_hiding():
    res = run_web_tests(["effects.test.js"])
    assert not res["failed"], res["failed"]
    assert len(res["passed"]) == 7, res


@pytest.mark.browser
def test_spooky():
    res = run_web_tests(["spooky.test.js"])
    assert not res["failed"], res["failed"]
    assert len(res["passed"]) == 4, res


def test_new_props_are_known_to_the_checks():
    from bounce.core import propinfo
    from bounce.tools import picture_check
    for n in ("desk", "ladder", "mic"):
        assert n in propinfo.PROPS
    assert "mic" in propinfo.HAND and propinfo.HELD_ALIAS["microphone"] == "mic"
    base = {"set": "baseplate"}
    b = dict(base, text="He grabs the microphone.", do=[{"who": "leo", "do": "hold", "item": "microphone"}])
    assert not picture_check.check_beat(b)[0] and not picture_check.check_beat(b)[2]
    for word, prop in (("ladder", "ladder"), ("desk", "desk")):
        b = dict(base, text="A %s." % word, props=[{"prop": prop, "name": word, "pos": [0, 0, 0]}])
        assert not picture_check.check_beat(b)[0] and not picture_check.check_beat(b)[2]
