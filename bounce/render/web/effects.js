// Effects: the three.js twin of the original sets.build_effects. A bake's `effects` list holds
//   dust    {t, pos, n, size, spread, dur}              puffs thrown out of a landing, shrinking away
//   sparkle {t, pos, n, area, hold, every, size}        four-point stars that pop in facing the camera
//   impact  {t, pos, n, radius, frames, style}          burst streaks facing the camera, or arcs on the floor
//   ceiling_hole {t, pos}                       a cracked hole in an indoor ceiling (pos z = ceiling height), from t to the end
//   footprint {t, pos, yaw, color, side, size}          a glowing print on the floor from time t to the end of the
//                                                       bake (it ignores camera cuts); "eyes" are drawn by spooky.js
// Timings are in 30-fps frames scaled by fps / 30. Each effect part lives from frame index first to last (0-based)
// and is keyed once per frame, linear between keys, visible by constant steps, as Blender draws it. Nothing casts a
// shadow; puffs ignore haze; the rng is seeded 3 like the original.
import * as THREE from 'three';
import { ctx, mat, emitMat, rng } from './kit.js';

const D2R = Math.PI / 180;
const easeOut = (u) => 1 - (1 - u) ** 3;
const lerp = (a, b, u) => a + (b - a) * u;

// Flat four-point star in XY (points at +-1), facing +Z.
function starGeometry(inner = 0.16) {
  const v = [0, 0, 0];
  for (let k = 0; k < 8; k++) {
    const r = k % 2 === 0 ? 1 : inner, a = Math.PI / 4 * k;
    v.push(r * Math.cos(a), r * Math.sin(a), 0);
  }
  const idx = [];
  for (let k = 0; k < 8; k++) idx.push(0, 1 + k, 1 + (k + 1) % 8);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(idx);
  return g;
}

// A glowing print lying on the floor (z up, toes toward +y): heel, ball and five toes as thin flat boxes. side -1 = left.
let footprintMats = null;
function footprintMesh(m, side) {
  const g = new THREE.Group();
  const part = (w, d, x, y) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, d, 0.04), m);
    b.position.set(x * side, y, 0);
    b.castShadow = false;
    g.add(b);
  };
  part(0.34, 0.42, 0.02, -0.38);                                 // heel
  part(0.46, 0.55, 0.0, 0.05);                                   // ball
  for (let k = 0; k < 4; k++) part(0.1, 0.12 + (k === 0 ? 0.06 : 0), (-0.17 + k * 0.115) * -side, 0.42 - k * 0.02);
  return g;
}

function polyGeometry(verts, tris) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts.flat(), 3));
  g.setIndex(tris.flat());
  return g;
}

