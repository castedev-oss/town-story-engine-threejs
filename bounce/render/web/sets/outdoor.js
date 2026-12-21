// Pieces shared by the outdoor sets (baseplate, driveway, park): the three.js twin of the original bounce/render/sets.py
// voxel_pine, lowpoly_pine, stepped_wall, ring, _clear, _behind_ok, _lane_ok, _midground, baseplate (studs) and
// _noise_mat. Numbers are the Blender ones. Keep rng calls in the same order as the original.
import * as THREE from 'three';
import { Batch, mat, emitMat, plane, ctx, repeatTex, blenderBump } from '../kit.js';

const D2R = Math.PI / 180;
export const STUD_PITCH = 1.36;

// Blocky stepped pine: a square trunk and 5 stacked square slabs getting narrower. rot is degrees (the original quirk).
export function voxelPine(B, x, y, s, leaf, trunk, steps = 5, rot = 0.0) {
  B.box([x, y, 2.0 * s], [1.6 * s, 1.6 * s, 4.0 * s], trunk, rot);
  const w0 = 9.0, hstep = 2.2;
  for (let i = 0; i < steps; i++) {
    const w = w0 * (1 - i / (steps + 0.6));
    B.box([x, y, (3.2 + hstep * (i + 0.5)) * s], [w * s, w * s, hstep * s], leaf, rot);
  }
  B.box([x, y, (3.2 + hstep * steps + 0.8) * s], [1.4 * s, 1.4 * s, 1.6 * s], leaf, rot);
}

// Low-poly suburban pine: 3 stacked 7-sided cones on a short trunk. rot in radians.
export function lowpolyPine(B, x, y, s, leaf, trunk, rot = 0.0) {
  B.cone([x, y, 0], 0.45 * s, 0.38 * s, 2.0 * s, trunk, 6, rot);
  [[2.9, 1.6, 4.2], [2.3, 3.8, 3.8], [1.6, 5.9, 3.6]].forEach(([r, z0, h], i) => {
    B.cone([x, y, z0 * s], r * s, 0.0, h * s, leaf, 7, rot + i * 0.4);
  });
}

// A row of tall blocks of varying height side by side.
export function steppedWall(B, x0, y, length, baseH, material, depth = 4.0, yaw = 0.0, rng = null, w = [2.5, 4.5]) {
  const c = Math.cos(yaw * D2R), s = Math.sin(yaw * D2R);
  let u = 0.0;
  while (u < length) {
    const bw = rng.uniform(w[0], w[1]);
    const h = baseH * rng.uniform(0.55, 1.25);
    const cx = x0 + c * (u + bw / 2), cy = y + s * (u + bw / 2);
    B.box([cx, cy, h / 2], [bw, depth * rng.uniform(0.8, 1.2), h], material, yaw);
    u += bw;
  }
}

export function ring(rng, r0, r1, n, fn, a0 = 0.0, a1 = 2 * Math.PI) {
  for (let i = 0; i < n; i++) {
    const a = rng.uniform(a0, a1), r = rng.uniform(r0, r1);
    fn(Math.cos(a) * r, Math.sin(a) * r, i);
  }
}

// Keep the acting area (origin) free.
export const clear = (x, y, r = 14.0) => Math.hypot(x, y) > r;
// Outside the action radius and outside a lane toward the default camera (+y, az 0).
export function laneOk(x, y, half = 9.0, r0 = 22.0) {
  if (Math.hypot(x, y) < r0) return false;
  return !(y > 0 && Math.abs(x) < half + 0.15 * y);
}
// Near dressing must not stand between the default camera (+y, up to ~40 studs out) and the actors.
export const behindOk = (x, y) => laneOk(x, y, 16.0, 22.0);

