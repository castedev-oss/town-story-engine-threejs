"""render.py: bake.json -> PNG frames drawn by three.js in headless Chrome."""
import json
import os
import shutil
import subprocess
import sys

import pytest
from PIL import Image, ImageChops, ImageStat

from conftest import ROOT

for _p in (ROOT / "bounce", ROOT / "bounce" / "render", ROOT):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))
import browser  # noqa: E402
import render  # noqa: E402
import run  # noqa: E402

SETTEST = str(ROOT / "bounce" / "scenes" / "settest.py")


def bake_set(tmp_path, monkeypatch, set_name, edit=None):
    """Bake bounce/scenes/settest.py (6 frames at 24 fps) for a set into tmp_path/bake.json."""
    monkeypatch.setenv("SET", set_name)
    monkeypatch.delenv("LOOK", raising=False)
    monkeypatch.delenv("ANGLES", raising=False)
    data = run.load_scene(SETTEST).bake(24)
    if edit:
        edit(data)
    path = tmp_path / "bake.json"
    path.write_text(json.dumps(data))
    return str(path)


def pngs(folder):
    return sorted(f for f in os.listdir(folder) if f.endswith(".png")) if os.path.isdir(folder) else []


def test_parse_frames():
    assert render.parse_frames("2-4", 10) == range(2, 5)
    assert render.parse_frames(None, 3) == range(1, 4)
    assert render.parse_frames("5", 10) == range(5, 6)
    assert render.parse_frames("8-20", 10) == range(8, 11)


def _render_three(tmp_path, monkeypatch, capsys, set_name):
    bake = bake_set(tmp_path, monkeypatch, set_name)
    out = tmp_path / "frames"
    assert render.main([bake, str(out), "--res", "270x480", "--frames", "1-3"]) == 0
    stdout = capsys.readouterr().out
    assert pngs(out) == ["0001.png", "0002.png", "0003.png"]
    for f in pngs(out):
        with Image.open(out / f) as im:
            assert im.size == (270, 480)
    assert "RENDERED 1 3 -> " + str(out) in stdout
    assert "LOOK " in stdout
    return stdout, out


@pytest.mark.browser
def test_render_three_frames(tmp_path, monkeypatch, capsys):
    stdout, out = _render_three(tmp_path, monkeypatch, capsys, "school_front")
    assert "LOOK day quality preview" in stdout
    assert "not drawn yet" not in stdout
    with Image.open(out / "0001.png") as im:            # something was drawn: not one flat colour
        lo, hi = im.convert("L").getextrema()
        assert hi - lo > 50


@pytest.mark.browser
def test_hall_renders(tmp_path, monkeypatch, capsys):
    stdout, _ = _render_three(tmp_path, monkeypatch, capsys, "school_hall")
    assert "LOOK hall quality preview" in stdout
    assert "occluder hiding" not in stdout


@pytest.mark.browser
def test_night_set_uses_day_builder_with_night_look(tmp_path, monkeypatch, capsys):
    stdout, out = _render_three(tmp_path, monkeypatch, capsys, "school_hall_night")
    assert "LOOK hall_night quality preview" in stdout
    assert "not drawn yet: night sky" not in stdout
    with Image.open(out / "0001.png") as im:            # the lit room is drawn, not a black frame with only the ceiling panels
        w, h = im.size
        floor = im.convert("L").crop((0, int(h * 0.8), w, h))
        assert sum(floor.getdata()) / (floor.size[0] * floor.size[1]) > 40


