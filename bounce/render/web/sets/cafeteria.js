// cafeteria: a school lunch room. Ported number for number from the original bounce/render/sets_school.py cafeteria. 64 x 32
// studs, 13 high; serving counter along the back wall (y = -16). Every wall and the ceiling is a cutaway group.
import * as THREE from 'three';
import { Batch, mat, emitMat, box, plane, checkerMat, areaLight, fillLight, cutaway, ctx } from '../kit.js';
import { placeProp, posters, posterMats } from './common.js';

export function build(rng, look) {
  const lights = look.lights ?? 1.0;
  const [X0, X1, Y0, Y1, H] = [-32.0, 32.0, -16.0, 16.0, 13.0];
  plane('caf_floor', X0 - 30, Y0 - 30, X1 + 30, Y1 + 30, 0.0, checkerMat('caf_floor', '#f6efe2', '#f2b880', 4.0, 0.2));
  const cream = mat('caf_upper', '#fff4e2', 0.75), band = mat('caf_band', '#ff9a3c', 0.6);
  const trim = mat('trim', '#ffffff', 0.5), steel = mat('steel', '#cdd3dc', 0.22);
  const teal = mat('counter_front', '#22b3a4', 0.45);
  const win = emitMat('caf_window', '#cfeaff', 1.6);
  const pcols = posterMats('cposter', ['#ff5d5d', '#ffd23c', '#4fc3ff', '#7ee081', '#b48cff', '#ffffff'], 0.6);

  function wall(name, [cx, cy], [sx, sy], p, n, extra) {
    const B = new Batch(name);
    B.box([cx, cy, 2.6], [sx, sy, 5.2], band);
    B.box([cx, cy, 5.2 + (H - 5.2) / 2], [sx, sy, H - 5.2], cream);
    if (extra) extra(B);
    cutaway(B.build(), p, n);
  }
  const back = (B) => {                                   // serving line wall (y = Y0): kitchen pass, menu board
    B.box([4.0, Y0 + 0.3, 6.0], [24.0, 0.3, 4.0], mat('kitchen', '#e8ecf2', 0.3));
    for (let k = 0; k < 4; k++) B.box([-6.0 + k * 6.5, Y0 + 0.6, 6.4], [5.6, 0.6, 0.15], steel);
    B.box([4.0, Y0 + 0.35, 10.2], [16.0, 0.3, 3.6], mat('menu', '#1f4d3a', 0.7));
    B.box([4.0, Y0 + 0.3, 10.2], [16.6, 0.25, 4.2], mat('menu_frame', '#8a5a33', 0.6));
    for (let k = 0; k < 4; k++) B.box([-1.0 + k * 3.4, Y0 + 0.55, 9.4], [2.6, 0.05, 0.25], rng.choice(pcols));
    posters(B, rng, -30.0, -10.0, Y0 + 0.15, 6.5, 11.5, 1, pcols, [5, 7]);
    posters(B, rng, 15.0, 30.0, Y0 + 0.15, 6.5, 11.5, 1, pcols, [5, 7]);
  };
  const sideWindows = (x, f) => (B) => {
    for (let k = 0; k < 4; k++) {
      const yy = Y0 + 5.0 + k * 7.5;
      B.box([x + f * 0.2, yy, 7.2], [0.1, 5.0, 5.0], win);
      B.box([x + f * 0.25, yy, 4.5], [0.6, 5.6, 0.3], trim);
    }
  };
  wall('caf_back', [0, Y0 - 0.25], [X1 - X0, 0.5], [0, Y0, 0], [0, 1, 0], back);
  wall('caf_front', [0, Y1 + 0.25], [X1 - X0, 0.5], [0, Y1, 0], [0, -1, 0],
    (B) => posters(B, rng, X0 + 2, X1 - 2, Y1 - 0.15, 6.5, 11.5, -1, pcols, [6, 9]));
  wall('caf_left', [X0 - 0.25, 0], [0.5, Y1 - Y0], [X0, 0, 0], [1, 0, 0], sideWindows(X0, 1));
  wall('caf_right', [X1 + 0.25, 0], [0.5, Y1 - Y0], [X1, 0, 0], [-1, 0, 0], sideWindows(X1, -1));

  // serving counter (front face at y = -5.0), sneeze guard, food pans
  const B = new Batch('counter');
  B.box([4.0, -5.8, 1.6], [20.0, 1.6, 3.2], teal);
  B.box([4.0, -5.8, 3.3], [20.6, 1.9, 0.2], steel);
  B.box([4.0, -6.1, 4.6], [19.0, 0.06, 0.08], steel);
  B.box([4.0, -5.0, 0.15], [20.0, 0.1, 0.3], mat('counter_kick', '#1b6f67', 0.5));
  const foods = ['#ffb43c', '#69c45a', '#c9774a', '#ffe066', '#ff6b5d', '#f4f0e6'].map((c, i) => mat('food' + i, c, 0.5));
  for (let k = 0; k < 8; k++) {
    B.box([-4.5 + k * 2.3, -5.9, 3.45], [2.0, 1.2, 0.12], steel);
    B.box([-4.5 + k * 2.3, -5.9, 3.55], [1.8, 1.0, 0.12], foods[k % foods.length]);
  }
  for (let k = 0; k < 5; k++) B.box([-5.0 + k * 0.4, -5.1, 3.5 + k * 0.05], [2.4, 1.6, 0.05], mat('tray_c', '#ff7a59', 0.5));
  cutaway(B.build(), [0, -6.7, 0], [0, 1, 0]);
  const gl = mat('guard', '#e8f6ff', 0.05);                // Blender: alpha 0.18, blended
  gl.transparent = true;
  gl.opacity = 0.18;
  gl.depthWrite = false;
  cutaway([box('guard', [4.0, -6.2, 5.0], [19.0, 0.05, 1.8], gl, 0, 0)], [0, -6.7, 0], [0, 1, 0]);

  // tables with trays, bins, vending machines
  for (const ty of [5.0, 11.5]) {
    for (const tx of [-21.5, 21.5]) {
      const grp = [placeProp('caf_table', [tx, ty, 0.0])];
      for (let k = 0; k < 3; k++) {
        const px = tx + rng.uniform(-5.5, 5.5), py = ty + rng.choice([-1.2, 1.2]);
        grp.push(placeProp('tray', [px, py, 3.15], { yaw: rng.uniform(-10, 10), scale: 1.1, shadows: false }));
        const bx = new Batch('lunch');
        bx.box([px - 0.3, py, 3.35], [0.6, 0.6, 0.3], rng.choice(foods));
        bx.box([px + 0.45, py + 0.2, 3.45], [0.35, 0.35, 0.5], rng.choice(pcols));
        grp.push(...bx.build(false));
      }
      const og = new THREE.Group();                        // the original occluder(grp): table, trays and food are ONE occluder
      og.name = 'caf_table_group';
      ctx.scene.add(og);
      og.add(...grp);
      ctx.occluders.push(og);                              // hidden per shot when between camera and subject
    }
  }
  [[-28.0, '#3b82f6'], [-25.5, '#22c55e'], [27.5, '#3b82f6']].forEach(([bx, c], k) => {
    const bb = new Batch('bins');
    bb.box([bx, 14.3, 1.6], [2.0, 2.0, 3.2], mat('cbin' + k, c, 0.45));
    bb.build();
  });
  placeProp('vending', [22.0, 14.5, 0.0], { yaw: 180, occ: true });
  placeProp('vending', [18.5, 14.5, 0.0], { yaw: 180, occ: true });

  // ceiling: light panels with an area light under each
  const C = new Batch('caf_ceiling');
  C.box([0, 0, H + 0.2], [X1 - X0 + 60, Y1 - Y0 + 60, 0.4], mat('ceiling', '#f4f4f6', 0.8));
  const panel = emitMat('panel', '#fffaf0', 3.5 * lights);
  for (const gx of [-21.0, -7.0, 7.0, 21.0]) for (const gy of [-8.0, 2.0, 11.0]) C.box([gx, gy, H - 0.05], [6.0, 2.2, 0.1], panel);
  cutaway(C.build(false), [0, 0, H], [0, 0, -1]);
  for (const gx of [-21.0, -7.0, 7.0, 21.0]) {
    for (const gy of [-8.0, 2.0, 11.0]) areaLight([gx, gy, H - 0.3], [6.0, 2.2], 700.0 * lights, '#fff4e6', Math.abs(gx) < 10 && gy < 5);
  }
  fillLight(0.35 * lights);
}