// Small Roblox builds between the action and the tree wall: block houses with pyramid roofs, crate stacks, low
// walls, lamp posts, a spawn pad.
export function midground(B, rng, night) {
  const wallc = (night ? ['#8e88c4', '#7a76a8', '#a69ee0'] : ['#f5f0e6', '#f2c14e', '#7cc3e8', '#e8a0b4', '#b9b5d9'])
    .map((c, i) => mat('mg_wall' + i, c, 0.7));
  const roofc = (night ? ['#5a3a6a', '#3a4a6a'] : ['#c4473a', '#3b6fb6', '#6b4630']).map((c, i) => mat('mg_roof' + i, c, 0.7));
  const crate = mat('mg_crate', night ? '#7a5a3e' : '#a8743e', 0.8);
  const stone = mat('mg_stone', night ? '#6e6c88' : '#a3a2a5', 0.75);
  const lamp = emitMat('mg_lamp', night ? '#ff9ae8' : '#ffe2a0', 4.0);
  const placed = [];
  function spot(r0, r1, pad) {
    for (let t = 0; t < 60; t++) {
      const a = rng.uniform(0, 2 * Math.PI), r = rng.uniform(r0, r1);
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (!laneOk(x, y)) continue;
      if (x > 0 && x < 50 && y > -40 && y < -22) continue;
      if (placed.every(([px, py, pp]) => Math.hypot(x - px, y - py) > pad + pp)) {
        placed.push([x, y, pad]);
        return [x, y];
      }
    }
    return null;
  }
  for (let i = 0; i < 7; i++) {                 // block houses
    const p = spot(28, 58, 7);
    if (!p) continue;
    const [x, y] = p;
    const w = rng.uniform(7, 11), d = rng.uniform(7, 10), h = rng.uniform(5, 7);
    const yaw = rng.choice([0, 15, 30, 45, 60, 90]);
    B.box([x, y, h / 2], [w, d, h], rng.choice(wallc), yaw);
    B.cone([x, y, h], Math.max(w, d) * 0.78, 0.0, rng.uniform(3, 4.5), rng.choice(roofc), 4, (yaw + 45) * D2R);
    B.box([x, y, 1.6], [1.8, d + 0.1, 3.2], stone, yaw);            // door strip
  }
  for (let i = 0; i < 8; i++) {                 // crate stacks
    const p = spot(23, 50, 3);
    if (!p) continue;
    const [x, y] = p;
    const n = rng.randint(2, 4);
    for (let k = 0; k < n; k++) {
      B.box([x + rng.uniform(-1.2, 1.2), y + rng.uniform(-1.2, 1.2), 1.0 + 2.0 * Math.floor(k / 2)], [2, 2, 2], crate,
        rng.uniform(0, 90));
    }
  }
  for (let i = 0; i < 6; i++) {                 // low walls
    const p = spot(24, 55, 5);
    if (!p) continue;
    B.box([p[0], p[1], 1.0], [rng.uniform(7, 12), 1.0, 2.0], stone, rng.uniform(0, 180));
  }
  for (let i = 0; i < 8; i++) {                 // lamp posts
    const p = spot(23, 55, 2);
    if (!p) continue;
    B.box([p[0], p[1], 4.0], [0.45, 0.45, 8.0], stone);
    B.box([p[0], p[1], 8.4], [1.0, 1.0, 1.0], lamp);
  }
  const p = spot(24, 40, 5);                    // spawn pad
  if (p) B.box([p[0], p[1], 0.2], [6, 6, 0.4], stone);
}

// ------------------------------------------------------------------ textures

// Roblox 2022 baseplate: one tile with an inset rounded square, a dark-green groove ring around it, the floor a
// touch lighter. Returns the colour and height canvases (the original _stud_images).
function studImages(px = 256) {
  const col = document.createElement('canvas'), hgt = document.createElement('canvas');
  col.width = col.height = hgt.width = hgt.height = px;
  const cg = col.getContext('2d'), hg = hgt.getContext('2d');
  const ci = cg.createImageData(px, px), hi = hg.createImageData(px, px);
  const plate = [0x58, 0xbb, 0x47], floor = [0x5f, 0xc4, 0x4c], groove = [0x17, 0x68, 0x1a];
  const half = 0.235, rad = 0.075;
  for (let j = 0; j < px; j++) {
    for (let i = 0; i < px; i++) {
      const cx = i / px - 0.5, cy = j / px - 0.5;
      const qx = Math.abs(cx) - (half - rad), qy = Math.abs(cy) - (half - rad);
      const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad;
      const inside = Math.min(1, Math.max(0, 0.5 - d / 0.006));
      const ringw = Math.exp(-(((d + 0.011) / 0.019) ** 2));
      const halo = d > 0 ? Math.exp(-d / 0.03) : 0;
      let h = Math.min(1, Math.max(0, (d + 0.012) / 0.024));
      h = h * h * (3 - 2 * h);
      const o = 4 * (j * px + i);
      for (let k = 0; k < 3; k++) {
        let v = floor[k] * inside + plate[k] * (1 - inside);
        v = v * (1 - ringw) + groove[k] * ringw;
        ci.data[o + k] = v * (1 - 0.12 * halo);
        hi.data[o + k] = h * 255;
      }
      ci.data[o + 3] = hi.data[o + 3] = 255;
    }
  }
  cg.putImageData(ci, 0, 0);
  hg.putImageData(hi, 0, 0);
  return [col, hgt];
}

// The studded baseplate, size x size studs, a stud every pitch. noHaze: the floor stays bright to the horizon.
export function baseplate(size = 1600.0, pitch = STUD_PITCH, noHaze = false) {
  const m = mat('baseplate', '#ffffff', 0.62, 0, 0.3);
  const [col, hgt] = studImages();
  m.map = repeatTex(new THREE.CanvasTexture(col), true);
  m.bumpMap = repeatTex(new THREE.CanvasTexture(hgt), false);
  m.map.offset.set(0.5, 0.5);
  m.bumpMap.offset.set(0.5, 0.5);
  blenderBump(m, 0.45, 0.05);
  m.userData.uv = { mode: 'xy', scale: 1 / pitch };
  if (noHaze) m.fog = false;
  return plane('baseplate', -size / 2, -size / 2, size / 2, size / 2, 0, m);
}

