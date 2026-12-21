// castle_square: the square in front of a big castle (saved set; metadata in castle_square.json). Actors stand on the
// cobbles in the middle (origin) with the castle behind them (-y, its wall at y = -46, keep roof about 62 studs up);
// timber houses and market stalls close the other side (+y) for reverse shots. The stage area (x -20 to 20, y -8 to 8)
// is clear, and so is the sky above it: a dragon fits.
import { Batch, plane, point } from '/kit.js';
import { noiseMat } from '/sets/outdoor.js';
import { marketStall, mountain, cloudLayer, col } from '/sets/blocks.js';
import { roundTree } from '/sets/common.js';

const STONE = '#b9bcc6', STONE2 = '#a5a9b5', TRIM = '#8d92a1', ROOF = '#2f5fb8', ROOF2 = '#3f74d6', RED = '#c4152c', GOLD = '#ffc23a';

// Battlements along a wall top: a square tooth every 3 studs.
function teeth(G, x0, x1, y, z, along = 'x') {
  const n = Math.max(1, Math.round((x1 - x0) / 3));
  for (let i = 0; i < n; i++) {
    const c = x0 + (i + 0.5) * (x1 - x0) / n;
    G.box(along === 'x' ? [c, y, z + 0.8] : [y, c, z + 0.8], along === 'x' ? [1.6, 1.4, 1.6] : [1.4, 1.6, 1.6], col(STONE, 0.9));
  }
}

function tower(G, x, y, r, h, roofH, rng, glow) {
  G.cone([x, y, 0], r * 1.15, r * 1.05, 4, col(TRIM, 0.9), 12);
  G.cone([x, y, 4], r, r, h - 4, col(STONE2, 0.9), 12);
  G.cone([x, y, h], r * 1.22, r * 1.22, 2.6, col(STONE, 0.9), 12);
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * 2 * Math.PI;
    G.box([x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r * 1.1, h + 3.4], [1.3, 1.3, 1.6], col(STONE, 0.9), a * 180 / Math.PI);
  }
  if (roofH) {
    G.cone([x, y, h + 2.6], r * 0.92, r * 0.92, 3, col(STONE2, 0.9), 12);
    G.cone([x, y, h + 5.6], r * 1.35, 0.05, roofH, col(ROOF, 0.6), 12);
    G.box([x, y, h + 5.6 + roofH + 1.6], [0.3, 0.3, 4], col(GOLD, 0.4));
    G.box([x + 1.9, y, h + 5.6 + roofH + 2.6], [3.4, 0.15, 1.8], col(RED, 0.8));
  }
  for (const z of [h * 0.42, h * 0.74]) {                                                        // arrow windows
    G.box([x, y + r * 0.99, z], [1.5, 0.5, 3.6], col(TRIM, 0.9));
    G.box([x, y + r * 0.99 + 0.12, z], [0.8, 0.5, 2.8], glow);
  }
}

// A long red banner with a gold crown-like badge on a wall facing +y.
function banner(G, x, y, z, w = 3, h = 9) {
  G.box([x, y + 0.35, z + h / 2 + 0.2], [w + 1, 0.4, 0.4], col(GOLD, 0.4));
  G.box([x, y + 0.3, z], [w, 0.2, h], col(RED, 0.8));
  G.box([x, y + 0.42, z + 0.6], [w * 0.5, 0.12, w * 0.5], col(GOLD, 0.4), 0);
  G.box([x, y + 0.42, z + 0.6 - w * 0.55], [w * 0.18, 0.12, w * 0.7], col(GOLD, 0.4), 0);
}

// A timber-framed house, front toward +y (yaw 180 turns it to face the castle).
function timber(G, x, y, w, h, wall, roof, face) {
  const d = 10, beam = col('#5a3a22', 0.85), f = face > 0 ? 1 : -1, fy = y + f * d / 2;
  G.box([x, y, 2.2], [w, d, 4.4], col('#9a958c', 0.95));
  G.box([x, y, 4.4 + h / 2], [w + 1, d + 1, h], col(wall, 0.9));
  for (const dx of [-0.5, -0.17, 0.17, 0.5]) G.box([x + dx * (w + 0.7), fy + f * 0.55, 4.4 + h / 2], [0.5, 0.3, h], beam);
  for (const z of [4.6, 4.4 + h - 0.3]) G.box([x, fy + f * 0.6, z], [w + 1.3, 0.35, 0.5], beam);
  for (const sx of [-1, 1]) {
    G.box([x + sx * (w + 0.7) * 0.335, fy + f * 0.58, 4.4 + h * 0.5], [1.9, 0.3, 2.4], beam);
    G.box([x + sx * (w + 0.7) * 0.335, fy + f * 0.66, 4.4 + h * 0.5], [1.4, 0.3, 1.9], col('#ffe2a0', 0.4));
  }
  G.box([x, fy + f * 0.05, 1.8], [2.2, 0.3, 3.6], beam);
  G.cone([x, y, 4.4 + h], (w + 2.5) * 0.74, 0, h * 0.95, col(roof, 0.85), 4, Math.PI / 4);
}