// Builds every effect of a bake. -> entries for poseEffects: {obj, first, last, state(j), billboard, cut}. `frames`
// (the bake's frames) gives each part the cut id of the shot it starts in: an effect ends at a camera cut (the
// controller's ruling), so it is hidden from the first frame of any other shot. Without frames it never ends at a cut.
export function buildEffects(effects, fps, frames = null) {
  const out = [];
  if (!effects || !effects.length) return out;
  const r = rng(3);
  const uni = (a, b) => r.uniform(a, b);
  const puff = mat('puff', '#eeeae6', 1.0, 0.35, 0.1);
  puff.fog = false;                                  // puffs ignore haze
  const spark = emitMat('sparkle', '#ffffff', 9.0);
  const arcs = emitMat('impact', '#ffffff', 2.2, 0.85);
  for (const m of [spark, arcs]) m.side = THREE.DoubleSide;
  let star = null, ico = null;
  const k = fps / 30;
  const warn = (w) => { if (!ctx.warnings.includes(w)) ctx.warnings.push(w); };
  const cutAt = (f) => (frames && frames.length ? frames[Math.min(frames.length - 1, Math.max(0, f))].cut ?? 0 : undefined);
  const add = (obj, first, last, state, billboard) => {
    obj.visible = false;
    obj.castShadow = false;
    ctx.scene.add(obj);
    out.push({ obj, first, last, state, billboard, cut: cutAt(first) });
  };
  for (const e of effects) {
    const kind = e.kind, f0 = Math.round(e.t * fps);
    if (kind === 'sfx' || kind === 'eyes' || kind === 'counter') continue;   // sound only, or burned in by post.py: nothing to draw here
    if (!(typeof e.t === 'number' && Number.isFinite(e.t))) { warn('not drawn yet: effect ' + kind + ' without a time'); continue; }
    const pos = new THREE.Vector3(...(e.pos || [0, 0, 0]));
    if (kind === 'dust') {
      const n = e.n ?? 7, size = e.size ?? 0.55, spread = e.spread ?? 2.0;
      const dur = Math.max(4, Math.round((e.dur ?? 0.45) * fps));
      ico ||= new THREE.IcosahedronGeometry(1, 1);
      for (let i = 0; i < n; i++) {
        const a = 2 * Math.PI * i / n + uni(-0.35, 0.35);
        const dir = new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
        const p0 = pos.clone().addScaledVector(dir, 0.45).add(new THREE.Vector3(0, 0, 0.25));
        const p1 = p0.clone().addScaledVector(dir, spread * uni(0.75, 1.15)).add(new THREE.Vector3(0, 0, uni(0.35, 0.8)));
        const sz = size * uni(0.75, 1.2);
        const o = new THREE.Mesh(ico, puff);
        add(o, f0, f0 + dur, (j) => {
          const u = (j - f0) / dur;
          const grow = Math.min(1, 0.45 + u / 0.25 * 0.55);
          const shrink = u < 0.45 ? 1 : Math.max(0, 1 - (u - 0.45) / 0.55) ** 1.5;
          const s = sz * grow * shrink;
          return { p: p0.clone().lerp(p1, easeOut(u)), s: [s, s, s * 0.8] };
        }, false);
      }
    } else if (kind === 'sparkle') {
      const n = e.n ?? 1, area = e.area ?? 0.0;
      const hold = Math.max(1, Math.round((e.hold ?? 3) * k)), every = (e.every ?? 4.5) * k;
      star ||= starGeometry();
      for (let i = 0; i < n; i++) {
        const fs = f0 + Math.round(i * every + (i ? uni(-1, 1) * k : 0));
        const off = i ? new THREE.Vector3(uni(-1, 1), uni(-1, 1), uni(-1, 1)).multiplyScalar(area) : new THREE.Vector3();
        const sz = (e.size ?? 0.8) * (i ? uni(0.6, 1.1) : 1.0);
        const seq = [...Array(hold).fill(1.0), 0.55, 0.22];
        const p = pos.clone().add(off);
        add(new THREE.Mesh(star, spark), fs, fs + seq.length - 1, (j) => {
          const s = sz * seq[Math.min(seq.length - 1, Math.max(0, j - fs))];
          return { p, s: [s, s, s] };
        }, true);
      }
    } else if (kind === 'footprint') {
      const prints = (footprintMats ||= {});
      const key = String(e.color || '#39ff88');
      prints[key] ||= emitMat('footprint_' + key, key, 3.0);
      const o = footprintMesh(prints[key], e.side || 1);
      o.rotation.z = (e.yaw || 0) * D2R;
      const sz = (e.size ?? 1.0) * 1.5;
      o.visible = false;
      ctx.scene.add(o);
      const p = pos.clone(); p.z = 0.07;
      out.push({ obj: o, first: f0, last: Infinity, billboard: false, cut: undefined,
        state: (j) => { const g = Math.min(1, (j - f0 + 1) / 4); return { p, s: [sz * g, sz * g, sz * g] }; } });
    } else if (kind === 'ceiling_hole') {
      // a part has grown through an indoor ceiling: a ragged dark hole with a pale plaster rim and cracks, seen from
      // below (pos = where the part goes through, z = the ceiling height). Stays until the end of the bake.
      const holeM = mat('ceiling_hole', '#241c17', 0.95), rimM = mat('ceiling_rim', '#d6d0c6', 0.9);
      const crackM = mat('ceiling_crack', '#4a4038', 0.95);
      for (const m of [holeM, rimM, crackM]) { m.side = THREE.DoubleSide; m.fog = false; }
      const ragged = (rad, m, dz, n) => {
        const vs = [[0, 0, 0]], tris = [];
        for (let q = 0; q < n; q++) {
          const a = 2 * Math.PI * q / n, rr = rad * uni(0.78, 1.15);
          vs.push([Math.cos(a) * rr, Math.sin(a) * rr, 0]);
          tris.push([0, 1 + q, 1 + (q + 1) % n]);
        }
        const o = new THREE.Mesh(polyGeometry(vs, tris), m);
        o.position.z = dz;
        o.castShadow = false;
        return o;
      };
      const g = new THREE.Group();
      g.add(ragged(1.9, rimM, -0.115, 13));
      g.add(ragged(1.15, holeM, -0.13, 11));
      const nc = 9;
      for (let q = 0; q < nc; q++) {
        const a = 2 * Math.PI * (q + uni(-0.3, 0.3)) / nc, len = uni(1.6, 3.6);
        const piece = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.02), crackM);
        piece.position.set(Math.cos(a) * (1.2 + len / 2), Math.sin(a) * (1.2 + len / 2), -0.12);
        piece.rotation.z = a + uni(-0.12, 0.12);
        piece.castShadow = false;
        g.add(piece);
        if (q % 2 === 0) {                              // a small branch off each second crack
          const b2 = new THREE.Mesh(new THREE.BoxGeometry(len * 0.4, 0.05, 0.02), crackM);
          const bx = Math.cos(a) * (1.2 + len * 0.65), by = Math.sin(a) * (1.2 + len * 0.65), ba = a + (q % 4 ? 0.7 : -0.7);
          b2.position.set(bx + Math.cos(ba) * len * 0.2, by + Math.sin(ba) * len * 0.2, -0.12);
          b2.rotation.z = ba;
          b2.castShadow = false;
          g.add(b2);
        }
      }
      g.visible = false;
      ctx.scene.add(g);
      const p = pos.clone();
      out.push({ obj: g, first: f0, last: Infinity, billboard: false, cut: undefined,
        state: (j) => { const u = Math.min(1, (j - f0 + 1) / 3); return { p, s: [u, u, 1] }; } });
    } else if (kind === 'impact') {
      const n = e.n ?? 7, rad = e.radius ?? 1.6, style = e.style ?? 'burst';
      const frames = Math.max(1, Math.round((e.frames ?? 2) * k));
      for (let i = 0; i < n; i++) {
        const a = 2 * Math.PI * (i + uni(-0.3, 0.3)) / n;
        const span = uni(18, 30) * D2R;
        let g;
        if (style === 'ground') {                    // thin curved arc lying on the floor
          const seg = 5, vs = [], fs = [];
          for (let j = 0; j <= seg; j++) {
            const t = a - span / 2 + span * j / seg, w = 0.07 * Math.sin(Math.PI * j / seg) + 0.01;
            for (const rr of [1 - w / 2, 1 + w / 2]) vs.push([Math.cos(t) * rr, Math.sin(t) * rr, 0]);
          }
          for (let j = 0; j < seg; j++) fs.push([2 * j, 2 * j + 1, 2 * j + 3], [2 * j, 2 * j + 3, 2 * j + 2]);
          g = polyGeometry(vs, fs);
        } else {                                     // radial streak in the camera plane
          const r0 = 0.75, r1 = 1.35, w = 0.045, c = Math.cos(a), s = Math.sin(a);
          g = polyGeometry([[c * r0, s * r0, 0], [c * r1 - s * w, s * r1 + c * w, 0], [c * r1 + s * w, s * r1 - c * w, 0]], [[0, 1, 2]]);
        }
        const p = pos.clone().add(new THREE.Vector3(0, 0, style === 'ground' ? 0.06 : 0));
        add(new THREE.Mesh(g, arcs), f0, f0 + frames - 1, (j) => {
          const sc = rad * (1.0 + 0.45 * (j - f0) / Math.max(1, frames - 1));
          return { p, s: [sc, sc, sc] };
        }, style !== 'ground');
      }
    } else {
      warn('not drawn yet: effect ' + kind);
    }
  }
  return out;
}

// Poses every effect at frame time t (0-based, fractional with motion blur) seen from camPos. A part shows from its
// first frame to the end of its last (constant steps) and is gone after; positions and sizes are linear between
// whole frames.
export function poseEffects(entries, t, camPos, cut = undefined) {
  for (const e of entries) {
    const vis = t >= e.first - 1e-9 && t < e.last + 1 && (cut === undefined || e.cut === undefined || e.cut === cut);
    e.obj.visible = vis;
    if (!vis) continue;
    const j = Math.min(e.last, Math.max(e.first, t)), j0 = Math.floor(j), j1 = Math.min(e.last, j0 + 1), u = j - j0;
    const a = e.state(j0), b = e.state(j1);
    e.obj.position.set(lerp(a.p.x, b.p.x, u), lerp(a.p.y, b.p.y, u), lerp(a.p.z, b.p.z, u));
    e.obj.scale.set(lerp(a.s[0], b.s[0], u), lerp(a.s[1], b.s[1], u), lerp(a.s[2], b.s[2], u));
    if (e.billboard) {                               // Blender TRACK_TO: +Z at the camera, +Y up
      e.obj.up.set(0, 0, 1);
      e.obj.lookAt(camPos[0], camPos[1], camPos[2]);
    }
  }
}
