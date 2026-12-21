// maze_deadend: the dead end at the maze's outer wall, with the tiny door nobody ever saw (saved set; metadata in
// maze_deadend.json). Night by default. Ported from the original setlib/maze_deadend.py. The hall (x -10..10) runs from +y
// and stops at the outer wall (y -14..-10) behind the actors. Low in that wall, at x = 0, a tiny stone-framed door
// (3.6 x 5.6) under a red NO RUNNING plaque, half hidden by ivy. The door leaf is a plan prop: {"prop": "door_leaf",
// "pos": [-1.8, -10.2, 0], "path": [...]}. Beyond the door: open grass (outside the maze).
import { Batch, plane, mat } from '/kit.js';
import { roundTree } from '/sets/common.js';
import * as M from '/mazeKit.js';

export function build(rng, look) {
  const m = M.materials(look);
  const night = m.night;
  plane('md_grass', -700, -700, 700, 700, 0.0, m.grass);
  const G = new Batch('md_floor');
  G.box([0, 150, 0.03], [600, 320, 0.06], m.dirt);
  for (let k = 0; k < 30; k++) {
    const x = rng.choice([-1, 1]) * rng.uniform(6.5, 9.6), y = rng.uniform(-8, 140), s = rng.uniform(0.4, 1.3);
    G.box([x, y, s / 2], [s, s * rng.uniform(0.8, 1.4), s], m.groove, rng.uniform(0, 90));
  }
  G.build(false);
  const B = new Batch('md_maze');
  let lant = M.corridor(B, m, rng, -10.0, 150.0, 10.0, [[40.0, 52.0]], [[70.0, 82.0]], true, 41);
  M.tinyDoorWall(B, m, -14.0, -10.0, 262.0, 1);
  for (const [x, w, L] of [[-3.6, 2.2, 14], [3.9, 2.6, 18], [-7.5, 3.0, 22], [7.6, 2.4, 12], [0.0, 6.0, 9]]) {   // ivy hides it
    B.box([x, -9.8, M.H - L / 2], [w, 0.3, L], m.ivy);
    B.box([x + 0.5, -9.6, M.H - L + 1], [1.2, 0.5, 1.2], m.ivy2);
  }
  B.build();
  const T = new Batch('md_outside');                  // outside the maze, seen through the door
  const leaf = mat('md_leaf', '#3f9a3a', 0.85), trunk = mat('md_trunk', '#7a4f2c', 0.8);
  for (const [x, y, s] of [[-6, -30, 1.2], [8, -40, 1.0], [-14, -56, 1.3], [3, -70, 1.1]]) roundTree(T, x, y, s, leaf, trunk, rng);
  T.build();
  lant = [...lant.filter((p) => p[1] > 4), [-10.0, -4.0, 8.0, 1, 0], [10.0, -4.0, 8.0, -1, 0]];
  M.lanterns(lant, night, 240.0);
  if (night) M.fillLights([[-6, 12, 9, 520], [6, 12, 9, 520], [0, 3, 11, 260], [0, -4, 7, 220]]);
}