@pytest.mark.browser
def test_outdoor_set_with_night_look(tmp_path, monkeypatch, capsys):
    """Review focus 4: school_front --look night draws stars in a dark sky, dark teal haze, and no night sky warning."""
    bake = bake_set(tmp_path, monkeypatch, "school_front")
    out = tmp_path / "frames"
    assert render.main([bake, str(out), "--res", "270x480", "--frames", "3-6", "--look", "night"]) == 0
    stdout = capsys.readouterr().out
    assert "LOOK night quality preview" in stdout
    assert "night sky" not in stdout
    with Image.open(out / "0003.png") as im:            # frame 3 looks up past two actors into open sky
        px = im.convert("RGB").load()
        sky = [px[x, y] for y in range(120) for x in range(270)]
        r, g, b = [sum(c) / len(c) for c in zip(*sky)]
        assert max(r, g, b) < 40 and b >= r, "the sky is dark navy"
        stars = [c for c in sky if c[2] > 90 and c[0] > 60 and c[2] > c[0] + 20]     # grey-blue #8a90b8
        assert stars, "at least one star pixel"
    with Image.open(out / "0006.png") as im:            # frame 6: the far ground at the horizon, left of the actor
        px = im.convert("RGB").load()
        haze = (15, 32, 41)                             # #0f2029, slightly darkened by the night grade
        far = [px[x, y] for y in range(300, 330) for x in range(0, 60)]
        assert any(all(abs(c[i] - haze[i]) <= 16 for i in range(3)) for c in far), "far ground fades to dark teal"


@pytest.mark.browser
def test_frame_range_matches_full_render(tmp_path, monkeypatch, capsys):
    bake = bake_set(tmp_path, monkeypatch, "school_front")
    full, part = tmp_path / "full", tmp_path / "part"
    assert render.main([bake, str(full), "--res", "270x480"]) == 0
    assert render.main([bake, str(part), "--res", "270x480", "--frames", "2-3"]) == 0
    assert "RENDERED 2 3 -> " in capsys.readouterr().out
    assert pngs(part) == ["0002.png", "0003.png"]
    for f in pngs(part):
        with Image.open(full / f) as a, Image.open(part / f) as b:
            diff = ImageChops.difference(a.convert("RGB"), b.convert("RGB"))
            assert max(hi for _, hi in diff.getextrema()) <= 8, f


@pytest.mark.browser
def test_unknown_set_fails_fast(tmp_path, monkeypatch, capsys):
    bake = bake_set(tmp_path, monkeypatch, "school_front", edit=lambda d: d.update(set="atlantis"))
    out = tmp_path / "frames"
    assert render.main([bake, str(out), "--res", "270x480"]) == 1
    stdout = capsys.readouterr().out
    assert "set 'atlantis' is not available in three.js yet" in stdout
    assert "Traceback" not in stdout
    assert pngs(out) == []


def test_missing_browser_message(tmp_path, monkeypatch, capsys):
    bake = bake_set(tmp_path, monkeypatch, "school_front")
    monkeypatch.setattr(browser, "find_browser", lambda: None)
    out = tmp_path / "frames"
    assert render.main([bake, str(out), "--res", "270x480"]) == 1
    cap = capsys.readouterr()
    text = cap.out + cap.err
    assert "Chrome" in text and "setup_check.py --fix" in text
    assert "Traceback" not in text
    assert pngs(out) == []


@pytest.mark.browser
def test_unported_features_warn(tmp_path, monkeypatch, capsys):
    def edit(d):
        d["props"] = [{"kind": "lib", "prop": "flying_carpet", "pos": [0, 0, 0]}]
        d["effects"] = [{"t": 0.0, "kind": "impact"}]
        d["actors"]["mia"] = "no_such_avatar"
    bake = bake_set(tmp_path, monkeypatch, "school_front", edit=edit)
    out = tmp_path / "frames"
    assert render.main([bake, str(out), "--res", "270x480", "--frames", "1-1"]) == 0
    stdout = capsys.readouterr().out
    assert stdout.count("warning: not drawn yet: prop flying_carpet") == 1
    assert "not drawn yet: effects" not in stdout
    assert "warning: not drawn yet: held" not in stdout          # present in every bake, but empty here
    assert "warning: character mia (no_such_avatar) not found, left out" in stdout
    assert pngs(out) == ["0001.png"]


