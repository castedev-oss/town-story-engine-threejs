import * as THREE from 'three';
import { test, eq, ok } from './harness.js';
import { ctx, resetCtx, rng } from '../kit.js';
import { lookFor } from '../looks.js';
import { loadSet } from '../sets/index.js';
import { buildCreature, STYLES, isBug } from '../creatures.js';
import { buildSceneProps, poseSceneProps } from '../sceneProps.js';

function parts(root) {
  let n = 0;
  root.traverse((o) => { if (o.isMesh) n++; });
  return n;
}

test('creatures: every style builds with parts and no warnings', () => {
  for (const style of [...STYLES, 'nose:#c68642', 'beetle:#ef4444', 'ladybug:sash', 'gatekeeper:reach:red', 'gatekeeper:wide', 'dragon:fire', 'cloud:hurt']) {
    resetCtx(new THREE.Scene());
    const r = buildCreature(style, [1, 2, 0], 90, 2);
    ok(isBug(style), style);
    // (the beasts are merged: one mesh per colour)
    ok(parts(r) > (/^(nose|dragon|horse|pigeon|cloud)/.test(style) ? 3 : 10), style + ' has parts');
    eq(r.scale.x, 2);
    eq(ctx.warnings, []);
  }
  let err = '';
  try { buildCreature('unicorn'); } catch (e) { err = e.message; }
  ok(err.includes('unknown creature style'));
});

test('creatures: winged bugs have two bugwing pivots and the gatekeeper two arms', () => {
  resetCtx(new THREE.Scene());
  const names = (root) => { const out = []; root.traverse((o) => { if (o.name.startsWith('bugwing') || o.name.startsWith('gk_arm')) out.push(o.name); }); return out.sort(); };
  eq(names(buildCreature('firefly')), ['bugwing_L', 'bugwing_R']);
  eq(names(buildCreature('queen')), ['bugwing_L', 'bugwing_R']);
  eq(names(buildCreature('gatekeeper')), ['gk_arm_L', 'gk_arm_R']);
});

test('creatures: a bug prop in a plan is drawn and its wings flap along its path', () => {
  resetCtx(new THREE.Scene());
  const e = buildSceneProps([{ kind: 'turkey', style: 'firefly', pos: [0, 0, 0], path: [[0, 0, 0, 0], [2, 5, 0, 0]] }], 24);
  eq(e.length, 1);
  eq(ctx.warnings, []);
  eq(e[0].wings.length, 2);
  poseSceneProps(e, 0.02);
  const a = e[0].wings[0].rotation.y;
  poseSceneProps(e, 0.09);
  ok(Math.abs(e[0].wings[0].rotation.y - a) > 0.01, 'wing moved');
});

test('creatures: the nose builds, grows along +y and scales with scale_keys', () => {
  resetCtx(new THREE.Scene());
  ok(isBug('nose') && isBug('nose:#c68642'), 'nose is a creature style');
  const r = buildCreature('nose:#c68642', [0, 0, 4.35], 0, 1);
  ok(parts(r) >= 10, 'nose has parts');
  eq(ctx.warnings, []);
  const e = buildSceneProps([{ kind: 'turkey', style: 'nose', pos: [0, 0, 4.35], scale: 0.2,
    path: [[0, 0, 0, 0, 4.35, 0, 0.2], [2, 0, 0, 0, 4.35, 0, 1.5]] }], 24);
  eq(e.length, 1);
  poseSceneProps(e, 0);
  ok(Math.abs(e[0].root.scale.x - 0.2) < 1e-6, 'small at the start');
  poseSceneProps(e, 2);
  ok(Math.abs(e[0].root.scale.x - 1.5) < 1e-6, 'long at the end');
});

test('sceneProps: a box with vis keys appears and vanishes per frame', () => {
  resetCtx(new THREE.Scene());
  const e = buildSceneProps([{ kind: 'box', pos: [0, 0, 0], size: [1, 1, 1], vis: [[0, false], [1, true], [2, false]] }], 24);
  eq(e.length, 1);
  poseSceneProps(e, 0.5);
  eq(e[0].root.visible, false);
  poseSceneProps(e, 1.5);
  eq(e[0].root.visible, true);
  poseSceneProps(e, 2.5);
  eq(e[0].root.visible, false);
});

const SAVED = ['dining_room', 'doctor_office', 'map_room', 'maze_aerial', 'maze_deadend', 'maze_exit', 'maze_gate',
  'maze_hall', 'north_pole', 'playground'];
for (const name of SAVED) {
  test('saved sets: ' + name + ' builds with no warnings', async () => {
    const info = await (await fetch('/setlib/' + name + '.json')).json();
    const scene = new THREE.Scene();
    resetCtx(scene);
    const build = await loadSet(name);
    build(rng(7), lookFor(name, null, info.look));
    await Promise.all(ctx.pending);
    eq(ctx.warnings, []);
    ok(parts(scene) > 20, name + ' has parts');
  });
}
