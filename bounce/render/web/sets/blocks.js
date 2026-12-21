// Place kit: building blocks so a new set is a few lines. Every block draws into a Batch `B` (kit.js) and takes
// an options object: `pos` [x, y, z] (z defaults to 0), `size`, `yaw` (degrees, 0 = front toward +y, the camera side)
// and colours. A colour is a hex string ('#c0392b') or a material from kit.js `mat(...)`.
//   bleachers(B, {pos, size: [w, depth, h], rows, yaw, seat, frame, fans: rng})   stepped seats (fans = colourful crowd)
//   marketStall(B, {pos, size: [w, d, h], yaw, awning: [c1, c2], wood, goods: [colours]})
//   bridge(B, {pos, length, width, height, yaw, deck, rail})                       flat bridge with rails and posts
//   mountain(B, {pos, r, h, colour, snow, rng})                                    a stack of cones with a snow cap
//   cloudLayer(B, {z, area: [x0, y0, x1, y1], n, colour, rng})                     soft block clouds high up
//   field(B, {pos, size: [w, d], kind: 'grass' | 'hay', rng, lines})               a pitch or a hay field (z = 0)
//   stage(B, {pos, size: [w, d, h], yaw, floor, back, lights})                      a stage with a back wall and lights
//   houseRow(B, {pos, n, gap, yaw, colours, roofs, rng, night})                    a street of simple houses
//   fence(B, {from: [x, y], to: [x, y], h, colour, post})                          posts and two rails
//   lampRow(B, {from: [x, y], to: [x, y], n, colour, glow, light})                 street lamps along a line
// Free-standing parts sit on z = 0; nothing here lies on another face of the same size, so nothing flickers.
import { mat, emitMat, point } from '/kit.js';

const D2R = Math.PI / 180;
const cache = new Map();

// A material from a hex string (cached by colour and roughness) or the material itself.
export function col(c, rough = 0.7) {
  if (typeof c !== 'string') return c;
  const k = c + '|' + rough;
  if (!cache.has(k)) cache.set(k, mat('blk_' + c.replace('#', '') + '_' + rough, c, rough));
  return cache.get(k);
}

function glowCol(c, strength = 2.2) {
  const k = 'glow|' + c + '|' + strength;
  if (!cache.has(k)) cache.set(k, emitMat('blkglow_' + c.replace('#', ''), c, strength));
  return cache.get(k);
}

// Local (x right, y toward the camera, z up) to world, for a block at `pos` turned by `yaw` degrees.
function frameOf(pos, yaw) {
  const c = Math.cos(yaw * D2R), s = Math.sin(yaw * D2R), z0 = pos[2] || 0;
  const w = (x, y, z = 0) => [pos[0] + x * c - y * s, pos[1] + x * s + y * c, z0 + z];
  w.box = (B, [x, y, z], size, m) => B.box(w(x, y, z), size, m, yaw);
  return w;
}

export function bleachers(B, { pos, size = [40, 14, 8], rows = 6, yaw = 0, seat = '#e8e8ee', frame = '#58606e', fans = null } = {}) {
  const w = frameOf(pos, yaw), [W, D, H] = size;
  const seatM = col(seat, 0.6), frameM = col(frame, 0.5);
  const rowD = D / rows, rowH = H / rows;
  const shirts = ['#e63946', '#ffd23f', '#3a86ff', '#ffffff', '#2ec4b6', '#ff8c42', '#9b5de5'].map((c) => col(c, 0.8));
  const skin = col('#f1c27d', 0.8);
  for (let r = 0; r < rows; r++) {
    // row r: a block of height (r + 1) * rowH, further back (-y) as it rises, so the rows stack as steps
    const yy = D / 2 - rowD * (r + 0.5);
    w.box(B, [0, yy, rowH * (r + 1) / 2], [W, rowD, rowH * (r + 1)], frameM);
    w.box(B, [0, yy + rowD * 0.18, rowH * (r + 1) + 0.15], [W - 0.6, rowD * 0.6, 0.3], seatM);
    if (fans) {
      for (let x = -W / 2 + 1.2; x < W / 2 - 0.6; x += 1.6) {
        if (fans.uniform(0, 1) < 0.18) continue;                // an empty seat
        const zb = rowH * (r + 1) + 0.34;
        w.box(B, [x, yy + rowD * 0.12, zb + 0.7], [0.9, 0.7, 1.4], fans.choice(shirts));
        w.box(B, [x, yy + rowD * 0.12, zb + 1.8], [0.7, 0.62, 0.7], skin);
      }
    }
  }
  w.box(B, [0, -D / 2 - 0.15, H / 2 + 0.6], [W, 0.3, H + 1.2], frameM);   // back wall
  for (const sx of [-1, 1]) w.box(B, [sx * (W / 2 + 0.15), 0, H / 2 + 0.3], [0.3, D, H + 0.6], frameM);   // side panels
}

