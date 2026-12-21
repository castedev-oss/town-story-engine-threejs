// park: a path across a lawn with flower beds, a pond, benches, picnic tables, a playground and trees. Ported
// number for number from the original bounce/render/sets_school.py park (default camera looks from +y).
import { Batch, mat, plane, grassMat } from '../kit.js';
import { M, placeProp, roundTree } from './common.js';
import { noiseMat, lowpolyPine } from './outdoor.js';

export function build(rng, look) {
  plane('park_lawn', -900, -900, 900, 900, 0.0, grassMat('park_lawn'));
  const path = noiseMat('park_path', '#e6d6b8', '#efe2c6', { scale: 30.0, rough: 0.9, speck: '#b9a888', bump: 0.1 });
  const G = new Batch('paths');
  G.box([0, 0, 0.04], [400.0, 6.0, 0.08], path);
  G.box([-30.0, -40.0, 0.04], [6.0, 80.0, 0.08], path);
  G.box([26.0, 30.0, 0.04], [6.0, 60.0, 0.08], path);
  G.cone([28.0, -24.0, 0.0], 9.0, 9.0, 0.12, mat('pond_rim', '#c9c2b3', 0.8), 28);
  G.cone([28.0, -24.0, 0.0], 8.2, 8.2, 0.16, mat('pond', '#3aa7e8', 0.08), 28);
  const beds = ['#ff5d8f', '#ffd23f', '#b388ff', '#ff8c42'].map((c, i) => mat('bed' + i, c, 0.8));
  for (const [x, y] of [[-12.0, 6.5], [14.0, 6.5], [-12.0, -6.5], [40.0, 6.5]]) {
    G.box([x, y, 0.2], [6.0, 2.2, 0.4], mat('soil', '#6a3e2a', 0.95));
    for (let k = 0; k < 10; k++) {
      G.cone([x + rng.uniform(-2.6, 2.6), y + rng.uniform(-0.8, 0.8), 0.35], 0.35, 0.0, 0.5, rng.choice(beds), 6);
    }
  }
  G.build();
  placeProp('playground', [2.0, -40.0, 0.0], { yaw: 0, scale: 0.42 });
  for (const x of [-22.0, -6.0, 10.0, 34.0]) placeProp('park_bench', [x, -4.6, 0.0], { yaw: 180, occ: true });
  for (const x of [-18.0, 18.0]) placeProp('bin', [x + 3.0, -4.5, 0.0], { yaw: 0, occ: true });
  for (const [x, y] of [[-16.0, 16.0], [14.0, 18.0], [40.0, 14.0]]) {
    placeProp('picnic', [x, y, 0.0], { yaw: rng.uniform(-20, 20), occ: true });
  }
  for (const x of [-40.0, -8.0, 22.0, 52.0]) {
    placeProp('lamp', [x, 4.2, 0.1], { yaw: 0, scale: 0.9, occ: true });
    placeProp('lamp', [x + 16, -4.2, 0.1], { yaw: 180, scale: 0.9, occ: true });
  }
  const T = new Batch('park_trees');
  const leaf = mat('tree_leaf', '#3fa548', 0.8), leaf2 = mat('tree_leaf2', '#5cc24a', 0.8);
  const pine = mat('pine', '#2f6b48', 0.85), trunk = mat('tree_trunk', '#7a4a2c', 0.9);
  for (let i = 0; i < 70; i++) {
    const a = rng.uniform(0, 2 * Math.PI), r = rng.uniform(22, 90);
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (Math.abs(y) < 9 || (Math.abs(x - 2) < 26 && y > -62 && y < -18) || Math.hypot(x - 28, y + 24) < 12) continue;
    if (y > 0 && Math.abs(x) < 10 + 0.3 * y) continue;
    if (rng.random() < 0.65) roundTree(T, x, y, rng.uniform(1.0, 1.6), rng.choice([leaf, leaf2]), trunk, rng);
    else lowpolyPine(T, x, y, rng.uniform(1.3, 2.0), pine, trunk, rng.uniform(0, 1));
  }
  for (let i = 0; i < 110; i++) {
    const a = rng.uniform(0, 2 * Math.PI), r = rng.uniform(100, 300);
    roundTree(T, Math.cos(a) * r, Math.sin(a) * r, rng.uniform(1.8, 3.0), rng.choice([leaf, leaf2, pine]), trunk, rng);
  }
  T.build();
  [-160.0, -80.0, 0.0, 80.0, 160.0].forEach((x, i) => {
    placeProp(M.houses[i % 3], [x, -150.0, 0], { yaw: 0, scale: 1.1, shadows: false });
    placeProp(M.houses[(i + 1) % 3], [x + 40, 160.0, 0], { yaw: 180, scale: 1.1, shadows: false });
  });
}
