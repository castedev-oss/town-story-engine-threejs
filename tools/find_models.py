"""Search Roblox's free model library, convert the usable hits, and make one preview sheet.

    python tools/find_models.py "small house" "mailbox" "car"      -> out/models/search_sheet.jpg + printed table

For each keyword it takes the top results, converts each with rbx.model, and keeps the ones that are mostly real
geometry (few boxed unions). The sheet shows every kept model next to a character for scale, labelled with its id.
"""
import json
import os
import sys
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "bounce", "tools"))


def get(url):
    try:
        return json.loads(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=30).read())
    except Exception:
        return {}


def make_sheet(kept, out):
    """kept: [(keyword, meta)] -> the preview sheet with a character beside every model for scale."""
    import model_preview
    return model_preview.make_sheet(out, [m["id"] for _, m in kept], labels={str(m["id"]): kw for kw, m in kept},
                                    cols=6, char="kai")


def main(argv=None):
    from rbx import model
    keywords = sys.argv[1:] if argv is None else argv
    per = 6
    kept = []
    for kw in keywords:
        d = get("https://apis.roblox.com/toolbox-service/v1/marketplace/10?limit=%d&keyword=%s" % (per + 4, urllib.parse.quote(kw)))
        n = 0
        for it in d.get("data", []):
            if n >= per:
                break
            try:
                out, meta = model.convert(it["id"])
            except Exception:
                continue
            s = meta["stats"]
            real = s["parts"] + s["wedges"] + s["meshes"]
            w, dd, h = meta["size_studs"]
            if real < 4 or s["unions"] > real * 0.25 or max(w, dd) > 220 or h > 90:
                continue
            kept.append((kw, meta))
            n += 1
    for kw, m in kept:
        s = m["stats"]
        print("%-16s %-16s %-26s %4.0f x %4.0f x %3.0f  parts %5d meshes %3d unions %3d" % (
            kw[:16], m["id"], str(m["name"])[:26].encode("ascii", "replace").decode(), *m["size_studs"],
            s["parts"] + s["wedges"], s["meshes"], s["unions"]))
    if not kept:
        return
    print("wrote", make_sheet(kept, os.path.join(ROOT, "out", "models", "search_sheet.jpg")))


if __name__ == "__main__":
    main()
