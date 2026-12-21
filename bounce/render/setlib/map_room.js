// map_room: the Runners' map room, where the slowest kid draws every map (saved set; metadata in map_room.json).
// Ported from the original setlib/map_room.py. A warm wooden room. A big desk faces the camera (top x -4..4, y -4.4..-1.6,
// z 3.1) with a chair behind it; maps pinned all over the walls; tall stacks of maps up to the ceiling along the
// back and side walls; a hanging lamp. Indoor: walls and ceiling are cutaways. Props on the desk:
// {"prop": "map_pile", "on": "desk"}.
import { Batch, setLayer, mat, emitMat, plane, cutaway, point, areaLight, rng as makeRng } from '/kit.js';
import { noiseMat } from '/sets/outdoor.js';
import { buildProp } from '/props.js';

const [X0, X1, Y0, Y1, H] = [-14.0, 14.0, -12.0, 10.0, 13.5];

function lib(name, x, y, z = 0.0, yaw = 0.0, scale = 1.0) {
  const r = buildProp(name);
  r.position.set(x, y, z);
  r.rotation.z = yaw * Math.PI / 180;
  r.scale.setScalar(scale);
  return r;
}

// Pin n paper maps on a wall plane (axis 'y': wall at y=c facing +-y; 'x': wall at x=c).
function mapsOn(B, rng, axis, c, lo, hi, z0, z1, face, paper, inks, n) {
  for (let i = 0; i < n; i++) {
    const u = rng.uniform(lo + 1.2, hi - 1.2), z = rng.uniform(z0, z1);
    const w = rng.uniform(1.6, 2.6), h = rng.uniform(1.3, 2.0);
    const e = 0.003 * i;                              // each map a hair above the one pinned before it (no coplanar overlap)
    if (axis === 'y') {
      B.box([u, c + face * (0.08 + e), z], [w, 0.06, h], rng.choice(paper));
      for (let k = 0; k < 4; k++) {
        const horiz = rng.random() < 0.5;
        const L = rng.uniform(0.4, 0.9) * (horiz ? w : h);
        B.box([u + rng.uniform(-w / 3, w / 3), c + face * (0.13 + e), z + rng.uniform(-h / 3, h / 3)],
          [horiz ? L : 0.07, 0.03, horiz ? 0.07 : L], inks);
      }
      B.box([u, c + face * (0.14 + e), z + h / 2 - 0.15], [0.2, 0.05, 0.2], setLayer(mat('mr_pin', '#dc2626', 0.4), 1));
    } else {
      B.box([c + face * (0.08 + e), u, z], [0.06, w, h], rng.choice(paper));
      for (let k = 0; k < 4; k++) {
        const horiz = rng.random() < 0.5;
        const L = rng.uniform(0.4, 0.9) * (horiz ? w : h);
        B.box([c + face * (0.13 + e), u + rng.uniform(-w / 3, w / 3), z + rng.uniform(-h / 3, h / 3)],
          [0.03, horiz ? L : 0.07, horiz ? 0.07 : L], inks);
      }
      B.box([c + face * (0.14 + e), u, z + h / 2 - 0.15], [0.05, 0.2, 0.2], setLayer(mat('mr_pin', '#dc2626', 0.4), 1));
    }
  }
}