export function marketStall(B, { pos, size = [7, 4, 6.5], yaw = 0, awning = ['#e63946', '#ffffff'], wood = '#8a5a34', goods = ['#e63946', '#ffd23f', '#6bbf4b', '#ff8c42'] } = {}) {
  const w = frameOf(pos, yaw), [W, D, H] = size;
  const woodM = col(wood, 0.8);
  for (const sx of [-1, 1]) {                                   // four posts
    w.box(B, [sx * (W / 2 - 0.2), D / 2 - 0.2, H / 2], [0.4, 0.4, H], woodM);
    w.box(B, [sx * (W / 2 - 0.2), -D / 2 + 0.2, H / 2 + 0.6], [0.4, 0.4, H + 1.2], woodM);
  }
  w.box(B, [0, D / 2 - 0.9, 1.6], [W - 0.6, 1.4, 0.3], woodM);      // counter top
  w.box(B, [0, D / 2 - 0.9, 0.8], [W - 1.0, 1.2, 1.6], col('#a8744a', 0.8));   // counter front
  const stripes = Math.max(4, Math.round(W / 1.1)), sw = W / stripes;
  for (let k = 0; k < stripes; k++) {                              // striped slanted awning, in steps
    const m = col(awning[k % awning.length], 0.7);
    w.box(B, [-W / 2 + sw * (k + 0.5), D / 2 - 0.2, H + 0.2], [sw, 1.6, 0.25], m);
    w.box(B, [-W / 2 + sw * (k + 0.5), 0.3, H + 0.75], [sw, 2.2, 0.25], m);
    w.box(B, [-W / 2 + sw * (k + 0.5), -D / 2 + 0.3, H + 1.3], [sw, 1.6, 0.25], m);
    w.box(B, [-W / 2 + sw * (k + 0.5), D / 2 + 0.55, H - 0.1], [sw, 0.15, 0.7], k % 2 ? col(awning[0], 0.7) : col(awning[awning.length - 1], 0.7));
  }
  const n = Math.max(3, Math.round(W / 1.4));
  for (let k = 0; k < n; k++) {                                    // crates of goods on the counter
    const x = -W / 2 + (W / n) * (k + 0.5);
    w.box(B, [x, D / 2 - 0.9, 2.05], [W / n - 0.35, 1.0, 0.7], woodM);
    w.box(B, [x, D / 2 - 0.9, 2.65], [W / n - 0.6, 0.8, 0.55], col(goods[k % goods.length], 0.7));
  }
  w.box(B, [0, -D / 2 + 0.1, H / 2 + 0.3], [W - 0.4, 0.2, H], col('#caa57a', 0.9));   // back cloth
}

export function bridge(B, { pos, length = 30, width = 8, height = 3, yaw = 0, deck = '#8a6a4a', rail = '#e8dcc8' } = {}) {
  const w = frameOf(pos, yaw), deckM = col(deck, 0.8), railM = col(rail, 0.6);
  const segs = 7;
  for (let k = 0; k < segs; k++) {                                 // humped deck in short steps
    const t = (k + 0.5) / segs, x = -length / 2 + length * t, hump = Math.sin(Math.PI * t) * height * 0.5;
    w.box(B, [x, 0, hump + 0.4], [length / segs + 0.05, width, 0.8], deckM);
    if (hump > 0.3) w.box(B, [x, 0, hump / 2], [length / segs - 0.4, width - 1.4, hump], col('#6b7280', 0.9));   // pier
    for (const sy of [-1, 1]) {
      w.box(B, [x, sy * (width / 2 - 0.2), hump + 1.6], [length / segs + 0.05, 0.25, 0.3], railM);
      w.box(B, [x, sy * (width / 2 - 0.2), hump + 0.9], [0.3, 0.3, 1.2], railM);
    }
  }
  for (const sx of [-1, 1]) w.box(B, [sx * (length / 2 + 2.5), 0, 0.3], [5, width + 1, 0.6], col('#9b9486', 0.9));   // ramps
}

