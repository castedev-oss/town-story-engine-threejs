// Animals for a story, drawn from the same cut plates as the armor (Smith, armor.js): a dragon, a horse, a pigeon.
// They are creature styles (creatures.js), placed with "turkeys" in plan.json and facing +y at yaw 0, feet on z = 0.
// A group named "bugwing..." with userData.side is a wing: sceneProps.js beats it "flap" times a second.
//   dragon        about 16 studs long and 11 tall; style "dragon:fire" breathes a cone of flame
//   horse         about 6 studs long and 6.5 tall
//   pigeon        about 2 studs long
//   cloud         a small cloud with a face, 5 studs wide; "cloud:hurt" has crossed-out eyes and a black eye patch
import * as THREE from 'three';
import { Smith } from './armor.js';

const D2R = Math.PI / 180;

function wing(root, name, side, loc) {
  const g = new THREE.Group();
  g.name = 'bugwing_' + name;
  g.userData.side = side;
  g.position.set(...loc);
  root.add(g);
  return g;
}

export function dragon(root, arg = '') {
  const s = new Smith();
  s.box([3.4, 5.2, 3.2], [0, 0, 3.7], 'scale', [6, 0, 0], 0.7);                                  // body
  s.box([2.6, 4.8, 0.7], [0, 0.35, 2.25], 'belly', [6, 0, 0], 0.25);
  for (let i = 0; i < 4; i++) s.box([2.7 - 0.12 * i, 0.5, 0.62], [0, 2.45 + 0.16 * i, 2.7 + 0.75 * i], 'belly', [28, 0, 0], 0.18);
  const neck = [[2.5, 4.9, 2.4], [3.4, 6.1, 2.15], [4.0, 7.35, 1.95], [4.5, 8.5, 1.85]];          // y, z, width
  neck.forEach(([y, z, w], i) => {
    s.box([w, 1.7, 1.7], [0, y, z], 'scale', [35 - 9 * i, 0, 0], 0.4);
    s.box([w * 0.72, 0.5, 1.2], [0, y + 0.75, z - 0.12], 'belly', [35 - 9 * i, 0, 0], 0.15);
  });
  const tail = [[-3.0, 3.1, 2.4], [-4.7, 2.4, 1.9], [-6.3, 1.7, 1.45], [-7.8, 1.3, 1.05], [-9.1, 1.4, 0.75]];
  tail.forEach(([y, z, w], i) => s.box([w, 2.0, w], [0, y, z], 'scale', [[22, 24, 18, 4, -12][i], 0, 0], w * 0.2));
  s.facet([[-0.2, -0.7], [-1.1, 0.5], [0, 2.0], [1.1, 0.5], [0.2, -0.7]], [0, 0.5], 0.35, 'scale_dark', [0, -9.9, 1.75], [104, 0, 0], 0.12);
  // back spikes, from the head down to the tail
  const spine = [[3.75, 9.3, 0.75], [3.0, 8.2, 0.8], [2.2, 7.0, 0.95], [1.2, 6.0, 1.15], [-0.2, 5.7, 1.3], [-1.6, 5.5, 1.2], [-3.1, 4.6, 1.0], [-4.7, 3.6, 0.85], [-6.3, 2.6, 0.7], [-7.8, 2.0, 0.55]];
  for (const [y, z, h] of spine) s.cyl(h * 0.42, 0.02, h * 1.25, [0, y, z + h * 0.3], 'horn', [28, 0, 0], 4, [0.45, 1, 1]);
  // head: skull, snout, open jaw, teeth, nostrils, brows, horns
  s.box([2.7, 2.5, 1.9], [0, 5.2, 9.9], 'scale', [0, 0, 0], 0.45);
  s.box([2.0, 2.5, 1.0], [0, 7.2, 9.85], 'scale', [-5, 0, 0], 0.32);
  s.box([1.75, 2.9, 0.55], [0, 6.75, 8.55], 'scale_dark', [-17, 0, 0], 0.2);
  s.box([1.45, 2.4, 0.2], [0, 6.7, 8.88], 'mouth', [-17, 0, 0], 0.05);
  s.box([1.5, 2.2, 0.2], [0, 7.0, 9.3], 'mouth', [-5, 0, 0], 0.05);
  s.box([0.6, 1.7, 0.16], [0, 6.9, 8.98], 'cloth_red', [-15, 0, 0], 0.07);
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      s.cyl(0.17, 0.01, 0.5 - 0.05 * i, [sx * 0.8, 8.15 - 0.55 * i, 9.2 + 0.04 * i], 'white', [180, 0, 0], 5);
      s.cyl(0.15, 0.01, 0.4, [sx * 0.66, 7.75 - 0.55 * i, 8.85 + 0.12 - 0.15 * (1 - i)], 'white', [0, 0, 0], 5);
    }
    s.ball(0.2, [sx * 0.55, 8.4, 10.25], 'scale_dark', [1, 1, 0.8], 8);
    s.ball(0.42, [sx * 0.98, 6.35, 10.35], 'eye', [0.75, 0.6, 1], 12);
    s.box([0.16, 0.16, 0.62], [sx * 1.05, 6.6, 10.33], 'pupil', [0, 0, 0], 0.05);
    s.box([1.15, 0.55, 0.36], [sx * 0.95, 6.35, 10.86], 'scale_dark', [0, sx * 24, 0], 0.12);
    s.cyl(0.42, 0.26, 1.5, [sx * 0.95, 4.4, 11.25], 'horn', [38, sx * 14, 0], 8);                 // horns in two bends
    s.cyl(0.26, 0.02, 1.7, [sx * 1.25, 3.3, 12.35], 'horn', [58, sx * 10, 0], 8);
    s.facet([[0, -0.6], [1.3, -0.2], [0.5, 0.15], [1.2, 0.75], [0, 0.6]].map(([x, z]) => [sx * x, z]), [sx * 0.4, 0], 0.18, 'membrane', [sx * 1.3, 4.7, 9.7], [0, 0, sx * -25]);
    // legs: haunch, shin, foot with claws
    for (const y of [1.7, -1.6]) {
      const b = y < 0 ? 1.15 : 0.9;
      s.box([1.2 * b, 1.9 * b, 2.1 * b], [sx * 1.85, y, 2.7], 'scale', [y < 0 ? -12 : 10, 0, 0], 0.4);
      s.box([0.95, 1.0, 1.7], [sx * 1.95, y + 0.25, 1.2], 'scale', [0, 0, 0], 0.25);
      s.box([1.35, 1.9, 0.65], [sx * 1.95, y + 0.6, 0.33], 'scale_dark', [0, 0, 0], 0.2);
      for (const dx of [-0.42, 0, 0.42]) s.cyl(0.2, 0.01, 0.6, [sx * 1.95 + dx, y + 1.75, 0.22], 'horn', [-90, 0, 0], 5);
    }
    // wing: an arm with three finger bones and a scalloped skin between them, on its own hinge
    const g = wing(root, sx < 0 ? 'l' : 'r', sx, [sx * 1.4, 0.6, 5.0]);
    const w = new Smith();
    const tips = [[3.6, 3.0], [9.2, 3.4], [9.4, -0.6], [7.2, -3.9], [3.6, -4.8], [0.2, -3.2]];     // wrist, fingers, body
    const bone = (ax, ay, bx, by, r) => {
      const len = Math.hypot(bx - ax, by - ay), a = Math.atan2(by - ay, bx - ax) / D2R;
      w.box([len, r, r], [sx * (ax + bx) / 2, (ay + by) / 2, 0.04], 'scale_dark', [0, 0, sx * a], r * 0.3);
    };
    bone(0, 0, 3.6, 3.0, 0.6);
    for (const [x, y] of tips.slice(1, 5)) bone(3.6, 3.0, x, y, 0.3);
    const p = [], W = tips[0];
    const tri = (a, b, c) => p.push(sx * a[0], a[1], 0, sx * b[0], b[1], 0, sx * c[0], c[1], 0);
    for (let i = 1; i + 1 < tips.length; i++) {
      const a = tips[i], b = tips[i + 1], m = [(a[0] + b[0]) / 2 * 0.86 + W[0] * 0.14, (a[1] + b[1]) / 2 * 0.86 + W[1] * 0.14];
      tri(W, a, m); tri(W, m, b);
    }
    tri(W, tips[5], [0, 0]);
    const skin = new THREE.BufferGeometry();
    skin.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    w.add(skin, 'membrane');
    w.cyl(0.2, 0.01, 0.9, [sx * 3.7, 3.5, 0.2], 'horn', [-60, 0, 0], 5);
    w.build(g, 'dragon_wing');
  }
  if (arg === 'fire') {
    for (let i = 0; i < 9; i++) {
      const t = i / 8, r = 0.45 + 1.7 * t;
      s.ball(r, [Math.sin(i * 2.4) * 0.5 * t, 8.9 + 7.5 * t, 8.9 - 2.6 * t + Math.cos(i * 1.9) * 0.4 * t], 'fire', [1, 1.25, 1], 9);
      s.ball(r * 0.6, [Math.sin(i * 1.7) * 0.7 * t, 9.2 + 7.7 * t, 9.35 - 2.2 * t], 'star', [1, 1.2, 1], 8);
    }
  }
  s.build(root, 'dragon');
}

