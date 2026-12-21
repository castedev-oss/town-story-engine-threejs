// Scene props: the three.js twin of the original sets.prop() and sets._sign(). A bake's `props` list holds, by kind:
//   box   {pos, size, color, yaw, bevel, name}        a plain bevelled box standing on pos
//   model {id, pos, yaw, scale, shadows}              a converted Roblox model
//   lib   {prop, pos, yaw, scale}                     a prop-library item (props.js)
//   bus   {pos, yaw}   turkey {pos, yaw, scale, style}   the school bus and the turkey (sets/common.js)
//   sign  {text, pos, size, color, show}              a floating sign that pops in
//   poster {text, sub, pos, yaw, w, color, paper}     flat paper on a wall or pole (pos = the middle; yaw 0 faces +y)
// Any kind may carry path keys [t, x, y, yaw, z?, pitch?, scale?] (linear between keys, held outside) and vis keys
// [t, bool] (constant). Key times are rounded to whole frames, as the original keys them. Bug styles of kind "turkey" are drawn by creatures.js; prop names that are not in the library are listed as "not drawn yet: prop <name>" and skipped.
import * as THREE from 'three';
import { ctx, mat, emitMat, box, text, place } from './kit.js';
import { blenderOrder } from './camera.js';
import { buildProp, BUILDERS } from './props.js';
import { schoolBus, turkey } from './sets/common.js';
import { buildCreature, isBug } from './creatures.js';

const D2R = Math.PI / 180;

const frameOf = (t, fps) => Math.round(t * fps);

// Value at frame f of keys [[frame, value or array]]: linear between, held outside. Equal frames: the later key wins.
function linear(keys, f) {
  const byFrame = new Map(keys);
  const ks = [...byFrame].sort((a, b) => a[0] - b[0]);
  if (f <= ks[0][0]) return ks[0][1];
  const last = ks[ks.length - 1];
  if (f >= last[0]) return last[1];
  let i = 0;
  while (ks[i + 1][0] <= f) i++;
  const [f0, a] = ks[i], [f1, b] = ks[i + 1], u = (f - f0) / (f1 - f0);
  return Array.isArray(a) ? a.map((v, k) => v + (b[k] - v) * u) : a + (b - a) * u;
}

// A path prop's state at time t (seconds): {pos [x, y, z], yaw, pitch (degrees), scale (null when no key sets one)}.
export function pathState(p, t, fps) {
  const f = t * fps, z0 = (p.pos || [0, 0, 0])[2];
  const keys = p.path.map((k) => [frameOf(k[0], fps), [k[1], k[2], k[4] ?? z0, k[3], k[5] ?? 0]]);
  const [x, y, z, yaw, pitch] = linear(keys, f);
  const sk = p.path.filter((k) => k.length > 6).map((k) => [frameOf(k[0], fps), k[6]]);
  return { pos: [x, y, z], yaw, pitch, scale: sk.length ? linear(sk, f) : null };
}

// Visible at time t: vis keys are constant, the first one holds before its time.
export function visAt(p, t, fps) {
  const f = t * fps;
  let v = p.vis[0][1];
  for (const [kt, kv] of p.vis) if (frameOf(kt, fps) <= f) v = kv;
  return !!v;
}

// A sign's scale at time t: 0.001, 0.2, 1.2, 1.0 at show - 0.01, show, +0.12, +0.22.
export function signScale(p, t, fps) {
  const s0 = p.show ?? 0;
  const keys = [[Math.max(0, s0 - 0.01), 0.001], [s0, 0.2], [s0 + 0.12, 1.2], [s0 + 0.22, 1.0]]
    .map(([kt, v]) => [frameOf(kt, fps), v]);
  return linear(keys, t * fps);
}

function sign(p) {
  const [x, y, z] = p.pos, sz = p.size ?? 1.0;
  const root = new THREE.Group();
  root.name = 'sign';
  ctx.scene.add(root);
  const txt = String(p.text);
  const w = Math.max(2.0, 0.85 * txt.length * sz + 1.0);
  root.add(box('sign_panel', [0, 0, 0], [w, 0.25, 1.7 * sz], emitMat('sign_panel', '#111827', 1.0), 0, 0.35));
  root.add(box('sign_rim', [0, -0.03, 0], [w + 0.3, 0.2, 1.7 * sz + 0.3], emitMat('sign_rim', p.color ?? '#facc15', 1.5), 0, 0.4));
  root.add(text(txt, [0, 0.2, -0.45 * sz], 1.15 * sz, '#ffffff', [90, 0, 180], 2.5));
  root.position.set(x, y, z);
  return root;
}

