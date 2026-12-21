"""Background life: extras walking the set's lanes and idle groups chatting (core/setinfo.py lanes / spots).

    import crowd
    crowd.walkers(S, t0, t1, n=6, seed=1)                 # extras walk the set's lanes, both directions
    crowd.groups(S, t0, t1, n=3, seed=2)                  # idle extras at the set's spots: alive, look, gesture
    crowd.walkers(S, t0, t1, lanes=[(-40, -5, 40, -5)], gait="scurry")   # explicit lanes / gait (fire drill)
    crowd.fill(S, t0, t1, n=150, area=(-40, -30, 40, -12), do="cheer")    # a big crowd of real characters

Times are scene-local seconds. Extras are named x0, x1 ... (never collide with story actors). They start spread
along the lane so some are in frame on the first frame, walk at their own pace, and keep walking past the end of
the segment (lanes are long). Main actors stay inside info["stage"]; lanes sit outside the acting line.
"""
import random

import setinfo
import walk as W
import act as A
import sit as SI
import jump as J

EXTRAS = ["ben", "zoe", "theo", "nora", "kai", "lily", "milo", "ivy", "dex", "teacher", "principal", "mayor", "jax"]
_count = {}


def _name(S):
    k = _count.get(id(S), 0)
    _count[id(S)] = k + 1
    return "x%d" % k


def _pick(rng, avatars, avoid):
    pool = [a for a in (avatars or EXTRAS) if a not in avoid] or EXTRAS
    return rng.choice(pool)


def walkers(S, t0, t1, n=6, seed=1, lanes=None, avatars=None, gait="walk", avoid=("red", "mia"), speed=4.6,
            keep_out=None):
    """n extras on the lanes. keep_out=(x0, y0, x1, y1): never start inside this box (e.g. the hero's mark)."""
    info = setinfo.get(S.set)
    lanes = lanes or info["lanes"]
    if not lanes:
        return []
    rng = random.Random(seed)
    out = []
    dur = t1 - t0
    for i in range(n):
        x0, y0, x1, y1 = lanes[i % len(lanes)]
        front = (y0 + y1) / 2 > 0.5            # lane between the actors and the default camera
        if rng.random() < 0.5:
            x0, y0, x1, y1 = x1, y1, x0, y0
        for _ in range(40):
            u = rng.uniform(0.15, 0.85)
            sx, sy = x0 + (x1 - x0) * u, y0 + (y1 - y0) * u
            if keep_out and keep_out[0] <= sx <= keep_out[2] and keep_out[1] <= sy <= keep_out[3]:
                continue
            if front and abs(sx) < 11.0:
                continue
            break
        if front and (x1 - x0) * sx < 0:       # front-lane extras always walk AWAY from the action
            x0, y0, x1, y1 = x1, y1, x0, y0
        yaw = W._heading(sx, sy, x1, y1) if hasattr(W, "_heading") else 0.0
        a = S.actor(_name(S), avatar=_pick(rng, avatars, avoid), x=sx, y=sy, yaw=yaw)
        # walk far enough to stay moving through the whole segment
        L = max(8.0, speed * (dur + 1.0) * rng.uniform(0.85, 1.15))
        dx, dy = x1 - sx, y1 - sy
        d = max(1e-6, (dx * dx + dy * dy) ** 0.5)
        ex, ey = sx + dx / d * L, sy + dy / d * L
        W.walk(a, t0 + rng.uniform(0.0, 0.25), ex, ey, scene=S, gait=gait, stop_at_end=False)
        if rng.random() < 0.5:
            a.face(t0, rng.choice(("happy", "neutral", "smug", "blank")))
        a.extra = True
        out.append(a)
    return out


def groups(S, t0, t1, n=3, seed=2, spots=None, avatars=None, avoid=("red", "mia")):
    """Idle extras standing at spots, breathing, looking around, now and then a gesture."""
    info = setinfo.get(S.set)
    spots = list(spots or info["spots"])
    rng = random.Random(seed)
    rng.shuffle(spots)
    out = []
    for i, (x, y, yaw) in enumerate(spots[:n]):
        a = S.actor(_name(S), avatar=_pick(rng, avatars, avoid), x=x, y=y, yaw=yaw)
        SI.hold(a, t0, t1, kind="alive")
        tt = t0 + rng.uniform(0.2, 0.8)
        while tt < t1 - 0.6:
            r = rng.random()
            if r < 0.35:
                A.look(a, tt, turn=rng.uniform(-40, 40), nod=rng.uniform(-6, 8))
            elif r < 0.55:
                A.nod(a, tt)
            elif r < 0.7:
                A.pose(a, tt, rng.choice(("shrug", "hips", "arms_crossed")))
            tt += rng.uniform(0.9, 1.8)
        a.face(t0, rng.choice(("happy", "neutral", "joy", "smug")))
        a.extra = True
        out.append(a)
    return out


