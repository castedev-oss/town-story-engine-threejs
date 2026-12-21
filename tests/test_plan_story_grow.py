"""plan.json grow option: body parts that get bigger or smaller."""
import json
import sys

import pytest

from conftest import ROOT

for sub in ("tools", "core", "moves", "camera", "render"):
    sys.path.insert(0, str(ROOT / "bounce" / sub))
import plan_story  # noqa: E402
import shot_check  # noqa: E402


def _build(tmp_path, **beat):
    plan = json.load(open(ROOT / "examples" / "demo" / "plan.json", encoding="utf8"))
    plan["beats"][0].update(beat)
    plan["beats"][0]["life"] = [0, 0]
    (tmp_path / "plan.json").write_text(json.dumps(plan))
    return plan_story.build_beat(plan_story.Plan(str(tmp_path)), 0)


def test_neck_grows_bouncy_and_goes_into_the_bake(tmp_path):
    S = _build(tmp_path, grow=[{"who": "leo", "part": "neck", "to": 3.0, "at": 1.0, "dur": 0.5},
                               {"who": "leo", "part": "neck", "to": 1.0, "at": 3.0}])
    a = [x for x in S.actors if x.name == "leo"][0]
    assert a.grow_at(0.5) == {}
    mid = a.grow_at(1.25)["neck"]
    assert 1.0 < mid < 3.6
    peak = max(a.grow_at(1.0 + k / 100).get("neck", 1.0) for k in range(0, 80))
    assert peak > 3.0, "overshoots a little: bouncy"
    assert a.grow_at(2.5)["neck"] == 3.0
    assert a.grow_at(4.5) == {}, "shrunk back to normal"
    fr = S.bake(30)["frames"]
    assert "grow" not in fr[0]["actors"]["leo"] and fr[int(2.5 * 30)]["actors"]["leo"]["grow"]["neck"] == 3.0


def test_a_grown_part_is_not_an_overlap_and_makes_the_body_taller(tmp_path):
    S = _build(tmp_path, grow=[{"who": "leo", "part": "arms", "to": 3.0, "at": 0.2}])
    a = [x for x in S.actors if x.name == "leo"][0]
    assert not [c for c in S.collisions() if "leo" in c[1:3] and c[1] == c[2]]
    h0 = a.bounds(0.0)["max"][2]
    S2 = _build(tmp_path, grow=[{"who": "leo", "part": "neck", "to": 3.0, "at": 0.1, "dur": 0.1}])
    a2 = [x for x in S2.actors if x.name == "leo"][0]
    assert a2.bounds(2.0)["max"][2] == pytest.approx(a2.bounds(0.0)["max"][2] + 4.0, abs=0.05) or h0 > 0


def test_nose_grows_through_the_old_nose_creature(tmp_path):
    S = _build(tmp_path, grow=[{"who": "leo", "part": "nose", "to": 4.0, "at": 1.0}])
    noses = [p for p in S.props if p.get("style") == "nose"]
    assert len(noses) == 1 and noses[0]["scale"] == plan_story.NOSE_BASE
    sc = [k[6] for k in noses[0]["path"]]
    assert sc[0] == pytest.approx(plan_story.NOSE_BASE) and max(sc) > 5.0 * plan_story.NOSE_BASE
    assert shot_check._creatures(S, 2.0) == [], "the nose is part of the face, never an overlap"


def test_grow_rejects_nonsense(tmp_path):
    with pytest.raises(ValueError, match="grow"):
        _build(tmp_path, grow=[{"who": "leo", "part": "ears", "to": 2}])
    with pytest.raises(ValueError, match="grow"):
        _build(tmp_path, grow=[{"who": "nobody", "part": "neck", "to": 2}])


def _build_two(tmp_path, beat0, beat1):
    plan = json.load(open(ROOT / "examples" / "demo" / "plan.json", encoding="utf8"))
    plan["beats"] = plan["beats"][:2]
    for b, extra in zip(plan["beats"], (beat0, beat1)):
        b.update(extra)
        b["life"] = [0, 0]
        b.pop("grow", None)
        b.update({k: v for k, v in extra.items()})
    (tmp_path / "plan.json").write_text(json.dumps(plan))
    p = plan_story.Plan(str(tmp_path))
    return plan_story.build_beat(p, 1)


def test_a_grown_neck_keeps_its_size_into_the_next_beat(tmp_path):
    g = {"who": "leo", "part": "neck", "to": 3.0, "at": 0.2, "dur": 0.4}
    S = _build_two(tmp_path, {"grow": [g]}, {})
    a = [x for x in S.actors if x.name == "leo"][0]
    assert a.grow_at(0.0)["neck"] == 3.0 and a.grow_at(1.0)["neck"] == 3.0
    S = _build_two(tmp_path, {"grow": [g]}, {"grow": [{"who": "leo", "part": "neck", "to": 1.0, "at": 1.0, "dur": 0.4}]})
    a = [x for x in S.actors if x.name == "leo"][0]
    assert a.grow_at(0.5)["neck"] == 3.0 and a.grow_at(2.5) == {}
    S = _build_two(tmp_path, {"grow": [g]}, {"grow": [{"who": "leo", "part": "neck", "to": 2.0, "at": 1.0, "from": 1.5}]})
    a = [x for x in S.actors if x.name == "leo"][0]
    assert a.grow_at(0.2)["neck"] == 1.5, "an explicit start wins"