// Flat paper (w studs wide, 4:3 tall) with big text and a small line under it; a thin dark edge so it reads on a wall.
function poster(p) {
  const [x, y, z] = p.pos, w = p.w ?? 3.2, h = w * 1.35;
  const root = new THREE.Group();
  root.name = 'poster';
  ctx.scene.add(root);
  root.add(box('poster_edge', [0, 0, 0], [w + 0.12, 0.05, h + 0.12], mat('poster_edge', '#3a3a3a', 0.8), 0, 0));
  root.add(box('poster_paper', [0, 0.04, 0], [w, 0.05, h], mat('poster_paper', p.paper ?? '#f5efe0', 0.9), 0, 0));
  const txt = String(p.text);
  const size = Math.min(w * 0.3, (w * 0.92) / Math.max(1, txt.length) * 1.7);
  root.add(text(txt, [0, 0.1, h * 0.28], size, p.color ?? '#b91c1c', [90, 0, 180], 0));
  root.add(box('poster_photo', [0, 0.075, -h * 0.05], [w * 0.5, 0.03, w * 0.5], mat('poster_photo', '#9ca3af', 0.9), 0, 0));       // the photo
  root.add(box('poster_head', [0, 0.1, -h * 0.01], [w * 0.2, 0.03, w * 0.2], mat('poster_head', '#4b5563', 0.9), 0, 0));
  if (p.sub) root.add(text(String(p.sub), [0, 0.1, -h * 0.33], Math.min(w * 0.14, (w * 0.9) / Math.max(1, String(p.sub).length) * 1.7), '#1f2937', [90, 0, 180], 0));
  root.position.set(x, y, z);
  root.rotation.set(0, 0, (p.yaw ?? 0) * D2R, blenderOrder('XYZ'));
  return root;
}

function make(p) {
  const kind = p.kind ?? 'box';
  const [x, y, z] = p.pos ?? [0, 0, 0];
  if (kind === 'sign') return sign(p);
  if (kind === 'poster') return poster(p);
  if (kind === 'lib') {
    if (!Object.hasOwn(BUILDERS, p.prop)) { ctx.warnings.push('not drawn yet: prop ' + p.prop); return null; }
    const r = buildProp(p.prop);
    // Blender draws both sides of every face: a camera standing inside a big prop (maze slab) still sees its walls.
    r.traverse((o) => {
      if (o.isMesh && o.material && !Array.isArray(o.material)) { o.material = o.material.clone(); o.material.side = THREE.DoubleSide; }
    });
    r.position.set(x, y, z);
    r.rotation.z = (p.yaw ?? 0) * D2R;
    r.scale.setScalar(p.scale ?? 1.0);
    return r;
  }
  if (kind === 'bus') return schoolBus([x, y, z], p.yaw ?? 0);
  if (kind === 'turkey') {
    const style = p.style ?? 'turkey';
    if (isBug(style)) return buildCreature(style, [x, y, z], p.yaw ?? 0, p.scale ?? 1.0);
    return turkey([x, y, z], p.yaw ?? 0, p.scale ?? 1.0, style);
  }
  if (kind === 'model') return place(p.id, [x, y, z], { yaw: p.yaw ?? 0, scale: p.scale ?? 1.0, shadows: p.shadows ?? true });
  if (kind === 'box') {
    const [sx, sy, sz] = p.size;
    return box(p.name || 'prop', [x, y, z + sz / 2], [sx, sy, sz], mat('prop', p.color ?? '#a3a2a5'), p.yaw ?? 0, p.bevel ?? 0.05);
  }
  return null;                                  // "frame" and other kinds draw nothing, as in the original
}

// Builds every prop of a bake (after the set, so ctx.scene is ready). -> entries for poseSceneProps.
export function buildSceneProps(props, fps) {
  const out = [];
  for (const p of props || []) {
    let root = null;
    if (p.path && p.path.some((k) => !Array.isArray(k) || k.length < 4)) {
      const w = 'not drawn yet: prop ' + (p.prop || p.kind) + ' (path keys need 4 values: t, x, y, yaw)';
      if (!ctx.warnings.includes(w)) ctx.warnings.push(w);
      continue;
    }
    try { root = make(p); } catch (e) { ctx.warnings.push('not drawn yet: prop ' + (p.prop || p.kind)); }
    if (!root) continue;
    const wings = [];
    root.traverse((o) => { if (String(o.name).startsWith('bugwing')) wings.push(o); });
    out.push({ p, root, wings, fps });
  }
  return out;
}

// Poses every prop at time t (seconds): path, scale, sign pop, visibility, buzzing wings.
export function poseSceneProps(entries, t) {
  for (const { p, root, wings, fps } of entries) {
    if (p.path && p.path.length) {
      const s = pathState(p, t, fps);
      root.position.set(...s.pos);
      root.rotation.set(s.pitch * D2R, 0, s.yaw * D2R, blenderOrder('XYZ'));
      if (s.scale !== null) root.scale.setScalar(s.scale);
      if (wings.length) {                       // V-shaped wings beating around 30 degrees up, `flap` Hz (default 7)
        const rate = p.flap ?? 7.0;
        for (const w of wings) {
          const sx = w.userData.side ?? 1;
          w.rotation.set(0, -sx * (30 + 25 * Math.sin(t * 2 * Math.PI * rate)) * D2R, sx * 10 * D2R, blenderOrder('XYZ'));
        }
      }
    }
    if (p.kind === 'sign') root.scale.setScalar(signScale(p, t, fps));
    if (p.vis && p.vis.length) root.visible = visAt(p, t, fps);
  }
}