export function horse(root) {
  const s = new Smith();
  s.box([1.7, 3.8, 1.8], [0, 0, 3.4], 'horse', [0, 0, 0], 0.4);
  s.box([1.1, 1.5, 2.6], [0, 1.9, 4.8], 'horse', [-28, 0, 0], 0.3);                               // neck
  s.box([1.05, 1.2, 1.25], [0, 2.7, 6.0], 'horse', [0, 0, 0], 0.25);                              // head
  s.box([0.8, 1.5, 0.85], [0, 3.7, 5.65], 'horse', [-14, 0, 0], 0.22);
  s.box([0.86, 0.5, 0.8], [0, 4.35, 5.45], 'horn', [-14, 0, 0], 0.18);                            // pale muzzle
  s.box([0.36, 0.07, 1.4], [0, 3.42, 6.12], 'white', [-104, 0, 0], 0.03);                         // blaze
  for (let i = 0; i < 6; i++) s.box([0.4, 0.75, 0.85], [0, 2.0 - 0.27 * i, 6.55 - 0.42 * i], 'horse_dark', [-30, 0, 0], 0.14);   // mane
  for (let i = 0; i < 4; i++) s.box([0.55 - 0.05 * i, 0.55, 0.95], [0, -2.0 - 0.2 * i, 3.9 - 0.6 * i], 'horse_dark', [-18, 0, 0], 0.16);  // tail
  s.box([1.85, 1.6, 0.25], [0, -0.1, 4.35], 'cloth_blue', [0, 0, 0], 0.08);                       // saddle and blanket
  for (const sx of [-1, 1]) s.box([0.12, 1.6, 1.3], [sx * 0.92, -0.1, 3.8], 'cloth_blue', [0, 0, 0], 0.04);
  s.box([1.1, 1.2, 0.35], [0, -0.1, 4.6], 'leather', [0, 0, 0], 0.12);
  for (const sx of [-1, 1]) {
    s.box([0.28, 0.25, 0.6], [sx * 0.33, 2.5, 6.85], 'horse', [0, sx * 10, 0], 0.08);             // ears
    s.ball(0.24, [sx * 0.5, 3.05, 6.2], 'white', [0.5, 1, 1.1], 10);
    s.ball(0.13, [sx * 0.6, 3.12, 6.18], 'pupil', [0.5, 1, 1], 8);
    s.ball(0.07, [sx * 0.33, 4.55, 5.6], 'pupil', [1, 0.6, 1], 6);
    for (const y of [1.35, -1.4]) {
      s.box([0.6, 0.7, 1.4], [sx * 0.55, y, 2.1], 'horse', [0, 0, 0], 0.16);
      s.box([0.46, 0.5, 1.2], [sx * 0.55, y, 0.95], 'horse', [0, 0, 0], 0.12);
      s.box([0.6, 0.66, 0.45], [sx * 0.55, y + 0.05, 0.23], 'hoof', [0, 0, 0], 0.1);
    }
  }
  s.build(root, 'horse');
}

