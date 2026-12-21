"""thumb.py: character stills drawn by three.js in studio mode (transparent PNGs)."""
import subprocess
import sys

import pytest
from PIL import Image

from conftest import ROOT

THUMB = str(ROOT / "bounce" / "tools" / "thumb.py")
OUT = ROOT / "bounce" / "out" / "thumbs"


def run(*args):
    return subprocess.run([sys.executable, THUMB, *args], capture_output=True, text=True, timeout=600)


def test_render_one_is_transparent_rgba():
    r = run("render", "--only", "smug", "--res", "800")
    assert r.returncode == 0, r.stdout + r.stderr
    for suffix, size in (("full", (600, 800)), ("close", (800, 800))):
        im = Image.open(OUT / ("smug_%s.png" % suffix))
        assert im.mode == "RGBA" and im.size == size
        assert im.getpixel((0, 0))[3] == 0
        alphas = im.getchannel("A")
        assert alphas.getextrema()[1] == 255
        assert alphas.getpixel((size[0] // 2, size[1] // 2)) == 255   # the character is in the middle


def test_lineup():
    r = run("lineup", "--only", "kai,mia", "--res", "800")
    assert r.returncode == 0, r.stdout + r.stderr
    im = Image.open(OUT / "lineup.png")
    assert im.width == 800 and len({im.getpixel((x, 5))[:3] for x in range(0, 800, 40)}) == 1   # plain backdrop


def test_unknown_name_is_one_sentence():
    r = run("render", "--only", "nobody")
    assert r.returncode != 0
    msg = (r.stdout + r.stderr).strip()
    assert "nobody" in msg and "smug" in msg and "Traceback" not in msg and len(msg.splitlines()) == 1


def test_huge_res_works_or_warns_once():
    r = run("render", "--only", "angry", "--res", "4000")
    assert r.returncode == 0, r.stdout + r.stderr
    assert (r.stdout + r.stderr).count("graphics card cannot draw") <= 1
    im = Image.open(OUT / "angry_close.png")
    assert im.mode == "RGBA" and im.getchannel("A").getextrema()[1] == 255
