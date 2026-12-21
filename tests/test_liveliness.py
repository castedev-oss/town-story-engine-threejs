import json
import sys

from conftest import ROOT

sys.path.insert(0, str(ROOT / "bounce" / "tools"))
import liveliness  # noqa: E402


def beat(*acts):
    return {"do": [{"who": w, "do": v} for w, v in acts]}


def test_flags_two_beats_with_only_face_changes():
    plan = {"cast": {"leo": "red", "mia": "mia"}, "beats": [
        beat(("leo", "jump")), beat(("leo", "face"), ("mia", "wave")), beat(("leo", "look"), ("leo", "hold")),
        beat(("leo", "nod"))]}
    assert liveliness.check_plan(plan) == [
        "beats 1-2: leo just stands there; give them an action (nod, point, jump, hop, shock...)"]


def test_one_still_beat_is_fine():
    plan = {"cast": {"leo": "red"}, "beats": [beat(("leo", "jump")), beat(("leo", "face")), beat(("leo", "hop"))]}
    assert liveliness.check_plan(plan) == []


def test_demo_passes():
    plan = json.load(open(ROOT / "examples" / "demo" / "plan.json", encoding="utf8"))
    assert liveliness.check_plan(plan) == []
