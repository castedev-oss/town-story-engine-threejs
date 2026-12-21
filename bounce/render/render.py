"""Draw a baked scene (bake.json from bounce/core/anim.py Scene.bake) to PNG frames with three.js in Chrome.

    python bounce/render/render.py <bake.json> [<outdir>] [--res 540x960] [--samples 16] [--frames a-b]
            [--blur 0.5] [--dof 0] [--quality auto|preview|final] [--look day|night|interior|...] [--flicker-check]

Same arguments as the old Blender renderer. Writes <outdir>/0001.png ... (1-based, 4 digits).
--quality  preview (4x anti-aliasing, half-size ambient occlusion, 2048 shadow maps) | final (8x, full-size ambient
           occlusion, 4096). auto = final when the width is >= 1080 or --samples >= 32. Without a graphics card,
           final falls back to preview (a warning says so). --samples and --blur also go to the page.
--look     override the set's look. bake.json may also carry "look": "<name>" or {key: value} overrides.
--dof      0 = depth of field from the look (as in Blender), > 0 = a fixed f-stop, < 0 = off.
--blur     motion blur shutter in frames (0 = off), as in Blender: final quality draws 12 sub-frames over it and
           averages them whenever --blur is above 0 (and 1 otherwise); preview and software GL always draw 1.
           --samples does not change this (it only affects the automatic quality choice).
--flicker-check  instead of writing frames, look for overlapping surfaces that would flicker (web/flicker.js): each
           chosen frame is drawn in pairs, the materials of each layer pushed apart one way then the other, and
           compared. Always at 540x960 preview, without motion blur, AO or depth of field, whatever --res,
           --quality and --blur say, so a set gives the same answer for every render size. <outdir> is not needed.
           Prints "flicker: none", "flicker: 1 area at frame F" or "flicker: N areas at frame F" per frame and exits
           1 when any area is found.
--studio  draw character stills instead of frames: no set, transparent background, studio lights (web/studio.js).
           The bake carries "studio": {"mode": "render"|"lineup", "res": N, "cam_az": {name: deg}} and the stills are
           written to <outdir> (<name>_full.png, <name>_close.png or lineup.png). A size the graphics card cannot
           draw is scaled down with one warning. Prints "WROTE <path>" per picture.
Prints "LOOK <name> quality <q>", one "warning: ..." line per thing it could not draw, then
"RENDERED <first> <last> -> <outdir>".
"""
import argparse
import base64
import json
import os
import sys
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import browser  # noqa: E402
import stopping  # noqa: E402

WEB = os.path.join(HERE, "web")
SETLIB = os.environ.get("TSE_SETLIB") or os.path.join(HERE, "setlib")   # TSE_SETLIB: tests use a temporary set folder
SETUP_SECONDS = 300          # building a set loads every model and texture once
FRAME_SECONDS = 120
CHECK_RES = (540, 960)       # --flicker-check always draws at this size, in preview quality


class UserError(Exception):
    """A problem the user can fix; its text is one plain sentence."""


def parse_frames(spec, n):
    """1-based inclusive frame range from "a-b" (or "a"), clipped to the bake's n frames; None = all."""
    if not spec:
        return range(1, n + 1)
    a, _, b = str(spec).partition("-")
    try:
        first, last = int(a), int(b or a)
    except ValueError:
        raise UserError("--frames %s is not a frame range: use FIRST-LAST, for example 1-24." % spec) from None
    return range(max(1, first), min(n, last) + 1)


def parse_res(res):
    """(width, height) from "WIDTHxHEIGHT"."""
    try:
        w, h = (int(v) for v in str(res).lower().split("x"))
    except ValueError:
        w = h = 0
    if w <= 0 or h <= 0:
        raise UserError("--res %s is not a picture size: use WIDTHxHEIGHT, for example 540x960." % res)
    return w, h


def _read_bake(path):
    try:
        with open(path, encoding="utf-8") as fh:
            data = json.load(fh)
    except OSError:
        raise UserError("Cannot find the bake file %s: check the path and try again." % path) from None
    except ValueError:
        raise UserError("The bake file %s is damaged: make it again with bounce/run.py." % path) from None
    if not isinstance(data, dict) or not isinstance(data.get("frames"), list) or not data["frames"]:
        raise UserError("The bake file %s has no frames: make it again with bounce/run.py." % path)
    return data


def _saved_look(set_name):
    """The "look" a saved set declares in setlib/<name>.json, or None."""
    path = os.path.join(SETLIB, str(set_name) + ".json")
    if not os.path.isfile(path):
        return None
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh).get("look")
    except (OSError, ValueError, AttributeError):
        raise UserError("The saved set file %s is damaged: fix it or save the set again." % path) from None