def fill(S, t0, t1, n, area, do="stand", seed=3, avatars=None, avoid=("red", "mia"), z=0.0, slope=0.0, yaw=0.0):
    """A big crowd of real characters (beat option "crowd"). n members spread over area=(x0, y0, x1, y1) on a jittered
    grid (never overlapping), mixed outfits, each with its own small timing offset.
    do: "cheer" (arms up, hops), "stand" (idle, breathing), "walk" (each walks a long way, random direction),
    "run" (all flee together, straight ahead along yaw), "sit" (sits down). z = height they stand at, slope = extra height per stud of y (stands). yaw = facing (0 = camera).
    The drawing program shares one model per outfit, so n=150 stays light. They are marked actor.crowd (and extra):
    the overlap and blocking checks leave them out."""
    import math
    if do not in ("cheer", "stand", "walk", "run", "sit"):
        raise ValueError("crowd: do must be cheer, stand, walk, run or sit (got %r)" % (do,))
    x0, y0, x1, y1 = [float(v) for v in area]
    if x1 < x0:
        x0, x1 = x1, x0
    if y1 < y0:
        y0, y1 = y1, y0
    n = int(n)
    gap = 1.7
    cols = max(1, int((x1 - x0) / gap) + 1)
    rows = max(1, int((y1 - y0) / gap) + 1)
    if cols * rows < n:
        raise ValueError("crowd: an area of %.0f by %.0f studs holds only %d people, not %d: make the area bigger"
                         % (x1 - x0, y1 - y0, cols * rows, n))
    rng = random.Random(seed)
    cells = rng.sample(range(cols * rows), n)
    sx_ = (x1 - x0) / max(1, cols - 1) if cols > 1 else 0.0
    sy_ = (y1 - y0) / max(1, rows - 1) if rows > 1 else 0.0
    out = []
    for c in cells:
        cx, cy = c % cols, c // cols
        x = x0 + cx * sx_ + rng.uniform(-0.2, 0.2) * min(1.0, sx_ / 1.7)
        y = y0 + cy * sy_ + rng.uniform(-0.2, 0.2) * min(1.0, sy_ / 1.7)
        a = S.actor(_name(S), avatar=_pick(rng, avatars, avoid), x=x, y=y, yaw=yaw + rng.uniform(-12, 12))
        zz = z + slope * (y - y0)
        if abs(zz) > 1e-6:
            a.ch["root.z"].default = zz
        a.extra = True
        a.crowd = True
        off = rng.uniform(0.0, 0.5)
        a.face(t0, rng.choice(("happy", "joy", "neutral", "smug")) if do != "cheer" else rng.choice(("joy", "happy")))
        if do == "stand":
            SI.hold(a, t0, t1, kind="alive")
        elif do == "sit":
            SI.sit(a, t0 + off, scene=None)
            SI.sit_idle(a, t0 + off + 0.6, max(t0 + off + 0.7, t1))
        elif do == "cheer":
            A.pose(a, t0 + off, "both_arms_up")
            tt = t0 + off + rng.uniform(0.1, 0.5)
            while tt < t1 - 0.7:
                J.hop(a, tt)
                tt += rng.uniform(0.7, 1.1)
        elif do == "run":
            a.face(t0, "shock")
            h, L = math.radians(yaw + rng.uniform(-9, 9)), 16.0 * (t1 - t0 + 1.0)
            W.walk(a, t0 + off * 0.3, x - math.sin(h) * L, y + math.cos(h) * L, scene=S, gait="run", stop_at_end=False)
        else:                                   # walk: far away in a random direction, never stops inside the shot
            ang = rng.uniform(0, 2 * math.pi)
            L = max(8.0, 3.6 * (t1 - t0 + 1.0))
            W.walk(a, t0 + off, x + math.cos(ang) * L, y + math.sin(ang) * L, scene=S, stop_at_end=False)
        a.events = []                           # 150 hops would be 150 footstep sounds: the crowd is silent
        out.append(a)
    return out