export function build(_rng, look) {
  const lights = look.lights ?? 1.0;
  const rng = makeRng(77);
  const floor = noiseMat('mr_floor', '#9a6a43', '#8a5d3a', { scale: 6.0, rough: 0.6, bump: 0.1 });
  plane('mr_floor', X0 - 30, Y0 - 30, X1 + 30, Y1 + 30, 0.0, floor);
  const wallc = mat('mr_wall', '#6f8fa6', 0.85), low = mat('mr_low', '#7a5230', 0.7);
  const paper = ['#f3e3bf', '#efe0bb', '#f8ecd0', '#e9d6aa'].map((c, i) => setLayer(mat('mr_paper' + i, c, 0.85), 1));
  const ink = setLayer(mat('mr_ink', '#3b2f2f', 0.8), 1);

  const wallGroup = (name, [cx, cy], size, p, n, maps = null) => {
    const B = new Batch(name);
    B.box([cx, cy, 1.5], [size[0], size[1], 3.0], low);
    B.box([cx, cy, 3.0 + (H - 3.0) / 2], [size[0], size[1], H - 3.0], wallc);
    if (maps) maps(B);
    cutaway(B.build(), p, n);
  };
  wallGroup('mr_back', [0, Y0 - 0.25], [X1 - X0, 0.5], [0, Y0, 0], [0, 1, 0],
    (B) => mapsOn(B, rng, 'y', Y0, X0, X1, 4.5, 11.5, 1, paper, ink, 26));
  wallGroup('mr_front', [0, Y1 + 0.25], [X1 - X0, 0.5], [0, Y1, 0], [0, -1, 0],
    (B) => mapsOn(B, rng, 'y', Y1, X0, X1, 4.5, 11.5, -1, paper, ink, 18));
  wallGroup('mr_left', [X0 - 0.25, (Y0 + Y1) / 2], [0.5, Y1 - Y0], [X0, 0, 0], [1, 0, 0],
    (B) => mapsOn(B, rng, 'x', X0, Y0, Y1, 4.5, 11.5, 1, paper, ink, 20));
  wallGroup('mr_right', [X1 + 0.25, (Y0 + Y1) / 2], [0.5, Y1 - Y0], [X1, 0, 0], [-1, 0, 0],
    (B) => mapsOn(B, rng, 'x', X1, Y0, Y1, 4.5, 11.5, -1, paper, ink, 20));
  // the desk (facing the camera) and the chair behind it
  const D = new Batch('mr_desk');
  const wood = mat('mr_desk', '#8b5a2b', 0.6), dark = mat('mr_desk_dark', '#5c3a1c', 0.6);
  D.box([0, -3.0, 2.95], [8.4, 3.2, 0.3], wood);
  for (const [x, y] of [[-3.9, -1.6], [3.9, -1.6], [-3.9, -4.4], [3.9, -4.4]]) D.box([x, y, 1.4], [0.4, 0.4, 2.8], dark);
  D.box([0, -1.5, 1.9], [8.0, 0.2, 1.8], dark);                              // modesty panel toward the camera
  D.box([0, -6.4, 1.45], [2.0, 2.0, 0.3], wood);                             // chair
  for (const [x, y] of [[-0.8, -5.6], [0.8, -5.6], [-0.8, -7.2], [0.8, -7.2]]) D.box([x, y, 0.7], [0.25, 0.25, 1.4], dark);
  D.box([0, -7.3, 2.7], [2.0, 0.25, 2.4], wood);
  D.box([-3.0, -3.4, 3.4], [0.5, 0.5, 0.6], mat('mr_cup', '#2563eb', 0.4));  // pen cup
  for (const dx of [-0.12, 0.0, 0.14]) D.box([-3.0 + dx, -3.4, 3.9], [0.08, 0.08, 0.9], mat('mr_pen' + Math.trunc(dx * 100), '#111827', 0.5));
  D.build();
  // stacks of maps up to the ceiling
  for (const [x, y, s] of [[-12.0, -10.4, 1.38], [-9.0, -10.6, 1.3], [-12.2, -6.5, 1.38], [9.4, -10.5, 1.38],
    [12.2, -10.0, 1.3], [12.3, -6.2, 1.38], [-12.4, 1.0, 1.2], [12.4, 2.0, 1.25], [6.5, -10.8, 1.1]]) {
    lib('map_stack', x, y, 0.0, rng.uniform(-10, 10), s);
  }
  lib('map_stack', -6.0, -10.7, 0.0, 5, 0.75);
  // ceiling + hanging lamp + light
  const C = new Batch('mr_ceiling');
  C.box([0, 0, H + 0.2], [X1 - X0 + 60, Y1 - Y0 + 60, 0.4], mat('mr_ceiling', '#d9c9a6', 0.8));
  C.box([0, -3.0, H - 1.5], [0.1, 0.1, 3.0], mat('mr_cord', '#111111', 0.5));
  C.cone([0, -3.0, H - 3.4], 1.3, 0.4, 0.9, mat('mr_shade', '#166534', 0.5), 14);
  C.box([0, -3.0, H - 3.5], [0.6, 0.6, 0.3], emitMat('mr_bulb', '#fff1c1', 8.0));
  cutaway(C.build(false), [0, 0, H], [0, 0, -1]);
  point([0, -3.0, H - 4.0], '#ffd9a0', 900.0);
  areaLight([0, 3.0, H - 0.4], [10.0, 8.0], 380.0 * lights, '#fff1dc', false);
  point([0, 6.0, 7.0], '#ffffff', 140.0);
}
