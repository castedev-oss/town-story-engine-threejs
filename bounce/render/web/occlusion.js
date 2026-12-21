// Hiding things that block the shot: the three.js twin of the original sets.occluder, _seg_hits_box, update_movers'
// rule, precompute_shot_hides and apply_shot_hides. A free-standing prop (ctx.occluders) or a moving turkey/bug
// is hidden for a WHOLE shot (every frame sharing one cut id) when, on any frame of the shot, it stands between the
// camera and the shot's subject. Decided once at setup, never mid-shot.
import * as THREE from 'three';

const PAD = 0.15;

// Does the segment a -> b cross the box [lo, hi]? (slab test)
export function segHitsBox(a, b, lo, hi) {
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 3; i++) {
    const d = b[i] - a[i];
    if (Math.abs(d) < 1e-9) {
      if (a[i] < lo[i] || a[i] > hi[i]) return false;
      continue;
    }
    let u0 = (lo[i] - a[i]) / d, u1 = (hi[i] - a[i]) / d;
    if (u0 > u1) [u0, u1] = [u1, u0];
    t0 = Math.max(t0, u0); t1 = Math.min(t1, u1);
    if (t0 > t1) return false;
  }
  return true;
}

// The point `back` studs short of target along the line from the camera.
function shortOf(cam, target, back) {
  const d = [0, 1, 2].map((i) => target[i] - cam[i]);
  const n = Math.max(1e-6, Math.hypot(...d));
  return [0, 1, 2].map((i) => target[i] - d[i] / n * back);
}

// {roots, lo, hi}: an occluder group's padded world box, or null when it has no parts.
function occluderBox(root) {
  root.updateWorldMatrix(true, true);
  const b = new THREE.Box3().setFromObject(root);
  if (b.isEmpty()) return null;
  return { root, lo: [b.min.x - PAD, b.min.y - PAD, b.min.z - PAD], hi: [b.max.x + PAD, b.max.y + PAD, b.max.z + PAD] };
}

// A moving prop's box at time t (seconds), the same rule as the original mover_blocks.
function moverBlocks(m, t, cam, target) {
  const [x, y, z] = moverPos(m.keys, t);
  if (Math.hypot(x - target[0], y - target[1]) < 3.0) return false;     // it IS the shot's subject
  const [hx, hy, hz] = m.half;
  if (Math.hypot(cam[0] - x, cam[1] - y, cam[2] - (z + hz)) < 5.0) return true;
  return segHitsBox(cam, shortOf(cam, target, 2.4), [x - hx, y - hy, z], [x + hx, y + hy, z + 2 * hz]);
}

// the original's mover path: keys (t seconds, x, y, z) linear between, held outside.
function moverPos(keys, t) {
  if (t <= keys[0][0]) return keys[0].slice(1);
  for (let i = 0; i + 1 < keys.length; i++) {
    const a = keys[i], b = keys[i + 1];
    if (a[0] <= t && t <= b[0]) {
      const u = (t - a[0]) / Math.max(1e-6, b[0] - a[0]);
      return [1, 2, 3].map((c) => a[c] + (b[c] - a[c]) * u);
    }
  }
  return keys[keys.length - 1].slice(1);
}

// Everything that can be hidden for a shot. occluders: ctx.occluders (groups); sceneEntries: buildSceneProps entries.
// -> {groups, movers, hide: Set of 'occ:i:cut' / 'mov:i:cut'}
export function planShotHides(bake, occluders, sceneEntries) {
  const fps = bake.fps || 24;
  const groups = occluders.map(occluderBox).filter(Boolean);
  const movers = [];
  for (const e of sceneEntries) {
    const p = e.p;
    if (p.kind !== 'turkey' || !(p.path && p.path.length)) continue;
    const z0 = (p.pos || [0, 0, 0])[2], sc = (p.scale ?? 1.0) * (p.size_mult ?? 1.0);
    const keys = p.path.map((k) => [k[0], k[1], k[2], k[4] ?? z0]);
    movers.push({ root: e.root, keys, half: [1.6 * sc, 1.6 * sc, 1.9 * sc], vis: p.vis || null });
  }
  const hide = new Set();
  bake.frames.forEach((fr, i) => {
    const cut = fr.cut ?? 0, tg = fr.cam.target;
    if (!tg) return;
    groups.forEach((g, gi) => {
      const key = 'occ:' + gi + ':' + cut;
      if (!hide.has(key) && segHitsBox(fr.cam.pos, shortOf(fr.cam.pos, tg, 1.2), g.lo, g.hi)) hide.add(key);
    });
    movers.forEach((m, mi) => {
      const key = 'mov:' + mi + ':' + cut;
      if (!hide.has(key) && moverBlocks(m, i / fps, fr.cam.pos, tg)) hide.add(key);
    });
  });
  return { groups, movers, hide };
}

// Shows or hides every occluder and mover for a shot (cut id) at time t seconds. Movers also follow their own
// timed visibility keys (the original: the last key at or before t, visible before the first).
export function applyShotHides(plan, cut, t) {
  plan.groups.forEach((g, gi) => { g.root.visible = !plan.hide.has('occ:' + gi + ':' + cut); });
  plan.movers.forEach((m, mi) => {
    let vis = true;
    for (const [tv, v] of m.vis || []) if (t + 1e-6 >= tv) vis = !!v;
    m.root.visible = vis && !plan.hide.has('mov:' + mi + ':' + cut);
  });
}