def _close_up(d, dist=2.0):
    """Frame 1 becomes a close-up: the camera moves to dist studs from its target, same direction."""
    c = d["frames"][0]["cam"]
    v = [p - t for p, t in zip(c["pos"], c["target"])]
    n = sum(x * x for x in v) ** 0.5
    c["pos"] = [t + x * dist / n for t, x in zip(c["target"], v)]


@pytest.mark.browser
def test_dof_off_and_fixed(tmp_path, monkeypatch, capsys):
    """Review focus 1: --dof -1 and a look with no dof table draw no blur and warn nothing; --dof 4 is a fixed
    f-stop that blurs a close-up."""
    bake = bake_set(tmp_path, monkeypatch, "school_hall", edit=_close_up)
    no_table = tmp_path / "no_table.json"
    data = json.loads(open(bake).read())
    data["look"] = {"dof": None}
    no_table.write_text(json.dumps(data))
    base = ["--res", "270x480", "--frames", "1-1", "--blur", "0"]
    shots = {}
    for name, path, extra in (("off", bake, ["--dof", "-1"]), ("no_table", str(no_table), []),
                              ("fixed", bake, ["--dof", "4"]), ("auto", bake, [])):
        out = tmp_path / name
        assert render.main([path, str(out)] + base + extra) == 0
        assert "depth of field" not in capsys.readouterr().out
        shots[name] = Image.open(out / "0001.png").convert("RGB")
    assert ImageChops.difference(shots["off"], shots["no_table"]).getbbox() is None
    for name in ("fixed", "auto"):
        diff = ImageChops.difference(shots["off"], shots[name])
        assert max(hi for _, hi in diff.getextrema()) > 12, (name, diff.getextrema())


def _pan(d):
    """Frames 1 to 3 become one shot: frame 1's camera moving 1.5 studs sideways a frame."""
    c0 = d["frames"][0]["cam"]
    for k in range(3):
        d["frames"][k]["cut"] = d["frames"][0]["cut"]
        d["frames"][k]["cam"] = dict(c0, pos=[c0["pos"][0] + 1.5 * k] + list(c0["pos"][1:]),
                                     target=[c0["target"][0] + 1.5 * k] + list(c0["target"][1:]))


def _frame(tmp_path, bake, name, extra, f=1, quality="final"):
    out = tmp_path / name
    argv = [bake, str(out), "--res", "270x480", "--frames", "%d-%d" % (f, f), "--quality", quality] + extra
    assert render.main(argv) == 0
    return Image.open(out / ("%04d.png" % f)).convert("RGB")


def _mean_diff(a, b):
    return sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) / 3


# Blender's blur strength on the same pan (the original blender_render.py, final, --samples 24, 270x480, frame 2, --blur 0.5
# against --blur 0): mean abs diff PAN_BLENDER.
PAN_BLENDER = 3.83


@pytest.mark.browser
def test_motion_blur(tmp_path, monkeypatch, capsys):
    """--blur draws sub-frames: a pan blurs about as strongly as Blender's, preview (one sub-frame) is the --blur 0
    picture, sub-frames stay inside their shot, and nothing warns."""
    bake = bake_set(tmp_path, monkeypatch, "school_hall", edit=_pan)
    still = _frame(tmp_path, bake, "still", ["--blur", "0"], f=2)
    blurred = _frame(tmp_path, bake, "blurred", ["--blur", "0.5"], f=2)
    strength = _mean_diff(still, blurred)
    assert 0.75 * PAN_BLENDER <= strength <= 1.25 * PAN_BLENDER, (strength, PAN_BLENDER)
    pre = _frame(tmp_path, bake, "pre", ["--blur", "0"], f=2, quality="preview")
    pre_blur = _frame(tmp_path, bake, "pre_blur", ["--blur", "0.5"], f=2, quality="preview")
    assert ImageChops.difference(pre, pre_blur).getbbox() is None
    # frame 4 is a shot of its own (every settest frame is a cut): no ghost of frames 3 or 5
    cut = _frame(tmp_path, bake, "cut", ["--blur", "0"], f=4)
    cut_blur = _frame(tmp_path, bake, "cut_blur", ["--blur", "0.5"], f=4)
    assert ImageChops.difference(cut, cut_blur).getbbox() is None
    assert "motion blur" not in capsys.readouterr().out


