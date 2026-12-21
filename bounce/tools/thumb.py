"""Thumbnail character renders: posed R6 characters, transparent background, studio light, high resolution.

    python bounce/tools/thumb.py lineup                  # every avatar in avatars_classic, neutral -> pick a cast
    python bounce/tools/thumb.py render                  # the CHARS below -> bounce/out/thumbs/<name>_full.png + _close.png
    python bounce/tools/thumb.py render --only kai --res 4000 --samples 256

Poses: named poses from moves/act.py POSES or a dict of channels (same as act.pose). Faces: assets/generated/faces.
The pose is baked by the engine (so it matches the videos) and settled for 1.2 s before the still is taken.
Output PNGs are RGBA (transparent), ready for Photoshop.
The stills are drawn by bounce/render/render.py --studio (three.js); --samples is accepted and ignored.
"""
import argparse
import glob
import json
import os
import sys


HERE = os.path.dirname(os.path.abspath(__file__))
B = os.path.dirname(HERE)
ROOT = os.path.dirname(B)
sys.path[:0] = [os.path.join(B, "core"), os.path.join(B, "moves")]
import anim  # noqa: E402
import act  # noqa: E402


OUT = os.path.join(B, "out", "thumbs")

# name: avatar, pose, face, body yaw toward camera (deg, + = turns to its left), camera azimuth (deg)
CHARS = {
    "smug": dict(avatar="red", face="smug",
                 pose={"arms.swing": (72, 80), "arms.twist": (62, 58), "head.tilt": -9, "head.nod": -6,
                       "torso.roll": -4}, yaw=-12),
    "angry": dict(avatar="nora", face="angry",
                  pose={"arms.raise": (26.2, 26.2), "arms.swing": (-5.3, -5.3), "arms.twist": (22.7, 22.7),
                        "torso.roll": 5, "head.tilt": 8, "head.nod": 5}, yaw=8),
    "shock": dict(avatar="jax", face="shock",
                  pose={"arms.swing": (150, 150), "arms.twist": (30, 30), "arms.raise": (12, 12),
                        "head.nod": -6, "torso.pitch": -4}, yaw=10),
}


def bake(specs):
    """specs: {name: dict(avatar, pose, face, yaw)} -> {name: dict(avatar, joints, face, yaw)} settled state."""
    S = anim.Scene("thumbs", duration=1.2, set_name="baseplate")
    actors = {}
    for i, (n, sp) in enumerate(specs.items()):
        a = S.actor(n, avatar=sp["avatar"], x=i * 30.0, y=0.0, yaw=sp.get("yaw", 0.0))
        act.pose(a, 0.0, sp.get("pose", "neutral"), face=sp.get("face"))
        actors[n] = a
    data = S.bake(30)
    last = data["frames"][-1]["actors"]
    out = {}
    for n, sp in specs.items():
        st = last[n]
        out[n] = dict(avatar=sp["avatar"], joints=st["joints"], face=st.get("face") or sp.get("face"),
                      yaw=st["yaw"], z=st["loc"][2], cam_az=sp.get("cam_az", 0.0))
    return out, data.get("joint_order", {})


def avatars():
    return sorted(os.path.basename(os.path.dirname(p))
                  for p in glob.glob(os.path.join(ROOT, "assets", "avatars_classic", "*", "avatar.json")))


def pick(only, known):
    """Names from a comma list; one plain sentence (SystemExit) when one is not known."""
    names = [n.strip() for n in only.split(",") if n.strip()]
    bad = [n for n in names if n not in known]
    if bad:
        sys.exit("I do not know %s. Known names: %s." % (", ".join(bad), ", ".join(known)))
    return names


def draw(mode, chars, order, res):
    """Bakes nothing new: writes the bake with its studio block and has render.py --studio draw it."""
    sys.path.insert(0, os.path.join(ROOT, "bounce", "render"))
    import render
    os.makedirs(OUT, exist_ok=True)
    data = dict(set="baseplate", fps=30, joint_order=order, actors={n: c["avatar"] for n, c in chars.items()},
                frames=[dict(actors={n: dict(joints=c["joints"], face=c["face"], yaw=c["yaw"], loc=[0, 0, c["z"]])
                                     for n, c in chars.items()})],
                studio=dict(mode=mode, res=res, cam_az={n: c["cam_az"] for n, c in chars.items()}))
    path = os.path.join(OUT, "_job.json")
    with open(path, "w") as fh:
        json.dump(data, fh)
    if render.main([path, OUT, "--studio"]) != 0:
        sys.exit(1)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["lineup", "render"])
    ap.add_argument("--only", default=None, help="comma list of CHARS names")
    ap.add_argument("--res", type=int, default=4000, help="long side of each image (px)")
    ap.add_argument("--samples", type=int, default=128)
    ap.add_argument("--engine", default="cycles", choices=["cycles", "eevee"])
    args = ap.parse_args(argv)

    known = avatars()
    if args.mode == "lineup":
        names = pick(args.only, known) if args.only else known
        st, order = bake({n: dict(avatar=n, pose="rest") for n in names})
        draw("lineup", st, order, args.res)
        return
    names = pick(args.only, list(CHARS) + [a for a in known if a not in CHARS]) if args.only else list(CHARS)
    st, order = bake({n: CHARS.get(n) or dict(avatar=n, pose="rest") for n in names})
    draw("render", st, order, args.res)


if __name__ == "__main__":
    main()
