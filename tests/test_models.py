import json
import sys

import numpy as np
import pytest

from conftest import ROOT

sys.path.insert(0, str(ROOT / "bounce" / "render"))
import models  # noqa: E402


def _write(folder, arrays, meta=None):
    folder.mkdir(parents=True, exist_ok=True)
    np.savez(folder / "model.npz", **arrays)
    (folder / "model.json").write_text(json.dumps(meta or {"textured": []}))


TRI = np.array([[0, 0, 0], [1, 0, 0], [0, 1.123456, 0]], dtype=np.float32)


def test_solid_part_roundtrip(tmp_path):
    _write(tmp_path / "m1", {
        "solid_v": TRI,
        "solid_f": np.array([[0, 1, 2]], dtype=np.int32),
        "solid_c": np.array([[0.5, 0.25, 1.0]], dtype=np.float32),
    })
    out = models.model_json("m1", str(tmp_path))
    assert out["id"] == "m1"
    assert len(out["parts"]) == 1
    p = out["parts"][0]
    assert p["kind"] == "solid"
    assert (len(p["v"]), len(p["f"]), len(p["c"])) == (9, 3, 3)
    assert p["v"][7] == 1.1235
    assert p["f"] == [0, 1, 2]
    assert p["c"] == [0.5, 0.25, 1.0]
    json.dumps(out)


def test_textured_part(tmp_path):
    _write(tmp_path / "m2", {
        "t0_v": TRI,
        "t0_f": np.array([[0, 1, 2]], dtype=np.int32),
        "t0_uv": np.array([[0, 0], [1, 0], [0, 0.123456789]], dtype=np.float32),
    }, {"textured": [{"index": 0, "tex": "tex_5.png", "color": [1, 1, 1]}]})
    p = models.model_json("m2", str(tmp_path))["parts"][0]
    assert p["kind"] == "tex"
    assert p["tex"] == "tex_5.png"
    assert p["color"] == [1, 1, 1]
    assert len(p["uv"]) == 6
    assert p["uv"][5] == 0.12346


def test_missing_model_raises(tmp_path):
    with pytest.raises(FileNotFoundError):
        models.model_json("nope", str(tmp_path))
    (tmp_path / "empty").mkdir()
    with pytest.raises(FileNotFoundError):
        models.model_json("empty", str(tmp_path))


def test_real_model_converts():
    out = models.model_json("14355085874", str(ROOT / "assets" / "models"))
    assert len(out["parts"]) == 2
    for p in out["parts"]:
        assert max(p["f"]) < len(p["v"]) // 3