export function pigeon(root) {
  const s = new Smith();
  s.ball(0.62, [0, 0, 0.95], 'bird', [0.9, 1.35, 0.95], 14);
  s.box([0.55, 0.9, 0.14], [0, -1.05, 0.95], 'bird_dark', [12, 0, 0], 0.05);                      // tail
  s.cyl(0.4, 0.28, 0.75, [0, 0.62, 1.45], 'bird_neck', [-14, 0, 0], 10);
  s.ball(0.36, [0, 0.78, 1.95], 'bird', [1, 1, 1], 12);
  s.cyl(0.12, 0.01, 0.4, [0, 1.25, 1.9], 'beak', [-90, 0, 0], 6);
  for (const sx of [-1, 1]) {
    s.ball(0.13, [sx * 0.27, 0.95, 2.03], 'cloth_red', [0.6, 1, 1], 8);
    s.ball(0.07, [sx * 0.33, 1.0, 2.03], 'pupil', [0.6, 1, 1], 6);
    s.box([0.3, 0.06, 0.09], [sx * 0.2, 1.08, 2.2], 'pupil', [0, sx * 25, 0], 0.02);              // angry brows
    s.cyl(0.05, 0.05, 0.45, [sx * 0.22, 0.05, 0.22], 'beak', [0, 0, 0], 6);
    s.box([0.24, 0.42, 0.06], [sx * 0.22, 0.15, 0.03], 'beak', [0, 0, 0], 0.02);
    const g = wing(root, sx < 0 ? 'l' : 'r', sx, [sx * 0.45, 0.1, 1.2]);
    const w = new Smith();
    w.facet([[0, 0.45], [1.1, 0.35], [1.35, -0.1], [0.9, -0.45], [0, -0.45]].map(([x, z]) => [sx * x, z]), [sx * 0.4, 0], 0.1, 'bird', [0, 0, 0], [-90, 0, 0]);
    w.box([0.9, 0.12, 0.05], [sx * 0.75, 0, 0.09], 'bird_dark', [0, 0, 0], 0.02);
    w.build(g, 'pigeon_wing');
  }
  s.build(root, 'pigeon');
}

