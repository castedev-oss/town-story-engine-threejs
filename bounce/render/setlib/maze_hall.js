// maze_hall: inside the maze, a long stone hall (saved set; metadata in maze_hall.json). Night by default. Ported
// from the original setlib/maze_hall.py. The hall runs along y through the origin, 20 studs wide (x -10..10) between 36-stud
// walls, with a side opening on the left wall (y -36..-24) and on the right wall (y 20..32). Beyond each wall a
// parallel hall, then the random maze. Side walls are cutaways, so side angles see the next hall instead of a wall.
// Wall lanterns every ~22 studs; at night soft moon fills keep faces readable. Plan props: statue_broken, puddle,
// fallen_slab, maze_slab.
import { Batch, plane } from '/kit.js';
import * as M from '/mazeKit.js';

export function build(rng, look) {
  const m = M.materials(look);
  plane('mh_grass', -700, -700, 700, 700, 0.0, m.grass);
  const G = new Batch('mh_floor');
  G.box([0, 0, 0.03], [600, 600, 0.06], m.dirt);
  for (let k = 0; k < 40; k++) {                       // pebbles and rubble along the walls
    const x = rng.choice([-1, 1]) * rng.uniform(6.5, 9.6), y = rng.uniform(-140, 140), s = rng.uniform(0.4, 1.3);
    G.box([x, y, s / 2], [s, s * rng.uniform(0.8, 1.4), s], m.groove, rng.uniform(0, 90));
  }
  G.build(false);
  const B = new Batch('mh_maze');
  const lant = M.corridor(B, m, rng, -150.0, 150.0, 10.0, [[-36.0, -24.0]], [[20.0, 32.0]], true, 31);
  M.wall(B, m, -13.0, -153.0, 13.0, -150.0);           // far end of the hall
  B.build();
  M.lanterns(lant, m.night, 240.0);
  if (m.night) M.fillLights([[-6, 12, 9, 520], [6, 12, 9, 520], [0, 3, 11, 260], [0, -8, 8, 260]]);
}
