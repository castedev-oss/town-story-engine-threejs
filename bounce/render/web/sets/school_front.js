// school_front: the street outside Maple Hill School. Ported number for number from the original
// bounce/render/sets_school.py school_front. The default camera looks from +y toward the school at y = -36:
// near sidewalk (actors stand here), road, far sidewalk, lawn, then the two-storey brick school.
import { Batch, mat, emitMat, setLayer, plane, text, grassMat, concreteMat, asphaltMat, brickMat } from '../kit.js';
import { M, placeProp, roundTree, schoolBus } from './common.js';

export function build(rng, look) {
  const lawn = grassMat('sf_lawn'), concrete = concreteMat('sf_concrete'), asphalt = asphaltMat('sf_asphalt');
  plane('sf_lawn', -900, -900, 900, 900, 0.0, lawn);

  // ground: sidewalk, curb, road with its lines, crosswalk, far sidewalk and the walk to the doors
  const yellow = mat('yline', '#f2c230', 0.6), white = mat('white', '#f6f6f4', 0.55);
  const joint = mat('joint', '#a9a5b0', 0.9);
  const G = new Batch('sf_ground');
  G.box([0, 0.25, 0.08], [900.0, 9.5, 0.16], concrete);                    // main sidewalk y -4.5 .. 5
  for (let k = -60; k <= 60; k++) G.box([k * 6.0, 0.25, 0.165], [0.12, 9.5, 0.01], joint);
  G.box([0, -4.7, 0.12], [900.0, 0.5, 0.24], mat('curb', '#cdc9d4', 0.8));
  G.box([0, -13.5, 0.03], [900.0, 17.0, 0.06], asphalt);                   // road y -22 .. -5
  G.box([0, -13.3, 0.07], [900.0, 0.25, 0.02], yellow);
  G.box([0, -13.75, 0.07], [900.0, 0.25, 0.02], yellow);
  for (let k = -40; k <= 40; k++) G.box([k * 9.0, -5.8, 0.07], [4.0, 0.25, 0.02], white);
  for (let k = 0; k < 10; k++) G.box([34.0, -6.5 - k * 1.6, 0.075], [6.0, 0.8, 0.02], white);   // crosswalk at x = 34
  G.box([0, -24.0, 0.08], [900.0, 4.0, 0.16], concrete);                   // far sidewalk
  G.box([0, -31.0, 0.08], [12.0, 10.0, 0.16], concrete);                   // walk to the doors
  G.build();

  // school building: two storeys of red brick, white trim, rows of windows, entrance with canopy
  const brick = brickMat('school_brick', '#c4523f', '#b14634', '#efe2da', 1.4);
  const trim = mat('trim', '#ffffff', 0.5);
  const glass = emitMat('school_glass', '#bfe3ff', 1.1);
  const frame = mat('frame', '#f4f4f4', 0.5);
  const mullion = setLayer(mat('mullion', '#f4f4f4', 0.5), 3);             // a bar stuck on the glass (layer 2)
  const Y0 = -36.0, W = 150.0, H = 24.0;                                    // front face, width, height
  const B = new Batch('school');
  B.box([0, Y0 - 12.0, H / 2], [W, 24.0, H], brick);
  B.box([0, Y0 + 0.1, H + 0.6], [W + 1.0, 1.2, 1.2], trim);                // roof line
  B.box([0, Y0 + 0.1, 11.8], [W, 0.6, 0.5], trim);                         // band between the storeys
  [6.0, 17.6].forEach((z, row) => {
    for (let k = -11; k <= 11; k++) {
      const x = k * 6.4;
      if ((row === 0 && Math.abs(x) < 9) || (row === 1 && Math.abs(x) < 18)) continue;   // entrance and sign
      B.box([x, Y0 + 0.08, z], [4.4, 0.25, 4.6], frame);
      B.box([x, Y0 + 0.2, z], [3.8, 0.1, 4.0], glass);
      B.box([x, Y0 + 0.24, z], [0.18, 0.1, 4.0], mullion);                 // mullion
      B.box([x, Y0 + 0.5, z - 2.5], [4.8, 1.0, 0.3], trim);                // sill
    }
  });
  // entrance: glass doors in a frame, pillars, canopy, steps
  B.box([0, Y0 + 0.2, 4.8], [11.0, 0.4, 9.6], frame);
  for (const k of [-1, 1]) {
    B.box([k * 2.4, Y0 + 0.3, 4.3], [4.4, 0.2, 8.6], glass);
    B.box([k * 6.6, Y0 + 5.0, 5.5], [1.2, 1.2, 11.0], trim);
  }
  B.box([0, Y0 + 3.0, 11.2], [16.0, 7.0, 0.8], trim);
  for (let k = 0; k < 3; k++) B.box([0, Y0 + 1.0 + k * 1.0, 0.25 + k * 0.4], [14.0, 2.0, 0.5 + k * 0.8], concrete);
  B.box([0, Y0 + 0.3, 15.0], [30.0, 0.3, 4.0], mat('school_sign', '#1d4ed8', 0.5));
  B.build();
  text('MAPLE HILL SCHOOL', [0, Y0 + 0.5, 15.0], 2.2, '#ffffff', [90, 0, 180]);

  // grounds between the road and the school: flagpole, welcome sign, bike rack, hedges, the parked bus
  const F = new Batch('flag');
  F.box([-22.0, -29.0, 9.0], [0.35, 0.35, 18.0], mat('pole', '#d9dde5', 0.3));
  F.box([-20.2, -29.0, 16.4], [3.4, 0.08, 2.2], mat('flag', '#ef4444', 0.6));
  F.box([-21.3, -29.0, 16.95], [1.2, 0.09, 1.1], mat('flag2', '#2563eb', 0.6));
  const board = setLayer(mat('signboard', '#14532d', 0.6), 0.5);          // over its posts' faces, under its text (1)
  F.box([24.0, -27.5, 2.6], [12.0, 0.6, 3.4], board);
  F.box([19.0, -27.5, 0.8], [0.6, 0.6, 1.6], concrete);
  F.box([29.0, -27.5, 0.8], [0.6, 0.6, 1.6], concrete);
  const rack = mat('rack', '#64748b', 0.4);
  for (let k = 0; k < 6; k++) F.box([-40.0 + k * 1.4, -29.5, 1.0], [0.15, 2.4, 2.0], rack);
  F.build();
  text('WELCOME BACK!', [24.0, -27.15, 3.0], 1.1, '#fde047', [90, 0, 180]);
  for (const x of [-62.0, -48.0, 46.0, 62.0]) placeProp('hedge', [x, -30.0, 0.1], { scale: 0.6 });
  schoolBus([58.0, -18.0, 0.06], 180);                                      // at the curb, far right

  // trees: four in front of the school, a row on the near side (+y, seen in reverse shots), a ring far away
  const T = new Batch('sf_trees');
  const leaf = mat('tree_leaf', '#3fa548', 0.8), leaf2 = mat('tree_leaf2', '#5cc24a', 0.8);
  const trunk = mat('tree_trunk', '#7a4a2c', 0.9);
  for (const x of [-74.0, -36.0, 38.0, 76.0]) roundTree(T, x, -29.0, 1.3, leaf, trunk, rng);
  for (const x of [-100.0, -78.0, -56.0, -36.0, 38.0, 58.0, 80.0, 102.0]) {
    roundTree(T, x + rng.uniform(-3, 3), 11.0 + rng.uniform(-1, 2), rng.uniform(1.1, 1.5),
      rng.choice([leaf, leaf2]), trunk, rng);
  }
  for (let i = 0; i < 120; i++) {
    const a = rng.uniform(0, 2 * Math.PI), r = rng.uniform(130, 320);
    roundTree(T, Math.cos(a) * r, Math.sin(a) * r, rng.uniform(1.8, 3.0), rng.choice([leaf, leaf2]), trunk, rng);
  }
  T.build();

  // near side: houses across the lawns, and street furniture on the sidewalk
  [-130.0, -75.0, -20.0, 35.0, 90.0, 145.0].forEach((x, i) => placeProp(M.houses[i % 3], [x, 82.0, 0], { yaw: 180 }));
  for (const x of [-62.0, -36.0, 40.0, 66.0]) placeProp('lamp', [x, 4.4, 0.18], { yaw: 180, scale: 0.9, occ: true });
  placeProp('bin', [-30.0, 4.0, 0.16], { occ: true });
  const bs = new Batch('busstop');                                         // bus stop: pole + sign
  bs.box([12.0, -3.8, 4.0], [0.2, 0.2, 8.0], mat('pole2', '#94a3b8', 0.3));
  bs.box([12.0, -3.8, 7.4], [1.6, 0.1, 1.2], mat('busstop', '#facc15', 0.5));
  bs.build();
  placeProp('park_bench', [30.0, 3.9, 0.16], { yaw: 180, occ: true });
  for (const x of [-40.0, 70.0]) placeProp('mailbox', [x, 4.2, 0.16], { yaw: 180, occ: true });
}