export function mountain(B, { pos, r = 40, h = 50, colour = '#7b8aa6', snow = '#ffffff', rng = null } = {}) {
  const m = col(colour, 0.9), s = col(snow, 0.7), lower = col('#5d7a56', 0.9);
  const rot = rng ? rng.uniform(0, 1) : 0.3;
  B.cone([pos[0], pos[1], pos[2] || 0], r, r * 0.62, h * 0.35, lower, 7, rot);
  B.cone([pos[0], pos[1], (pos[2] || 0) + h * 0.35], r * 0.62, r * 0.28, h * 0.4, m, 7, rot);
  B.cone([pos[0], pos[1], (pos[2] || 0) + h * 0.75], r * 0.28, 0, h * 0.25, s, 7, rot);
}

export function cloudLayer(B, { z = 90, area = [-300, -300, 300, 300], n = 14, colour = '#ffffff', rng } = {}) {
  const m = col(colour, 1.0);
  for (let i = 0; i < n; i++) {
    const x = rng.uniform(area[0], area[2]), y = rng.uniform(area[1], area[3]), zz = z + rng.uniform(-6, 6);
    const puffs = rng.randint(3, 5);
    for (let k = 0; k < puffs; k++) {
      B.box([x + (k - puffs / 2) * rng.uniform(7, 10), y + rng.uniform(-3, 3), zz + rng.uniform(-1, 2)],
        [rng.uniform(10, 18), rng.uniform(8, 12), rng.uniform(3, 5)], m);
    }
  }
}

export function field(B, { pos, size = [80, 50], kind = 'grass', rng = null, lines = true } = {}) {
  const [W, D] = size, z0 = pos[2] || 0;
  const a = kind === 'hay' ? col('#d9b24a', 0.95) : col('#4fae45', 0.9), b = kind === 'hay' ? col('#c9a23e', 0.95) : col('#45a03d', 0.9);
  const n = Math.max(2, Math.round(W / 8));
  for (let k = 0; k < n; k++) B.box([pos[0] - W / 2 + (W / n) * (k + 0.5), pos[1], z0 + 0.03], [W / n, D, 0.06], k % 2 ? a : b);   // mown stripes
  if (kind === 'hay') {
    const bale = col('#e3be55', 0.9), band = col('#8a6a30', 0.9);
    const count = rng ? 8 : 0;
    for (let k = 0; k < count; k++) {
      const x = pos[0] + rng.uniform(-W / 2 + 4, W / 2 - 4), y = pos[1] + rng.uniform(-D / 2 + 4, D / 2 - 4);
      if (Math.hypot(x, y) < 16) continue;                        // keep the acting area clear
      B.box([x, y, z0 + 1.2], [3.2, 2.4, 2.4], bale);
      B.box([x, y, z0 + 1.2], [3.3, 0.3, 2.4], band);
    }
  } else if (lines) {
    const white = col('#ffffff', 0.7);                              // lines stand a little above the stripes
    const t = 0.35, zz = z0 + 0.12;
    B.box([pos[0], pos[1] + D / 2 - t / 2, zz], [W, t, 0.06], white);
    B.box([pos[0], pos[1] - D / 2 + t / 2, zz], [W, t, 0.06], white);
    for (const sx of [-1, 1]) B.box([pos[0] + sx * (W / 2 - t / 2), pos[1], zz], [t, D, 0.06], white);
    B.box([pos[0], pos[1], zz], [t, D, 0.06], white);
    B.cone([pos[0], pos[1], z0 + 0.10], 6.5, 6.5, 0.06, white, 28);
    B.cone([pos[0], pos[1], z0 + 0.14], 6.1, 6.1, 0.06, b, 28);
  }
}

