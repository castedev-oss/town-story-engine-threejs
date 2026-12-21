import * as THREE from 'three';
import { test, eq, ok } from './harness.js';
import { changedAreas, rankMaterials, pushBit, restoreMaterials, readCanvas, flickerCheck } from '../flicker.js';
import { setLayer, mat, emitMat } from '../kit.js';

const S = 160;
let renderer = null;
function getRenderer() {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(S, S);
  }
  return renderer;
}

const COLOURS = ['#d03030', '#30c050', '#3050d0', '#e0c020', '#c040c0', '#20c0c0'];

// Two boxes of different colours whose top faces and two side faces lie in the same planes; `topLayer` is the
// layer of the second (smaller) box's material. `before` and `between` filler boxes (their own materials, out of
// sight) come before and between the two in scene order, so the two boxes get other ranks.
function coplanarScene(topLayer, { names = ['box_a', 'box_b'], colours = COLOURS, before = 0, between = 0 } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#202020');
  scene.add(new THREE.AmbientLight('#ffffff', 1.0));
  const sunL = new THREE.DirectionalLight('#ffffff', 2.0);
  sunL.position.set(3, -4, 6);
  scene.add(sunL);
  const filler = (k) => {
    const f = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat('filler' + k + '_' + scene.children.length, '#808080'));
    f.position.set(0, 0, -500);
    scene.add(f);
  };
  for (let k = 0; k < before; k++) filler(k);
  const a = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 1), mat(names[0], colours[0]));
  scene.add(a);
  for (let k = 0; k < between; k++) filler(k);
  const b = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 1), setLayer(mat(names[1], colours[1]), topLayer));
  b.position.set(0.5, 0.5, 0);                         // top at z 0.5 and sides at x 2, y 2: shared with a
  scene.add(b);
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 5000);
  cam.up.set(0, 0, 1);
  cam.position.set(5, -7, 6);
  cam.lookAt(0, 0, 0);
  const draw = async () => { getRenderer().render(scene, cam); return readCanvas(getRenderer()); };
  return { scene, draw, a, b };
}

test('flicker: changedAreas counts pixels over 8 levels and boxes blobs over 20 pixels', () => {
  const W = 20, H = 10, a = new Uint8Array(W * H * 4), b = new Uint8Array(W * H * 4);
  const set = (x, y, v) => { b[4 * (y * W + x) + 1] = v; };
  for (let y = 2; y <= 6; y++) for (let x = 3; x <= 7; x++) set(x, y, 9);    // 25 pixels, 9 levels: an area
  for (let x = 12; x <= 15; x++) set(x, 8, 200);                             // 4 pixels: changed, too small
  set(18, 1, 8);                                                             // 8 levels: not a change
  const r = changedAreas(a, b, W, H);
  eq(r.changedPixels, 29);
  eq(r.boxes, [[3, 2, 7, 6]]);
  for (let x = 0; x < 20; x++) set(x, 0, 50);                                // 20 pixels in a row: not over 20
  eq(changedAreas(a, b, W, H).boxes.length, 1);
});

test('flicker: a thick blob of 20 pixels is no area, 21 pixels is', () => {
  const W = 30, H = 20;
  const blob = (w, h, extra = 0) => {
    const a = new Uint8Array(W * H * 4), b = new Uint8Array(W * H * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) b[4 * ((y + 2) * W + x + 2)] = 255;
    for (let k = 0; k < extra; k++) b[4 * ((h + 2) * W + 2 + k)] = 255;   // a row under it, touching
    return changedAreas(a, b, W, H);
  };
  eq(blob(4, 5).changedPixels, 20);
  eq(blob(4, 5).boxes, [], '4 x 5 = 20 pixels');
  eq(blob(4, 5, 1).boxes, [[2, 2, 5, 7]], '21 pixels');
  eq(blob(3, 7).boxes, [[2, 2, 4, 8]], '3 x 7 = 21 pixels');
});

test('flicker: blobs join across diagonals; lines one pixel thick are edges, not areas', () => {
  const W = 30, H = 30, a = new Uint8Array(W * H * 4), b = new Uint8Array(W * H * 4);
  for (let k = 0; k < 25; k++) b[4 * (k * W + k)] = 255;                     // a 25 pixel diagonal line
  for (let x = 0; x < 30; x++) b[4 * (29 * W + x)] = 255;                    // a 30 pixel straight line
  const thin = changedAreas(a, b, W, H);
  eq(thin.changedPixels, 55);
  eq(thin.boxes, []);
  b[4 * (0 * W + 1)] = 255; b[4 * (1 * W + 0)] = 255;                       // a 2 x 2 square at the start
  eq(changedAreas(a, b, W, H).boxes, [[0, 0, 24, 24]]);
});

