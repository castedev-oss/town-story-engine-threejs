import * as THREE from 'three';
import { test, eq, ok } from './harness.js';
import { ctx, resetCtx, rng } from '../kit.js';
import { lookFor } from '../looks.js';
import { SETS, loadSet } from '../sets/index.js';
import { midground, laneOk } from '../sets/outdoor.js';
import { placeProp } from '../sets/common.js';
import { setLayer, mat } from '../kit.js';

function triangles(scene) {
  let n = 0;
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    n += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  return n;
}

async function buildSet(name) {
  const scene = new THREE.Scene();
  resetCtx(scene);
  SETS[name](rng(7), lookFor(name));
  await Promise.all(ctx.pending);
  return scene;
}

test('sets: school_front builds, loads everything and is detailed', async () => {
  const scene = await buildSet('school_front');
  eq(ctx.warnings, []);
  const n = triangles(scene);
  ok(n > 100000, 'expected more than 100000 triangles but got ' + n);
});

test('sets: school_hall has five cutaway groups', async () => {
  await buildSet('school_hall');
  eq(ctx.warnings, []);
  eq(ctx.cutaways.length, 5);
  const normals = ctx.cutaways.map((c) => c.n.join(','));
  eq(normals, ['0,1,0', '0,-1,0', '1,0,0', '-1,0,0', '0,0,-1'], 'south, north, west end, east end, ceiling');
  ok(ctx.cutaways.every((c) => c.objs.length > 0), 'every group has objects');
});

test('sets: the night hallway turns its window lights toward the hall', async () => {
  const scene = await buildSet('school_hall');          // day look: only the 11 ceiling panels
  let rects = 0;
  scene.traverse((o) => { if (o.isRectAreaLight) rects++; });
  eq(rects, 11);
  resetCtx(new THREE.Scene());
  SETS.school_hall(rng(7), lookFor('school_hall_night'));
  await Promise.all(ctx.pending);
  const side = [];
  ctx.scene.traverse((o) => { if (o.isRectAreaLight && Math.abs(o.position.x) > 60) side.push(o); });
  eq(side.length, 2);
  for (const L of side) {
    // a RectAreaLight shines along its local -z, like a Blender area light
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(L.quaternion);
    ok(Math.abs(dir.z) < 1e-6 && Math.sign(dir.x) === -Math.sign(L.position.x), 'faces into the hall: ' + dir.toArray());
  }
});

for (const name of ['baseplate', 'baseplate_night', 'driveway', 'park', 'cafeteria', 'bedroom']) {
  test('sets: ' + name + ' builds with no warnings and is detailed', async () => {
    const scene = await buildSet(name);
    eq(ctx.warnings, []);
    const n = triangles(scene);
    const min = name === 'bedroom' ? 2000 : 5000;        // a small room
    ok(n > min, 'expected more than ' + min + ' triangles but got ' + n);
  });
}

test('sets: the night baseplate keeps its floor out of the haze and adds neon lights', async () => {
  const scene = await buildSet('baseplate_night');
  const lights = [];
  scene.traverse((o) => { if (o.isPointLight) lights.push(o); });
  eq(lights.length, 3);
  const floor = scene.getObjectByName('baseplate');
  eq(floor.material.fog, false);
  const day = await buildSet('baseplate');
  eq(day.getObjectByName('baseplate').material.fog, true);
});

test('sets: midground never builds inside the clear zone or the camera lane', () => {
  let n = 0;
  for (let seed = 1; seed <= 30; seed++) {
    for (const night of [false, true]) {
      resetCtx(new THREE.Scene());
      const pts = [];
      const B = { box: (c) => pts.push(c), cone: (c) => pts.push(c) };
      midground(B, rng(seed), night);
      for (const [x, y] of pts) {
        n++;
        // crate stacks jitter their boxes up to 1.2 studs from the spot, so the checks allow 1.7
        ok(Math.hypot(x, y) >= 22 - 1.7, 'inside the clear zone: ' + x + ',' + y);
        ok(!(y > 1.7 && Math.abs(x) < 9 + 0.15 * y - 1.7), 'in the camera lane: ' + x + ',' + y);
      }
    }
  }
  ok(n >= 200, 'sampled only ' + n + ' placements');
  ok(laneOk(30, -5) && !laneOk(0, 30) && !laneOk(5, 5), 'laneOk');
});

test('sets: loadSet gives built-in sets and refuses unported ones', async () => {
  eq(await loadSet('school_front'), SETS.school_front);
  let msg = null;
  try { await loadSet('atlantis'); } catch (e) { msg = e.message; }
  eq(msg, "set 'atlantis' is not available in three.js yet");
});

test('sets: the bedroom has a mirror on its back wall, the cafeteria six cutaway groups', async () => {
  await buildSet('bedroom');
  eq(ctx.mirrors.length, 1);
  eq(ctx.cutaways.length, 5);
  await buildSet('cafeteria');
  eq(ctx.mirrors.length, 0);
  eq(ctx.cutaways.length, 7, 'four walls, counter, guard, ceiling');
});

test('sets: placeProp with a layer keeps a glow part (layer 2) at 2 and lifts a plain part to 1', async () => {
  resetCtx(new THREE.Scene());
  const root = placeProp('missing_model_id_for_test', [0, 0, 0], { layer: 1 });
  const glow = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), setLayer(mat('g', '#ffffff', 0.5), 2));
  const plain = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat('p', '#ffffff', 0.5));
  root.add(glow, plain);
  await Promise.all(ctx.pending);
  eq(glow.material.userData.layer, 2);
  eq(plain.material.userData.layer, 1);
});

test('sets: each cafeteria table group is one occluder holding the table, trays and food', async () => {
  await buildSet('cafeteria');
  const groups = ctx.occluders.filter((o) => o.name === 'caf_table_group');
  eq(groups.length, 4);
  for (const g of groups) ok(g.children.length >= 7, 'table plus trays and food, got ' + g.children.length);
});
