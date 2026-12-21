import * as THREE from 'three';
import { test, eq, ok } from './harness.js';
import { ctx, resetCtx } from '../kit.js';
import { loadAvatar } from '../avatar.js';
import { buildEffects, poseEffects } from '../effects.js';
import { buildEyes, poseEyes } from '../spooky.js';

test('spooky: eyes sit on the head, show between t and until, and nowhere else', async () => {
  resetCtx(new THREE.Scene());
  const rig = await loadAvatar('red', 'leo');
  const eyes = buildEyes([{ t: 1, kind: 'eyes', who: 'leo', until: 2, color: '#ff2a2a', size: 1 }], { leo: rig });
  eq(eyes.length, 1);
  ok(rig.parts.Head.children.includes(eyes[0].g), 'the pair is a child of the head');
  eq(eyes[0].g.children.length, 2, 'two eyes');
  poseEyes(eyes, 0.5); ok(!eyes[0].g.visible);
  poseEyes(eyes, 1.0); ok(eyes[0].g.visible);
  poseEyes(eyes, 2.0); ok(!eyes[0].g.visible);
  eq(buildEyes([{ t: 0, kind: 'eyes', who: 'nobody' }], {}).length, 0, 'an unknown character is left out');
});

test('spooky: a silhouette darkens the whole body while it shows and gives the materials back', async () => {
  resetCtx(new THREE.Scene());
  const rig = await loadAvatar('red', 'mia');
  const before = rig.parts.Torso.material;
  const eyes = buildEyes([{ t: 0, kind: 'eyes', who: 'mia', until: 1, silhouette: true }], { mia: rig });
  poseEyes(eyes, 0.5);
  ok(rig.parts.Torso.material !== before && rig.parts.Head.material !== before, 'body and head are dark');
  ok(rig.parts.Head.material.color.r < 0.05, 'near black');
  poseEyes(eyes, 1.5);
  ok(rig.parts.Torso.material === before, 'torso material is back');
});

test('spooky: two overlapping silhouettes on one character still give the materials back; a missing head does not throw', async () => {
  resetCtx(new THREE.Scene());
  const rig = await loadAvatar('red', 'zed');
  const before = rig.parts.Torso.material;
  const eyes = buildEyes([{ t: 0, kind: 'eyes', who: 'zed', until: 2, silhouette: true },
    { t: 1, kind: 'eyes', who: 'zed', until: 3, silhouette: true }], { zed: rig });
  poseEyes(eyes, 0.5); poseEyes(eyes, 1.5); poseEyes(eyes, 2.5);
  ok(rig.parts.Torso.material !== before, 'still dark while the second one shows');
  poseEyes(eyes, 3.5);
  ok(rig.parts.Torso.material === before, 'original material is back');
  const bare = buildEyes([{ t: 0, kind: 'eyes', who: 'x', until: 1 }], { x: { root: new THREE.Group(), parts: { Head: new THREE.Group() } } });
  eq(bare.length, 1, 'a head with no mesh still gets eyes');
});

test('spooky: footprints appear when walked, stay through camera cuts, and a free pair of eyes floats in the dark', () => {
  resetCtx(new THREE.Scene());
  const fx = [{ t: 0.5, kind: 'footprint', pos: [1, 2, 0], yaw: 30, color: '#39ff88', side: 1 },
    { t: 1.0, kind: 'footprint', pos: [2, 3, 0], yaw: 30, color: '#39ff88', side: -1 }];
  const frames = Array.from({ length: 60 }, (_, i) => ({ cut: i < 20 ? 0 : 1 }));
  const es = buildEffects(fx, 24, frames);
  eq(es.length, 2);
  poseEffects(es, 5, [0, -20, 3], 0); ok(!es[0].obj.visible, 'not yet');
  poseEffects(es, 12, [0, -20, 3], 0); ok(es[0].obj.visible && !es[1].obj.visible, 'the first print only');
  poseEffects(es, 50, [0, -20, 3], 1); ok(es[0].obj.visible && es[1].obj.visible, 'both stay after a cut');
  eq(ctx.warnings, []);
  const free = buildEyes([{ t: 0, kind: 'eyes', pos: [3, -4, 2], yaw: 90, until: 3 }], {});
  eq(free.length, 1);
  poseEyes(free, 1); ok(free[0].g.visible);
  eq(free[0].g.position.z, 2);
});