@pytest.mark.browser
def test_blur_last_frame(tmp_path, monkeypatch, capsys):
    """Review focus 3: the last frame, and a bake of one frame, have no next frame: blur holds the last pose."""
    bake = bake_set(tmp_path, monkeypatch, "school_front")
    out = tmp_path / "last"
    assert render.main([bake, str(out), "--res", "270x480", "--frames", "6-6", "--blur", "0.5",
                        "--quality", "final"]) == 0
    assert pngs(out) == ["0006.png"]
    single = tmp_path / "single.json"
    data = json.loads(open(bake).read())
    data["frames"] = data["frames"][:1]
    single.write_text(json.dumps(data))
    still = _frame(tmp_path, str(single), "still", ["--blur", "0"])
    held = _frame(tmp_path, str(single), "held", ["--blur", "0.5"])
    assert ImageChops.difference(still, held).getbbox() is None
    assert "motion blur" not in capsys.readouterr().out


REDUCED = "the final look is simpler"      # part of the one software-GL warning (stderr)


def _record_setup(monkeypatch):
    """Wrap Browser.eval so the test sees the options sent to tse.setup and what it answered."""
    seen = []
    real = browser.Browser.eval

    def eval_(self, expr, *a, **kw):
        res = real(self, expr, *a, **kw)
        if expr.startswith("tse.setup("):
            seen.append((json.loads(expr[len("tse.setup("):-1]), res))
        return res
    monkeypatch.setattr(browser.Browser, "eval", eval_)
    return seen


@pytest.mark.browser
def test_samples_and_blur_reach_the_page(tmp_path, monkeypatch, capsys):
    seen = _record_setup(monkeypatch)
    bake = bake_set(tmp_path, monkeypatch, "school_hall")
    out = tmp_path / "frames"
    argv = [bake, str(out), "--res", "270x480", "--frames", "1-1", "--quality", "final", "--samples", "64"]
    assert render.main(argv + ["--blur", "0.5"]) == 0
    opts, info = seen[-1]
    assert (opts["samples"], opts["blur"], opts["softwareGL"]) == (64, 0.5, False)
    assert info["quality"] == "final"
    assert info["settings"] == {"msaa": 8, "aoScale": 1, "shadowSize": 4096, "subframes": 12}
    assert "LOOK hall quality final" in capsys.readouterr().out
    assert render.main(argv + ["--blur", "0"]) == 0
    assert seen[-1][1]["settings"]["subframes"] == 1


@pytest.mark.browser
def test_software_gl_falls_back(tmp_path, monkeypatch, capsys):
    """Review focus 2: with no graphics card, final falls back to the preview settings, warns once, and draws."""
    monkeypatch.setattr(browser, "is_software_gl", lambda renderer: True)
    seen = _record_setup(monkeypatch)
    bake = bake_set(tmp_path, monkeypatch, "school_front")
    out = tmp_path / "frames"
    assert render.main([bake, str(out), "--res", "270x480", "--frames", "1-2", "--quality", "final"]) == 0
    cap = capsys.readouterr()
    stdout, cap_err = cap.out, cap.err
    assert (stdout + cap_err).count("graphics card") == 1 and REDUCED in cap_err
    assert "minute" in cap_err      # it also says how long the video will take
    assert "LOOK day quality preview" in stdout
    assert seen[-1][1]["settings"]["msaa"] == 4
    assert pngs(out) == ["0001.png", "0002.png"]


