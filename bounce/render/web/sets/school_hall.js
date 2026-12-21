// school_hall: a long school hallway. Ported number for number from the original bounce/render/sets_school.py
// school_hall. The hall runs along x (-64 .. 64), 18 studs wide (y -9 .. 9), 12 studs high.
// Each wall (with everything mounted on it) and the ceiling is its own cutaway group: hidden on frames where the
// camera is behind it, so any shot angle sees into the hall.
import { Batch, mat, emitMat, setLayer, box, plane, checkerMat, areaLight, point, fillLight, cutaway }
  from '../kit.js';
import { placeProp, posters, posterMats } from './common.js';

const HX = 64.0, WY = 9.0, HH = 12.0;                    // half length, half width, height

// A bank of lockers from x0 to x1 against the wall at y; facing +1 (front toward +y) or -1.
function lockers(B, x0, x1, y, facing, body, doorC, dark, metal, w = 1.5, h = 7.2, d = 1.3) {
  const n = Math.floor((x1 - x0) / w);
  const cy = y + facing * d / 2, fy = y + facing * d;
  B.box([(x0 + x1) / 2, cy, 0.25], [n * w, d, 0.5], dark);                        // kick base
  B.box([(x0 + x1) / 2, cy, h + 0.15], [n * w + 0.2, d + 0.15, 0.3], body);        // top cap
  for (let i = 0; i < n; i++) {
    const x = x0 + w * (i + 0.5);
    B.box([x, cy, 0.5 + (h - 0.5) / 2], [w - 0.06, d, h - 0.5], body);
    B.box([x, fy + facing * 0.04, 0.5 + (h - 0.5) / 2], [w - 0.22, 0.08, h - 0.8], doorC);
    for (let k = 0; k < 3; k++) B.box([x, fy + facing * 0.09, h - 0.9 - k * 0.32], [w * 0.55, 0.04, 0.1], dark);   // vents
    B.box([x + 0.42 * (i % 2 ? 1 : -1) * 0.8, fy + facing * 0.12, 3.6], [0.16, 0.12, 0.7], metal);              // handle
    B.box([x, fy + facing * 0.09, h - 2.1], [0.45, 0.04, 0.25], metal);                                         // number plate
  }
}

// A classroom door in a white frame, with a window, a handle and a room sign above.
function door(B, x, y, facing, wood, trim, glass, plate) {
  B.box([x, y + facing * 0.1, 4.5], [5.4, 0.2, 9.0], trim);
  B.box([x, y + facing * 0.22, 4.25], [4.2, 0.18, 8.5], wood);
  B.box([x - 0.6, y + facing * 0.33, 6.2], [1.4, 0.06, 2.4], glass);
  B.box([x + 1.45, y + facing * 0.4, 4.1], [0.5, 0.2, 0.18], plate);
  B.box([x, y + facing * 0.15, 9.6], [2.2, 0.12, 0.8], plate);                    // room sign
}

