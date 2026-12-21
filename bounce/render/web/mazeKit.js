// Maze kit: shared pieces for the maze sets in bounce/render/setlib/maze_*.js. The three.js twin of the original
// bounce/render/maze_kit.py.
//   const m = materials(look)                              stone, dirt, grass, glow ... and m.night
//   wall(B, m, x0, y0, x1, y1, h)                          axis-aligned stone wall block (cap + moss foot)
//   ivy(B, m, rng, x0, x1, y, z1, face)                    ivy curtains on a wall face running along x (face +1/-1)
//   ivyX(B, m, rng, y0, y1, x, z1, face)                   same for a wall face running along y (face = +x/-x)
//   grid(B, m, rng, x0, y0, x1, y1, cell, h, clear, seed)  a real random maze filling the rectangle
//   lanterns(points, night)  fillLights(points)  houses(B, m, rng, spots, night)  corridor(...)  tinyDoorWall(...)
// Walls are 36 studs tall (as tall as skyscrapers next to 5-stud kids), 3 thick, grey stone with a pale cap, moss at
// the foot and ivy curtains.
import * as THREE from 'three';
import { Batch, setLayer, mat, emitMat, brickMat, cutaway, point, text, concreteMat, rng as makeRng } from './kit.js';
import { noiseMat } from './sets/outdoor.js';

export const H = 36.0;
export const T = 3.0;

export function materials(lk) {
  const night = lk.name === 'night' || !!lk.night;
  const m = {
    stone: brickMat('mz_stone', '#7f8489', '#979a9c', '#4f5357', 0.17),       // ~6 x 2.5 stud blocks
    dirt: noiseMat('mz_dirt', '#9a7b55', '#b08f63', { scale: 14.0, rough: 0.95, bump: 0.2 }),
    grass: noiseMat('mz_grass', '#58a83c', '#6dbf48', { scale: 18.0, rough: 0.9, bump: 0.15 }),
    night,
    groove: setLayer(mat('mz_groove', '#5d6066', 0.95), 1),
    cap: mat('mz_cap', '#b9bcbf', 0.85),
    moss: mat('mz_moss', '#3f7d36', 0.95),
    grime: mat('mz_grime', '#5f665c', 0.95),
    ivy: mat('mz_ivy', '#2f8f3a', 0.9),
    ivy2: mat('mz_ivy2', '#46a842', 0.9),
    crack: setLayer(mat('mz_crack', '#4b4e53', 0.95), 1),
    wood: mat('mz_wood', '#8a5a35', 0.7),
    iron: mat('mz_iron', '#3a3f47', 0.5),
    glow: emitMat('mz_lantern', '#ffcf6a', 5.0),
  };
  // Blender draws back faces: a camera inside a wall block sees the wall, not through it.
  m.stone.side = THREE.DoubleSide;
  setLayer(m.ivy, 1);
  setLayer(m.ivy2, 1);
  return m;
}

export function wall(B, m, x0, y0, x1, y1, h = H, grooves = false) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, sx = Math.abs(x1 - x0), sy = Math.abs(y1 - y0);
  B.box([cx, cy, h / 2], [sx, sy, h], m.stone);
  B.box([cx, cy, h + 0.4], [sx + 0.6, sy + 0.6, 0.8], m.cap);
  B.box([cx, cy, 0.6], [sx + 0.5, sy + 0.5, 1.2], m.moss);
  B.box([cx, cy, 2.2], [sx + 0.2, sy + 0.2, 2.0], m.grime);                   // damp dark band above the moss
  if (grooves) for (let k = 1; k < Math.trunc(h / 4); k++) B.box([cx, cy, k * 4.0], [sx + 0.16, sy + 0.16, 0.22], m.groove);
}

let ivyN = 0;                                  // each curtain a hair above the last, so overlapping ones never fight
const ivyStep = () => 0.004 * (ivyN++ % 40);

// Hanging ivy curtains on the face of a wall that runs along x at y (face +1: the +y side).
export function ivy(B, m, rng, x0, x1, y, z1, face, n = null) {
  n = n || Math.max(1, Math.trunc(Math.abs(x1 - x0) / 7));
  for (let i = 0; i < n; i++) {
    const x = rng.uniform(Math.min(x0, x1) + 1.5, Math.max(x0, x1) - 1.5);
    const L = rng.uniform(6, z1 * 0.8), w = rng.uniform(1.5, 3.5), e = ivyStep();
    B.box([x, y + face * (0.15 + e), z1 - L / 2], [w, 0.3, L], rng.random() < 0.6 ? m.ivy : m.ivy2);
    for (let k = 0; k < 3; k++) {                                              // leafy clumps
      B.box([x + rng.uniform(-w / 2, w / 2), y + face * (0.3 + e), z1 - rng.uniform(0, L)], [1.1, 0.5, 1.1], m.ivy2);
    }
  }
}

