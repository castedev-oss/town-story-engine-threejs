"""Only sets three.js can draw are offered and accepted; a new set is a JS file in bounce/render/setlib/."""
import json
import sys
import types

import pytest
from PIL import Image

from conftest import ROOT

for _p in (ROOT / "bounce", ROOT / "bounce" / "render", ROOT):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))
import available_sets  # noqa: E402
import browser  # noqa: E402
import make_video  # noqa: E402
import render  # noqa: E402
import run  # noqa: E402

CAFETERIA = available_sets.message("atlantis")


def test_builtin_sets_come_from_index_js():
    assert available_sets.builtin() == ["school_front", "school_hall", "baseplate", "baseplate_night", "driveway", "park", "cafeteria", "bedroom"]


def test_index_js_forms(tmp_path):
    js = tmp_path / "index.js"
    js.write_text("import x from './a.js';\nexport const SETS = { school_front, 'park': buildPark, hall: h };\n")
    assert available_sets.builtin(str(js)) == ["school_front", "park", "hall"]


def test_saved_js_sets_count_and_json_alone_does_not(tmp_path):
    (tmp_path / "tiny_room.js").write_text("export function build() {}\n")
    (tmp_path / "north_pole.json").write_text("{}")
    names = available_sets.names(setlib=str(tmp_path))
    assert names == sorted(set(available_sets.builtin()) | {"tiny_room"}) or names == available_sets.builtin() + ["tiny_room"]
    assert available_sets.can_draw("tiny_room_night", setlib=str(tmp_path))
    assert not available_sets.can_draw("north_pole", setlib=str(tmp_path))


def test_night_rule_matches_main_js():
    assert available_sets.can_draw("school_hall_night")
    assert available_sets.builder_name("baseplate_night") == "baseplate_night"
    assert not available_sets.can_draw("atlantis_night")
    src = (ROOT / "bounce" / "render" / "web" / "main.js").read_text(encoding="utf-8")
    assert "set.endsWith('_night') && set !== 'baseplate_night'" in src


def test_problems_one_sentence_per_set():
    assert available_sets.problems(["school_front", "atlantis", "atlantis", "school_hall_night"]) == [CAFETERIA]


@pytest.mark.browser
def test_python_list_matches_what_the_page_can_build():
    """The JS SETS object, read by Chrome itself, has the same keys Python reads from index.js."""
    server = browser.FileServer({"/": render.WEB})
    port = server.start()
    try:
        with browser.Browser(browser.find_browser(), 200, 200) as b:
            b.goto("http://127.0.0.1:%d/index.html" % port)
            keys = b.eval("import('/sets/index.js').then((m) => Object.keys(m.SETS))")
    finally:
        server.stop()
    assert keys == available_sets.builtin()


# ---------- make_video check / preview ----------

def _clip(tmp_path, monkeypatch, first_set):
    """A clip from examples/demo whose first beat is in first_set, in a temporary clips folder."""
    monkeypatch.setattr(make_video, "CLIPS", str(tmp_path))
    d = tmp_path / "vid"
    (d / "audio").mkdir(parents=True)
    plan = json.loads((ROOT / "examples" / "demo" / "plan.json").read_text(encoding="utf-8"))
    plan["beats"][0]["set"] = first_set
    (d / "plan.json").write_text(json.dumps(plan))
    (d / "script.txt").write_text((ROOT / "examples" / "demo" / "script.txt").read_text(encoding="utf-8"))
    tools = str(ROOT / "bounce" / "tools")
    (d / "story.py").write_text(make_video.STUB.replace(
        'os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tools")', repr(tools)))
    return types.SimpleNamespace(name="vid")


def test_check_reports_unavailable_set_first(tmp_path, monkeypatch, capsys):
    a = _clip(tmp_path, monkeypatch, "atlantis")
    make_video.cmd_check(a)
    out = capsys.readouterr().out.splitlines()
    assert out[0] == CAFETERIA
    assert out.count(CAFETERIA) == 1
    assert not (tmp_path / "vid" / "timings.json").exists()        # no voice was needed or made


def test_check_quiet_about_drawable_sets(tmp_path, monkeypatch, capsys):
    a = _clip(tmp_path, monkeypatch, "school_front")
    make_video.cmd_check(a)
    assert "can't be drawn yet" not in capsys.readouterr().out


