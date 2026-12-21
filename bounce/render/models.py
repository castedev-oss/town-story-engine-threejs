"""Roblox model folder (model.npz + model.json) -> JSON for three.js (z up, studs, sRGB colours)."""
import json
import os

import numpy as np


def _flat(a, digits):
    return np.round(np.asarray(a, dtype=np.float64), digits).ravel().tolist()


def model_json(model_id, models_dir):
    folder = os.path.join(models_dir, str(model_id))
    npz_path = os.path.join(folder, "model.npz")
    if not os.path.isfile(npz_path):
        raise FileNotFoundError("Roblox model %s not found at %s" % (model_id, npz_path))
    meta_path = os.path.join(folder, "model.json")
    meta = {}
    if os.path.isfile(meta_path):
        with open(meta_path, encoding="utf-8") as fh:
            meta = json.load(fh)
    parts = []
    with np.load(npz_path) as d:
        for kind in ("solid", "neon", "glass"):
            if kind + "_v" in d:
                parts.append({"kind": kind, "v": _flat(d[kind + "_v"], 4),
                              "f": np.asarray(d[kind + "_f"]).ravel().tolist(),
                              "c": _flat(d[kind + "_c"], 4)})
        for t in meta.get("textured", []):
            i = t["index"]
            parts.append({"kind": "tex", "v": _flat(d["t%d_v" % i], 4),
                          "f": np.asarray(d["t%d_f" % i]).ravel().tolist(),
                          "uv": _flat(d["t%d_uv" % i], 5),
                          "tex": t["tex"], "color": t["color"]})
    return {"id": str(model_id), "parts": parts}
