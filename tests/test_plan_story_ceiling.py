"""Indoors: the camera stays under the ceiling, and a grown part that reaches it goes through a cracked hole."""
import json
import math
import sys

from conftest import ROOT

for sub in ("tools", "core", "moves", "camera", "render"):
    sys.path.insert(0, str(ROOT / "bounce" / sub))
import plan_story  # noqa: E402
import shot_check  # noqa: E402
import setinfo  # noqa: E402


def _build(tmp_path, **beat):
    plan = json.load(open(ROOT / "examples" / "demo" / "plan.json", encoding="utf8"))
    plan["beats"][0].update(beat)
    plan["beats"][0]["life"] = [0, 0]
    (tmp_path / "plan.json").write_text(json.dumps(plan))
    return plan_story.build_beat(plan_story.Plan(str(tmp_path)), 0)


def _cams(S):
    return [S.cuts[k][1].sample(S.cuts[k][0] + 0.2) for k in range(len(S.cuts))]


def test_indoor_sets_know_their_ceiling():
    assert setinfo.get("cafeteria")["ceiling"] == 13.0
    assert setinfo.get("dining_room")["ceiling"] > 0
    assert setinfo.get("baseplate").get("ceiling") is None


def test_high_shots_indoors_stay_below_the_ceiling(tmp_path):
    S = _build(tmp_path, set="cafeteria",
               shots=[{"at": 0, "on": "leo", "size": "wide", "height": "high"}])
    assert S.ceiling == 13.0
    for s in _cams(S):
        assert s["pos"][2] < 13.0 - 0.5


def test_outdoors_high_shots_are_unchanged(tmp_path):
    S = _build(tmp_path, set="baseplate", shots=[{"at": 0, "on": "leo", "size": "wide", "height": "high"}])
    assert S.ceiling is None
    assert max(s["pos"][2] for s in _cams(S)) > 13.0


def test_neck_through_the_ceiling_makes_a_hole_dust_and_a_camera_below(tmp_path):
    S = _build(tmp_path, set="cafeteria",
               grow=[{"who": "leo", "part": "neck", "to": 6.5, "at": 0.3, "dur": 0.7}],
               shots=[{"at": 0, "on": "leo", "size": "wide", "height": "high"}])
    kinds = [e["kind"] for e in S.effects]
    assert kinds.count("ceiling_hole") == 1 and "dust" in kinds
    hole = [e for e in S.effects if e["kind"] == "ceiling_hole"][0]
    assert hole["pos"][2] == 13.0 and 0.3 < hole["t"] < 1.3
    cam = _cams(S)[0]
    assert cam["pos"][2] < 12.5 and cam["target"][2] < 13.0          # below the ceiling, looking up at the hole
    assert shot_check.check(S) == [], "a head above the ceiling is hidden on purpose, not an EDGE problem"


def test_already_through_at_the_start_has_the_hole_but_no_second_burst(tmp_path):
    S = _build(tmp_path, set="cafeteria", grow=[{"who": "leo", "part": "neck", "to": 6.5, "at": 0, "dur": 0.05}])
    kinds = [e["kind"] for e in S.effects]
    assert "ceiling_hole" in kinds
    assert not [e for e in S.effects if e["kind"] == "dust" and e["pos"][2] > 5.0]


def test_a_neck_that_stays_short_leaves_the_ceiling_alone(tmp_path):
    S = _build(tmp_path, set="cafeteria", grow=[{"who": "leo", "part": "neck", "to": 2.0, "at": 0.3}])
    assert "ceiling_hole" not in [e["kind"] for e in S.effects]
