import * as THREE from 'three';
import { test, eq, ok } from './harness.js';
import { ctx, resetCtx } from '../kit.js';
import { buildEffects, poseEffects } from '../effects.js';
import { planShotHides, applyShotHides, segHitsBox } from '../occlusion.js';

function fresh() {
  const scene = new THREE.Scene();
  resetCtx(scene);
  return scene;
}
const visibleCount = (es) => es.filter((e) => e.obj.visible).length;
const CAM = [0, -20, 3];

test('effects: dust at the last frame and one spanning a cut draw nothing after their life', () => {
  fresh();
  const es = buildEffects([{ t: 0.5, kind: 'dust', pos: [0, 0, 0] }, { t: 1.2, kind: 'dust', pos: [3, 0, 0], dur: 0.45 }], 24);
  eq(es.length, 14);
  poseEffects(es, 11.9, CAM); eq(visibleCount(es), 0);
  poseEffects(es, 12, CAM); eq(visibleCount(es), 7);
  const end = es[0].last;
  poseEffects(es, end + 0.99, CAM); ok(es[0].obj.visible);
  poseEffects(es, end + 1, CAM); ok(!es[0].obj.visible, 'gone after its life');
  poseEffects(es, 28.8, CAM);                          // the second starts on the very last frame of a 30 frame bake
  poseEffects(es, 500, CAM); eq(visibleCount(es), 0);
  eq(ctx.warnings, []);
});

test('effects: an effect ends at a camera cut and a missing time or unknown kind is warned about', () => {
  fresh();
  const frames = [0, 1, 2, 3, 4, 5].map((i) => ({ cut: i < 3 ? 1 : 2 }));
  const es = buildEffects([{ t: 1 / 24, kind: 'dust', pos: [0, 0, 0] }], 24, frames);
  poseEffects(es, 2, CAM, 1); eq(visibleCount(es), 7, 'drawn in its own shot');
  poseEffects(es, 3, CAM, 2); eq(visibleCount(es), 0, 'hidden from the first frame of the next shot');
  poseEffects(es, 4, CAM, 2); eq(visibleCount(es), 0);
  fresh();
  buildEffects([{ kind: 'dust' }, { t: 0, kind: 'snow' }, { t: 0, kind: 'dust', pos: [0, 0, 0] }], 24, frames);
  ok(ctx.warnings.includes('not drawn yet: effect dust without a time'), 'missing t');
  ok(ctx.warnings.includes('not drawn yet: effect snow'), 'unknown kind');
  fresh();
  eq(buildEffects([{ t: 0, kind: 'sfx', name: 'whoosh' }], 24, frames).length, 0, 'sound effects draw nothing');
  eq(ctx.warnings, [], 'and are not warned about');
});

test('effects: puffs ignore haze and nothing casts a shadow', () => {
  fresh();
  const es = buildEffects([{ t: 0, kind: 'dust', pos: [0, 0, 0] }, { t: 0, kind: 'sparkle', pos: [0, 0, 1] },
    { t: 0, kind: 'impact', pos: [0, 0, 1] }], 24);
  ok(es.length > 10);
  for (const e of es) { ok(!e.obj.castShadow); ok(e.obj.material.fog === false); }
});

test('effects: sparkles and bursts face the camera, ground arcs do not', () => {
  fresh();
  const es = buildEffects([{ t: 0, kind: 'sparkle', pos: [0, 0, 1] }, { t: 0, kind: 'impact', pos: [0, 0, 1], n: 3, style: 'ground' }], 24);
  const cam = [4, -6, 5];
  poseEffects(es, 0, cam);
  const star = es[0].obj, want = new THREE.Vector3(...cam).sub(star.position).normalize();
  const z = new THREE.Vector3(0, 0, 1).applyQuaternion(star.quaternion);
  ok(z.dot(want) > 0.999, 'star normal points at the camera');
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(star.quaternion);
  ok(up.z > 0, 'star is upright');
  ok(es[1].obj.quaternion.w === 1, 'ground arc stays flat');
});

test('occlusion: a box between camera and target is hidden for the whole shot and shown in the next', () => {
  const scene = fresh();
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial()));
  g.position.set(0, -10, 1);
  scene.add(g);
  const fr = (cut, pos) => ({ cut, cam: { pos, target: [0, 0, 1] } });
  const bake = { fps: 24, frames: [fr(1, [0, -20, 1]), fr(1, [20, 0, 1]), fr(1, [20, 0, 1]), fr(2, [20, 0, 1]), fr(2, [20, 5, 1])] };
  const plan = planShotHides(bake, [g], []);
  for (const f of [0, 1, 2]) { applyShotHides(plan, bake.frames[f].cut, f / 24); ok(!g.visible, 'hidden in frame ' + f); }
  for (const f of [3, 4]) { applyShotHides(plan, bake.frames[f].cut, f / 24); ok(g.visible, 'shown in frame ' + f); }
  ok(segHitsBox([0, -20, 1], [0, 0, 1], [-1, -11, 0], [1, -9, 2]));
});

test('occlusion: a turkey near the camera is hidden for its shot, but not when it is the subject', () => {
  const scene = fresh();
  const root = new THREE.Group(); scene.add(root);
  const entries = [{ p: { kind: 'turkey', pos: [0, 0, 0], path: [[0, 2, 0, 0], [2, 8, 0, 0]] }, root }];
  const fr = (cut, pos, target) => ({ cut, cam: { pos, target } });
  const bake = { fps: 24, frames: [fr(1, [3, -2, 1], [40, 40, 1]), fr(2, [40, -2, 1], [5, 0, 1])] };
  const plan = planShotHides(bake, [], entries);
  applyShotHides(plan, 1, 0); ok(!root.visible);
  applyShotHides(plan, 2, 1 / 24); ok(root.visible);
});

test('effects: a ceiling hole appears at its time, sits under the ceiling and stays through camera cuts', () => {
  fresh();
  const frames = [0, 1, 2, 3, 4, 5].map((i) => ({ cut: i < 3 ? 1 : 2 }));
  const es = buildEffects([{ t: 2 / 24, kind: 'ceiling_hole', pos: [1, 2, 13] }], 24, frames);
  eq(es.length, 1);
  poseEffects(es, 1, CAM, 1); ok(!es[0].obj.visible, 'not before its time');
  poseEffects(es, 4, CAM, 2); ok(es[0].obj.visible, 'still there in the next shot');
  ok(es[0].obj.position.z === 13 && es[0].obj.position.x === 1);
  ok(es[0].obj.children.length > 10, 'rim, hole and cracks');
  eq(ctx.warnings, []);
});