export function ivyX(B, m, rng, y0, y1, x, z1, face, n = null) {
  n = n || Math.max(1, Math.trunc(Math.abs(y1 - y0) / 7));
  for (let i = 0; i < n; i++) {
    const y = rng.uniform(Math.min(y0, y1) + 1.5, Math.max(y0, y1) - 1.5);
    const L = rng.uniform(6, z1 * 0.8), w = rng.uniform(1.5, 3.5), e = ivyStep();
    B.box([x + face * (0.15 + e), y, z1 - L / 2], [0.3, w, L], rng.random() < 0.6 ? m.ivy : m.ivy2);
    for (let k = 0; k < 3; k++) {
      B.box([x + face * (0.3 + e), y + rng.uniform(-w / 2, w / 2), z1 - rng.uniform(0, L)], [0.5, 1.1, 1.1], m.ivy2);
    }
  }
}

const hits = (x0, y0, x1, y1, rects) => rects.some(([a0, b0, a1, b1]) => x0 < a1 && x1 > a0 && y0 < b1 && y1 > b0);

// A perfect maze (randomised depth-first search) over cells of `cell` studs filling x0..x1, y0..y1. Wall segments
// that touch a `clear` rect (x0, y0, x1, y1) are skipped (hand-built halls, the town, the camera side).
export function grid(B, m, rng, x0, y0, x1, y1, cell = 16.0, h = H, clear = [], seed = 5, outer = true, ivyP = 0.25) {
  const r = makeRng(seed);
  const nx = Math.max(1, Math.round((x1 - x0) / cell)), ny = Math.max(1, Math.round((y1 - y0) / cell));
  const seen = Array.from({ length: nx }, () => new Array(ny).fill(false));
  const openE = new Set(), openN = new Set();                 // "i,j": wall east of / north of cell (i, j) removed
  const stack = [[r.randint(0, nx - 1), r.randint(0, ny - 1)]];
  seen[stack[0][0]][stack[0][1]] = true;
  while (stack.length) {
    const [i, j] = stack[stack.length - 1];
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([di, dj]) => i + di >= 0 && i + di < nx && j + dj >= 0
      && j + dj < ny && !seen[i + di][j + dj]).map(([di, dj]) => [i + di, j + dj, di, dj]);
    if (!nb.length) { stack.pop(); continue; }
    const [a, b, di, dj] = r.choice(nb);
    if (di === 1) openE.add(i + ',' + j);
    else if (di === -1) openE.add(a + ',' + b);
    else if (dj === 1) openN.add(i + ',' + j);
    else openN.add(a + ',' + b);
    seen[a][b] = true;
    stack.push([a, b]);
  }
  for (let k = 0; k < Math.trunc(nx * ny / 9); k++) {          // a few loops: real mazes are not perfect trees
    const i = nx > 1 ? r.randint(0, nx - 2) : 0, j = r.randint(0, ny - 1);
    openE.add(i + ',' + j);
  }
  const segs = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const cx0 = x0 + i * cell, cy0 = y0 + j * cell;
      if (i < nx - 1 && !openE.has(i + ',' + j)) segs.push([cx0 + cell - T / 2, cy0 - T / 2, cx0 + cell + T / 2, cy0 + cell + T / 2]);
      if (j < ny - 1 && !openN.has(i + ',' + j)) segs.push([cx0 - T / 2, cy0 + cell - T / 2, cx0 + cell + T / 2, cy0 + cell + T / 2]);
    }
  }
  if (outer) {
    segs.push([x0 - T / 2, y0 - T / 2, x1 + T / 2, y0 + T / 2], [x0 - T / 2, y1 - T / 2, x1 + T / 2, y1 + T / 2],
      [x0 - T / 2, y0 - T / 2, x0 + T / 2, y1 + T / 2], [x1 - T / 2, y0 - T / 2, x1 + T / 2, y1 + T / 2]);
  }
  for (const [a0, b0, a1, b1] of segs) {
    if (hits(a0, b0, a1, b1, clear)) continue;
    const near = Math.min(Math.abs(a0), Math.abs(a1), Math.abs(b0), Math.abs(b1)) < 70;
    wall(B, m, a0, b0, a1, b1, h, near);
    if (near && rng.random() < ivyP) {
      if (a1 - a0 > b1 - b0) ivy(B, m, rng, a0, a1, b1, h, 1, 1);
      else ivyX(B, m, rng, b0, b1, a1, h, 1, 1);
    }
  }
  return segs;
}

