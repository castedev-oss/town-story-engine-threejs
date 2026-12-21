"""Outfits ("wear"), flying and tumbling animals, a fleeing crowd, the raised aerial shot, and Italian word times."""
import json
import os
import sys

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [os.path.join(ROOT, "bounce", "tools"), os.path.join(ROOT, "audio_tools")]
import plan_story  # noqa: E402
import word_times  # noqa: E402


def _build(tmp_path, wear=None, **beat):
    b = dict({"text": "one two three four five six", "set": "baseplate", "life": [0, 0], "place": {"leo": [0, 0, 0]}}, **beat)
    (tmp_path / "plan.json").write_text(json.dumps({"cast": {"leo": "red"}, "wear": wear or {}, "beats": [b]}))
    return plan_story.load(str(tmp_path))[3](0)


def _wear(S):
    return S.bake(24).get("wear") or {}


def test_an_outfit_is_baked_with_its_times(tmp_path):
    w = _wear(_build(tmp_path, wear=None, **{"do": []}, turkeys=[]))
    assert not w
    w = _wear(_build(tmp_path, wear={"leo": "knight"}))
    assert "knight" in json.dumps(w)


def test_an_unknown_outfit_is_named(tmp_path):
    with pytest.raises(ValueError, match="hero"):
        _build(tmp_path, wear={"leo": "pajamas"})


def test_a_thrown_horse_tumbles_and_a_dragon_keeps_its_wing_beat(tmp_path):
    S = _build(tmp_path, turkeys=[{"id": "h", "style": "horse", "at": [0, 0, 0], "walk": [[0.5, 9, 0]], "spin": -360},
                                  {"id": "d", "style": "dragon", "at": [0, -20, 0], "flap": 1.5}])
    horse, dragon = [next(p for p in S.props if p.get("style") == s) for s in ("horse", "dragon")]
    assert horse["path"][0][5] == 0 and min(k[5] for k in horse["path"]) < -200
    assert dragon["flap"] == 1.5 and "flap" not in horse


def test_a_fleeing_crowd_all_moves_the_same_way(tmp_path):
    S = _build(tmp_path, crowd={"n": 12, "area": [-10, -10, 10, -2], "do": "run", "wear": "knight"})
    crowd = [a for a in S.actors if getattr(a, "crowd", False)]
    assert len(crowd) == 12
    assert all(a.value("root.y", 2.0) - a.value("root.y", 0.0) > 5 for a in crowd)


def test_words_heard_differently_still_get_a_time():
    t = word_times.match("Ha regalato 6000 biscotti.".split(),
                         [("ha", 0, .2), ("regalato", .2, .6), ("sei", .6, .8), ("mila", .8, 1.0), ("biscotti", 1.0, 1.5)])
    assert t == [[0, .2], [.2, .6], [.6, 1.0], [1.0, 1.5]]
    assert word_times.match(["città,", "più"], [("citta", 0, 1)]) == [[0, 1], None]