export function build(rng, look) {
  const lights = look.lights ?? 1.0;
  const night = !!look.night;
  const floor = checkerMat('hall_floor', '#f3ead6', '#a9bfdc', 3.0, 0.16);
  plane('hall_floor', -HX - 30, -WY - 40, HX + 30, WY + 40, 0.0, floor);        // runs past the cut walls
  const cream = mat('wall_upper', '#f6efe0', 0.75);
  const paintS = mat('wall_lower_s', '#4f9fdc', 0.6), paintN = mat('wall_lower_n', '#3fc0a8', 0.6);
  const trim = mat('trim', '#ffffff', 0.5);
  const lockS = mat('locker_s', '#2f6fe0', 0.38), doorS = mat('locker_s_door', '#3b7cf0', 0.32);
  const lockN = mat('locker_n', '#13a594', 0.38), doorN = mat('locker_n_door', '#19b8a5', 0.32);
  const dark = mat('locker_dark', '#1d2433', 0.6), metal = mat('metal', '#c9ced8', 0.25);
  const wood = mat('door_wood', '#b9773f', 0.55);
  const plate = setLayer(mat('plate', '#2c3442', 0.5), 1);    // room signs sit over the posters above the doors
  const glass = emitMat('door_glass', '#bfe2ff', night ? 0.15 : 0.9);
  const cork = mat('cork', '#d29a5c', 0.85), red = mat('alarm_red', '#e23a32', 0.4);
  const pcols = posterMats('poster', ['#ff6f3c', '#ffc93c', '#ff4f8b', '#7b5cff', '#2ec4ff', '#5bd16a', '#ffffff'], 0.6);
  const paper = posterMats('paper', ['#fff3b0', '#ffd1e8', '#c9f2ff', '#d8ffcf', '#ffffff'], 0.8);
  // Notes on the cork boards overlap in one plane (the original positions). Each colour sits on a decal level (0.5 apart) so
  // that no two colours whose notes overlap share one: south board 0, 2, 3 overlap; north board 1 with 0 and 4.
  // These follow where rng(7)'s sequence puts the notes: if the rng calls before them change, check the levels again
  // (the flicker test on school_hall then fails if two overlapping colours share a level).
  [0.5, 1, 1, 1.5, 0.5].forEach((n, i) => setLayer(paper[i], n));
  const bin = mat('bin', '#4a5568', 0.5), binLid = mat('bin_lid', '#2b3240', 0.5);

  // the two long walls: south (y = -9, facing +y) and north (y = +9, facing -y)
  const groups = {};
  const sides = { s: [-WY, 1, paintS, lockS, doorS], n: [WY, -1, paintN, lockN, doorN] };
  for (const [side, [y, f, paint, lb, ld]] of Object.entries(sides)) {
    const B = new Batch('wall_' + side);
    B.box([0, y - f * 0.25, 2.75], [2 * HX, 0.5, 5.5], paint);                   // painted lower wall
    B.box([0, y - f * 0.25, 5.5 + (HH - 5.5) / 2], [2 * HX, 0.5, HH - 5.5], cream);
    B.box([0, y + f * 0.02, 5.5], [2 * HX, 0.25, 0.35], trim);
    B.box([0, y + f * 0.02, 0.2], [2 * HX, 0.12, 0.4], dark);                    // skirting
    // gaps in the locker run: doors and features; lockers and posters fill the rest
    const doors = side === 's' ? [-40.0, -12.0, 22.0, 48.0] : [-28.0, 6.0, 34.0];
    const features = side === 's'
      ? [[9.0, 16.0, 'board'], [-56.0, -51.0, 'fountain']]
      : [[-8.0, 0.0, 'trophy'], [18.0, 24.0, 'board'], [50.0, 55.0, 'vending']];
    const gaps = [...doors.map((d) => [d - 3.2, d + 3.2, 'door']), ...features].sort((a, b) => a[0] - b[0]);
    let x = -HX + 2.0;
    for (const [g0, g1, kind] of [...gaps, [HX - 2.0, HX, 'end']]) {
      if (g0 - x > 2.0) {
        lockers(B, x, g0 - 0.3, y, f, lb, ld, dark, metal);
        posters(B, rng, x, g0, y, 7.9, 11.4, f, pcols);
      }
      const mid = (g0 + g1) / 2;
      if (kind === 'door') {
        door(B, mid, y, f, wood, trim, glass, plate);
      } else if (kind === 'board') {                                              // cork notice board
        B.box([mid, y + f * 0.1, 5.2], [g1 - g0 - 0.6, 0.2, 4.4], trim);
        B.box([mid, y + f * 0.2, 5.2], [g1 - g0 - 1.0, 0.12, 4.0], cork);
        for (let k = 0; k < 9; k++) {
          B.box([mid + rng.uniform(-2.4, 2.4), y + f * 0.3, 5.2 + rng.uniform(-1.4, 1.4)],
            [rng.uniform(0.7, 1.2), 0.04, rng.uniform(0.8, 1.3)], rng.choice(paper));
        }
        posters(B, rng, g0, g1, y, 8.2, 11.4, f, pcols, [4, 5]);
      } else if (kind === 'fountain') {
        B.box([mid, y + f * 0.7, 3.0], [2.6, 1.4, 0.8], metal);
        B.box([mid, y + f * 0.4, 1.4], [1.2, 0.8, 2.6], metal);
        posters(B, rng, g0, g1, y, 6.5, 11.0, f, pcols, [4, 5]);
      } else if (kind === 'trophy') {                                             // trophy case shelves
        B.box([mid, y + f * 0.9, 1.6], [g1 - g0, 1.8, 3.2], wood);
        B.box([mid, y + f * 0.9, 6.0], [g1 - g0, 1.8, 0.25], wood);
        B.box([mid, y + f * 0.9, 8.6], [g1 - g0, 1.8, 0.3], wood);
        B.box([mid, y + f * 0.9, 4.5], [g1 - g0 - 0.2, 1.6, 0.15], metal);
        posters(B, rng, g0, g1, y, 9.2, 11.6, f, pcols, [4, 5]);
      }
      x = g1 + 0.3;
    }
    const objs = B.build();
    // models and props mounted on this wall
    if (side === 's') {
      // the alarm bell hangs over a poster: its parts go on the poster's layer too
      objs.push(placeProp('alarm', [-17.0, y + 0.3, 8.6], { yaw: 90, scale: 1.2, layer: 1 }));
      for (const bx of [-46.0, 16.8, 54.0]) {
        const bb = new Batch('bin');
        bb.box([bx, y + 1.0, 1.4], [1.6, 1.6, 2.8], bin);
        bb.box([bx, y + 1.0, 2.85], [1.7, 1.7, 0.15], binLid);
        objs.push(...bb.build());
      }
      objs.push(box('alarm_box', [-17.0, y + 0.3, 4.6], [0.8, 0.4, 1.1], red, 0, 0.03));
      objs.push(box('clock_face', [-12.0, y + 0.12, 10.6], [1.6, 0.12, 1.6], mat('clock', '#ffffff', 0.4), 0, 0.3));
    } else {
      objs.push(placeProp('vending', [52.5, y - 2.2, 0.0], { yaw: 180 }));
      [-6.5, -4.0, -1.5].forEach((tx, k) => {
        objs.push(placeProp(k % 2 ? 'trophy' : 'trophy2', [tx, y - 0.9, 6.15], { yaw: 180, scale: 0.55 }));
      });
      const caseGlass = mat('case_glass', '#dff3ff', 0.05);                     // Blender: alpha 0.15, blended
      caseGlass.transparent = true;
      caseGlass.opacity = 0.15;
      caseGlass.depthWrite = false;
      objs.push(box('case_glass', [-4.0, y - 1.82, 7.3], [8.0, 0.06, 2.6], caseGlass, 0, 0));
    }
    groups[side] = objs;
  }
  // cut at the locker fronts (a camera inside the locker depth would otherwise see a wall of locker)
  cutaway(groups.s, [0, -WY + 1.6, 0], [0, 1, 0]);
  cutaway(groups.n, [0, WY - 1.6, 0], [0, -1, 0]);

  // end walls: blue double doors with daylight windows, side windows, EXIT sign
  const win = emitMat('end_window', night ? '#24346e' : '#cfeaff', night ? 0.5 : 1.6);
  const exitSign = emitMat('exit', '#ff3030', 3.0);
  const blueDoor = mat('end_door', '#3a6fd8', 0.45), endWall = mat('end_wall', '#f6efe0', 0.75);
  for (const sgn of [-1, 1]) {
    const B = new Batch('end');
    const xw = sgn * HX;
    B.box([xw + sgn * 0.25, 0, HH / 2], [0.5, 2 * WY, HH], endWall);
    for (const k of [-1, 1]) {
      B.box([xw - sgn * 0.15, k * 2.1, 4.3], [0.2, 4.0, 8.6], blueDoor);
      B.box([xw - sgn * 0.3, k * 2.1, 5.8], [0.1, 2.6, 4.0], win);
    }
    for (const k of [-1, 1]) B.box([xw - sgn * 0.12, k * 6.3, 7.0], [0.15, 3.2, 5.0], win);
    B.box([xw - sgn * 0.3, 0, 9.8], [0.2, 2.6, 0.9], exitSign);
    cutaway(B.build(), [xw, 0, 0], [-sgn, 0, 0]);
    if (night) point([xw - sgn * 1.5, 0, 9.5], '#ff4040', 120.0);             // red glow from the EXIT sign
  }

  // ceiling: tiles with a grid, glowing light panels, and an area light under each panel
  const C = new Batch('ceiling');
  C.box([0, 0, HH + 0.2], [2 * HX + 60, 2 * WY + 80, 0.4], mat('ceiling', '#f4f4f6', 0.8));
  const grid = mat('grid', '#d9dbe2', 0.8);
  for (let gx = -10; gx <= 10; gx += 2) {
    for (const gy of [-6.0, -3.0, 0.0, 3.0, 6.0]) C.box([gx * 6.0 + 3.0, gy, HH - 0.02], [0.08, 18.0, 0.04], grid);
  }
  const panel = emitMat('panel', '#fffaf0', lights > 0.2 ? 3.5 * lights : 0.25);
  for (let k = -5; k <= 5; k++) C.box([k * 11.5, 0.0, HH - 0.05], [7.0, 2.2, 0.1], panel);
  cutaway(C.build(false), [0, 0, HH], [0, 0, -1]);
  for (let k = -5; k <= 5; k++) {
    areaLight([k * 11.5, 0.0, HH - 0.3], [7.0, 2.2], 900.0 * lights, '#fff4e6', Math.abs(k) <= 2);
  }

  fillLight(0.35 * lights);
  if (night) {
    // moonlight through the end windows: Blender rot (0, +-90, 0) turns the light's -z toward the hall centre.
    for (const sgn of [-1, 1]) {
      const L = areaLight([sgn * (HX - 2.0), 0.0, 6.0], [2 * WY, HH], 600.0, '#7f97ff', false);
      L.rotation.set(0, sgn * Math.PI / 2, 0, 'ZYX');                          // Blender XYZ euler
    }
  }
}