export function cloud(root, arg = '') {
  const s = new Smith(), hurt = arg === 'hurt';
  for (const [x, y, z, r] of [[0, 0, 1.5, 1.45], [-1.45, -0.1, 1.2, 1.05], [1.45, -0.1, 1.2, 1.05], [-0.7, -0.3, 2.35, 0.95], [0.75, -0.3, 2.2, 0.85], [-2.25, -0.1, 0.85, 0.62], [2.25, -0.1, 0.85, 0.62], [0, 0, 0.75, 0.9]]) s.ball(r, [x, y, z], 'cloud', [1, 0.8, 0.92], 16);
  for (const sx of [-1, 1]) {
    if (hurt) {
      for (const a of [-45, 45]) s.box([0.6, 0.1, 0.13], [sx * 0.52, 1.2, 1.75], 'pupil', [0, a, 0], 0.02);
    } else {
      s.ball(0.2, [sx * 0.5, 1.13, 1.75], 'pupil', [1, 0.5, 1.4], 10);
      s.ball(0.07, [sx * 0.5 + 0.06, 1.25, 1.86], 'white', [1, 0.5, 1], 6);
    }
  }
  if (hurt) s.ball(0.24, [0, 1.12, 1.1], 'mouth', [1, 0.5, 1.2], 10);
  else s.box([0.5, 0.08, 0.1], [0, 1.18, 1.15], 'pupil', [0, 0, 0], 0.03);
  for (const sx of [-1, 1]) s.ball(0.2, [sx * 0.95, 1.02, 1.35], 'blush', [1.2, 0.4, 0.8], 8);
  s.build(root, 'cloud');
}
