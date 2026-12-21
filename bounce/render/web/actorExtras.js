// Things an actor carries or stands in, the three.js twin of the original blender_render.py _hand_item, belly, _bug_kit,
// _bug_update, _make_hole and _ground_z, plus the per-frame part of _apply_frame.
//   buildExtras(bake, rigs, grips) -> {actors: {name: {held, belly, bug, hole}}}
//   poseExtras(extras, name, st, t) -> shows and moves them for one actor frame; t is in seconds
// grips = {kind: [[x, y, z], [rx, ry, rz degrees]]} from bounce/core/propinfo.py grip(), passed in by render.py.
import * as THREE from 'three';
import { ctx, mat, emitMat, setLayer, rng } from './kit.js';
import { blenderOrder } from './camera.js';
import { buildProp } from './props.js';
import { buildWear } from './armor.js';

const D2R = Math.PI / 180;
const XYZ = blenderOrder('XYZ');
const seedOf = (name) => [...name].reduce((s, c) => s + c.charCodeAt(0), 0);

const matCache = new Map();
function cached(key, make) {
  const k = key + '|' + (ctx.scene && ctx.scene.uuid);
  if (!matCache.has(k)) matCache.set(k, make());
  return matCache.get(k);
}
const solid = (name, color, layer = 0) => cached(name + color + layer, () => setLayer(mat(name, color, 0.45), layer));
const glow = (name, color, strength) => cached(name + color + strength, () => emitMat(name, color, strength));

function addBox(parent, name, size, loc, material) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material);
  o.name = name;
  o.position.set(loc[0], loc[1], loc[2]);
  o.castShadow = true;
  parent.add(o);
  return o;
}

// ------------------------------------------------------------------ hand props

// the original _hand_item: a Group on the right arm holding the item (phone and camera are plain boxes).
function handItem(kind, arm, grips) {
  const g = new THREE.Group();
  g.name = 'held_' + kind;
  arm.add(g);
  if (kind === 'phone') {      // held at the hand, screen toward the face
    addBox(g, 'phone', [0.55, 0.12, 0.95], [0, 0.18, -1.2], solid('phone', '#15161a'));
    addBox(g, 'phone_screen', [0.45, 0.03, 0.8], [0, 0.11, -1.2], glow('phone_screen', '#7dd3fc', 1.2));
    addBox(g, 'phone_case', [0.58, 0.06, 0.98], [0, 0.26, -1.2], solid('phone_case', '#f472b6'));
  } else if (kind === 'camera') {
    addBox(g, 'camera_body', [1.0, 0.6, 0.65], [-0.3, 0.45, -1.15], solid('camera_body', '#2b2d33'));
    addBox(g, 'camera_lens', [0.45, 0.45, 0.45], [-0.3, 0.9, -1.15], solid('camera_lens', '#111111'));
    addBox(g, 'camera_ring', [0.5, 0.06, 0.5], [-0.3, 1.12, -1.15], solid('camera_ring', '#c0c4cc', 1));
    addBox(g, 'camera_flash', [0.3, 0.1, 0.18], [-0.55, 0.78, -0.8], glow('camera_flash', '#f8fafc', 0.6));
  } else {                     // a prop library item, gripped as propinfo.grip says
    const root = buildProp(kind);
    const [loc, rot] = (grips && grips[kind]) || [[0, 0, -1.6], [-90, 0, 0]];
    root.parent && root.parent.remove(root);
    root.position.set(loc[0], loc[1], loc[2]);
    root.rotation.set(rot[0] * D2R, rot[1] * D2R, rot[2] * D2R, XYZ);
    g.add(root);
  }
  g.visible = false;
  return g;
}

// ------------------------------------------------------------------ belly

// A widened copy of the torso (same mesh and shirt), shown when girth >= 0.03.
function makeBelly(rig) {
  const tor = rig.parts.Torso;
  const shell = new THREE.Mesh(tor.geometry, tor.material);
  shell.name = tor.name + '_belly';
  shell.position.copy(tor.position);
  shell.rotation.copy(tor.rotation);
  shell.castShadow = shell.receiveShadow = true;
  shell.visible = false;
  rig.joints.Torso.add(shell);
  return shell;
}

export function bellyScale(g) {
  return [1 + 0.22 * g, 1 + 1.25 * g, 0.92 - 0.05 * g];     // x wide, y = belly out
}

// ------------------------------------------------------------------ cooties bug kit

function localBox(mesh) {
  mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox;
}

