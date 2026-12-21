"""model_preview.py: a contact sheet of local models drawn by three.js (no network)."""
import os
import subprocess
import sys
import glob

from PIL import Image

from conftest import ROOT


def test_sheet_two_models_and_one_missing(tmp_path):
    ids = sorted(os.path.basename(os.path.dirname(p)) for p in glob.glob(str(ROOT / "assets" / "models" / "*" / "model.json")))[:2]
    out = tmp_path / "sheet.png"
    r = subprocess.run([sys.executable, str(ROOT / "bounce" / "tools" / "model_preview.py"), str(out), *ids, "1234"],
                       capture_output=True, text=True, timeout=600)
    assert r.returncode == 0, r.stdout + r.stderr
    im = Image.open(out)
    assert im.size == (3 * 320, 350)
    for k in range(2):   # a drawn tile has more than the one backdrop colour
        assert len(set(im.crop((k * 320, 0, k * 320 + 320, 320)).getdata())) > 20
    assert im.getpixel((2 * 320 + 3, 3)) == (60, 36, 36)   # the labelled "missing" tile


def test_find_models_sheet_step_with_character(tmp_path):
    sys.path[:0] = [str(ROOT / "tools"), str(ROOT / "bounce" / "tools")]
    import find_models
    ids = sorted(os.path.basename(os.path.dirname(p)) for p in glob.glob(str(ROOT / "assets" / "models" / "*" / "model.json")))[:1]
    import json
    meta = json.load(open(ROOT / "assets" / "models" / ids[0] / "model.json"))
    out = find_models.make_sheet([("thing", meta)], str(tmp_path / "s.jpg"))
    assert Image.open(out).size == (320, 350)
