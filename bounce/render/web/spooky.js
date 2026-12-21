// Spooky extras: glowing red eyes. A bake's `effects` list holds
//   eyes {t, until, who | pos + yaw, color, size, silhouette}
// who: two glowing dots on that character's head (seconds t .. until). silhouette: the character is drawn as a flat
// dark shape for that time (the body and the face turn near black; the eyes stay bright). pos + yaw: a free pair of
// eyes in the dark (a creature nobody sees). (The glowing footprints are in effects.js.)
import * as THREE from 'three';
import { ctx, emitMat } from './kit.js';

const SAVED = new WeakMap();                                    // rig -> [[mesh, original material]] while dark
const DARK = new THREE.MeshBasicMaterial({ color: new THREE.Color('#06080c'), fog: false });

function eyePair(color, size, head) {
  const m = emitMat('eyes_' + color, color, 4.0);
  const g = new THREE.Group();
  const geo = head?.geometry;
  if (geo && !geo.boundingBox) geo.computeBoundingBox();
  const bb = geo?.boundingBox || null;
  const w = bb ? bb.max.x - bb.min.x : 1.2, h = bb ? bb.max.z - bb.min.z : 1.2;
  const r = 0.085 * w * size, dx = 0.19 * w * size;
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), m);
    e.scale.set(1.0, 0.5, 1.35);                                // a slanted, narrow glare
    e.rotation.y = sx * -0.3;
    e.position.set(sx * dx, 0, 0);
    e.castShadow = false;
    g.add(e);
  }
  g.userData = { w, h, bb, isEyes: true };
  return g;
}

// -> [{g, t0, t1, rig|null, silhouette, saved}]
export function buildEyes(effects, rigs) {
  const out = [];
  for (const e of effects || []) {
    if (e.kind !== 'eyes') continue;
    const size = e.size ?? 1.0, color = e.color || '#ff2a2a';
    const t0 = e.t, t1 = e.until ?? Infinity;
    if (e.who) {
      const rig = rigs[e.who];
      if (!rig) continue;
      const head = rig.parts.Head;
      const g = eyePair(color, size, head);
      const { w, bb } = g.userData;
      g.position.set(0, (bb ? bb.max.y : 0.6) + 0.05, bb ? (bb.min.z + bb.max.z) / 2 + 0.05 * w : 0);
      g.visible = false;
      head.add(g);
      out.push({ g, t0, t1, rig, silhouette: !!e.silhouette, saved: null });
    } else if (e.pos) {
      const g = eyePair(color, size * 1.6, null);
      g.position.set(e.pos[0], e.pos[1], e.pos[2]);
      g.rotation.z = (e.yaw || 0) * Math.PI / 180;
      g.visible = false;
      ctx.scene.add(g);
      out.push({ g, t0, t1, rig: null, silhouette: false, saved: null });
    }
  }
  return out;
}

// Shows each pair from t0 to t1 (seconds); a silhouette swaps the character's materials for near black while it shows.
// One saved set of original materials per rig (SAVED), so overlapping entries never save already-dark ones.
export function poseEyes(list, t) {
  const want = new Map();                                       // rig -> true when any silhouette entry shows now
  for (const e of list) {
    const on = t >= e.t0 - 1e-6 && t < e.t1;
    e.g.visible = on;
    if (e.rig && e.silhouette) want.set(e.rig, want.get(e.rig) || on);
  }
  for (const [rig, on] of want) {
    if (on && !SAVED.has(rig)) {
      const saved = [];
      SAVED.set(rig, saved);
      rig.root.traverse((o) => { if (o.isMesh && !o.userData.isEyes && !o.parent?.userData?.isEyes) { saved.push([o, o.material]); o.material = DARK; } });
    } else if (!on && SAVED.has(rig)) {
      for (const [o, m] of SAVED.get(rig)) o.material = m;
      SAVED.delete(rig);
    }
  }
}
