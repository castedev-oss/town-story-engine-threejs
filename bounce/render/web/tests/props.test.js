import * as THREE from 'three';
import { test, eq, ok, near } from './harness.js';
import { ctx, resetCtx } from '../kit.js';
import { buildProp, BUILDERS } from '../props.js';
import { buildSceneProps, poseSceneProps, pathState, signScale, visAt } from '../sceneProps.js';

function fresh() {
  const scene = new THREE.Scene();
  resetCtx(scene);
  return scene;
}

function meshCount(o) {
  let n = 0;
  o.traverse((m) => { if (m.isMesh) n++; });
  return n;
}

test('props: every library prop builds a non-empty group on the floor', () => {
  fresh();
  const names = Object.keys(BUILDERS);
  ok(names.length >= 50, 'expected the whole library but got ' + names.length);
  for (const n of names) {
    const g = buildProp(n);
    ok(meshCount(g) > 0, n + ' has no parts');
    const b = new THREE.Box3().setFromObject(g);
    ok(isFinite(b.min.z) && isFinite(b.max.z) && b.max.z > b.min.z - 1e-6, n + ' has a broken size');
  }
  eq(ctx.warnings, []);
});

test('props: glows are layer 2 and thin stuck-on parts layer 1', () => {
  fresh();
  const layers = new Set();
  buildProp('night_light').traverse((o) => { if (o.isMesh) layers.add(o.material.userData.layer ?? 0); });
  ok(layers.has(2), 'night light glows');
  const l = [];
  buildProp('ticket').traverse((o) => { if (o.isMesh) l.push(o.material.userData.layer ?? 0); });
  ok(l.every((v) => v === 1), 'ticket parts are all thin');
});

test('props: a path prop between two keys sits at the linear midpoint', () => {
  fresh();
  const p = { kind: 'lib', prop: 'skateboard', pos: [0, 0, 0], yaw: 0, path: [[0, 0, 0, 0], [1, 10, 4, 90, 2, 20]] };
  const s = pathState(p, 0.5, 24);
  eq(s.pos, [5, 2, 1]);
  near(s.yaw, 45);
  near(s.pitch, 10);
  const e = buildSceneProps([p], 24);
  poseSceneProps(e, 0.5);
  near(e[0].root.position.x, 5);
  poseSceneProps(e, 5);
  near(e[0].root.position.x, 10);          // held after the last key
});

test('props: vis keys are constant and a sign pops 0.2, 1.2, 1.0', () => {
  fresh();
  const v = { vis: [[0, false], [1, true], [2, false]] };
  eq([0, 0.99, 1, 1.5, 2].map((t) => visAt(v, t, 24)), [false, false, true, true, false]);
  const sg = { show: 0.5 };
  near(signScale(sg, 0.5, 100), 0.2);
  near(signScale(sg, 0.62, 100), 1.2);
  near(signScale(sg, 0.72, 100), 1.0);
  near(signScale(sg, 0.2, 100), 0.001);
  const e = buildSceneProps([{ kind: 'sign', text: 'HI', pos: [0, 0, 5], show: 0.5, vis: [[0, true]] }], 24);
  eq(e.length, 1);
  poseSceneProps(e, 5);
  near(e[0].root.scale.x, 1.0);
});

test('props: an unknown prop is named in the warnings and never crashes', () => {
  fresh();
  const e = buildSceneProps([
    { kind: 'lib', prop: 'flying_carpet', pos: [0, 0, 0] },
    { kind: 'turkey', style: 'ladybug', pos: [0, 0, 0], path: [[0, 0, 0, 0], [1, 1, 1, 0]] },
    { kind: 'turkey', style: 'turkey', pos: [0, 0, 0] },
    { kind: 'box', pos: [0, 0, 0], size: [1, 1, 1] },
    { kind: 'frame', name: 'f', pos: [0, 0, 0], size: [1, 1, 1] },
  ], 24);
  eq(e.length, 3);
  eq(ctx.warnings, ['not drawn yet: prop flying_carpet']);
  poseSceneProps(e, 0.3);
});

test('props: a path key with fewer than 4 values is warned about, not silently lost', () => {
  fresh();
  buildSceneProps([{ kind: 'box', pos: [0, 0, 0], size: [1, 1, 1], color: '#fff', path: [[0, 1, 2]] }], 24);
  ok(ctx.warnings.some((w) => w.startsWith('not drawn yet: prop box')), 'warned');
});

test('props: a poster is flat paper with text, turned by yaw, shown and hidden by vis keys', () => {
  fresh();
  const e = buildSceneProps([{ kind: 'poster', text: 'MISSING', sub: 'OWEN, 15', pos: [3, 4, 5], yaw: 90, w: 3.2,
    vis: [[0, false], [1, true]] }], 24);
  eq(e.length, 1);
  near(e[0].root.position.z, 5);
  near(e[0].root.rotation.z, Math.PI / 2);
  poseSceneProps(e, 0.5);
  eq(e[0].root.visible, false);
  poseSceneProps(e, 1.5);
  eq(e[0].root.visible, true);
  ok(e[0].root.children.length >= 5, 'edge, paper, photo, title and sub line');
  eq(ctx.warnings.length, 0);
});
