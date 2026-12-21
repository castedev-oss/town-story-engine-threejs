// town_overview: the whole town seen from above (saved set; metadata in town_overview.json). Built from the place
// kit (sets/blocks.js). A grid of roads (10 studs wide, every 70 studs) with a block of houses and trees in every
// square, cars on the roads, and three landmarks: the town hall across the road from the square at the middle (actors
// stand on the square, origin), the school (east) and the park with its pond (west). Mountains and clouds ring the horizon.
// Use it with an aerial shot (plan.json: "shots": [{"shot": "aerial"}]). Day by default; town_overview_night turns
// the windows and the street lamps on.
import { Batch, plane, grassMat, text, setLayer, mat, emitMat, brickMat } from '/kit.js';
import { houseRow, lampRow, mountain, cloudLayer, col } from '/sets/blocks.js';
import { roundTree } from '/sets/common.js';

const PITCH = 70, ROAD = 10;

export function build(rng, look) {
  const night = look.name === 'night' || !!look.night;
  plane('town_lawn', -900, -900, 900, 900, 0.0, grassMat('town_lawn'));
  const G = new Batch('town');
  const asphalt = col('#4a4f5a', 0.9), line = setLayer(mat('town_line', '#f2c230', 0.6), 1), paving = col('#a9a498', 0.9);
  const leaf = [col('#3fa548', 0.8), col('#5cc24a', 0.8), col('#2f8f4e', 0.8)], trunk = col('#7a4a2c', 0.9);
  const N = 3;                                                     // blocks from -N to +N
  const ext = (N + 1) * PITCH;
  // roads: a grid between the blocks; yellow dashes down the middle; sidewalks at the block edges
  for (let i = -N - 1; i <= N; i++) {
    const c = (i + 0.5) * PITCH;
    G.box([c, 0, 0.03], [ROAD, 2 * ext, 0.06], asphalt);
    G.box([0, c, 0.035], [2 * ext, ROAD, 0.06], asphalt);
  }
  for (let i = -N - 1; i <= N; i++) {
    const c = (i + 0.5) * PITCH;
    for (let k = -ext + 6; k < ext; k += 12) {
      if (Math.abs(((k % PITCH) + PITCH) % PITCH - PITCH / 2) < ROAD) continue;      // none inside a crossing
      G.box([c, k, 0.075], [0.4, 5, 0.02], line);
      G.box([k, c, 0.08], [5, 0.4, 0.02], line);
    }
  }
  // the blocks
  const BS = PITCH - ROAD;                                         // 60 x 60 studs of block
  for (let i = -N; i <= N; i++) {
    for (let j = -N; j <= N; j++) {
      const bx = i * PITCH, by = j * PITCH;
      if (i === 0 && j === 0) continue;                           // the square (below)
      if (i === 1 && j === 0) continue;                           // the school
      if (i === -1 && j === 0) continue;                          // the park
      if (i === 0 && j === -1) continue;                          // the town hall
      G.box([bx, by, 0.05], [BS, BS, 0.1], paving);
      const near = Math.max(Math.abs(i), Math.abs(j)) <= 2;
      houseRow(G, { pos: [bx, by - 17, 0], n: near ? 4 : 3, gap: 3, yaw: 0, rng, night });
      houseRow(G, { pos: [bx, by + 17, 0], n: near ? 4 : 3, gap: 3, yaw: 180, rng, night });
      for (let t = 0; t < 4; t++) {
        roundTree(G, bx + rng.uniform(-26, 26), by + rng.uniform(-4, 4), rng.uniform(1.1, 1.7), rng.choice(leaf), trunk, rng);
      }
    }
  }
  G.box([0, -PITCH, 0.05], [BS, BS, 0.1], col('#a9a498', 0.9));
  // the square in the middle: a lawn with a paved plaza (36 x 36) where the actors stand, a round fountain, benches
  // and a few trees; the town hall with its clock tower stands across the road behind it (-y)
  G.box([0, 0, 0.05], [BS, BS, 0.1], col('#6aae4f', 0.95));
  G.box([0, 0, 0.1], [36, 36, 0.1], col('#b3ac9c', 0.85));
  G.cone([15, 15, 0.2], 4.2, 4.2, 0.7, col('#b9b4a8', 0.8), 20);
  G.cone([15, 15, 0.9], 3.6, 3.6, 0.2, col('#3aa7e8', 0.1), 20);
  G.cone([15, 15, 0.9], 0.7, 0.45, 2.6, col('#b9b4a8', 0.8), 8);
  for (const sx of [-1, 1]) {
    for (const y of [-24, 24]) G.box([sx * 22, y, 0.75], [4.2, 1.2, 0.9], col('#8a5a34', 0.8));
    for (const y of [-22, -12, 12]) roundTree(G, sx * 26, y, rng.uniform(1.2, 1.7), rng.choice(leaf), trunk, rng);
  }
  const brick = brickMat('town_hall_brick', '#b9764f', '#a8684a', '#e6d8cc', 1.4);
  const stone = col('#eee8dc', 0.6), roof = col('#3f5b73', 0.7), glass = night ? emitMat('th_glass', '#ffd27a', 1.8) : col('#a8c8e8', 0.2);
  const hy = -52, front = hy + 7;                                    // hall body centre y, front face y
  G.box([0, hy, 6.5], [34, 14, 13], brick);
  G.box([0, hy, 13.4], [36, 16, 0.8], stone);
  G.box([0, front + 0.1, 3.6], [34, 0.2, 0.7], stone);              // base band
  for (let k = -3; k <= 3; k++) G.box([k * 4.6, front + 0.15, 8.2], [2.0, 0.15, 3.4], glass);
  for (const sx of [-2.4, -0.8, 0.8, 2.4]) G.box([sx * 2.6, front + 1.6, 5.2], [1.0, 1.0, 10.4], stone);   // columns
  G.box([0, front + 1.6, 10.9], [18.0, 2.4, 1.0], stone);            // portico beam
  G.cone([0, hy, 13.8], 8.2, 0, 3.4, roof, 4, Math.PI / 4);
  G.box([0, hy, 20], [7, 7, 14], stone);                              // clock tower
  G.cone([0, hy, 27], 5.2, 0, 7.5, roof, 4, Math.PI / 4);
  G.box([0, hy + 3.55, 22.5], [4.4, 0.2, 4.4], emitMat('clock', '#fff7e0', night ? 2.0 : 1.0));
  // the school: red brick, a flag pole and a sports yard
  const sx0 = PITCH, sy0 = 0;
  G.box([sx0, sy0, 0.05], [BS, BS, 0.1], paving);
  G.box([sx0, sy0 - 12, 7], [44, 16, 14], brickMat('town_school_brick', '#c4523f', '#b14634', '#efe2da', 1.4));
  G.box([sx0, sy0 - 12, 14.4], [46, 17, 0.8], stone);
  G.box([sx0, sy0 - 3.6, 5], [8, 0.3, 7], glass);
  for (let k = -4; k <= 4; k++) if (k) G.box([sx0 + k * 4.6, sy0 - 3.9, 8], [2.6, 0.15, 3.0], glass);
  G.box([sx0, sy0 + 14, 0.14], [34, 22, 0.08], col('#6aa84f', 0.9));      // yard
  G.box([sx0 + 20, sy0 - 2, 6], [0.4, 0.4, 12], col('#cfd4da', 0.4));       // flag pole
  G.box([sx0 + 21.4, sy0 - 2, 11], [2.6, 0.1, 1.6], col('#d62839', 0.8));
  // the park with a pond, paths and many trees
  const px0 = -PITCH, py0 = 0;
  G.box([px0, py0, 0.05], [BS, BS, 0.1], col('#6aae4f', 0.95));
  G.box([px0, py0, 0.12], [BS - 6, 3.0, 0.04], col('#e6d6b8', 0.9));
  G.box([px0, py0, 0.125], [3.0, BS - 6, 0.04], col('#e6d6b8', 0.9));
  G.cone([px0 + 14, py0 + 12, 0.1], 11, 11, 0.12, col('#c9c2b3', 0.8), 24);
  G.cone([px0 + 14, py0 + 12, 0.18], 10, 10, 0.08, col('#3aa7e8', 0.08), 24);
  for (let t = 0; t < 26; t++) {
    const x = px0 + rng.uniform(-27, 27), y = py0 + rng.uniform(-27, 27);
    if (Math.abs(x - px0) < 3 || Math.abs(y - py0) < 3 || Math.hypot(x - px0 - 14, y - py0 - 12) < 12) continue;
    roundTree(G, x, y, rng.uniform(1.2, 2.0), rng.choice(leaf), trunk, rng);
  }
  // cars parked or driving along the roads
  const carCols = ['#e63946', '#3a86ff', '#ffd23f', '#ffffff', '#2ec4b6', '#9b5de5', '#ff8c42'];
  for (let n = 0; n < 40; n++) {
    const along = rng.uniform(-ext + 10, ext - 10), lane = (Math.trunc(rng.uniform(-N - 1, N + 1)) + 0.5) * PITCH + (rng.uniform(0, 1) < 0.5 ? -2.2 : 2.2);
    if (Math.abs(((along % PITCH) + PITCH) % PITCH - PITCH / 2) < ROAD) continue;
    const alongX = rng.uniform(0, 1) < 0.5, cc = rng.choice(carCols);
    const [x, y] = alongX ? [along, lane] : [lane, along];
    const yaw = alongX ? 0 : 90;
    G.box([x, y, 0.9], [4.6, 2.2, 1.2], col(cc, 0.4), yaw);
    G.box([x - 0.2 * Math.cos(yaw * Math.PI / 180), y - 0.2 * Math.sin(yaw * Math.PI / 180), 1.9], [2.4, 1.9, 0.9], col('#cfe3f4', 0.2), yaw);
  }
  for (const c of [-3, -2, -1, 0, 1, 2]) {                          // lamps along both kerbs of the roads
    const y = (c + 0.5) * PITCH;
    for (const d of [-6.5, 6.5]) lampRow(G, { from: [-N * PITCH + 5, y + d], to: [N * PITCH - 5, y + d], n: 14, h: 6, glow: night ? '#ffcf7a' : '#fff2c8' });
  }
  G.build();
  text('TOWN HALL', [0, -44.7, 11.9], 0.9, '#2b2b2b', [90, 0, 180]);
  text('MAPLE HILL SCHOOL', [sx0, sy0 - 3.7, 12.4], 1.4, '#ffffff', [90, 0, 180]);
  // far away: trees in a ring, mountains and clouds
  const F = new Batch('town_far');
  for (let i = 0; i < 160; i++) {
    const a = rng.uniform(0, 2 * Math.PI), r = rng.uniform(ext + 10, ext + 150);
    roundTree(F, Math.cos(a) * r, Math.sin(a) * r, rng.uniform(2.0, 3.4), rng.choice(leaf), trunk, rng);
  }
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * 2 * Math.PI + rng.uniform(-0.2, 0.2);
    mountain(F, { pos: [Math.cos(a) * 560, Math.sin(a) * 560, 0], r: rng.uniform(80, 120), h: rng.uniform(100, 160), rng });
  }
  cloudLayer(F, { z: 130, area: [-500, -500, 500, 500], n: 16, rng });
  F.build(false);
}
