"""plan.json crowds: real characters, mixed outfits, never part of the overlap check."""
import json
import sys

import pytest

from conftest import ROOT

for sub in ("tools", "core", "moves", "camera", "render"):
    sys.path.insert(0, str(ROOT / "bounce" / sub))
import plan_story  # noqa: E402
import shot_check  # noqa: E402
import picture_check  # noqa: E402


def _build(tmp_path, **beat):
    plan = json.load(open(ROOT / "examples" / "demo" / "plan.json", encoding="utf8"))
    plan["beats"][0].update(beat)
    plan["beats"][0]["life"] = [0, 0]
    (tmp_path / "plan.json").write_text(json.dumps(plan))
    return plan_story.build_beat(plan_story.Plan(str(tmp_path)), 0)


CROWD = {"n": 40, "area": [-20, -30, 20, -14], "do": "cheer"}


@pytest.mark.parametrize("do", ["cheer", "stand", "walk", "sit"])
def test_crowd_fills_the_area_with_real_characters(tmp_path, do):
    S = _build(tmp_path, set="stadium", crowd=dict(CROWD, do=do))
    members = [a for a in S.actors if getattr(a, "crowd", False)]
    assert len(members) == 40
    assert len({a.avatar for a in members}) >= 8, "mixed outfits"
    cast = {"red", "mia"}
    assert not cast & {a.avatar for a in members}, "never looks like a story character"
    if do != "walk":
        for a in members:
            x, y = a.value("root.x", 0.0), a.value("root.y", 0.0)
            assert -20.3 <= x <= 20.3 and -30.3 <= y <= -13.7
    pos = {(round(a.value("root.x", 0), 1), round(a.value("root.y", 0), 1)) for a in members}
    assert len(pos) == 40, "nobody stands on someone else"
    bake = S.bake(24)
    assert sorted(bake["crowd"]) == sorted(a.name for a in members)


def test_crowd_gets_timing_offsets_and_a_height(tmp_path):
    S = _build(tmp_path, set="stadium", crowd=dict(CROWD, z=4.0, slope=-0.5))
    ms = [a for a in S.actors if getattr(a, "crowd", False)]
    assert len({round(a.value("root.yaw", 0), 2) for a in ms}) > 20, "each faces slightly differently"
    zs = {round(a.ch["root.z"].default, 2) for a in ms}
    assert min(zs) < -3.0 and max(zs) < 4.3, "z starts at 4 on the far row and the slope lowers them toward +y"


def test_crowd_is_not_in_the_overlap_check_and_too_small_an_area_is_an_error(tmp_path):
    S = _build(tmp_path, set="stadium", crowd=CROWD)
    assert not [m for m in shot_check.check(S) if m.startswith("CLIP")]
    with pytest.raises(ValueError, match="holds only"):
        _build(tmp_path, set="stadium", crowd={"n": 100, "area": [0, 0, 4, 4]})
    with pytest.raises(ValueError, match="crowd"):
        _build(tmp_path, set="stadium", crowd={"n": 5, "area": [0, 0, 20, 20], "colour": 1})


def test_crowd_counts_as_crowd_in_the_picture_check():
    assert "crowd" in picture_check._evidence({"text": "x", "crowd": {"n": 50, "area": [0, 0, 1, 1]}})
    assert "crowd" not in picture_check._evidence({"text": "x", "crowd": {"n": 3, "area": [0, 0, 1, 1]}})