// Wall lanterns: points (x, y, z, faceDx, faceDy). Emissive box always; a point light only at night.
export function lanterns(points, night, energy = 260.0) {
  const B = new Batch('mz_lanterns');
  const iron = mat('mz_lant_iron', '#2f343b', 0.5);
  const glow = emitMat('mz_lant_glow', '#ffcf6a', night ? 6.0 : 1.5);
  for (const [x, y, z, fx, fy] of points) {
    B.box([x + fx * 0.5, y + fy * 0.5, z], [0.9, 0.9, 1.3], glow);
    B.box([x + fx * 0.5, y + fy * 0.5, z + 0.8], [1.2, 1.2, 0.3], iron);
    B.box([x + fx * 0.25, y + fy * 0.25, z - 0.2], [0.3 + Math.abs(fy) * 0.3, 0.3 + Math.abs(fx) * 0.3, 0.2], iron);
  }
  B.build();
  if (night) for (const [x, y, z, fx, fy] of points) point([x + fx * 1.6, y + fy * 1.6, z], '#ffc773', energy);
}

// Soft moon fills so faces read at night: (x, y, z, energy).
export function fillLights(points, color = '#b8ccff') {
  for (const [x, y, z, e] of points) point([x, y, z], color, e);
}

const HOUSE_COLS = ['#f4d58d', '#9fd3e6', '#f2a7a0', '#c9e4a6', '#e8d1f2', '#ffffff'];
const ROOF_COLS = ['#b5452f', '#3f5f8a', '#6b4a2f', '#2f6b4a'];

// Simple chunky houses: spots (x, y, yaw in 0/90/180/270, scale). The front door faces local +y.
export function houses(B, m, rng, spots, night = false) {
  const win = emitMat('mz_window', '#ffd98a', night ? 2.4 : 0.6);
  for (const [x, y, yaw, s] of spots) {
    let w = 12 * s, d = 10 * s;
    const h = 8 * s;
    if (yaw % 180) [w, d] = [d, w];
    const body = mat('mz_house_' + rng.randint(0, HOUSE_COLS.length - 1), rng.choice(HOUSE_COLS), 0.8);
    const roof = mat('mz_roof', rng.choice(ROOF_COLS), 0.75);
    B.box([x, y, h / 2], [w, d, h], body);
    for (let k = 0; k < 3; k++) {                                              // stepped roof
      B.box([x, y, h + 0.6 + k * 1.2], [w + 1 - k * (w / 4), d + 1 - (yaw % 180 ? k * d / 4 : 0), 1.2], roof);
    }
    const [fx, fy] = { 0: [0, 1], 90: [-1, 0], 180: [0, -1], 270: [1, 0] }[((Math.trunc(yaw) % 360) + 360) % 360];
    for (const off of [-0.28, 0.28]) {
      let px = x + fx * (d / 2 + 0.05) + (fy ? fy * off * w : 0);
      let py = y + fy * (d / 2 + 0.05) + (fx ? fx * off * w : 0);
      if (fx) { px = x + fx * (w / 2 + 0.05); py = y + off * d; }
      B.box([px, py, h * 0.55], [fx ? 0.3 : 2.2 * s, fx ? 2.2 * s : 0.3, 2.0 * s], win);
    }
    const dx = x + fx * ((fx ? w : d) / 2 + 0.06), dy = y + fy * ((fy ? d : w) / 2 + 0.06);
    B.box([dx, dy, 1.8 * s], [fx ? 0.3 : 1.8 * s, fx ? 1.8 * s : 0.3, 3.6 * s], m.wood);
  }
}