@pytest.mark.browser
def test_real_software_gl_final_falls_back(tmp_path, monkeypatch, capsys):
    """Review focus 2 on real software WebGL: Chrome forced onto SwiftShader (no graphics card) draws --quality final
    with the preview settings, AO included, warns once, and stays far inside the frame timeout."""
    real = subprocess.Popen

    def popen(args, *a, **kw):
        if isinstance(args, list) and any(str(x).startswith("--headless") for x in args):
            args = [x for x in args if not str(x).startswith("--use-angle")]
            args += ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
        return real(args, *a, **kw)
    monkeypatch.setattr(subprocess, "Popen", popen)
    seen = _record_setup(monkeypatch)
    bake = bake_set(tmp_path, monkeypatch, "school_hall")
    out = tmp_path / "frames"
    assert render.main([bake, str(out), "--res", "270x480", "--frames", "1-2", "--quality", "final"]) == 0
    cap = capsys.readouterr()
    assert browser.is_software_gl(seen[-1][1]["gpu"]), seen[-1][1]["gpu"]
    assert (cap.out + cap.err).count("graphics card") == 1 and REDUCED in cap.err
    assert "LOOK hall quality preview" in cap.out
    assert seen[-1][1]["settings"] == {"msaa": 4, "aoScale": 0.5, "shadowSize": 2048, "subframes": 1}
    assert pngs(out) == ["0001.png", "0002.png"]


