"""plan.json spooky extras: glowing footprints and red eyes; "<set>_spooky" sets."""
import json
import sys

import pytest

from conftest import ROOT

for sub in ("tools", "core", "moves", "camera", "render"):
    sys.path.insert(0, str(ROOT / "bounce" / sub))
import plan_story  # noqa: E402
import picture_check  # noqa: E402
import available_sets  # noqa: E402


def _build(tmp_path, **beat):
    plan = json.load(open(ROOT / "examples" / "demo" / "plan.json", encoding="utf8"))
    plan["beats"][0].update(beat)
    plan["beats"][0]["life"] = [0, 0]
    (tmp_path / "plan.json").write_text(json.dumps(plan))
    return plan_story.build_beat(plan_story.Plan(str(tmp_path)), 0)




def test_footprints_follow_the_walker_in_turn(tmp_path):
    S = _build(tmp_path, set="baseplate_night", look="spooky",
               **{"do": [{"who": "leo", "do": "walk", "to": [10, 0.5], "at": 0}],
                  "footprints": [{"who": "leo", "color": "#39ff88", "every": 1.5}]})
    prints = [e for e in S.effects if e["kind"] == "footprint"]
    assert len(prints) >= 4
    assert [p["side"] for p in prints[:4]] == [1, -1, 1, -1]
    assert [p["t"] for p in prints] == sorted(p["t"] for p in prints)
    assert all(p["color"] == "#39ff88" for p in prints)
    assert prints[-1]["pos"][0] > prints[0]["pos"][0], "they lead where he walks"
    assert S.look == "spooky"


def test_eyes_on_a_character_and_free_in_the_dark(tmp_path):
    S = _build(tmp_path, eyes=[{"who": "mia", "at": "w2", "until": "w8", "silhouette": True},
                               {"pos": [4, -6, 2], "size": 2}])
    a, b = [e for e in S.effects if e["kind"] == "eyes"]
    assert a["who"] == "mia" and a["silhouette"] and 0 < a["t"] < a["until"]
    assert b["pos"] == (4.0, -6.0, 2.0) and "who" not in b and b["color"] == "#ff2a2a"
    with pytest.raises(ValueError, match="eyes"):
        _build(tmp_path, eyes=[{"color": "red"}])
    with pytest.raises(ValueError, match="footprints"):
        _build(tmp_path, footprints=[{"who": "nobody"}])


def test_footprints_in_the_line_need_the_footprints_option():
    b = {"text": "Glowing footprints appeared.", "do": []}
    missing, _w, _x = picture_check.check_beat(b)
    assert any(w == "footprints" for w, _n in missing)
    missing, _w, _x = picture_check.check_beat(dict(b, footprints=[{"who": "leo", "from": 0, "to": 0.05}]))
    assert not missing


def test_spooky_sets_use_the_base_set_and_the_spooky_look():
    assert available_sets.builder_name("stadium_spooky") == "stadium"
    assert available_sets.builder_name("school_hall_night_spooky") == "school_hall"
    assert available_sets.can_draw("school_front_spooky")
    assert "set.endsWith('_spooky')" in (ROOT / "bounce/render/web/main.js").read_text()


def test_footprints_warn_when_nobody_moves(capsys):
    class Still:
        def value(self, key, t):
            return 1.0

    class Scene:
        duration = 5.0

        def effect(self, *a, **k):
            raise AssertionError("no print should be made")

    plan_story.add_footprints(Scene(), {"footprints": [{"who": "leo"}]}, lambda x: float(x), {"leo": Still()}, 2)
    assert "warning" in capsys.readouterr().out


def test_footprints_warn_at_the_200_print_cap(capsys):
    class Walker:
        def value(self, key, t):
            return t * 100.0 if key == "root.x" else 0.0

    class Scene:
        duration = 60.0
        effects = []

        def effect(self, t, kind, **kw):
            self.effects.append(kind)

    S = Scene()
    plan_story.add_footprints(S, {"footprints": [{"who": "leo", "every": 0.5}]}, lambda x: float(x), {"leo": Walker()}, 3)
    assert len(S.effects) == 200
    out = capsys.readouterr().out
    assert "200" in out and "beat 3" in out


def test_foley_spooky_look_is_not_a_place_change():
    import foley
    assert foley._place("park_spooky") == foley._place("park_night") == foley._place("park") == "park"