export function build(rng, look) {
  const night = look.name === 'night' || !!look.night;
  plane('castle_ground', -900, -900, 900, 900, 0.0, noiseMat('castle_grass', '#5fae4b', '#6fc058', { scale: 40.0, rough: 0.95, speck: '#4a9440', bump: 0.15 }));
  const G = new Batch('castle');
  const slab = [col('#c3b8a4', 0.9), col('#b8ac97', 0.9), col('#cbc1af', 0.9), col('#aea28d', 0.9)];
  G.box([0, 0, 0.03], [150, 84, 0.06], col('#94897a', 0.95));                                    // paved square: grout, then slabs
  for (let i = -18; i < 18; i++) for (let j = -10; j < 10; j++) {
    if (Math.abs(i + 0.5) * 4 > 73) continue;
    G.box([(i + 0.5) * 4 + (j % 2 ? 1 : -1), (j + 0.5) * 4, 0.07], [3.8, 3.8, 0.1], rng.choice(slab));
  }
  const glow = col(night ? '#ffd27a' : '#2b3350', 0.4);
  const Y = -46;
  // moat side wall with a gatehouse in the middle
  for (const sx of [-1, 1]) {
    G.box([sx * 35, Y, 10], [46, 6, 20], col(STONE, 0.92));
    G.box([sx * 35, Y + 3.2, 1.5], [46, 0.8, 3], col(TRIM, 0.92));
    G.box([sx * 35, Y + 3.1, 18.4], [46, 0.6, 0.8], col(TRIM, 0.92));
    teeth(G, sx * 35 - 23, sx * 35 + 23, Y + 2.2, 20);
    for (let k = 0; k < 26; k++) G.box([sx * 35 + rng.uniform(-21, 21), Y + 3.05, rng.uniform(4, 17)], [rng.uniform(1.6, 2.8), 0.2, 1], col(rng.choice([STONE2, '#c7cad3']), 0.95));
    banner(G, sx * 24, Y + 3, 11.5);
    banner(G, sx * 44, Y + 3, 11.5);
    G.box([sx * 9.2, Y + 1.5, 13], [6.4, 11, 26], col(STONE2, 0.92));                             // gatehouse posts
    teeth(G, sx * 9.2 - 3.2, sx * 9.2 + 3.2, Y + 6.3, 26);
    G.box([sx * 9.2, Y + 7.1, 14], [1, 0.4, 3], glow);
    tower(G, sx * 60, Y, 7.5, 32, 17, rng, glow);
    tower(G, sx * 21, Y - 22, 6, 44, 15, rng, glow);
  }
  G.box([0, Y + 1.5, 20.5], [12.2, 10.6, 11], col(STONE2, 0.92));                                 // over the gate
  teeth(G, -6, 6, Y + 6.1, 26);
  G.box([0, Y + 2, 7.6], [12, 1, 15.2], col('#6b4327', 0.85));                                    // the wooden gate
  for (let i = -5; i <= 5; i++) G.box([i * 1.1, Y + 2.56, 7.6], [0.12, 0.1, 15], col('#4a2c18', 0.9));
  for (const z of [3, 8, 13]) G.box([0, Y + 2.7, z], [12, 0.3, 0.8], col('#3b3f4a', 0.5));
  for (const sx of [-1, 1]) G.cone([sx * 1.1, Y + 2.9, 7], 0.5, 0.5, 0.4, col(GOLD, 0.4), 8);
  banner(G, 0, Y + 7, 21, 4, 8);
  // the keep behind: a tall block with its own roof
  G.box([0, Y - 34, 23], [30, 22, 46], col(STONE, 0.92));
  teeth(G, -15, 15, Y - 23.6, 46);
  for (const x of [-9, 0, 9]) for (const z of [28, 38]) { G.box([x, Y - 22.9, z], [2.8, 0.4, 5], col(TRIM, 0.9)); G.box([x, Y - 22.75, z], [1.9, 0.4, 4], glow); }
  G.cone([0, Y - 34, 46], 15, 0.1, 16, col(ROOF2, 0.6), 4, Math.PI / 4);
  // the far side of the square: timber houses and stalls
  const walls = ['#f3e4c4', '#e9d2a6', '#f0dcc8', '#dfe3d2'], roofs = ['#a64b3c', '#8c3b30', '#6b4a3a'];
  for (let i = -4; i <= 4; i++) timber(G, i * 15, 52, 11 + (i & 1) * 1.5, 7 + ((i + 4) % 3) * 1.6, walls[(i + 4) % 4], roofs[(i + 4) % 3], -1);
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) timber(G, sx * (84 + 3 * i), -24 + 24 * i, 12, 8 + i, walls[i], roofs[i], 1);
  for (const x of [-34, -20, 20, 34]) marketStall(G, { pos: [x, 38, 0], yaw: 180, awning: [RED, '#ffffff'] });
  for (const [x, y] of [[-26, -14], [27, -15], [-30, 16], [31, 14]]) {                            // barrels and hay
    G.cone([x, y, 0], 1, 1, 2, col('#8a5a34', 0.85), 10);
    G.cone([x, y, 1.3], 1.06, 1.06, 0.2, col('#3b3b3b', 0.5), 10);
    G.box([x + 3, y + 0.6, 0.9], [3, 2, 1.8], col('#e3c04e', 0.95), rng.uniform(-20, 20));
  }
  const leaf = [col('#3fa548', 0.8), col('#5cc24a', 0.8)], trunk = col('#7a4a2c', 0.9);
  for (let i = 0; i < 70; i++) {
    const a = rng.uniform(0, 2 * Math.PI), r = rng.uniform(150, 320);
    roundTree(G, Math.cos(a) * r, Math.sin(a) * r, rng.uniform(2.0, 3.4), rng.choice(leaf), trunk, rng);
  }
  G.build();
  const M = new Batch('castle_far');
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * 2 * Math.PI + rng.uniform(-0.2, 0.2);
    mountain(M, { pos: [Math.cos(a) * 480, Math.sin(a) * 480, 0], r: rng.uniform(70, 110), h: rng.uniform(80, 130), rng });
  }
  cloudLayer(M, { z: 120, area: [-450, -450, 450, 450], n: 14, rng });
  M.build(false);
  if (night) for (const x of [-30, 0, 30]) point([x, 6, 9], '#ffd9a0', 900);
}
