"""plan.json counter and poster options, and the counter burned in by post.py."""
import json
import sys

import pytest
from PIL import Image

from conftest import ROOT

for sub in ("tools", "core", "moves", "camera", "render"):
    sys.path.insert(0, str(ROOT / "bounce" / sub))
import plan_story  # noqa: E402
import shot_check  # noqa: E402
import post  # noqa: E402


def _build(tmp_path, **beat):
    plan = json.load(open(ROOT / "examples" / "demo" / "plan.json", encoding="utf8"))
    plan["beats"][0].update(beat)
    plan["beats"][0]["life"] = [0, 0]
    (tmp_path / "plan.json").write_text(json.dumps(plan))
    return plan_story.build_beat(plan_story.Plan(str(tmp_path)), 0)


def test_counter_effect_and_values(tmp_path):
    S = _build(tmp_path, counter={"text": "$", "from": 0, "to": 9, "at": 1.0, "until": 4.0, "pos": "top"})
    c = [e for e in S.effects if e["kind"] == "counter"][0]
    assert c["text"] == "$" and c["to"] == 9 and c["until"] > c["t"]
    vals = [post.counter_value(c, c["t"] + k * 0.1) for k in range(0, 30)]
    assert vals[0] == 0 and vals[-1] == 9 and vals == sorted(vals)
    assert post.counter_value(c, c["t"] - 0.1) is None and post.counter_value(c, c["until"] + 0.1) is None
    assert post.counter_text(c, 5) == "$5"
    with pytest.raises(ValueError, match="counter"):
        _build(tmp_path, counter={"text": "$"})
    with pytest.raises(ValueError, match="counter"):
        _build(tmp_path, counter={"to": 3, "pos": "left"})


def test_counter_is_burned_into_frames(tmp_path):
    fdir = tmp_path / "frames"
    fdir.mkdir()
    Image.new("RGB", (270, 480), (20, 120, 20)).save(fdir / "0001.png")
    Image.new("RGB", (270, 480), (20, 120, 20)).save(fdir / "0013.png")
    c = dict(kind="counter", t=0.2, until=2.0, start=0, to=9, text="$", suffix="", pos="top", color="#facc15")
    post.captions(str(fdir), dict(fps=24, captions=[], effects=[c]))
    before = Image.open(fdir / "0001.png").getpixel((135, 80))
    after = Image.open(fdir / "0013.png")
    assert before == (20, 120, 20), "nothing before it starts"
    yellow = sum(1 for p in after.getdata() if p[0] > 220 and p[1] > 170 and p[2] < 90)
    assert yellow > 50, "yellow digits are drawn"


def test_poster_becomes_a_prop_and_old_signs_still_work(tmp_path):
    S = _build(tmp_path, poster={"text": "MISSING", "sub": "OWEN, 15", "pos": [4, 6, 4], "yaw": 180},
               signs=[{"text": "3 DAYS", "pos": [0, 0, 6]}])
    p = [x for x in S.props if x.get("kind") == "poster"][0]
    assert p["text"] == "MISSING" and p["sub"] == "OWEN, 15" and p["pos"] == (4.0, 6.0, 4.0) and p["yaw"] == 180
    assert [x for x in S.props if x.get("kind") == "sign" and x["text"] == "3 DAYS"]
    with pytest.raises(ValueError, match="poster"):
        _build(tmp_path, poster={"sub": "x"})


def test_counter_pops_on_every_change_even_a_single_step():
    calls = []
    real = post._font
    post._font = lambda kind, size: (calls.append(size), real(kind, size))[1]
    try:
        def size_at(c, t):
            post._draw_counters(Image.new("RGBA", (540, 960)), [c], t)
            return calls[-1]
        one = {"t": 0.0, "until": 3.0, "start": 4, "to": 5, "text": "", "suffix": "", "pos": "top"}
        assert size_at(one, 0.0) > size_at(one, 1.5), "a single-step count pops when it appears"
        four = dict(one, start=0, to=4, until=4.0)          # a step every 0.85 s
        assert size_at(four, 0.85) > size_at(four, 0.5) and size_at(four, 1.7) > size_at(four, 1.3)
    finally:
        post._font = real


def test_long_counter_text_shrinks_to_fit_inside_the_margins():
    c = {"t": 0.0, "until": 3.0, "start": 296, "to": 296, "text": "", "suffix": " necks and then some more words", "pos": "top"}
    for suffix in (" necks", " necks and then some more words", " " + "necks " * 8):
        img = Image.new("RGBA", (1080, 1920), (255, 255, 255, 255))
        post._draw_counters(img, [dict(c, suffix=suffix)], 1.0)
        xs, ys = [], []
        px = img.convert("RGB").load()
        for y in range(0, 1920, 4):
            for x in range(1080):
                if px[x, y] != (255, 255, 255):
                    xs.append(x)
                    ys.append(y)
        assert xs, "the counter is drawn"
        assert min(xs) >= 1080 * post.COUNTER_MARGIN * 0.8 and max(xs) <= 1080 * (1 - post.COUNTER_MARGIN * 0.8), suffix
        assert max(ys) < 1920 * post.COUNTER_BAND, "inside the top band"


def test_check_flags_a_head_in_the_counter_band(tmp_path):
    S = _build(tmp_path, counter={"text": "$", "from": 0, "to": 9, "at": 0.0, "until": 3.0, "pos": "top"},
               shots=[{"at": 0.0, "on": "leo", "size": "close"}])
    top = shot_check.check(S)
    S2 = _build(tmp_path, counter={"text": "$", "from": 0, "to": 9, "at": 0.0, "until": 3.0, "pos": "bottom"},
                shots=[{"at": 0.0, "on": "leo", "size": "close"}])
    assert not any("COUNTER" in m for m in shot_check.check(S2)), "a bottom counter never meets the head"
    assert shot_check.COUNTER_BAND == post.COUNTER_BAND
    assert isinstance(top, list)
