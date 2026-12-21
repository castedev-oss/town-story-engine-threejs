// maze_aerial: the whole town and the maze ring around it, for aerial shots (saved set; metadata in
// maze_aerial.json). Ported from the original setlib/maze_aerial.py. The town fills x/y -56..56, walled in by the maze's inner
// wall with the great gate on the -y side. The maze (16-stud cells, 36-stud walls) fills the ring out to +-232, and
// open fields with hills lie beyond. For the aerial: a beat "frames": [{"name": "maze_ring", "pos": [0, 0, 0],
// "size": [470, 470, 36]}] and a shot {"on": "prop:maze_ring", "size": "wide", "height": "top"}.
import { Batch, plane, mat, concreteMat } from '/kit.js';
import { roundTree } from '/sets/common.js';
import * as M from '/mazeKit.js';

export function build(rng, look) {
  const m = M.materials(look);
  plane('ma_grass', -1500, -1500, 1500, 1500, 0.0, m.grass);
  const G = new Batch('ma_ground');
  for (const [cx, cy, sx, sy] of [[0, 144, 470, 176], [0, -144, 470, 176], [144, 0, 176, 112], [-144, 0, 176, 112]]) {
    G.box([cx, cy, 0.03], [sx, sy, 0.06], m.dirt);
  }
  G.box([0, 0, 0.04], [30, 30, 0.08], concreteMat('ma_plaza', '#cdbfa8'));
  G.box([0, -34, 0.04], [8, 40, 0.08], concreteMat('ma_road', '#bfb3a0'));
  G.build(false);
  const B = new Batch('ma_maze');
  M.grid(B, m, rng, -232.0, -232.0, 232.0, 232.0, 16.0, M.H, [[-57, -57, 57, 57]], 61, true, 0.0);
  for (const [x0, y0, x1, y1] of [[-57.5, 54.5, 57.5, 57.5], [-57.5, -57.5, -54.5, 57.5], [54.5, -57.5, 57.5, 57.5],
    [-57.5, -57.5, -7.0, -54.5], [7.0, -57.5, 57.5, -54.5]]) {                          // inner wall + gate
    M.wall(B, m, x0, y0, x1, y1);
  }
  B.build();
  const Hs = new Batch('ma_town');
  const spots = [];
  for (const gx of [-40, -20, 20, 40]) for (const gy of [-40, -22, 22, 40]) spots.push([gx, gy, gy < 0 ? 0 : 180, 0.9]);
  for (const gx of [-40, 40]) spots.push([gx, 0, gx > 0 ? 90 : 270, 0.9]);
  M.houses(Hs, m, rng, spots, m.night);
  const leaf = mat('ma_leaf', '#3f9a3a', 0.85), trunk = mat('ma_trunk', '#7a4f2c', 0.8);
  for (let k = 0; k < 26; k++) {
    const x = rng.uniform(-52, 52), y = rng.uniform(-52, 52);
    if (Math.abs(x) < 17 && Math.abs(y) < 17) continue;
    roundTree(Hs, x, y, rng.uniform(0.8, 1.2), leaf, trunk, rng);
  }
  const hill = mat('ma_hill', '#4f9e3a', 0.9);
  for (let k = 0; k < 14; k++) {
    const a = rng.uniform(0, 6.283), r = rng.uniform(330, 600);
    Hs.cone([Math.cos(a) * r, Math.sin(a) * r, 0], rng.uniform(60, 120), 15, rng.uniform(20, 45), hill, 12);
  }
  Hs.build();
}
