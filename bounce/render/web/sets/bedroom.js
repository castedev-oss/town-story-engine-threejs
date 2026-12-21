// bedroom: a kid's room with a real mirror. Ported number for number from the original bounce/render/sets_school.py bedroom.
// 24 x 20 studs, 10 high. The mirror is a planar reflector (kit.js mirror, drawn by bounce.js makeMirrors).
import { Batch, mat, emitMat, plane, areaLight, fillLight, point, cutaway, mirror } from '../kit.js';
import { placeProp, posters, posterMats } from './common.js';
import { noiseMat } from './outdoor.js';

export function build(rng, look) {
  const lights = look.lights ?? 1.0;
  const [X, Y, H] = [12.0, 10.0, 10.0];
  plane('room_floor', -X - 20, -Y - 20, X + 20, Y + 20, 0.0,
    noiseMat('planks', '#c98f58', '#b77c48', { scale: 6.0, rough: 0.5, bump: 0.1, detail: 2 }));
  const wallm = mat('room_wall', '#bfe6dc', 0.8), stripe = mat('room_stripe', '#ffd166', 0.6);
  const trim = mat('trim', '#ffffff', 0.5);
  const pcols = posterMats('rposter', ['#ff6f59', '#4361ee', '#ffd23f', '#7b2cbf', '#06d6a0', '#ffffff'], 0.6);

  function wall(name, c, size, p, n, extra) {
    const B = new Batch(name);
    B.box([c[0], c[1], H / 2], [size[0], size[1], H], wallm);
    B.box([c[0], c[1], 3.4], [size[0] + 0.02, size[1] + 0.02, 0.5], stripe);
    B.box([c[0], c[1], 0.25], [size[0] + 0.04, size[1] + 0.04, 0.5], trim);
    const objs = B.build();
    if (extra) objs.push(...extra());
    cutaway(objs, p, n);
  }
  const back = () => {                                    // y = -Y: mirror (centre), window (right), posters
    const out = [mirror([0.0, -Y + 0.46, 4.6], 3.6, 7.2)];
    const fr = new Batch('mirror_frame');
    fr.box([0.0, -Y + 0.25, 4.6], [4.2, 0.3, 7.8], mat('frame_wood', '#8a5a33', 0.5));
    out.push(...fr.build());
    const wb = new Batch('window');
    const curtain = mat('curtain', '#ff5d73', 0.8);
    wb.box([7.0, -Y + 0.3, 5.6], [5.0, 0.1, 4.4], emitMat('bedroom_sky', '#bfe6ff', 1.8));
    wb.box([7.0, -Y + 0.35, 5.6], [5.4, 0.2, 0.25], trim);
    wb.box([7.0, -Y + 0.35, 5.6], [0.25, 0.2, 4.8], trim);
    wb.box([4.1, -Y + 0.5, 5.4], [1.0, 0.4, 6.0], curtain);
    wb.box([9.9, -Y + 0.5, 5.4], [1.0, 0.4, 6.0], curtain);
    posters(wb, rng, -10.5, -3.0, -Y + 0.1, 4.2, 8.8, 1, pcols, [3.4, 4.0]);
    out.push(...wb.build());
    return out;
  };
  const left = () => {                                    // x = -X: bed
    const bb = new Batch('bed');
    bb.box([-X + 3.4, -3.0, 0.9], [6.4, 10.5, 1.8], mat('bed_frame', '#8a5a33', 0.6));
    bb.box([-X + 3.4, -3.0, 2.1], [6.0, 10.0, 0.8], mat('mattress', '#ffffff', 0.7));
    bb.box([-X + 3.4, -1.6, 2.6], [6.2, 7.4, 0.3], mat('blanket', '#3f7be0', 0.75));
    bb.box([-X + 3.4, -7.0, 2.8], [4.0, 1.6, 0.8], mat('pillow', '#fff8e6', 0.8));
    bb.box([-X + 0.4, -3.0, 2.8], [0.5, 10.6, 5.6], mat('headboard', '#8a5a33', 0.6));
    for (let k = 0; k < 3; k++) bb.box([-X + 0.1, 3.0 + k * 2.6, 7.0], [0.08, 2.0, 2.6], rng.choice(pcols));
    return bb.build();
  };
  const right = () => {                                   // x = +X: desk, shelf, lamp
    const out = [placeProp('bookshelf', [X - 1.4, -6.5, 0.0], { yaw: -90, scale: 0.9 })];
    const db = new Batch('desk');
    const wood = mat('desk_wood', '#e0a868', 0.5);
    db.box([X - 1.8, 2.5, 3.0], [3.2, 6.0, 0.3], wood);
    for (const dy of [-0.3, 5.3]) db.box([X - 1.8, dy, 1.45], [3.0, 0.3, 2.9], wood);
    db.box([X - 1.6, 1.0, 3.9], [1.2, 1.6, 1.4], mat('monitor', '#202631', 0.4));
    db.box([X - 2.0, 1.0, 3.9], [0.05, 1.4, 1.1], emitMat('screen', '#5ec8ff', 1.2));
    db.box([X - 1.8, 4.3, 3.5], [0.6, 0.6, 0.7], mat('lamp', '#ffcf4d', 0.5));
    for (let k = 0; k < 3; k++) db.box([X - 0.1, -1.0 + k * 3.0, 7.0], [0.08, 2.2, 2.8], rng.choice(pcols));
    out.push(...db.build());
    point([X - 1.8, 4.3, 4.6], '#ffcf8a', 120.0);
    return out;
  };
  const front = () => {                                   // y = +Y: door, posters, hamper (seen in the mirror)
    const fb = new Batch('room_front_dressing');
    fb.box([-6.0, Y - 0.15, 4.0], [4.6, 0.3, 8.2], trim);
    fb.box([-6.0, Y - 0.3, 3.9], [3.8, 0.2, 7.8], mat('room_door', '#f2f2ee', 0.5));
    fb.box([-4.7, Y - 0.45, 3.8], [0.25, 0.2, 0.25], mat('knob', '#d4a017', 0.3));
    posters(fb, rng, -2.0, 10.5, Y - 0.1, 4.2, 8.8, -1, pcols, [3.2, 4.0]);
    fb.box([8.0, Y - 1.5, 1.2], [2.2, 2.2, 2.4], mat('hamper', '#7bdff2', 0.7));
    return fb.build();
  };
  wall('room_back', [0, -Y - 0.25], [2 * X, 0.5], [0, -Y, 0], [0, 1, 0], back);
  wall('room_front', [0, Y + 0.25], [2 * X, 0.5], [0, Y, 0], [0, -1, 0], front);
  wall('room_left', [-X - 0.25, 0], [0.5, 2 * Y], [-X, 0, 0], [1, 0, 0], left);
  wall('room_right', [X + 0.25, 0], [0.5, 2 * Y], [X, 0, 0], [-1, 0, 0], right);

  const rb = new Batch('rug');
  rb.cone([0.0, -2.0, 0.0], 4.6, 4.6, 0.06, mat('rug', '#ff8fab', 0.95), 28);
  rb.cone([0.0, -2.0, 0.0], 3.0, 3.0, 0.08, mat('rug2', '#ffd6e0', 0.95), 28);
  rb.build(false);
  const bb = new Batch('beanbag');                        // the beanbag Leo saves for his best friend (cold_turkey)
  const bean = mat('beanbag', '#f2c230', 0.85);
  bb.cone([-5.2, 2.0, 0.0], 1.6, 1.3, 1.1, bean, 14);
  bb.cone([-5.2, 2.0, 1.1], 1.3, 0.5, 0.6, bean, 14);
  bb.build();
  const tb = new Batch('toys');
  tb.box([5.5, 6.5, 1.0], [3.0, 2.0, 2.0], mat('toybox', '#ef476f', 0.6));
  tb.box([5.5, 6.5, 2.05], [3.1, 2.1, 0.15], mat('toybox_lid', '#ffd166', 0.6));
  tb.cone([3.2, 6.8, 0.0], 0.8, 0.8, 1.6, mat('ball', '#06d6a0', 0.5), 12);
  tb.build();
  const C = new Batch('room_ceiling');
  C.box([0, 0, H + 0.2], [2 * X + 40, 2 * Y + 40, 0.4], mat('ceiling', '#fbfbfb', 0.8));
  C.cone([0.0, 0.0, H - 0.25], 1.6, 1.4, 0.25, emitMat('ceil_lamp', '#fff7e8', 2.5), 20);
  cutaway(C.build(false), [0, 0, H], [0, 0, -1]);
  areaLight([0.0, 0.0, H - 0.4], [5.0, 5.0], 900.0 * lights, '#fff1e0', true);
  const L = areaLight([7.0, -Y + 1.0, 5.6], [5.0, 4.4], 500.0 * lights, '#d9efff', false);
  L.rotation.x = Math.PI / 2;                              // Blender rot (90, 0, 0): the window light shines into the room (+y)
  fillLight(0.35 * lights);
}
