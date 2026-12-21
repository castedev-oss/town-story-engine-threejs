import json
import os
import sys

from conftest import ROOT

for sub in ("tools", "core", "moves", "camera"):
    sys.path.insert(0, str(ROOT / "bounce" / sub))
import plan_story  # noqa: E402
import shot_check  # noqa: E402


def _beat_props(tmp_path, props):
    plan = json.load(open(ROOT / "examples" / "demo" / "plan.json", encoding="utf8"))
    plan["beats"][0]["props"] = props
    (tmp_path / "plan.json").write_text(json.dumps(plan))
    p = plan_story.Plan(str(tmp_path))
    S = plan_story.build_beat(p, 0)
    return [x for x in S.props if x.get("kind") == "box"]


def test_box_show_and_hide_become_vis_keys(tmp_path):
    boxes = _beat_props(tmp_path, [
        {"pos": [0, 5, 0], "size": [1, 1, 1], "show": "w3", "hide": "w8"},
        {"pos": [3, 5, 0], "size": [1, 1, 1], "hide": "w4", "nonblocking": True},
        {"pos": [6, 5, 0], "size": [1, 1, 1]},
    ])
    a, b, c = boxes
    assert a["vis"][0] == [0.0, False] and a["vis"][1][1] is True and a["vis"][2][1] is False
    assert a["vis"][1][0] < a["vis"][2][0]
    assert b["vis"][0] == [0.0, True] and b["vis"][1][1] is False
    assert b["nonblocking"] is True and c["nonblocking"] is False
    assert "vis" not in c


def test_nonblocking_boxes_do_not_block_the_camera(tmp_path):
    boxes = _beat_props(tmp_path, [{"pos": [0, 5, 0], "size": [1, 1, 1], "nonblocking": True},
                                    {"pos": [3, 5, 0], "size": [1, 1, 1]}])
    class Fake:
        props = boxes
    got = shot_check._prop_boxes(Fake, 0.5)
    assert len(got) == 1
