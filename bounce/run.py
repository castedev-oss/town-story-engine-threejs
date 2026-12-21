"""Bounce engine runner: scene script -> baked JSON -> frames (three.js) -> captions -> MP4 + contact sheet.

    python bounce/run.py bounce/scenes/demo.py                    # 24 fps, 540x960 preview
    python bounce/run.py bounce/scenes/demo.py --fps 24 --res 1080x1920 --samples 32 --out bounce/out/demo_final
    python bounce/run.py bounce/scenes/walk.py --sheet-only        # bake + render, sheet of every frame, no mp4
    python bounce/run.py bounce/scenes/walk.py --curves            # also plot the channel curves (no render)

A scene script defines build() -> anim.Scene (see scenes/demo.py).
Outputs in --out (default bounce/out/<scene name>): bake.json, frames/0001.png..., sheet_NN.jpg, out.mp4,
curves.png.
"""
import argparse
import glob
import importlib.util
import json
import math
import os
import subprocess
import sys


HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(HERE, "core"))
sys.path.insert(0, os.path.join(HERE, "moves"))
sys.path.insert(0, os.path.join(HERE, "tools"))
sys.path.insert(0, os.path.join(HERE, "render"))
import anim  # noqa: E402
import stopping  # noqa: E402


def load_scene(path):
    spec = importlib.util.spec_from_file_location("scene_mod", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.build()


def _kill_renderer_chrome(pid):
    import browser
    browser.kill_leftovers(pid)


def _run_renderer(cmd, grace=15):
    """Run render.py and return (stdout, stderr). When we are stopped (Ctrl-C, kill, closed window), tell render.py
    to stop too and give it up to `grace` seconds to close Chrome and delete its temporary profile, reading its
    output meanwhile. If it is still running then, kill it. Either way, stop any Chrome it left (render.py writes
    a .pid file next to each Chrome profile; it is gone when render.py cleaned up itself). Then stop as well."""
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    try:
        return p.communicate()
    except KeyboardInterrupt:
        stopping.stop_child(p, grace)
        _kill_renderer_chrome(p.pid)
        raise


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("scene")
    ap.add_argument("--fps", type=int, default=24)
    ap.add_argument("--res", default="540x960")
    ap.add_argument("--samples", type=int, default=12)
    ap.add_argument("--blur", type=float, default=0.0)  # reference: no motion blur
    ap.add_argument("--dof", type=float, default=0)
    ap.add_argument("--out", default=None)
    ap.add_argument("--frames", default=None, help="a-b (1-based) render only these")
    ap.add_argument("--curves", action="store_true", help="plot channel curves only, no render")
    ap.add_argument("--sheet-only", action="store_true")
    ap.add_argument("--quality", default=None, help="preview | final (renderer default: auto by resolution)")
    ap.add_argument("--look", default=None, help="look preset override: day | night | interior")
    args = ap.parse_args()

    sc = load_scene(args.scene)
    out = args.out or os.path.join(HERE, "out", sc.name)
    os.makedirs(out, exist_ok=True)
    data = sc.bake(args.fps)
    bake = os.path.join(out, "bake.json")
    anim.save(data, bake)
    import plot_curves
    plot_curves.plot(sc, os.path.join(out, "curves.png"), fps=30)
    print("baked", len(data["frames"]), "frames ->", bake)
    if args.curves:
        return

    fdir = os.path.join(out, "frames")
    if os.path.isdir(fdir) and not args.frames:
        for f in glob.glob(os.path.join(fdir, "*.png")):
            os.remove(f)
    cmd = [sys.executable, os.path.join(HERE, "render", "render.py"), bake, fdir,
           "--res", args.res, "--samples", str(args.samples), "--blur", str(args.blur), "--dof", str(args.dof)]
    if args.frames:
        cmd += ["--frames", args.frames]
    if args.quality:
        cmd += ["--quality", args.quality]
    if args.look:
        cmd += ["--look", args.look]
    stdout, stderr = _run_renderer(cmd)
    if "RENDERED" not in stdout:
        print(stdout[-4000:])
        print(stderr[-4000:])
        sys.exit("render failed")
    for line in stdout.splitlines() + stderr.splitlines():
        if line.lower().startswith("warning:"):
            print(line)
    import post
    post.captions(fdir, data)
    post.sheet(fdir, out, data["fps"])
    if not args.sheet_only:
        post.encode(fdir, os.path.join(out, "out.mp4"), data["fps"])
    flicker = 0
    if sc.name.startswith("settest_"):        # only the set test checks for overlapping surfaces (own 540x960 pass)
        r = subprocess.run([sys.executable, os.path.join(HERE, "render", "render.py"), bake, fdir,
                            "--flicker-check"], capture_output=True, text=True)
        print(r.stdout.strip() or r.stderr.strip())
        flicker = 1 if r.returncode else 0
    print("done ->", out)
    if flicker:
        sys.exit(1)


if __name__ == "__main__":
    stopping.install()                        # SIGTERM and SIGHUP stop us like Ctrl-C does
    try:
        main()
    except KeyboardInterrupt:
        stopping.say("Stopped.")
        sys.exit(130)
