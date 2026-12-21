// north_pole: snowy plaza in front of Santa's Workshop (saved set; metadata in north_pole.json). Ported from the original
// setlib/north_pole.py. Actors on the plaza around the origin, the workshop behind them (-y), its lit arch on the
// path, a big decorated tree on screen-left, Santa's sleigh + reindeer on screen-right, snowy pines and cabins.
import { Batch, setLayer, mat, emitMat, plane, text } from '/kit.js';
import { noiseMat, tiltBox } from '/sets/outdoor.js';
import { placeProp } from '/sets/common.js';

function candyCane(B, x, y, h, red, white) {
  const n = Math.trunc(h / 0.6);
  for (let k = 0; k < n; k++) B.box([x, y, 0.3 + k * 0.6], [0.5, 0.5, 0.6], k % 2 ? red : white);
  B.box([x + 0.45, y, h + 0.25], [1.4, 0.5, 0.5], red);
}

export function build(rng, look) {
  const snow = noiseMat('snow', '#eef4ff', '#ffffff', { scale: 10.0, rough: 0.55, bump: 0.25, detail: 5 });
  plane('snow', -900, -900, 900, 900, 0.0, snow);
  const path = noiseMat('snow_path', '#c9d6ea', '#dbe5f3', { scale: 30.0, rough: 0.7, bump: 0.15 });
  const G = new Batch('np_ground');
  G.box([0, -10.0, 0.04], [9.0, 26.0, 0.08], path);
  G.box([0, 0.5, 0.04], [90.0, 8.0, 0.08], path);
  G.build();
  const red = mat('cane_red', '#e0242c', 0.4), white = mat('cane_white', '#ffffff', 0.4);
  const wall = mat('ws_wall', '#c0392b', 0.7), trim = setLayer(mat('ws_trim', '#ffffff', 0.5), 1);
  const roof = mat('ws_roof', '#1f6b45', 0.7), wood = mat('ws_wood', '#7a4a2c', 0.6);
  const glow = emitMat('ws_window', '#ffd27a', 2.2), snowcap = mat('snowcap', '#f7fbff', 0.5);
  const [Y0, W, H] = [-30.0, 56.0, 16.0];                                   // workshop
  const B = new Batch('workshop');
  B.box([0, Y0 - 10, H / 2], [W, 20, H], wall);
  B.box([0, Y0 + 0.1, H + 0.4], [W + 1, 1.0, 0.8], trim);
  for (let k = -3; k < 4; k++) {
    if (k === 0) continue;
    const x = k * 7.5;
    B.box([x, Y0 + 0.1, 8.5], [4.0, 0.3, 5.0], trim);
    B.box([x, Y0 + 0.25, 8.5], [3.4, 0.1, 4.4], glow);
  }
  B.box([0, Y0 + 0.15, 5.5], [9.0, 0.3, 11.0], trim);
  B.box([-2.1, Y0 + 0.3, 5.2], [4.0, 0.2, 10.4], wood);
  B.box([2.1, Y0 + 0.3, 5.2], [4.0, 0.2, 10.4], wood);
  B.box([0, Y0 + 0.2, 13.4], [24.0, 0.3, 3.0], setLayer(mat('ws_sign', '#1f6b45', 0.5), 1));
  for (const side of [-1, 1]) {                                             // pitched roof with a snow layer
    tiltBox('ws_roof', [side * W / 4, Y0 - 10, H + 4.4], [W / 2 + 2, 22.0, 0.8], roof, [0, side * -18, 0]);
    tiltBox('ws_snow', [side * W / 4, Y0 - 10, H + 5.0], [W / 2 + 2, 22.4, 0.5], snowcap, [0, side * -18, 0]);
  }
  B.box([0, Y0 - 10, H + 0.4], [W + 2, 22, 0.8], roof);
  candyCane(B, -5.0, -6.0, 6.0, red, white);
  candyCane(B, 5.0, -6.0, 6.0, red, white);
  candyCane(B, -5.0, -16.0, 6.0, red, white);
  candyCane(B, 5.0, -16.0, 6.0, red, white);
  for (const [x, y] of [[-40.0, -40.0], [42.0, -44.0], [-60.0, 20.0], [58.0, 24.0]]) {   // snowy cabins
    B.box([x, y, 4.0], [12, 10, 8], wood);
    B.box([x, y, 8.6], [13, 11, 1.2], snowcap);
    B.box([x, y + 5.05, 4.5], [2.4, 0.1, 2.4], glow);
  }
  B.build();
  text("SANTA'S WORKSHOP", [0, Y0 + 0.45, 13.4], 1.8, '#ffd23f', [90, 0, 180]);
  // props (free-standing ones are occluders: hidden when they would block the subject)
  placeProp('11466549093', [0.0, -19.0, 0.05], { yaw: 90, scale: 0.8 });            // lit arch over the path
  placeProp('16638069675', [-24.0, -14.0, 0.0], { yaw: 0, scale: 0.75 });           // big decorated tree
  placeProp('112611696733811', [-18.0, -8.0, 0.0], { yaw: 20, scale: 0.6, occ: true });
  placeProp('112611696733811', [-28.0, -6.0, 0.0], { yaw: -30, scale: 0.5, occ: true });
  placeProp('126551004041772', [22.0, -12.0, 0.0], { yaw: -70, scale: 0.9, occ: true });   // Santa's sleigh
  for (const [x, y] of [[30.0, -6.0], [33.0, -3.0]]) placeProp('2593148613', [x, y, 0.0], { yaw: -70, scale: 1.1, occ: true });   // reindeer
  placeProp('11901972106', [-14.0, 9.0, 0.0], { yaw: 160, scale: 0.8, occ: true });
  placeProp('125758123706494', [16.0, 10.0, 0.0], { yaw: 200, scale: 0.7, occ: true });
  for (const x of [-34.0, 34.0]) placeProp('lamp', [x, 4.6, 0.05], { yaw: 180, scale: 0.9, occ: true });
  for (let i = 0; i < 70; i++) {                                                    // snowy pines all around, clear of the camera lane
    const a = rng.uniform(0, 2 * Math.PI), r = rng.uniform(34, 140);
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (y > 0 && Math.abs(x) < 26 + 0.3 * y) continue;
    if (y > -48 && y < -18 && Math.abs(x) < 34) continue;
    placeProp('2620742046', [x, y, 0.0], { yaw: rng.uniform(0, 360), scale: rng.uniform(0.35, 0.6), shadows: r < 70, occ: r < 80 });
  }
}