// Two-colour fBm noise material (mulch, roof, park path): a seamless noise tile, Blender noise at scale/100 per stud
// through a colour ramp 0.35..0.65, optional dark speckles and bump (the original _noise_mat).
export function noiseMat(name, c1, c2, { scale = 40.0, rough = 0.85, speck = null, speckScale = 260.0, bump = 0.0,
  detail = 4.0 } = {}) {
  const N = 256, K = 8, freq = scale / 100.0, period = K / freq;
  const cell = (ix, iy, seed) => {                       // lattice value in [0, 1), periodic over K cells
    let h = (Math.imul((ix % K + K) % K, 374761393) + Math.imul((iy % K + K) % K, 668265263) + seed * 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const fbm = (u, v, seed, oct, kk) => {                 // u, v in 0..1 over the tile; kk lattice cells per tile
    let sum = 0, amp = 1, tot = 0, f = kk;
    for (let o = 0; o <= oct; o++) {
      const x = u * f, y = v * f, ix = Math.floor(x), iy = Math.floor(y);
      const fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const a = cell(ix, iy, seed + o), b = cell(ix + 1, iy, seed + o), c = cell(ix, iy + 1, seed + o),
        d = cell(ix + 1, iy + 1, seed + o);
      sum += amp * ((a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy);
      tot += amp; amp *= 0.5; f *= 2;
    }
    return sum / tot;
  };
  const A = new THREE.Color(c1), Bc = new THREE.Color(c2), S = speck ? new THREE.Color(speck) : null, T = new THREE.Color();
  const col = document.createElement('canvas'), hgt = document.createElement('canvas');
  col.width = col.height = hgt.width = hgt.height = N;
  const cg = col.getContext('2d'), hg = hgt.getContext('2d');
  const ci = cg.createImageData(N, N), hi = hg.createImageData(N, N);
  const speckK = Math.max(1, Math.round(speckScale / 100 * 10 * period));
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const f = fbm(i / N, j / N, 1, detail, K);
      const t = Math.min(1, Math.max(0, (f - 0.35) / 0.3));
      T.copy(A).lerp(Bc, t);
      if (S) {
        const w = Math.min(1, Math.max(0, (fbm(i / N, j / N, 40, 2, speckK) - 0.3) / 0.06));   // 1 on the speck
        T.lerp(S, 1 - w);
      }
      const o = 4 * (j * N + i);
      const hex = T.getHex();
      ci.data[o] = hex >> 16 & 255; ci.data[o + 1] = hex >> 8 & 255; ci.data[o + 2] = hex & 255; ci.data[o + 3] = 255;
      hi.data[o] = hi.data[o + 1] = hi.data[o + 2] = f * 255; hi.data[o + 3] = 255;
    }
  }
  cg.putImageData(ci, 0, 0);
  hg.putImageData(hi, 0, 0);
  const m = mat(name, '#ffffff', rough, 0, 0.25);
  m.map = repeatTex(new THREE.CanvasTexture(col), true);
  if (bump) {
    m.bumpMap = repeatTex(new THREE.CanvasTexture(hgt), false);
    blenderBump(m, bump, 0.02);
  }
  m.userData.uv = { mode: 'xy', scale: 1 / period };
  return m;
}

// ------------------------------------------------------------------ tilted pieces (roofs, gables)

function uvOf(m, pos) {
  const u = m.userData.uv;
  if (!u) return null;
  const n = pos.length / 3, uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
    if (u.mode === 'xy') { uv[2 * i] = x * u.scale; uv[2 * i + 1] = y * u.scale; }
    else { uv[2 * i] = (x + y) * u.su; uv[2 * i + 1] = z * u.sv; }
  }
  return uv;
}

function addMesh(name, g, m) {
  g.computeVertexNormals();
  const o = new THREE.Mesh(g, m);
  o.name = name;
  o.castShadow = o.receiveShadow = true;
  ctx.scene.add(o);
  return o;
}

// A plain box turned about its centre (Blender rotation_euler, degrees XYZ); uv from its own coordinates.
export function tiltBox(name, loc, size, m, rot) {
  const g = new THREE.BoxGeometry(size[0], size[1], size[2]).toNonIndexed();
  const uv = uvOf(m, g.attributes.position.array);
  if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const o = addMesh(name, g, m);
  o.position.set(loc[0], loc[1], loc[2]);
  o.rotation.set(rot[0] * D2R, rot[1] * D2R, rot[2] * D2R, 'XYZ');
  return o;
}

// One triangle in world coordinates, facing the side its corners wind counter-clockwise toward.
export function triangle(name, a, b, c, m) {
  const pos = [...a, ...b, ...c];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const uv = uvOf(m, pos);
  if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return addMesh(name, g, m);
}

export { Batch };
