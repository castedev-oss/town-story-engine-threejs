import sys

from conftest import ROOT

sys.path.insert(0, str(ROOT / "bounce" / "tools"))
import render_warnings  # noqa: E402


SEG_A = "frame 1\nwarning: not drawn yet: depth of field\ndone -> /x\n"
SEG_B = "warning: not drawn yet: depth of field\nwarning: face confused missing\ndone -> /y\n"


def test_warnings_deduped_in_first_seen_order():
    assert render_warnings.collect([SEG_A, SEG_B]) == [
        "warning: not drawn yet: depth of field",
        "warning: face confused missing",
    ]


def test_warnings_printed_once_under_header(capsys):
    render_warnings.show(render_warnings.collect([SEG_A, SEG_B]))
    out = capsys.readouterr().out.splitlines()
    assert out[0] == render_warnings.HEADER
    assert len([line for line in out if "warning:" in line]) == 2


def test_no_warnings_prints_nothing(capsys):
    render_warnings.show(render_warnings.collect(["done -> /x\n"]))
    assert capsys.readouterr().out == ""


def _segment_output(capsys, *warning_lines):
    """What story_render keeps from one run.py segment: its stdout, a newline, then its stderr. The slow-GPU line
    is made by browser.warn_if_software_gl itself, so it has the exact shape render.py prints."""
    sys.path.insert(0, str(ROOT / "bounce" / "render"))
    import browser
    browser.warn_if_software_gl("")                      # no graphics card: prints "Warning: ..." to stderr
    gpu = capsys.readouterr().err
    stdout = "baked 30 frames -> /clip/segs/0/bake.json\n" + "".join(l + "\n" for l in warning_lines) + "done -> /x\n"
    return stdout + "\n" + gpu, gpu.strip()


def test_slow_gpu_warning_reaches_the_user(capsys):
    seg0, gpu = _segment_output(capsys, "warning: not drawn yet: depth of field")
    seg1, _ = _segment_output(capsys, "warning: not drawn yet: depth of field")
    assert gpu.startswith("Warning: Chrome cannot use your graphics card")
    render_warnings.show(render_warnings.collect([seg0, seg1]))
    out = capsys.readouterr().out.splitlines()
    gpu_lines = [line for line in out if "graphics card" in line]
    assert gpu_lines == ["warning: Chrome cannot use your graphics card, so drawing is slow (it still works)."]
    assert out.count("  warning: not drawn yet: depth of field") == 1
    assert out.index(gpu_lines[0]) > out.index(render_warnings.HEADER)   # not filed under "could not be drawn"


def test_only_other_warnings_print_no_header(capsys):
    seg, _ = _segment_output(capsys)
    render_warnings.show(render_warnings.collect([seg, "WARNING: could not delete Chrome's temporary folder /t\n"]))
    out = capsys.readouterr().out.splitlines()
    assert render_warnings.HEADER not in out
    assert out == ["warning: Chrome cannot use your graphics card, so drawing is slow (it still works).",
                   "warning: could not delete Chrome's temporary folder /t"]