def _first_line(err):
    """The message of a JavaScript error without its stack or 'Error: ' prefix."""
    line = str(err).strip().splitlines()[0] if str(err).strip() else "unknown error"
    return line[len("Error: "):] if line.startswith("Error: ") else line


def _sentence(text):
    return text if text.endswith((".", "!", "?")) else text + "."


# Waits for window.tse; if the page reported an error first (index.html records them), fails with that text.
WAIT_FOR_PAGE = """new Promise((ok, no) => { const t0 = Date.now(); (function wait() {
  const errs = window.tseErrors || [];
  if (window.tse) ok(true);
  else if (errs.length) no(new Error('the render page did not start: ' + errs[0]));
  else if (Date.now() - t0 > 30000) no(new Error('the render page did not start'));
  else setTimeout(wait, 20); })(); })"""


def _grips(data):
    """How each held item sits in the right hand (core/propinfo.py), for the kinds this bake uses."""
    sys.path.insert(0, os.path.join(ROOT, "bounce", "core"))
    import propinfo
    kinds = {k for items in (data.get("held") or {}).values() for k, _a, _b in items}
    return {k: [list(v) for v in propinfo.grip(k)] for k in kinds if k not in ("phone", "camera")}


def main(argv=None):
    """Exit codes: 0 drawn (or no flicker found), 1 a problem or flicker found (one sentence printed), 130 stopped
    (Ctrl-C, kill, closed window)."""
    restore = stopping.install()              # SIGTERM and SIGHUP clean up like Ctrl-C does
    try:
        return _render(argv)
    except UserError as e:
        print(e)
        return 1
    except KeyboardInterrupt:                 # Chrome and its profile are already cleaned up by now
        stopping.say("Stopped.")
        return 130
    finally:
        restore()


def _render(argv):
    ap = argparse.ArgumentParser(description="Draw bake.json frames with three.js.")
    ap.add_argument("bake")
    ap.add_argument("outdir", nargs="?")
    ap.add_argument("--res", default="540x960")
    ap.add_argument("--samples", type=int, default=16)
    ap.add_argument("--blur", type=float, default=0.5)
    ap.add_argument("--dof", type=float, default=0)
    ap.add_argument("--frames", default=None)
    ap.add_argument("--quality", default="auto", choices=("auto", "preview", "final"))
    ap.add_argument("--look", default=None)
    ap.add_argument("--flicker-check", action="store_true")
    ap.add_argument("--studio", action="store_true")
    args = ap.parse_args(argv)

    if args.studio:
        return _studio(args)
    width, height = parse_res(args.res)
    quality = args.quality
    if quality == "auto":
        quality = "final" if (width >= 1080 or args.samples >= 32) else "preview"
    if args.flicker_check:                    # one fixed size, so the answer never depends on the render settings
        (width, height), quality = CHECK_RES, "preview"
    elif not args.outdir:
        raise UserError("Say where to write the frames: add a folder after the bake file.")
    bake_path = os.path.abspath(args.bake)
    outdir = os.path.abspath(args.outdir) if args.outdir else None
    data = _read_bake(bake_path)
    n = len(data["frames"])
    frames = parse_frames(args.frames, n)
    if not frames:
        raise UserError("No frames to draw: --frames %s is outside the bake's 1-%d." % (args.frames, n))
    set_name = data.get("set", "baseplate")
    saved_look = _saved_look(set_name)

    try:
        exe = browser.require_browser()
    except SystemExit as e:                   # one plain sentence, no traceback
        raise UserError(str(e.code)) from None

    opts = {"bake": None, "width": width, "height": height, "quality": quality, "samples": args.samples,
            "blur": args.blur, "softwareGL": False, "look": args.look or data.get("look"), "savedLook": saved_look,
            "dof": args.dof, "grips": _grips(data)}
    server = browser.FileServer({"/": WEB, "/assets/": os.path.join(ROOT, "assets"), "/setlib/": SETLIB})
    port = server.start()
    try:
        server.allow(bake_path)
        opts["bake"] = "/file?path=" + urllib.parse.quote(bake_path)
        with browser.Browser(exe, width, height) as page:
            page.goto("http://127.0.0.1:%d/index.html" % port)
            try:
                page.eval(WAIT_FOR_PAGE, timeout=60)
                opts["softwareGL"] = browser.is_software_gl(page.gpu())   # final would be too heavy: preview
                info = page.eval("tse.setup(%s)" % json.dumps(opts), timeout=SETUP_SECONDS)
            except browser.BrowserError as e:
                raise UserError(_sentence("Cannot render: " + _first_line(e))) from None
            print("LOOK", info["look"], "quality", info["quality"])
            for w in info["warnings"]:
                if "graphics card" not in w:          # that one is said by the single warning below
                    print("warning:", w)
            browser.warn_if_software_gl(info["gpu"], len(frames), width, height,
                                        reduced=any("graphics card" in w for w in info["warnings"]))
            if args.flicker_check:
                return _flicker_check(page, frames)
            os.makedirs(outdir, exist_ok=True)
            for f in frames:
                try:
                    url = page.eval("tse.frame(%d)" % (f - 1), timeout=FRAME_SECONDS)
                except browser.BrowserError as e:
                    if "graphics card stopped" in str(e):
                        raise UserError("The graphics card stopped drawing at frame %d (the computer reset it). "
                                        "Close other heavy programs and run the same command again." % f) from None
                    raise UserError(_sentence("Drawing frame %d failed: %s" % (f, _first_line(e)))) from None
                with open(os.path.join(outdir, "%04d.png" % f), "wb") as fh:
                    fh.write(base64.b64decode(url.split(",", 1)[1]))
    except browser.BrowserError as e:          # Chrome would not start or went away
        raise UserError(_sentence("Cannot render: " + _first_line(e))) from None
    finally:
        server.stop()
    print("RENDERED", frames.start, frames.stop - 1, "->", outdir, flush=True)
    return 0


