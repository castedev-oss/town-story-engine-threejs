"""plan.json shot options reach the camera: "aerial" and "side" work, and an option nobody reads is an error."""
import json
import math
import sys

import pytest

from conftest import ROOT

for sub in ("tools", "core", "moves", "camera"):
    sys.path.insert(0, str(ROOT / "bounce" / sub))
import plan_story  # noqa: E402
import shot_check  # noqa: E402


def _build(tmp_path, shots, set_name=None):
    plan = json.load(open(ROOT / "examples" / "demo" / "plan.json", encoding="utf8"))
    plan["beats"][0]["shots"] = shots
    if set_name:
        plan["beats"][0]["set"] = set_name
    (tmp_path / "plan.json").write_text(json.dumps(plan))
    return plan_story.build_beat(plan_story.Plan(str(tmp_path)), 0)


def _cams(S):
    return [cam for _, cam in sorted(S.cuts, key=lambda c: c[0])]


def test_aerial_shot_is_high_wide_and_slow(tmp_path):
    S = _build(tmp_path, [{"shot": "aerial", "at": 0}], "town_overview")
    cam = _cams(S)[0]
    assert cam.info["kind"] == "aerial" and cam.info["subjects"] == []
    a, b = cam.sample(0.1), cam.sample(2.0)
    dz = a["pos"][2]
    assert dz > 50, "the camera is high over the town: %.1f" % dz
    assert a["target"][2] == pytest.approx(0.0, abs=0.01)
    assert a["fov"] == pytest.approx(50.0, rel=0.02)
    moved = math.dist(a["pos"], b["pos"])
    assert 0.2 < moved < 15, "slow drift, not a jump: %.2f studs in 2 s" % moved


def test_aerial_options_dist_el_az(tmp_path):
    S = _build(tmp_path, [{"shot": "aerial", "dist": 200, "el": 60, "az": 90, "move": "hold", "drift": 0.0}])
    s = _cams(S)[0].sample(0.5)
    d = math.dist(s["pos"], s["target"])
    assert d == pytest.approx(200, rel=0.02)
    assert (s["pos"][2] - s["target"][2]) / d == pytest.approx(math.sin(math.radians(60)), abs=0.02)
    assert s["pos"][0] < -90, "az 90 puts the camera on the -x side"


def test_aerial_shot_is_not_judged_as_a_close_up(tmp_path):
    S = _build(tmp_path, [{"shot": "aerial", "at": 0}])
    msgs = shot_check.check(S)
    assert not [m for m in msgs if m.startswith("shot ")], msgs


def test_side_reaches_the_camera(tmp_path):
    plain = _cams(_build(tmp_path, [{"on": "leo", "size": "medium", "az": 0, "at": 0, "move": "hold"}]))[0]
    pushed = _cams(_build(tmp_path, [{"on": "leo", "size": "medium", "az": 0, "at": 0, "move": "hold", "side": -0.3}]))[0]
    assert plain.sample(0.5) != pushed.sample(0.5), "side moved nothing: the option was ignored"


def test_el_and_fov_reach_the_camera(tmp_path):
    cam = _cams(_build(tmp_path, [{"on": "leo", "size": "medium", "el": 20, "fov": 35, "move": "hold", "at": 0}]))[0]
    assert cam.sample(0.5)["fov"] == pytest.approx(35.0)


def test_unknown_shot_option_is_an_error_not_silence(tmp_path):
    with pytest.raises(ValueError) as e:
        _build(tmp_path, [{"on": "leo", "size": "medium", "angle": "side"}])
    assert "unknown shot option 'angle'" in str(e.value) and "side" in str(e.value), str(e.value)


def test_unknown_named_shot_is_an_error(tmp_path):
    with pytest.raises(ValueError, match="aerial"):
        _build(tmp_path, [{"shot": "side"}])


def test_aerial_over_a_daytime_set_uses_the_clear_look(tmp_path):
    assert _build(tmp_path, [{"shot": "aerial", "at": 0}], "stadium").look == "aerial"
    S = _build(tmp_path, [{"shot": "aerial", "at": 0}], "baseplate_night")
    assert S.look is None, "night sets keep their look"