// the original _bug_kit: green spots climb the body (0 to 1), antennae pop out (2), wings flap (3).
function makeBugKit(name, rig) {
  const r = rng(seedOf(name) * 7919);
  const spotM = solid('cootie_spot', '#5fd13f', 1), darkM = solid('cootie_spot_dk', '#3c9a2a', 1);
  const geo = new THREE.SphereGeometry(1, 10, 6).rotateX(Math.PI / 2);      // poles on z like Blender's uv sphere
  const spots = [];
  const plan = [['Left Arm', 0.00, 0.40, 8], ['Torso', 0.25, 0.70, 10], ['Right Arm', 0.40, 0.80, 7],
    ['Left Leg', 0.50, 0.85, 5], ['Right Leg', 0.55, 0.90, 5], ['Head', 0.70, 1.00, 6]];
  for (const [part, u0, u1, n] of plan) {
    const ob = rig.parts[part];
    if (!ob) continue;
    const { min: lo, max: hi } = localBox(ob);
    for (let k = 0; k < n; k++) {
      let fz = (k + r.uniform(0.1, 0.9)) / n;                 // bottom to top, so they "climb"
      if (part === 'Head') fz = 0.25 + 0.5 * fz;
      const z = lo.z + (hi.z - lo.z) * (0.06 + 0.88 * fz);
      const face = part !== 'Head' ? r.choice(['front', 'front', 'left', 'right', 'back'])
        : r.choice(['left', 'right', 'back', 'front_side']);
      const fx = r.uniform(0.15, 0.85), fy = r.uniform(0.15, 0.85);
      let x = lo.x + (hi.x - lo.x) * fx, y = lo.y + (hi.y - lo.y) * fy;
      const rad = r.uniform(0.11, 0.2) * (part === 'Head' ? 0.8 : 1.0);
      const sc = [rad, rad, rad];
      if (face === 'front' || face === 'front_side') {
        y = hi.y + 0.01; sc[1] = rad * 0.3;
        if (face === 'front_side') x = lo.x + (hi.x - lo.x) * r.choice([0.12, 0.88]);
      } else if (face === 'back') {
        y = lo.y - 0.01; sc[1] = rad * 0.3;
      } else if (face === 'left') {
        x = lo.x - 0.01; sc[0] = rad * 0.3;
      } else {
        x = hi.x + 0.01; sc[0] = rad * 0.3;
      }
      const s = new THREE.Mesh(geo, spotM);
      s.name = name + '_spot';
      s.position.set(x, y, z);
      s.scale.set(sc[0], sc[1], sc[2]);
      if (r.random() < 0.3) s.material = darkM;              // a few darker spots
      s.visible = false;
      ob.add(s);
      spots.push([s, u0 + (u1 - u0) * fz]);
    }
  }
  const ant = [], wings = [];
  const head = rig.parts.Head, tor = rig.parts.Torso;
  if (head) {
    const { min, max } = localBox(head);
    const cy = (min.y + max.y) / 2, top = max.z;
    const stemM = solid('cootie_ant', '#1f2937', 1), tipM = solid('cootie_tip', '#5fd13f', 1);
    for (const sx of [-1, 1]) {
      const piv = new THREE.Group();
      piv.name = name + '_antpiv';
      piv.position.set(sx * 0.35, cy + 0.1, top - 0.15);
      piv.rotation.set(-15 * D2R, sx * 22 * D2R, 0, XYZ);
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.5, 8).rotateX(Math.PI / 2), stemM);
      st.position.set(0, 0, 0.75);
      const tp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8).rotateX(Math.PI / 2), tipM);
      tp.position.set(0, 0, 1.55);
      piv.add(st, tp);
      piv.visible = false;
      head.add(piv);
      ant.push(piv);
    }
  }
  if (tor) {
    const { min, max } = localBox(tor);
    const back = min.y, ztop = max.z;
    const wingM = glow('cootie_wing', '#d9f7ff', 0.35), veinM = solid('cootie_vein', '#7dd3fc', 1);
    for (const sx of [-1, 1]) {
      const piv = new THREE.Group();
      piv.name = name + '_wingpiv';
      piv.position.set(sx * 0.25, back - 0.15, ztop - 0.35);
      [[2.6, 1.3, 0.35], [1.9, 0.9, -0.75]].forEach(([L, Wd, dz], j) => {      // big upper + small lower wing
        const rot = [0, sx * (j === 0 ? -18 : 15) * D2R, 0];
        const w = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 10).rotateX(Math.PI / 2), wingM);
        w.scale.set(L, 0.05, Wd);
        w.position.set(sx * (L / 2 + 0.1), 0, dz);
        w.rotation.set(rot[0], rot[1], rot[2], XYZ);
        const v = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), veinM);
        v.scale.set(L * 0.9, 0.07, 0.07);
        v.position.copy(w.position);
        v.rotation.copy(w.rotation);
        piv.add(w, v);
      });
      piv.visible = false;
      tor.add(piv);
      wings.push([piv, sx]);
    }
  }
  return { spots, ant, wings };
}

