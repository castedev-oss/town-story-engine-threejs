import * as THREE from 'three';
import { test, eq, near, ok } from './harness.js';
import { ctx, resetCtx } from '../kit.js';
import { loadAvatar, cloneRig, setFace, poseRig } from '../avatar.js';

const data = await (await fetch('/assets/avatars_classic/red/avatar.json')).json();
const conv = (p) => new THREE.Vector3(p[0], -p[2], p[1]);

test('avatar: six joints, torso at centre plus 3', async () => {
  resetCtx(new THREE.Scene());
  const rig = await loadAvatar('red', 'leo');
  eq(Object.keys(rig.joints).sort().join(','), 'Head,Left Arm,Left Leg,Right Arm,Right Leg,Torso');
  rig.root.updateMatrixWorld(true);
  near(rig.joints.Torso.getWorldPosition(new THREE.Vector3()).z, 3 + conv(data.parts.Torso.center).z);
  const arm = rig.joints['Left Arm'].getWorldPosition(new THREE.Vector3());
  const want = conv(data.parts['Left Arm'].pivot).add(new THREE.Vector3(0, 0, 3)).add(conv(data.parts.Torso.center));
  near(arm.x, want.x); near(arm.y, want.y); near(arm.z, want.z);
  ok(ctx.scene.children.includes(rig.root), 'root is in the scene');
});

test('avatar: accessories and fog-free materials', async () => {
  resetCtx(new THREE.Scene());
  const rig = await loadAvatar('red', 'ann');
  let meshes = 0;
  rig.root.traverse((o) => { if (o.isMesh) { meshes++; eq(o.material.fog, false); } });
  eq(meshes, Object.keys(data.parts).length + data.accessories.length);
  eq(data.accessories.length, 2);
  eq(rig.parts.Head.children.length, 2, 'both accessories sit on the head mesh');
});

test('avatar: face swaps', async () => {
  resetCtx(new THREE.Scene());
  const rig = await loadAvatar('red', 'bo');
  const own = rig.head.own;
  ok(own && rig.head.mat.map === own, 'starts on own face');
  await setFace(rig, 'joy');
  ok(rig.head.mat.map && rig.head.mat.map !== own, 'joy replaces the map');
  await setFace(rig, null);
  ok(rig.head.mat.map === own, 'null restores own');
  await setFace(rig, 'no_such_face');
  ok(rig.head.mat.map === own, 'missing keeps own');
  ok(ctx.warnings.includes('face no_such_face missing'), 'warning added: ' + ctx.warnings.join('|'));
});

test('avatar: poseRig sets visibility, place, yaw and joint order', async () => {
  resetCtx(new THREE.Scene());
  const rig = await loadAvatar('red', 'cy');
  poseRig(rig, { vis: true, loc: [1, 2, 3], yaw: 0.5, joints: { 'Left Arm': [0.5, 0, 0] } }, { 'Left Arm': 'XZY' });
  eq(rig.joints['Left Arm'].rotation.order, 'YZX');
  near(rig.joints['Left Arm'].rotation.x, 0.5);
  near(rig.root.position.x, 1); near(rig.root.position.z, 3); near(rig.root.rotation.z, 0.5);
  eq(rig.root.visible, true);
  poseRig(rig, { vis: false, loc: [0, 0, 0], yaw: 0, joints: {} });
  eq(rig.root.visible, false);
  poseRig(rig, { loc: [0, 0, 0], yaw: 0, joints: { 'Right Arm': [0, 0, 0] } });
  eq(rig.joints['Right Arm'].rotation.order, 'ZYX', 'default XYZ');
  eq(rig.root.visible, true);
});

test('avatar: a missing avatar fails with a plain message', async () => {
  resetCtx(new THREE.Scene());
  let msg = '';
  try { await loadAvatar('nobody_here', 'x'); } catch (e) { msg = e.message; }
  ok(msg.includes('nobody_here'), msg);
});

test('avatar: a crowd copy shares models, keeps its own pose and face', async () => {
  resetCtx(new THREE.Scene());
  const a = await loadAvatar('red', 'c0');
  const b = cloneRig(a, 'c1');
  ok(b.root !== a.root && ctx.scene.children.includes(b.root), 'own root, in the scene');
  ok(b.parts.Torso.geometry === a.parts.Torso.geometry, 'geometry is shared');
  ok(b.parts.Torso.material === a.parts.Torso.material, 'body material is shared');
  ok(b.head.mat !== a.head.mat && b.parts.Head.material === b.head.mat, 'head material is its own');
  eq(Object.keys(b.joints).sort().join(','), Object.keys(a.joints).sort().join(','));
  ok(b.joints.Torso !== a.joints.Torso, 'joints are copies');
  poseRig(b, { vis: true, loc: [5, 0, 0], yaw: 0, joints: { 'Left Arm': [1, 0, 0] } });
  near(a.root.position.x, 0);
  near(b.root.position.x, 5);
  near(a.joints['Left Arm'].rotation.x, 0);
  await setFace(b, 'joy');
  ok(a.head.mat.map === a.head.own, 'the original face did not change');
});

test('avatar: grow lifts the head on a neck, stretches limbs, lifts the body on long legs, and puts it all back', async () => {
  resetCtx(new THREE.Scene());
  const rig = await loadAvatar('red', 'gro');
  const h0 = rig.joints.Head.position.z, a0 = rig.parts['Left Arm'].position.z;
  const at = { vis: true, loc: [0, 0, 0], yaw: 0, joints: {} };
  poseRig(rig, { ...at, grow: { neck: 3 } });
  near(rig.joints.Head.position.z, h0 + 4);
  ok(rig.neck && rig.neck.visible, 'a neck piece appears');
  near(rig.neck.scale.z, 4.2);
  near(rig.neck.position.z, h0 + 2);
  poseRig(rig, { ...at, grow: { arms: 2, legs: 2, head: 1.5 } });
  near(rig.parts['Left Arm'].scale.z, 2);
  near(rig.parts['Left Arm'].position.z, a0 - 1);
  near(rig.root.position.z, 2, 1e-6);
  near(rig.joints.Head.scale.x, 1.5);
  ok(!rig.neck.visible, 'neck back to normal');
  poseRig(rig, { ...at, grow: { body: 2 } });
  near(rig.root.scale.x, 2);
  poseRig(rig, at);
  near(rig.joints.Head.position.z, h0);
  near(rig.parts['Left Arm'].scale.z, 1);
  near(rig.root.position.z, 0);
  near(rig.root.scale.x, 1);
});