@pytest.mark.parametrize("extra", [["--res", "540x960"], ["--res", "1080x1920", "--quality", "final"]])
def test_preview_and_final_fail_fast_on_unavailable_set(tmp_path, monkeypatch, capsys, extra):
    a = _clip(tmp_path, monkeypatch, "atlantis")

    def no_render(*args, **kw):
        raise AssertionError("story_render must not start")
    monkeypatch.setattr(make_video.subprocess, "Popen", no_render)
    with pytest.raises(SystemExit) as e:
        make_video._render(a, extra)
    assert e.value.code == 1
    cap = capsys.readouterr()
    assert cap.out.strip() == CAFETERIA
    assert "Traceback" not in cap.out + cap.err


def test_failed_render_is_one_sentence(tmp_path, monkeypatch, capsys):
    a = _clip(tmp_path, monkeypatch, "school_front")

    class Failed:
        def __init__(self, *args, **kw):
            pass

        def wait(self):
            return 1
    monkeypatch.setattr(make_video.subprocess, "Popen", Failed)
    with pytest.raises(SystemExit) as e:
        make_video._render(a, ["--res", "540x960"])
    msg = str(e.value.code)
    assert "\n" not in msg and "did not finish" in msg


# ---------- the documented JS set contract, end to end ----------

TINY_ROOM_JS = """// A tiny test set written exactly as bounce/STORY_PIPELINE.md 0d says.
import * as THREE from 'three';
import { Batch, mat, plane, cutaway } from '/kit.js';
import { M } from '/sets/common.js';

export function build(rng, look) {
  if (!M.lamp || !THREE.Group || typeof rng.choice !== 'function' || !look.name) throw new Error('bad contract');
  plane('tiny_floor', -60, -60, 60, 60, 0, mat('tiny_floor', '#2a6fdb', 0.8));
  const B = new Batch('tiny_walls');
  B.box([0, -14, 6], [60, 1, 12], mat('tiny_back', '#e02424', 0.6));
  const front = new Batch('tiny_front');
  front.box([0, 20, 6], [60, 1, 12], mat('tiny_front', '#22c55e', 0.6));   // between the camera and the actors
  B.build();
  cutaway(front.build(), [0, 20, 6], [0, -1, 0]);
}
"""


@pytest.mark.browser
def test_setlib_js_set_renders_through_render_py(tmp_path, monkeypatch, capsys):
    lib = tmp_path / "setlib"
    lib.mkdir()
    (lib / "tiny_room.js").write_text(TINY_ROOM_JS)
    (lib / "tiny_room.json").write_text(json.dumps({"look": "interior"}))
    monkeypatch.setattr(render, "SETLIB", str(lib))
    assert available_sets.can_draw("tiny_room", setlib=str(lib))
    monkeypatch.setenv("SET", "school_front")
    monkeypatch.delenv("LOOK", raising=False)
    monkeypatch.delenv("ANGLES", raising=False)
    data = run.load_scene(str(ROOT / "bounce" / "scenes" / "settest.py")).bake(24)
    data["set"] = "tiny_room"
    bake = tmp_path / "bake.json"
    bake.write_text(json.dumps(data))
    out = tmp_path / "frames"
    assert render.main([str(bake), str(out), "--res", "270x480", "--frames", "1-1"]) == 0
    stdout = capsys.readouterr().out
    assert "LOOK interior quality preview" in stdout
    with Image.open(out / "0001.png") as im:
        small = im.convert("RGB").resize((27, 48))
        px = [small.getpixel((x, y)) for x in range(27) for y in range(48)]
    assert any(r > 120 and g < 80 and b < 80 for r, g, b in px), "the red back wall is not drawn"
    assert not any(g > 120 and r < 80 and b < 100 for r, g, b in px), "the cut-away front wall is drawn"


def test_stop_during_render_says_please_wait(tmp_path, monkeypatch, capsys):
    a = _clip(tmp_path, monkeypatch, "school_front")

    class Running:
        def __init__(self, *args, **kw):
            pass

        def wait(self):
            raise KeyboardInterrupt
    monkeypatch.setattr(make_video.subprocess, "Popen", Running)
    monkeypatch.setattr(make_video.stopping, "stop_child", lambda p, grace: None)
    with pytest.raises(SystemExit) as e:
        make_video._render(a, ["--res", "540x960"])
    assert e.value.code == 130
    assert capsys.readouterr().out.splitlines() == ["Stopping, please wait...", "Stopped."]