// the original _bug_update. g = baked "bug" 0..3, t in seconds.
export function bugUpdate(k, g, vis, t) {
  for (const [s, thr] of k.spots) s.visible = vis && g > 0 && Math.min(g, 1) >= thr + 1e-3;
  const a = Math.max(0, Math.min(1, (g - 1.4) / 0.5));       // antennae grow out (with a little overshoot)
  for (const piv of k.ant) {
    const sc = a < 1 ? a * (1 + 0.25 * Math.sin(Math.PI * a)) : 1;
    piv.scale.set(1, 1, Math.max(0.001, sc));
    piv.visible = vis && a > 0.02;
  }
  const w = Math.max(0, Math.min(1, (g - 2.4) / 0.5));
  for (const [piv, sx] of k.wings) {
    const flap = 28 * Math.sin(t * 2 * Math.PI * 7);         // buzz
    piv.rotation.order = XYZ;
    piv.rotation.set(0, sx * flap * D2R, sx * 35 * D2R);
    piv.scale.set(Math.max(0.001, w), 1, Math.max(0.001, w));
    piv.visible = vis && w > 0.02;
  }
}

// ------------------------------------------------------------------ holes

// the original _make_hole: a dark 20-point pit and 14 tilted rim chunks, seeded per actor.
function makeHole(name) {
  const r = rng(seedOf(name));
  const root = new THREE.Group();
  root.name = name + '_hole';
  const n = 20, vs = [0, 0, 0];
  for (let k = 0; k < n; k++) {
    vs.push(Math.cos(2 * Math.PI * k / n) * r.uniform(0.9, 1.1), Math.sin(2 * Math.PI * k / n) * r.uniform(0.9, 1.1), 0);
  }
  const idx = [];
  for (let k = 0; k < n; k++) idx.push(0, 1 + k, 1 + (k + 1) % n);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(vs, 3));
  pg.setIndex(idx);
  pg.computeVertexNormals();
  const pit = new THREE.Mesh(pg, solid('pit', '#1b1512', 1));
  pit.name = 'pit';
  pit.position.set(0, 0, 0.03);
  pit.receiveShadow = true;
  root.add(pit);
  const rim = [solid('rim_a', '#8a7f78'), solid('rim_b', '#5c534d')];
  for (let k = 0; k < 14; k++) {                              // broken floor chunks tilted around the edge
    const a = 2 * Math.PI * k / 14 + r.uniform(-0.15, 0.15);
    const sx = r.uniform(0.18, 0.32), sy = r.uniform(0.12, 0.22), sz = r.uniform(0.06, 0.12);
    const m = r.choice(rim);
    const c = new THREE.Mesh(new THREE.BoxGeometry(sx * 2, sy * 2, sz * 2), m);
    c.name = 'chunk';
    const rr = 1.05 + r.uniform(-0.05, 0.12);
    c.position.set(rr * Math.cos(a), rr * Math.sin(a), 0.07);
    c.rotation.set(r.uniform(-0.5, 0.5), r.uniform(-0.5, 0.5), a, XYZ);
    c.castShadow = c.receiveShadow = true;
    root.add(c);
  }
  root.visible = false;
  return root;
}

export const holeRadius = (depth, girth) => 1.35 + 0.25 * Math.min(1, depth / 2) + 0.25 * girth;

// the original _ground_z: the walkable height around (x, y): rays straight down at four points of the hole's rim (outside
// the body), ignoring actors and holes; the highest hit below 0.6 wins. `skip` = roots to ignore.
const _ray = new THREE.Raycaster();
export function groundZ(scene, x, y, skip = [], cache = null) {
  const key = Math.round(x * 4) + ',' + Math.round(y * 4);
  if (cache && cache.has(key)) return cache.get(key);
  scene.updateMatrixWorld(true);
  const targets = [];
  scene.traverse((o) => { if (o.isMesh && o.visible) targets.push(o); });
  let best = 0;
  for (const [dx, dy] of [[1.9, 0], [-1.9, 0], [0, 1.9], [0, -1.9]]) {
    _ray.set(new THREE.Vector3(x + dx, y + dy, 0.6), new THREE.Vector3(0, 0, -1));
    _ray.far = 1.2;
    for (const h of _ray.intersectObjects(targets.filter((o) => {
      for (let p = o; p; p = p.parent) if (skip.includes(p)) return false;
      return true;
    }), false)) {
      if (h.point.z < 0.6) { best = Math.max(best, h.point.z); break; }
    }
  }
  if (cache) cache.set(key, best);
  return best;
}

