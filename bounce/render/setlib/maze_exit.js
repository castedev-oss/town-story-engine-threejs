// maze_exit: outside the maze at sunrise, right by the tiny door (saved set; metadata in maze_exit.json). Dusk look.
// Ported from the original setlib/maze_exit.py. The maze's outer wall (y -11..-8) runs behind the actors with the tiny door at
// x = 0 (frame on the outside, no sign). Screen-right of the door (x 9..21) a small pizza shop facing the camera
// with an awning, a PIZZA sign and an open window (x 11..17, z 2.6..6.6) with a warm-lit counter, so a person at
// (14, -2.5) is seen inside eating. Open grass, flowers, low hills and a dirt road toward +y; the maze beyond the
// wall. Door leaf: plan prop "door_leaf" at [-1.8, -7.8, 0], yaw 0 shut / 100 open.
import { Batch, setLayer, plane, mat, emitMat, concreteMat, text, point } from '/kit.js';
import { roundTree } from '/sets/common.js';
import * as M from '/mazeKit.js';

export function build(rng, look) {
  const m = M.materials(look);
  plane('mx_grass', -900, -900, 900, 900, 0.0, m.grass);
  const G = new Batch('mx_ground');
  G.box([0, 60, 0.03], [6.0, 140, 0.06], m.dirt);                                  // road from the door
  G.box([15, 6, 0.04], [16, 8, 0.08], concreteMat('mx_patio', '#d6c7ad'));         // patio in front of the shop
  const flower = ['#f472b6', '#facc15', '#ffffff', '#a78bfa'].map((c, i) => mat('mx_fl_' + i, c, 0.6));
  for (let k = 0; k < 120; k++) {
    const x = rng.uniform(-70, 70), y = rng.uniform(-6, 80);
    if (Math.abs(x) < 4 || (x > 6 && x < 24 && y < 12)) continue;
    G.box([x, y, 0.35], [0.5, 0.5, 0.5], rng.choice(flower));
  }
  G.build(false);
  const B = new Batch('mx_maze');
  M.tinyDoorWall(B, m, -11.0, -8.0, 262.0, 1, false);
  M.ivy(B, m, rng, -262, -3, -8.0, M.H, 1, 40);
  M.ivy(B, m, rng, 3, 7.5, -8.0, M.H, 1, 1);
  M.ivy(B, m, rng, 22.5, 262, -8.0, M.H, 1, 38);               // no ivy through the pizza shop (x 9..21)
  M.grid(B, m, rng, -232.0, -235.0, 232.0, -11.0, 16.0, M.H, [], 51, false);
  B.build();
  // pizza shop
  const P = new Batch('mx_shop');
  const wallc = mat('mx_shop_wall', '#fff1d6', 0.8), trim = mat('mx_shop_trim', '#b91c1c', 0.6), white = mat('mx_white', '#ffffff', 0.6);
  const [x0, x1, y0, y1, h, T] = [9.0, 21.0, -7.4, 2.0, 9.0, 0.5];    // back sits just in front of the maze wall (y -8)
  const [wx0, wx1, wz0, wz1] = [11.0, 17.0, 2.6, 6.6];                  // window opening
  const [dx0, dx1, dz1] = [18.0, 20.0, 5.4];                            // door opening
  P.box([(x0 + x1) / 2, y0 + T / 2, h / 2], [x1 - x0, T, h], wallc);                       // back
  for (const x of [x0 + T / 2, x1 - T / 2]) P.box([x, (y0 + y1) / 2, h / 2], [T, y1 - y0, h], wallc);   // sides
  const yf = y1 - T / 2;                                                                    // front wall: solid
  for (const [a0, a1, z0, z1] of [[x0, wx0, 0, h], [wx1, dx0, 0, h], [dx1, x1, 0, h],       // around the openings
    [wx0, wx1, 0, wz0], [wx0, wx1, wz1, h], [dx0, dx1, dz1, h]]) {
    P.box([(a0 + a1) / 2, yf, (z0 + z1) / 2], [a1 - a0, T, z1 - z0], wallc);
  }
  P.box([(wx0 + wx1) / 2, y1 + 0.05, wz0 - 0.15], [wx1 - wx0 + 0.6, 0.6, 0.3], setLayer(mat('mx_sill', '#b91c1c', 0.6), 1));       // window sill
  P.box([(dx0 + dx1) / 2, y1 - 0.2, dz1 / 2], [dx1 - dx0 - 0.1, 0.25, dz1], m.wood);        // door, set in its frame
  P.box([dx1 - 0.45, y1 - 0.02, dz1 * 0.5], [0.25, 0.2, 0.25], mat('mx_knob', '#facc15', 0.3));
  P.box([(x0 + x1) / 2, (y0 + y1) / 2 + 0.4, h + 0.4], [x1 - x0 + 1.4, y1 - y0 + 1.6, 0.8], trim);   // roof
  for (let k = 0; k < 8; k++) P.box([wx0 + 0.375 + k * 0.75, y1 + 1.2, wz1 + 0.6], [0.75, 2.2, 0.25], k % 2 ? trim : white);   // awning
  P.box([14.0, -2.2, 2.4], [6.0, 1.4, 0.4], mat('mx_counter', '#7c4a24', 0.6));            // counter inside
  P.box([14.0, -2.2, 1.2], [5.6, 1.2, 2.4], mat('mx_counter2', '#a16207', 0.7));
  P.box([(x0 + x1) / 2, y0 + T + 0.12, 6.4], [8.0, 0.2, 1.8], setLayer(mat('mx_menu', '#1f2937', 0.6), 1));   // menu board
  for (let i = 0; i < 3; i++) P.box([12.0 + i * 2.7, y0 + T + 0.25, 6.4], [2.0, 0.05, 0.25], setLayer(mat('mx_menu_txt', '#fde68a', 0.5), 1));
  P.box([15.0, (y0 + y1) / 2, h - 0.1], [10.0, 7.0, 0.15], emitMat('mx_ceiling_glow', '#ffe1a8', 1.0));
  P.box([(x0 + x1) / 2, (y0 + y1) / 2, 0.06], [x1 - x0 - 1, y1 - y0 - 1, 0.06], mat('mx_floor', '#e5e7eb', 0.4));
  P.box([15.0, 3.0, h + 2.6], [8.0, 0.6, 2.6], trim);                // roof sign, on the roof's front edge
  P.build();
  text('PIZZA', [15.0, 3.38, h + 2.6], 1.9, '#fde047', [90, 0, 180], 1.5);   // in front of the roof edge
  point([14.0, -1.5, 7.0], '#ffd999', 450.0);
  // hills and trees out in the fields
  const Hl = new Batch('mx_hills');
  const hill = mat('mx_hill', '#4f9e3a', 0.9);
  for (const [x, y, r, hh] of [[-120, 200, 90, 30], [60, 260, 120, 40], [200, 160, 80, 26], [-240, 120, 100, 34]]) {
    Hl.cone([x, y, 0], r, r * 0.25, hh, hill, 14);
  }
  const leaf = mat('mx_leaf', '#3f9a3a', 0.85), trunk = mat('mx_trunk', '#7a4f2c', 0.8);
  for (const [x, y, s] of [[-16, 10, 1.2], [-28, 30, 1.4], [30, 26, 1.1], [-9, 52, 1.0], [16, 64, 1.3], [44, 8, 1.2],
    [-46, 6, 1.3], [60, 40, 1.4], [-60, 48, 1.2]]) {
    roundTree(Hl, x, y, s, leaf, trunk, rng);
  }
  Hl.build();
}
