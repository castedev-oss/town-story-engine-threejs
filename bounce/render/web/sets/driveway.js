// driveway: suburban driveway. Actors around the origin on the driveway, facing +y (camera side). The house is
// behind them (-y), the street in front (+y). Ported number for number from the original bounce/render/sets.py _driveway_set.
import { Batch, mat, plane, grassMat, concreteMat, asphaltMat, brickMat } from '../kit.js';
import { M, placeProp } from './common.js';
import { noiseMat, lowpolyPine, tiltBox, triangle } from './outdoor.js';

export function build(rng, look) {
  const Bm = new Batch('ground');
  const lawn = grassMat('lawn'), concrete = concreteMat('concrete', '#bdb6c0'), asphalt = asphaltMat('asphalt');
  const sidewalk = concreteMat('sidewalk', '#d0cdd4');
  const mulch = noiseMat('mulch', '#6a3626', '#7d4430', { scale: 90.0, rough: 0.95, bump: 0.4 });
  const yellow = mat('yline', '#f2c230', 0.6), white = mat('white', '#f4f4f2', 0.55);
  plane('lawn', -900, -900, 900, 900, 0.0, lawn);
  Bm.box([0.0, 0.0, 0.04], [17.0, 54.0, 0.08], concrete);                // driveway: garage (y=-26) to road (y=26)
  Bm.box([16.0, -18.0, 0.04], [3.0, 12.0, 0.08], concrete);              // walk to the front door
  Bm.box([0.0, 24.0, 0.06], [900.0, 5.0, 0.12], sidewalk);               // sidewalk, curb, road, far sidewalk
  Bm.box([0.0, 37.0, 0.03], [900.0, 21.0, 0.06], asphalt);
  Bm.box([0.0, 36.75, 0.07], [900.0, 0.25, 0.02], yellow);
  Bm.box([0.0, 37.25, 0.07], [900.0, 0.25, 0.02], yellow);
  Bm.box([0.0, 26.75, 0.07], [900.0, 0.3, 0.02], white);
  Bm.box([0.0, 47.25, 0.07], [900.0, 0.3, 0.02], white);
  Bm.box([0.0, 50.0, 0.06], [900.0, 5.0, 0.12], sidewalk);
  Bm.box([25.5, -27.5, 0.05], [30.0, 3.0, 0.1], mulch);                  // mulch beds along the house front
  Bm.box([-14.0, -30.0, 0.05], [6.0, 8.0, 0.1], mulch);
  Bm.build();

  // the house: a garage block with a front-facing brick gable + a living wing on screen-left
  const brick = brickMat();
  const trim = mat('trim', '#f2f0ec', 0.6);
  const roofm = noiseMat('roof', '#4f4a52', '#5d5860', { scale: 120.0, rough: 0.9, bump: 0.3 });
  const door = mat('door', '#7a3a2a', 0.6);
  const glass = mat('glass', '#9cc8e8', 0.12, 0.15, 0.8);
  const y0 = -26.0;
  const H = new Batch('house');
  const gw = 21.0, gd = 26.0, gh = 11.0, pitchDeg = 32, pitch = pitchDeg * Math.PI / 180;
  H.box([0.0, y0 - gd / 2, gh / 2], [gw, gd, gh], brick);
  const ww = 30.0, wd = 22.0, wh = 10.0;                                  // wing: x 10.5 .. 40.5, set back 3 studs
  H.box([gw / 2 + ww / 2, y0 - 3 - wd / 2, wh / 2], [ww, wd, wh], brick);
  H.build();
  // garage gable (front + back) and its roof (ridge along y)
  const rise = gw / 2 * Math.tan(pitch);
  triangle('gable', [gw / 2, y0 + 0.01, gh], [-gw / 2, y0 + 0.01, gh], [0.0, y0 + 0.01, gh + rise], brick);
  const yb = y0 - gd - 0.01;
  triangle('gable', [-gw / 2, yb, gh], [gw / 2, yb, gh], [0.0, yb, gh + rise], brick);   // faces -y (outside)
  const slab = gw / 2 / Math.cos(pitch) + 1.0;
  for (const side of [-1, 1]) {
    tiltBox('roof', [side * (gw / 4 + 0.25), y0 - gd / 2, gh + rise / 2 + 0.45], [slab, gd + 1.6, 0.6], roofm,
      [0, side * pitchDeg, 0]);
  }
  // wing roof (ridge along x, slopes front/back)
  const wrise = wd / 2 * Math.tan(26 * Math.PI / 180);
  const wslab = wd / 2 / Math.cos(26 * Math.PI / 180) + 1.0;
  for (const side of [-1, 1]) {
    tiltBox('roof', [gw / 2 + ww / 2 + 0.5, y0 - 3 - wd / 2 + side * (wd / 4 + 0.2), wh + wrise / 2 + 0.4],
      [ww + 1.0, wslab, 0.6], roofm, [-side * 26, 0, 0]);
  }
  const xx = gw / 2 + ww + 0.01;
  triangle('gable', [xx, y0 - 3 - wd, wh], [xx, y0 - 3, wh], [xx, y0 - 3 - wd / 2, wh + wrise], brick);  // faces +x
  // garage door: white panels in a trim frame, a row of small windows, white fascia along the gable
  const G = new Batch('garage');
  G.box([0.0, y0 + 0.15, 4.45], [17.2, 0.3, 8.9], trim);
  const gdoor = mat('garage_door', '#ececea', 0.45);
  for (let k = 0; k < 4; k++) G.box([0.0, y0 + 0.35, 0.95 + k * 2.05], [16.0, 0.25, 1.85], gdoor);
  for (let k = 0; k < 4; k++) G.box([-5.7 + k * 3.8, y0 + 0.5, 7.0], [3.0, 0.12, 0.85], glass);
  G.box([0.0, y0 + 0.2, gh + 0.2], [gw + 0.4, 0.4, 0.4], trim);
  // wing: front door, two windows with sills
  const wy = y0 - 3 + 0.01;
  G.box([16.0, wy + 0.2, 3.6], [4.2, 0.3, 7.4], trim);
  G.box([16.0, wy + 0.35, 3.4], [3.4, 0.3, 6.8], door);
  for (const wx of [24.0, 34.0]) {
    G.box([wx, wy + 0.2, 5.6], [6.4, 0.3, 4.8], trim);
    G.box([wx, wy + 0.4, 5.6], [5.6, 0.25, 4.0], glass);
    G.box([wx, wy + 0.55, 5.6], [0.3, 0.12, 4.0], trim);
    G.box([wx, wy + 0.3, 3.0], [7.0, 0.8, 0.4], trim);
  }
  G.build();

  // models: bushes on the mulch, houses next door / across the street / far rows, lamps
  for (const bx of [20, 29, 38]) placeProp(bx % 2 ? 'bush' : 'bush2', [bx, -27.5, 0.1], { yaw: bx * 17, scale: 0.42 });
  placeProp('bush2', [-14.0, -29.0, 0.1], { yaw: 40, scale: 0.5 });
  const houseRow = (y, yaw, xs, scale = 1.0, cheap = false) => {
    xs.forEach((x, i) => placeProp(M.houses[(i + Math.floor(Math.abs(y))) % 3], [x, y, 0],
      { yaw, scale, shadows: !cheap }));
  };
  houseRow(-46.0, 0, [-75.0, 70.0, -130.0, 125.0]);                       // next door (beside our house)
  houseRow(78.0, 180, [-60.0, -10.0, 40.0, 90.0, -110.0, 140.0]);         // across the street
  houseRow(-120.0, 0, [-160.0, -100.0, -40.0, 20.0, 80.0, 140.0, 200.0], 1.1, true);
  houseRow(170.0, 180, [-170.0, -100.0, -30.0, 40.0, 110.0, 180.0], 1.1, true);
  for (const lx of [-40.0, 30.0, 95.0, -105.0]) placeProp('lamp', [lx, 22.0, 0.12], { yaw: 180, scale: 0.9 });
  for (const lx of [-70.0, 0.0, 65.0]) placeProp('lamp', [lx, 52.0, 0.12], { yaw: 0, scale: 0.9 });

  // pines: yard edges, behind the houses, far rings (all hazed with distance)
  const T = new Batch('pines');
  const leaf = mat('pine', '#2f6b48', 0.85), trunk = mat('pine_trunk', '#5a3a28', 0.9);
  for (const [x, y, s] of [[-40.0, -12.0, 1.6], [38.0, -8.0, 1.5], [-52.0, 14.0, 1.3], [46.0, 12.0, 1.4],
    [-8.0, 64.0, 1.5], [34.0, 62.0, 1.3], [-48.0, 63.0, 1.6], [-20.0, -66.0, 2.2], [24.0, -70.0, 2.4],
    [60.0, -64.0, 2.0], [-60.0, -70.0, 2.3]]) {
    lowpolyPine(T, x, y, s, leaf, trunk, rng.uniform(0, 1));
  }
  for (let i = 0; i < 120; i++) {
    const a = rng.uniform(0, 2 * Math.PI), r = rng.uniform(110, 320);
    lowpolyPine(T, Math.cos(a) * r, Math.sin(a) * r, rng.uniform(2.0, 3.6), leaf, trunk, rng.uniform(0, 1));
  }
  T.build();
}
