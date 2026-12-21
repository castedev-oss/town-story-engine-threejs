// maze_gate: the town square in front of the maze's great gate (saved set; metadata in maze_gate.json). Ported from
// the original setlib/maze_gate.py. Actors on the town plaza around the origin. Behind them (-y) the maze's outer wall
// (36 studs tall, y -17..-14) with the great gate (x -7..7) between two tall pillars under a stone arch; through the
// gate a straight hall runs into the maze, and a random maze fills everything beyond the wall. Behind the camera
// (+y): the town (houses, trees, lamps) and, far off, the maze wall again. The gate doors are props so they can
// slide shut: {"prop": "maze_door", "pos": [-10.6, -15.5, 0], ...}. Start line painted at y -6. Looks: day, dusk, night.
import { Batch, setLayer, mat, emitMat, plane, concreteMat } from '/kit.js';
import { roundTree } from '/sets/common.js';
import * as M from '/mazeKit.js';

const WY0 = -17.0, WY1 = -14.0;          // outer wall (y range)
const GX = 7.0;                          // gate half-width

export function build(rng, look) {
  const m = M.materials(look);
  const night = m.night;
  plane('mg_grass', -700, -700, 700, 700, 0.0, m.grass);
  const line = setLayer(mat('mg_line', '#ffffff', 0.5), 1);
  const G = new Batch('mg_ground');
  G.box([0, -150, 0.03], [520, 270, 0.06], m.dirt);                                    // maze floor
  G.box([0, 3.0, 0.04], [70, 34, 0.08], concreteMat('mg_plaza', night ? '#5f5850' : '#cdbfa8'));
  G.box([0, 60.0, 0.035], [12, 90, 0.07], concreteMat('mg_road', '#bfb3a0'));
  G.box([0, -6.0, 0.1], [13.0, 0.5, 0.06], line);            // Runners' start line
  for (const x of [-6.5, 6.5]) G.box([x, -6.0, 0.1], [0.5, 1.4, 0.06], line);
  G.build(false);

  const B = new Batch('mg_walls');
  M.wall(B, m, -262.0, WY0, -GX - 3.0, WY1);                                           // outer wall with the gate gap
  M.wall(B, m, GX + 3.0, WY0, 262.0, WY1);
  for (const sx of [-1, 1]) {                                                          // pillars and arch
    const [x0, x1] = [sx * GX, sx * (GX + 3.5)].sort((a, b) => a - b);
    B.box([(x0 + x1) / 2, (WY0 + WY1) / 2, (M.H + 6) / 2], [x1 - x0, 5.5, M.H + 6], m.stone);
    B.box([(x0 + x1) / 2, (WY0 + WY1) / 2, M.H + 6.4], [x1 - x0 + 1, 6.5, 0.8], m.cap);
  }
  B.box([0, (WY0 + WY1) / 2, M.H + 2.5], [2 * GX + 1, 5.5, 5.0], m.stone);             // arch beam over the gate
  B.box([0, WY1 + 0.1, M.H + 2.5], [2 * GX - 2, 0.3, 2.8], m.groove);
  B.box([0, -24.0, 0.06], [2 * GX, 14, 0.06], m.dirt);
  M.wall(B, m, -GX - 3.0, -98.0, -GX, -48.0);                                          // the hall straight in through the gate
  M.wall(B, m, -GX - 3.0, -40.0, -GX, WY0);
  M.wall(B, m, GX, -98.0, GX + 3.0, WY0);
  M.wall(B, m, -GX - 3.0, -101.0, GX + 3.0, -98.0);
  M.ivy(B, m, rng, -262, -GX - 3.5, WY1, M.H, 1, 40);
  M.ivy(B, m, rng, GX + 3.5, 262, WY1, M.H, 1, 40);
  M.ivyX(B, m, rng, -96, WY0, GX, M.H, -1, 4);
  M.ivyX(B, m, rng, -96, -48, -GX, M.H, 1, 3);
  for (const [x, z, w, h] of [[-26, 9, 0.5, 6], [31, 14, 0.4, 8], [-60, 20, 0.5, 5], [75, 6, 0.4, 7]]) {   // cracks
    B.box([x, WY1 + 0.1, z], [w, 0.2, h], m.crack);
  }
  M.grid(B, m, rng, -232.0, -241.0, 232.0, WY0, 16.0, M.H, [[-12, -104, 12, WY1 + 1]], 11, false);   // the maze beyond the wall
  M.grid(B, m, rng, -232.0, 150.0, 232.0, 342.0, 16.0, M.H, [], 12);                   // far behind the town (it surrounds us)
  B.build();

  const Hs = new Batch('mg_town');                                                     // town: houses around the plaza and the road
  const spots = [[-44, 2, 270, 1.0], [44, 2, 90, 1.0], [-44, 26, 270, 1.1], [46, 28, 90, 0.9],
    [-20, 48, 0, 1.0], [20, 48, 0, 1.0], [-22, 78, 0, 1.1], [22, 80, 0, 1.0],
    [-62, 60, 270, 1.0], [64, 62, 90, 1.0], [-70, 100, 0, 1.2], [70, 104, 0, 1.0],
    [-28, 112, 0, 1.0], [30, 116, 0, 1.0], [-90, 20, 270, 1.0], [92, 18, 90, 1.0]];
  M.houses(Hs, m, rng, spots, night);
  const leaf = mat('mg_leaf', '#3f9a3a', 0.85), trunk = mat('mg_trunk', '#7a4f2c', 0.8);
  for (const [x, y, s] of [[-32, 12, 1.1], [33, 14, 1.0], [-30, 36, 1.2], [32, 38, 1.1], [-8, 64, 1.0], [9, 70, 1.1],
    [-50, 84, 1.2], [52, 88, 1.0], [-80, 48, 1.3], [82, 50, 1.2], [-36, -8, 1.0], [37, -9, 1.1]]) {
    roundTree(Hs, x, y, s, leaf, trunk, rng);
  }
  Hs.build();
  const pole = mat('mg_pole', '#334155', 0.5);
  const L = new Batch('mg_lamps');
  const lampPts = [[-26, 16], [26, 16], [-7, 40], [7, 40]];
  for (const [x, y] of lampPts) {
    L.box([x, y, 4.5], [0.35, 0.35, 9.0], pole);
    L.box([x, y, 9.2], [1.2, 1.2, 0.6], emitMat('mg_bulb', '#ffe8a3', night ? 6.0 : 0.8));
  }
  L.build();
  // lanterns on the pillars and the wall (warm pools of light at dusk / night)
  const pts = [-1, 1].map((sx) => [sx * (GX + 1.75), WY1 + 2.8, 9.0, 0, 1]);
  for (const x of [-40, -24, 24, 40]) pts.push([x, WY1, 8.0, 0, 1]);
  for (const sx of [-1, 1]) for (const y of [-30, -62, -88]) pts.push([sx * GX, y, 8.0, -sx, 0]);
  M.lanterns(pts, night || look.name === 'dusk', 320.0);
  if (night) {
    M.fillLights([[-8, 14, 9, 380], [8, 14, 9, 380], [0, 4, 10, 180], [0, -9, 8, 220]]);
    for (const [x, y] of lampPts) M.fillLights([[x, y, 8.5, 700]], '#ffe6b3');
  }
}