// ------------------------------------------------------------------ setup and pose

// The roots a hole never counts as ground: every actor and every hole.
const skipRoots = (extras) => [...Object.values(extras.actors).map((a) => a.rig.root),
  ...Object.values(extras.actors).map((a) => a.hole).filter(Boolean)];

// the original HOLE_Z: every hole's floor height, worked out ONCE at setup (after the models load, before any frame is posed,
// effects still hidden) for every frame where the actor is below the floor. Poses only look the answer up, so it
// never depends on which frame is drawn first or on --frames.
export function precomputeHoles(extras, bake) {
  const fps = bake.fps || 24, skip = skipRoots(extras);
  for (const o of ex_holes(extras)) o.hole.visible = false;
  (bake.frames || []).forEach((fr, i) => {
    for (const [name, ex] of Object.entries(extras.actors)) {
      const st = (fr.actors || {})[name];
      if (!ex.hole || !st || !(st.loc[2] < -0.08)) continue;
      (ex.holeZ ||= new Map()).set(i, groundZ(extras.scene, st.loc[0], st.loc[1], skip, null));
    }
  });
  extras.fps = fps;
}
const ex_holes = (extras) => Object.values(extras.actors).filter((a) => a.hole);

export function buildExtras(bake, rigs, grips) {
  const actors = {};
  const frames = bake.frames || [];
  const stOf = (name) => frames.map((f) => (f.actors || {})[name]).filter(Boolean);
  for (const [name, rig] of Object.entries(rigs)) {
    const sts = stOf(name);
    const ex = { held: [], belly: null, bug: null, hole: null, cache: new Map() };
    const arm = rig.parts['Right Arm'];
    for (const [kind, t0, t1] of (bake.held || {})[name] || []) {
      if (!arm) break;
      try { ex.held.push({ g: handItem(kind, arm, grips), t0, t1 }); } catch (e) {
        const w = 'not drawn yet: held ' + kind;
        if (!ctx.warnings.includes(w)) ctx.warnings.push(w);
      }
    }
    if (sts.some((s) => (s.girth || 0) >= 0.03)) ex.belly = makeBelly(rig);
    if (sts.some((s) => (s.bug || 0) > 0)) ex.bug = makeBugKit(name, rig);
    if (sts.some((s) => s.loc && s.loc[2] < -0.08)) {
      ex.hole = makeHole(name);
      ctx.scene.add(ex.hole);
    }
    for (const [style, t0, t1] of (bake.wear || {})[name] || []) {       // outfits (plan.json "wear")
      (ex.wear ||= []).push({ w: buildWear(style, rig), t0, t1 });
    }
    ex.rig = rig;
    actors[name] = ex;
  }
  return { actors, scene: ctx.scene };
}

// Hand items and holes are never ground for each other: actors' roots and holes are skipped.
export function poseExtras(extras, name, st, t) {
  const ex = extras.actors[name];
  if (!ex) return;
  const vis = st.vis !== false;
  for (const h of ex.held) h.g.visible = vis && h.t0 <= t && t <= h.t1;
  if (ex.wear) {
    let on = false;
    for (const x of ex.wear) {
      const a = x.t0 <= t && t < x.t1;
      x.w.set(a);
      if (a) { on = true; x.w.sway(t); }
    }
    for (const o of ex.rig.accessories) o.visible = !on;
  }
  if (ex.hole) {
    const depth = -st.loc[2];
    const show = vis && depth > 0.08;
    ex.hole.visible = false;                                  // never its own ground
    if (show) {
      let z;
      if (ex.holeZ) {                                          // precomputed at setup: the nearest sunk frame
        const f = Math.round(t * (extras.fps || 24));
        for (const d of [0, 1, -1, 2, -2]) if (ex.holeZ.has(f + d)) { z = ex.holeZ.get(f + d); break; }
      }
      z ??= groundZ(extras.scene, st.loc[0], st.loc[1], skipRoots(extras), ex.cache);
      const rad = holeRadius(depth, st.girth || 0);
      ex.hole.position.set(st.loc[0], st.loc[1], z);
      ex.hole.scale.set(rad, rad, 1);
      ex.hole.visible = true;
    }
  }
  if (ex.bug) bugUpdate(ex.bug, st.bug || 0, vis, t);
  if (ex.belly) {
    const g = st.girth || 0;
    ex.belly.visible = vis && g >= 0.03;
    const s = bellyScale(g);
    ex.belly.scale.set(s[0], s[1], s[2]);
  }
}