def _studio(args):
    """--studio: the bake's "studio" block says what to draw; one PNG per shot into outdir."""
    if not args.outdir:
        raise UserError("Say where to write the pictures: add a folder after the bake file.")
    bake_path, outdir = os.path.abspath(args.bake), os.path.abspath(args.outdir)
    data = _read_bake(bake_path)
    if not isinstance(data.get("studio"), dict):
        raise UserError("The bake file %s has no studio block: make it with bounce/tools/thumb.py." % bake_path)
    try:
        exe = browser.require_browser()
    except SystemExit as e:
        raise UserError(str(e.code)) from None
    server = browser.FileServer({"/": WEB, "/assets/": os.path.join(ROOT, "assets"), "/setlib/": SETLIB})
    port = server.start()
    try:
        server.allow(bake_path)
        with browser.Browser(exe, 1024, 1024) as page:
            page.goto("http://127.0.0.1:%d/index.html" % port)
            try:
                page.eval(WAIT_FOR_PAGE, timeout=60)
                info = page.eval("tse.studioSetup(%s)" % json.dumps(
                    {"bake": "/file?path=" + urllib.parse.quote(bake_path)}), timeout=SETUP_SECONDS)
            except browser.BrowserError as e:
                raise UserError(_sentence("Cannot draw: " + _first_line(e))) from None
            for w in info["warnings"]:
                print("warning:", w)
            browser.warn_if_software_gl(page.gpu())
            os.makedirs(outdir, exist_ok=True)
            warned = False
            for i, shot in enumerate(info["shots"]):
                try:
                    res = page.eval("tse.studioShot(%d)" % i, timeout=FRAME_SECONDS)
                except browser.BrowserError as e:
                    raise UserError(_sentence("Drawing %s failed: %s" % (shot["file"], _first_line(e)))) from None
                if res.get("error"):
                    print("warning: %s: %s" % (shot["file"], res["error"]), flush=True)
                    continue
                if res["scaled"] and not warned:
                    warned = True
                    print("warning: this computer's graphics card cannot draw pictures that big, so they are "
                          "drawn smaller (up to %d pixels on the long side)." % info["limit"])
                path = os.path.join(outdir, shot["file"])
                with open(path, "wb") as fh:
                    fh.write(base64.b64decode(res["url"].split(",", 1)[1]))
                print("WROTE", path, flush=True)
    except browser.BrowserError as e:
        raise UserError(_sentence("Cannot draw: " + _first_line(e))) from None
    finally:
        server.stop()
    return 0


def _flicker_check(page, frames):
    """Prints one line per frame; 0 when no frame has a flicker area, else 1."""
    found = 0
    for f in frames:
        try:
            res = page.eval("tse.flickerCheck(%d)" % (f - 1), timeout=FRAME_SECONDS)
        except browser.BrowserError as e:
            raise UserError(_sentence("Checking frame %d failed: %s" % (f, _first_line(e)))) from None
        n = len(res["boxes"])
        print("flicker: none" if not n else "flicker: %d %s at frame %d" % (n, "area" if n == 1 else "areas", f),
              flush=True)
        found += n
    if found:
        print("Some surfaces overlap and would flicker: put the part stuck on top on layer 1.")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
