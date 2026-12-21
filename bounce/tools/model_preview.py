"""Contact sheet of converted Roblox models (to pick set dressing).

    python bounce/tools/model_preview.py out.png <model_id> [<model_id> ...]

Drawn by bounce/render/render.py --studio (three.js): each model alone, framed 3/4 from the front, 320x320 tiles
with the name and size (studs) under it. A model that is missing or will not load gets a tile that says so.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
TILE = 320


def _info(mid):
    p = os.path.join(ROOT, "assets", "models", str(mid), "model.json")
    try:
        with open(p, encoding="utf8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return None


def draw_tiles(ids, tmp, char=None):
    """Draws one PNG per model into tmp; returns {id: path or None} (None: missing or failed to load)."""
    os.makedirs(tmp, exist_ok=True)
    for i in ids:                                   # never show a tile left over from an earlier run
        old = os.path.join(tmp, str(i) + ".png")
        if os.path.exists(old):
            os.remove(old)
    have = [i for i in ids if _info(i) is not None]
    if have:
        sys.path.insert(0, os.path.join(ROOT, "bounce", "render"))
        import render
        data = dict(set="baseplate", fps=30, joint_order={}, actors={}, frames=[dict(actors={})],
                    studio=dict(mode="models", res=TILE, ids=[str(i) for i in have]))
        if char:
            sys.path[:0] = [os.path.join(ROOT, "bounce", "core"), os.path.join(ROOT, "bounce", "moves")]
            import anim
            import act
            S = anim.Scene("models", duration=0.4, set_name="baseplate")
            a = S.actor("ref", avatar=char, x=0.0, y=0.0, yaw=0.0)
            act.pose(a, 0.0, "rest")
            b = S.bake(30)
            st = b["frames"][-1]["actors"]["ref"]
            data["joint_order"] = b.get("joint_order", {})
            data["actors"] = {"ref": char}
            data["frames"] = [dict(actors={"ref": dict(joints=st["joints"], face=st.get("face"), yaw=0.0,
                                                       loc=[0, 0, st["loc"][2]])})]
        path = os.path.join(tmp, "_job.json")
        with open(path, "w") as fh:
            json.dump(data, fh)
        try:
            render.main([path, tmp, "--studio"])
        except SystemExit:
            pass
    out = {}
    for i in ids:
        p = os.path.join(tmp, str(i) + ".png")
        out[i] = p if os.path.exists(p) else None
    return out


def make_sheet(out, ids, labels=None, cols=5, char=None):
    """Saves the contact sheet at out (one tile per id, in order, even for a missing or broken model)."""
    from PIL import Image, ImageDraw
    ids = [str(i) for i in ids]
    tmp = os.path.splitext(out)[0] + "_tiles"
    tiles = draw_tiles(ids, tmp, char)
    cols = max(1, min(cols, len(ids)))
    rows = (len(ids) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * TILE, rows * (TILE + 30)), (30, 30, 34))
    d = ImageDraw.Draw(sheet)
    for k, i in enumerate(ids):
        x, y = (k % cols) * TILE, (k // cols) * (TILE + 30)
        m = _info(i)
        if tiles[i]:
            sheet.paste(Image.open(tiles[i]).convert("RGB"), (x, y))
            text = "%s %s  %s" % (i, m["name"][:22], "x".join("%.0f" % v for v in m["size_studs"]))
        else:
            d.rectangle([x, y, x + TILE - 1, y + TILE - 1], fill=(60, 36, 36))
            why = "not converted yet" if m is None else "would not load"
            d.text((x + 12, y + TILE // 2 - 6), "model %s %s" % (i, why), fill=(255, 190, 190))
            text = "%s  (%s)" % (i, why)
        if labels and i in labels:
            text += "  " + labels[i]
        d.text((x + 6, y + TILE + 8), text, fill=(255, 255, 255))
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    sheet.save(out)
    return out


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    if len(argv) < 2:
        sys.exit("Usage: python bounce/tools/model_preview.py out.png <model_id> [<model_id> ...]")
    ids = [i for a in argv[1:] for i in a.replace(",", " ").split()]   # "1 2,3" counts as three ids
    print(make_sheet(argv[0], ids))


if __name__ == "__main__":
    main()
