// Motion blur as in the original blender_render.py: every value is keyed once per frame with LINEAR interpolation, the
// shutter (--blur, in frames) is centred on the frame, and hide_render keys are CONSTANT. main.js draws the frame at
// each sub-frame time and averages the pictures.

// n frame times sampling the shutter [i - shutter / 2, i + shutter / 2] evenly (the middle of each of n equal
// slices, so the spread matches Blender's continuous shutter); [i] when n is 1 or the shutter is 0.
export function subframeTimes(i, n, shutter) {
  if (!(n > 1) || !(shutter > 0)) return [i];
  return Array.from({ length: n }, (_, k) => i - shutter / 2 + shutter * (k + 0.5) / n);
}

// [first, last] frame index of the shot holding frame i: the run of frames around i with the same cut flag.
export function shotRange(bake, i) {
  const frames = bake.frames, cut = frames[i].cut;
  let lo = i, hi = i;
  while (lo > 0 && frames[lo - 1].cut === cut) lo--;
  while (hi < frames.length - 1 && frames[hi + 1].cut === cut) hi++;
  return [lo, hi];
}

// subframeTimes for frame i of the bake, held inside frame i's shot: a sub-frame never reaches across a camera cut,
// so a cut frame shows no ghost of the other shot.
export function shotSubframeTimes(bake, i, n, shutter) {
  const [lo, hi] = shotRange(bake, i);
  return subframeTimes(i, n, shutter).map((t) => Math.max(lo, Math.min(hi, t)));
}

const lerp = (a, b, u) => a + (b - a) * u;
const lerpArr = (a, b, u) => a.map((v, k) => lerp(v, b[k], u));
const num = (v) => typeof v === 'number';

function lerpActor(a, b, u) {
  if (!b) return a;
  const out = { ...a };
  if (a.loc && b.loc) out.loc = lerpArr(a.loc, b.loc, u);
  if (num(a.yaw) && num(b.yaw)) out.yaw = lerp(a.yaw, b.yaw, u);
  if (a.joints && b.joints) {
    out.joints = {};
    for (const [part, e] of Object.entries(a.joints)) {
      out.joints[part] = b.joints[part] ? lerpArr(e, b.joints[part], u) : e;
    }
  }
  return out;
}

// The bake's pose at frame time t (0-based, fractional): camera pos, target, roll, fov and lens shift, and each actor's
// loc, yaw and joints are linear between frames floor(t) and ceil(t); everything else (visibility, face, cut, girth)
// is the earlier frame's. Outside the bake the first or last frame is held. A whole t returns that frame itself.
export function lerpFrame(bake, t) {
  const frames = bake.frames, last = frames.length - 1;
  const c = Math.max(0, Math.min(last, t));
  const a = Math.floor(c), u = c - a;
  if (u === 0 || a >= last) return frames[a];
  const A = frames[a], B = frames[a + 1];
  const cam = { ...A.cam };
  for (const k of ['pos', 'target']) cam[k] = lerpArr(A.cam[k], B.cam[k], u);
  for (const k of ['roll', 'fov', 'sx', 'sy']) if (num(A.cam[k]) && num(B.cam[k])) cam[k] = lerp(A.cam[k], B.cam[k], u);
  const actors = {};
  for (const [name, st] of Object.entries(A.actors || {})) actors[name] = lerpActor(st, (B.actors || {})[name], u);
  return { ...A, cam, actors };
}