// A straight hall along y through the origin (x -half..half), 3-stud walls with openings (y ranges), a parallel hall
// beyond each wall (so a cutaway shows more maze, not void) and the random maze beyond that. The two side walls are
// cutaways: hidden whenever the camera is behind them (side angles work). Returns lantern points.
export function corridor(B, m, rng, y0, y1, half = 10.0, gapsLeft = [], gapsRight = [], cut = true, seed = 21, gridY = null) {
  const side = (sx, gaps) => {
    const W = new Batch('mz_side_' + (sx < 0 ? 'L' : 'R'));
    const [xa, xb] = [sx * half, sx * (half + T)].sort((a, b) => a - b);
    const ys = [y0, ...[...gaps].sort((a, b) => a[0] - b[0]).flat(), y1];
    for (let i = 0; i + 1 < ys.length; i += 2) {
      const a = ys[i], b = ys[i + 1];
      wall(W, m, xa, a, xb, b);
      ivyX(W, m, rng, a, b, sx * half, H, -sx, Math.max(1, Math.trunc((b - a) / 14)));
    }
    if (cut) cutaway(W.build(), [sx * half, 0, 0], [-sx, 0, 0], 0.6);
    else W.build();
  };
  side(-1, gapsLeft);
  side(1, gapsRight);
  const [gy0, gy1] = gridY || [y0, y1];
  const outer = half + T + 16.0;                                               // parallel halls are 16 wide
  const r = makeRng(seed);
  for (const sx of [-1, 1]) {                                                  // cross walls in the parallel halls
    let y = gy0 + r.uniform(8, 30);
    while (y < gy1 - 8) {
      const [a, b] = [sx * (half + T), sx * outer].sort((p, q) => p - q);
      if (Math.abs(y) > 14) wall(B, m, a, y - T / 2, b, y + T / 2);
      y += r.uniform(26, 60);
    }
  }
  grid(B, m, rng, outer, gy0, outer + 16 * 13, gy1, 16.0, H, [], seed + 1);
  grid(B, m, rng, -outer - 16 * 13, gy0, -outer, gy1, 16.0, H, [], seed + 2);
  const lant = [];
  for (const sx of [-1, 1]) {
    const gaps = sx < 0 ? gapsLeft : gapsRight;
    for (let y = Math.trunc(y0) + 12; y < Math.trunc(y1) - 6; y += 22) {
      if (!gaps.some(([g0, g1]) => g0 - 2 < y && y < g1 + 2)) lant.push([sx * half, y, 8.0, -sx, 0]);
    }
  }
  return lant;
}

export const DOOR_W = 3.6, DOOR_H = 5.6;   // the tiny door in the outer wall (a kid fits; tiny next to a 36-stud wall)

// Outer wall slab y0..y1 across x with the tiny door opening at x = 0, a stone frame on the `face` side (+1 = the
// +y side) and, if sign, a red NO RUNNING plaque over it. The door leaf itself is a plan prop ("door_leaf").
export function tinyDoorWall(B, m, y0, y1, xExtent = 262.0, face = 1, sign = true) {
  const hw = DOOR_W / 2;
  wall(B, m, -xExtent, y0, -hw, y1);
  wall(B, m, hw, y0, xExtent, y1);
  B.box([0, (y0 + y1) / 2, DOOR_H + (H - DOOR_H) / 2], [DOOR_W + 0.02, y1 - y0, H - DOOR_H], m.stone);
  const yf = face > 0 ? y1 : y0;
  const fr = mat('mz_frame', '#6b7076', 0.85);
  for (const sx of [-1, 1]) B.box([sx * (hw + 0.35), yf + face * 0.25, DOOR_H / 2], [0.7, 0.5, DOOR_H], fr);
  B.box([0, yf + face * 0.25, DOOR_H + 0.35], [DOOR_W + 1.4, 0.5, 0.7], fr);
  B.box([0, (y0 + y1) / 2, 0.05], [DOOR_W, y1 - y0, 0.1], m.groove);          // threshold
  if (sign) {
    B.box([0, yf + face * 0.2, DOOR_H + 1.9], [4.6, 0.25, 1.5], mat('mz_sign_red', '#dc2626', 0.5));
    B.box([0, yf + face * 0.12, DOOR_H + 1.9], [4.9, 0.12, 1.8], mat('mz_sign_rim', '#f8fafc', 0.5));
    text('NO RUNNING', [0, yf + face * 0.36, DOOR_H + 1.9], 0.62, '#ffffff', face > 0 ? [90, 0, 180] : [90, 0, 0]);
  }
}
export { concreteMat };