@pytest.mark.browser
def test_software_gl_preview_has_no_reduced_warning(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(browser, "is_software_gl", lambda renderer: True)
    bake = bake_set(tmp_path, monkeypatch, "school_front")
    assert render.main([bake, str(tmp_path / "frames"), "--res", "270x480", "--frames", "1-1"]) == 0
    assert REDUCED not in capsys.readouterr().out


@pytest.mark.browser
@pytest.mark.parametrize("set_name", ["school_front", "school_hall", "market_street"])
def test_school_sets_do_not_flicker(tmp_path, monkeypatch, capsys, set_name):
    """--flicker-check on settest frames 1 to 6 at the default size (540x960, preview): no overlapping surfaces."""
    bake = bake_set(tmp_path, monkeypatch, set_name)
    out = tmp_path / "frames"
    assert render.main([bake, str(out), "--flicker-check"]) == 0
    stdout = capsys.readouterr().out
    assert stdout.count("flicker: none") == 6, stdout
    assert "areas" not in stdout
    assert pngs(out) == []                                  # the check writes no frames


@pytest.mark.browser
def test_flicker_check_ignores_render_size_and_quality(tmp_path, monkeypatch, capsys):
    """The check always draws at 540x960 preview: the final render arguments give the same clean answer."""
    seen = _record_setup(monkeypatch)
    bake = bake_set(tmp_path, monkeypatch, "school_front")
    argv = [bake, "--frames", "4-4", "--res", "1080x1920", "--quality", "final", "--blur", "0.5", "--flicker-check"]
    assert render.main(argv) == 0
    stdout = capsys.readouterr().out
    assert "flicker: none" in stdout and "LOOK day quality preview" in stdout
    opts, info = seen[-1]
    assert (opts["width"], opts["height"], opts["quality"]) == (540, 960, "preview")


def test_outdir_needed_without_flicker_check(tmp_path, monkeypatch, capsys):
    bake = bake_set(tmp_path, monkeypatch, "school_front")
    _fails_with(capsys, [bake], "Say where to write the frames")


@pytest.mark.browser
def test_flicker_check_reports_areas_and_exits_1(tmp_path, monkeypatch, capsys):
    """Areas found: one line per frame, a plain sentence, exit 1 (the page's answer is replaced for frame 2)."""
    real = browser.Browser.eval

    def eval_(self, expr, *a, **kw):
        if expr == "tse.flickerCheck(1)":
            return {"changedPixels": 90, "boxes": [[1, 2, 10, 12], [30, 30, 40, 44]], "draws": 12}
        if expr == "tse.flickerCheck(2)":
            return {"changedPixels": 30, "boxes": [[5, 5, 10, 10]], "draws": 12}
        return real(self, expr, *a, **kw)
    monkeypatch.setattr(browser.Browser, "eval", eval_)
    bake = bake_set(tmp_path, monkeypatch, "school_front")
    assert render.main([bake, "--frames", "1-3", "--flicker-check"]) == 1          # no outdir needed
    cap = capsys.readouterr()
    lines = [ln for ln in cap.out.splitlines() if ln.startswith("flicker:")]
    assert lines == ["flicker: none", "flicker: 2 areas at frame 2", "flicker: 1 area at frame 3"]
    assert "put the part stuck on top on layer 1" in cap.out
    assert "Traceback" not in cap.out + cap.err


@pytest.mark.browser
def test_frame_unchanged_after_flicker_check(tmp_path, monkeypatch):
    """The check restores every material: frame i drawn after tse.flickerCheck(i) is pixel-identical to frame i drawn
    before it (final quality with motion blur, so the sub-frame path is drawn too)."""
    real = browser.Browser.eval
    seen = []

    def eval_(self, expr, *a, **kw):
        res = real(self, expr, *a, **kw)
        if expr.startswith("tse.frame("):
            check = real(self, "tse.flickerCheck(%s" % expr[len("tse.frame("):], *a, **kw)
            again = real(self, expr, *a, **kw)
            seen.append((res == again, check))
        return res
    monkeypatch.setattr(browser.Browser, "eval", eval_)
    bake = bake_set(tmp_path, monkeypatch, "school_hall")
    argv = [bake, str(tmp_path / "o"), "--res", "270x480", "--frames", "2-3", "--quality", "final", "--blur", "0.5"]
    assert render.main(argv) == 0
    assert len(seen) == 2
    for same, check in seen:
        assert same
        assert set(check) == {"changedPixels", "boxes", "draws"}


# ---------- plain-sentence errors (no Chrome needed) ----------

def _fails_with(capsys, argv, *words):
    assert render.main(argv) == 1
    cap = capsys.readouterr()
    text = cap.out + cap.err
    for w in words:
        assert w in text, text
    assert "Traceback" not in text
    assert len(cap.out.strip().splitlines()) == 1, cap.out


def test_bad_res(tmp_path, monkeypatch, capsys):
    bake = bake_set(tmp_path, monkeypatch, "school_front")
    _fails_with(capsys, [bake, str(tmp_path / "o"), "--res", "big"], "--res big", "540x960")


def test_bad_frames(tmp_path, monkeypatch, capsys):
    bake = bake_set(tmp_path, monkeypatch, "school_front")
    _fails_with(capsys, [bake, str(tmp_path / "o"), "--frames", "one-two"], "--frames one-two", "1-24")


def test_missing_and_broken_bake(tmp_path, capsys):
    _fails_with(capsys, [str(tmp_path / "nope.json"), str(tmp_path / "o")], "Cannot find the bake file")
    broken = tmp_path / "broken.json"
    broken.write_text("{not json")
    _fails_with(capsys, [str(broken), str(tmp_path / "o")], "damaged")


def test_broken_setlib_json(tmp_path, monkeypatch, capsys):
    bake = bake_set(tmp_path, monkeypatch, "school_front", edit=lambda d: d.update(set="my_room"))
    lib = tmp_path / "setlib"
    lib.mkdir()
    (lib / "my_room.json").write_text("{oops")
    monkeypatch.setattr(render, "SETLIB", str(lib))
    _fails_with(capsys, [bake, str(tmp_path / "o")], "my_room.json is damaged")


def test_ctrl_c_exits_130_quietly(tmp_path, monkeypatch, capsys):
    bake = bake_set(tmp_path, monkeypatch, "school_front")

    def interrupted():
        raise KeyboardInterrupt
    monkeypatch.setattr(browser, "require_browser", interrupted)
    assert render.main([bake, str(tmp_path / "o")]) == 130
    cap = capsys.readouterr()
    assert "Traceback" not in cap.out + cap.err


@pytest.mark.browser
def test_page_start_error_is_named(tmp_path, monkeypatch, capsys):
    web = tmp_path / "web"
    web.mkdir()
    shutil.copy(ROOT / "bounce" / "render" / "web" / "index.html", web / "index.html")   # main.js is missing
    monkeypatch.setattr(render, "WEB", str(web))
    bake = bake_set(tmp_path, monkeypatch, "school_front")
    _fails_with(capsys, [bake, str(tmp_path / "o")], "did not start", "main.js")


def test_run_waits_for_renderer_cleanup_on_ctrl_c(monkeypatch):
    calls = []

    class FakePopen:
        pid = 4242

        def __init__(self, *a, **kw):
            self.first = True

        def poll(self):
            return None

        def send_signal(self, sig):
            calls.append(("signal", sig))

        def communicate(self, timeout=None):
            if self.first:
                self.first = False
                raise KeyboardInterrupt
            calls.append(("communicate", timeout))
            if timeout is not None:
                raise subprocess.TimeoutExpired("render.py", timeout)
            return "", ""

        def kill(self):
            calls.append(("kill",))

    monkeypatch.setattr(run.subprocess, "Popen", FakePopen)
    monkeypatch.setattr(run, "_kill_renderer_chrome", lambda pid: calls.append(("chrome", pid)))
    with pytest.raises(KeyboardInterrupt):
        run._run_renderer(["render.py"])
    stop = [] if sys.platform == "win32" else [("signal", run.stopping.signal.SIGTERM)]
    assert calls == stop + [("communicate", 15), ("kill",), ("communicate", None), ("chrome", 4242)]


@pytest.mark.browser
@pytest.mark.parametrize("source,message", [
    ("export function build(rng, look) {\n  const x = ;\n}\n", "set 'broken_room' failed to build: "),
    ("export function build(rng, look) {\n  throw new Error('no floor');\n}\n", "set 'broken_room' failed to build: no floor"),
])
def test_broken_saved_set_gives_one_sentence_and_exit_1(tmp_path, monkeypatch, capsys, source, message):
    lib = tmp_path / "setlib"
    lib.mkdir()
    (lib / "broken_room.js").write_text(source)
    monkeypatch.setattr(render, "SETLIB", str(lib))
    bake = bake_set(tmp_path, monkeypatch, "school_front", edit=lambda d: d.update(set="broken_room"))
    out = tmp_path / "frames"
    assert render.main([bake, str(out), "--res", "270x480"]) == 1
    stdout = capsys.readouterr().out
    assert message in stdout
    assert "Traceback" not in stdout
    assert pngs(out) == []


@pytest.mark.browser
def test_lost_graphics_context_stops_with_one_sentence(tmp_path, monkeypatch, capsys):
    """A driver reset (forced here with WEBGL_lose_context) must stop the render, not save blank frames."""
    real = browser.Browser.eval

    def eval_(self, expr, *a, **kw):
        if expr.startswith("tse.frame(1)"):
            real(self, "document.querySelector('canvas').getContext('webgl2')"
                       ".getExtension('WEBGL_lose_context').loseContext()")
        return real(self, expr, *a, **kw)
    monkeypatch.setattr(browser.Browser, "eval", eval_)
    bake = bake_set(tmp_path, monkeypatch, "school_front")
    out = tmp_path / "o"
    assert render.main([bake, str(out), "--res", "270x480", "--frames", "1-3"]) == 1
    out_text = capsys.readouterr().out
    assert "graphics card stopped drawing at frame 2" in out_text and "Traceback" not in out_text
    assert pngs(out) == ["0001.png"]