export function stage(B, { pos, size = [30, 14, 3], yaw = 0, floor = '#6b4a2f', back = '#2b2d42', lights = true } = {}) {
  const w = frameOf(pos, yaw), [W, D, H] = size;
  w.box(B, [0, 0, H / 2], [W, D, H], col(floor, 0.5));                              // platform
  w.box(B, [0, -D / 2 + 0.4, H + 6], [W, 0.8, 12], col(back, 0.7));                // back wall
  for (const sx of [-1, 1]) w.box(B, [sx * (W / 2 - 0.4), -D / 2 + 3, H + 6], [0.8, 6, 12], col('#8a1c3c', 0.8));   // curtains
  w.box(B, [0, D / 2 - 3, H + 12.2], [W, 0.6, 0.6], col('#222633', 0.5));            // light truss
  const colours = ['#ff4d6d', '#ffd23f', '#4cc9f0', '#b388ff'];
  const n = 6;
  for (let k = 0; k < n; k++) {
    const x = -W / 2 + (W / n) * (k + 0.5);
    w.box(B, [x, D / 2 - 3, H + 11.7], [1.0, 1.0, 0.8], col('#111318', 0.5));
    w.box(B, [x, D / 2 - 3.7, H + 11.5], [0.7, 0.2, 0.5], glowCol(colours[k % colours.length], 2.5));
  }
  for (const sx of [-1, 1]) w.box(B, [sx * (W / 2 - 0.4), D / 2 - 3, H + 6], [0.5, 0.5, 12.4], col('#222633', 0.5));   // truss legs
  if (lights) {
    for (const sx of [-1, 1]) point(w(sx * W / 4, D / 2 - 4, H + 9), sx < 0 ? '#ff8fa3' : '#8fd3ff', 500);
  }
}

export function houseRow(B, { pos, n = 5, gap = 4, yaw = 0, colours = ['#f4d6a0', '#cfe3f5', '#f2b8b0', '#d6e8c4'], roofs = ['#a64b3c', '#4a5a78', '#6b4a3a'], rng = null, night = false } = {}) {
  const w = frameOf(pos, yaw);
  let x = 0;
  const homes = [];
  for (let k = 0; k < n; k++) {
    const hw = rng ? rng.uniform(9, 13) : 11, hd = rng ? rng.uniform(9, 12) : 10, hh = rng ? rng.uniform(6, 9) : 7;
    homes.push([hw, hd, hh]);
    x += hw + gap;
  }
  x = -x / 2;
  homes.forEach(([hw, hd, hh], k) => {
    const cx = x + hw / 2;
    w.box(B, [cx, 0, hh / 2], [hw, hd, hh], col(colours[k % colours.length], 0.85));
    const rr = hw * 0.78;                                            // pyramid roof (4 sides turned 45 degrees)
    const roof = col(roofs[k % roofs.length], 0.8), rot = Math.PI / 4 + yaw * D2R;
    const p = w(cx, 0, hh);
    B.cone(p, rr, 0, hh * 0.55, roof, 4, rot);
    w.box(B, [cx, hd / 2 + 0.05, 2.2], [1.8, 0.1, 4.2], col('#6b4a3a', 0.7));   // door
    const win = night ? glowCol('#ffd27a', 2.0) : col('#bfe3ff', 0.2);
    for (const sx of [-1, 1]) w.box(B, [cx + sx * hw * 0.3, hd / 2 + 0.06, hh * 0.58], [2.2, 0.12, 2.2], win);
    x += hw + gap;
  });
}

export function fence(B, { from, to, h = 2.4, colour = '#c08a4d', post = 3 } = {}) {
  const m = col(colour, 0.8);
  const dx = to[0] - from[0], dy = to[1] - from[1], len = Math.hypot(dx, dy), yaw = Math.atan2(dy, dx) / D2R;
  const n = Math.max(1, Math.round(len / post));
  for (let k = 0; k <= n; k++) B.box([from[0] + dx * k / n, from[1] + dy * k / n, h / 2], [0.4, 0.4, h], m, yaw);
  for (const z of [h * 0.35, h * 0.8]) B.box([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, z], [len, 0.22, 0.3], m, yaw);
}

export function lampRow(B, { from, to, n = 5, colour = '#334155', glow = '#ffe8a3', light = false, h = 8 } = {}) {
  const m = col(colour, 0.5), g = glowCol(glow, 3.0);
  const dx = to[0] - from[0], dy = to[1] - from[1];
  for (let k = 0; k < n; k++) {
    const t = n === 1 ? 0.5 : k / (n - 1), x = from[0] + dx * t, y = from[1] + dy * t;
    B.box([x, y, h / 2], [0.35, 0.35, h], m);
    B.box([x, y, h + 0.3], [1.2, 1.2, 0.7], g);
    if (light) point([x, y, h - 0.4], glow, 700);
  }
}