test('flicker: ranks per layer, one unit pushes by rank bit, nothing else touched, restored exactly', () => {
  const scene = new THREE.Scene();
  const s = [0, 1, 2, 3, 4].map((k) => mat('s' + k, '#ffffff'));             // layer 0: ranks 0..4, 3 bits
  const d1 = setLayer(mat('d1', '#ffffff'), 1), d1b = setLayer(mat('d1b', '#ffffff'), 1);   // layer 1: ranks 0, 1
  const g2 = emitMat('g2', '#ffffff'), half = setLayer(mat('h', '#ffffff'), 0.5);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const all = [s[0], d1, s[1], d1b, g2, s[2], half, s[3], s[4]];
  for (const m of all) scene.add(new THREE.Mesh(geo, m));
  scene.add(new THREE.Mesh(geo, s[1]));                                      // a material used twice counts once
  const now = (m) => [m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits];
  const before = all.map(now);
  const ranked = rankMaterials(scene);
  eq(ranked.bits, 3);
  eq(ranked.list.length, all.length);
  eq(ranked.list.map((r) => r.rank), [0, 0, 1, 1, 0, 2, 0, 3, 4]);
  pushBit(ranked, 0, 1);                                                     // odd ranks pushed back one unit
  eq(now(s[0]), [false, 0, 0]);
  eq(now(s[1]), [true, 0, 1]);
  eq(now(s[3]), [true, 0, 1]);
  eq(now(d1), [true, -1, -4], 'decal rank 0: its own offset, no factor change');
  eq(now(d1b), [true, -1, -3], 'decal rank 1: one unit back');
  eq(now(g2), [true, -2, -8]);
  pushBit(ranked, 2, 0);                                                     // bit 2 is 0 for ranks 0..3
  eq([now(s[0]), now(s[3]), now(s[4])], [[true, 0, 1], [true, 0, 1], [false, 0, 0]]);
  eq(now(half), [true, -0.5, -1], 'a half layer');
  restoreMaterials(ranked);
  eq(all.map(now), before);
});

test('flicker: coplanar layer 0 boxes are found for every pair of names and ranks', async () => {
  const names = ['wall', 'trim', 'door', 'brick_2', 'sign'];
  const missed = [];
  let k = 0;
  for (let i = 0; i < names.length; i++) {
    for (let j = 0; j < names.length; j++) {
      if (i === j) continue;
      const { scene, draw } = coplanarScene(0, { names: [names[i], names[j]], colours: [COLOURS[i], COLOURS[j]],
        before: k % 5, between: (k * 3) % 7 });
      k++;
      const r = await flickerCheck(scene, draw);
      if (!r.boxes.length) missed.push(names[i] + '/' + names[j]);
    }
  }
  eq(missed, []);
});

test('flicker: two coplanar decals on layer 1 report an area', async () => {
  const { scene, draw, a } = coplanarScene(1);
  setLayer(a.material, 1);
  const r = await flickerCheck(scene, draw);
  ok(r.boxes.length >= 1, 'expected a flicker area, got ' + JSON.stringify(r));
});

test('flicker: the same with the top box on layer 1 (or 0.5) reports none', async () => {
  for (const [layer, before] of [[1, 1], [1, 3], [0.5, 2]]) {   // fillers: layer 0 has ranks to split
    const { scene, draw } = coplanarScene(layer, { before });
    const r = await flickerCheck(scene, draw);
    eq(r.boxes, [], 'layer ' + layer + ', changed pixels ' + r.changedPixels);
    ok(r.draws >= 2);
  }
});

test('flicker: materials are restored when a draw throws', async () => {
  const { scene, draw, b } = coplanarScene(1, { before: 3 });
  let n = 0;
  let threw = false;
  try {
    await flickerCheck(scene, async () => { if (n++ === 1) throw new Error('boom'); return draw(); });
  } catch (e) {
    threw = true;
  }
  ok(threw);
  eq([b.material.polygonOffsetFactor, b.material.polygonOffsetUnits], [-1, -4]);
});
