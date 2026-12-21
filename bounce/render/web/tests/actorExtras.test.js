import * as THREE from 'three';
import { test, eq, ok, near } from './harness.js';
import { ctx, resetCtx } from '../kit.js';
import { loadAvatar } from '../avatar.js';
import { buildExtras, poseExtras, precomputeHoles, bellyScale, groundZ, holeRadius, bugUpdate } from '../actorExtras.js';

const st = (o = {}) => ({ vis: true, loc: [0, 0, 0], yaw: 0, joints: {}, ...o });

async function setup(bake) {
  const scene = new THREE.Scene();
  resetCtx(scene);
  const rig = await loadAvatar('red', 'leo');
  const extras = buildExtras({ frames: [{ actors: { leo: st() } }], ...bake }, { leo: rig }, {});
  return { scene, rig, extras };
}

test('extras: a phone shows only inside its window and hides with the actor', async () => {
  const { extras } = await setup({ held: { leo: [['phone', 1, 2]] } });
  const g = extras.actors.leo.held[0].g;
  poseExtras(extras, 'leo', st(), 0.5); eq(g.visible, false);
  poseExtras(extras, 'leo', st(), 1.0); eq(g.visible, true);
  poseExtras(extras, 'leo', st(), 2.0); eq(g.visible, true);
  poseExtras(extras, 'leo', st(), 2.1); eq(g.visible, false);
  poseExtras(extras, 'leo', st({ vis: false }), 1.5); eq(g.visible, false);
});

test('extras: a library item sits on the right arm at its grip', async () => {
  const scene = new THREE.Scene();
  resetCtx(scene);
  const rig = await loadAvatar('red', 'leo');
  const grips = { mug: [[0, 0.3, -1.9], [-90, 0, 0]] };
  const extras = buildExtras({ frames: [{ actors: { leo: st() } }], held: { leo: [['mug', 0, 5]] } }, { leo: rig }, grips);
  const g = extras.actors.leo.held[0].g, root = g.children[0];
  ok(g.parent === rig.parts['Right Arm'], 'on the right arm');
  near(root.position.y, 0.3); near(root.position.z, -1.9);
  near(root.rotation.x, -Math.PI / 2);
  eq(ctx.warnings, []);
});

test('extras: belly scale at girth 0.5, shown from 0.03', async () => {
  const s = bellyScale(0.5);
  near(s[0], 1.11); near(s[1], 1.625); near(s[2], 0.895);
  const { extras, rig } = await setup({ frames: [{ actors: { leo: st({ girth: 0.5 }) } }] });
  const b = extras.actors.leo.belly;
  ok(b && b.parent === rig.joints.Torso, 'belly on the torso joint');
  poseExtras(extras, 'leo', st({ girth: 0.5 }), 0);
  eq(b.visible, true); near(b.scale.y, 1.625);
  poseExtras(extras, 'leo', st({ girth: 0.02 }), 0);
  eq(b.visible, false);
});

test('extras: bug spots climb, antennae and wings come at 1.4 and 2.4', async () => {
  const { extras } = await setup({ frames: [{ actors: { leo: st({ bug: 3 }) } }] });
  const k = extras.actors.leo.bug;
  ok(k.spots.length === 41 && k.ant.length === 2 && k.wings.length === 2, 'kit parts');
  bugUpdate(k, 0, true, 0);
  ok(k.spots.every(([s]) => !s.visible) && k.ant.every((a) => !a.visible) && k.wings.every(([w]) => !w.visible), 'none at 0');
  bugUpdate(k, 0.5, true, 0);
  const some = k.spots.filter(([s]) => s.visible).length;
  ok(some > 0 && some < 41, 'some spots at 0.5');
  bugUpdate(k, 3, true, 0);
  ok(k.spots.every(([s]) => s.visible) && k.ant.every((a) => a.visible) && k.wings.every(([w]) => w.visible), 'all at 3');
  near(k.ant[0].scale.z, 1);
  bugUpdate(k, 3, false, 0);
  ok(k.spots.every(([s]) => !s.visible), 'hidden with the actor');
});

test('extras: a hole follows a sunk actor and grows with depth and girth', async () => {
  const { extras } = await setup({ frames: [{ actors: { leo: st({ loc: [1, 2, -1] }) } }] });
  const h = extras.actors.leo.hole;
  eq(h.children.length, 15, 'pit plus 14 rim chunks');
  poseExtras(extras, 'leo', st({ loc: [1, 2, -1] }), 0);
  eq(h.visible, true);
  near(h.scale.x, holeRadius(1, 0)); near(holeRadius(2, 1), 1.85);
  near(h.position.x, 1); near(h.position.y, 2);
  poseExtras(extras, 'leo', st({ loc: [1, 2, -0.05] }), 0);
  eq(h.visible, false);
});

test('extras: a hole at a raised sidewalk sits on the sidewalk top', async () => {
  const scene = new THREE.Scene();
  resetCtx(scene);
  const walk = new THREE.Mesh(new THREE.BoxGeometry(40, 40, 0.3), new THREE.MeshBasicMaterial());
  walk.position.set(0, 0, 0.15);
  scene.add(walk);
  near(groundZ(scene, 3, 3), 0.3, 1e-6);
  const rig = await loadAvatar('red', 'leo');
  const extras = buildExtras({ frames: [{ actors: { leo: st({ loc: [3, 3, -1] }) } }] }, { leo: rig }, {});
  poseExtras(extras, 'leo', st({ loc: [3, 3, -1] }), 0);
  near(extras.actors.leo.hole.position.z, 0.3, 1e-6);
  near(groundZ(new THREE.Scene(), 3, 3), 0);             // no floor: z 0
});

test('extras: hole heights are worked out once at setup, whatever is drawn first', async () => {
  const scene = new THREE.Scene();
  resetCtx(scene);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(40, 40, 0.3), new THREE.MeshBasicMaterial());
  floor.position.set(0, 0, 0.15);
  scene.add(floor);
  const rig = await loadAvatar('red', 'leo');
  const bake = { fps: 24, frames: [0, 1, 2].map(() => ({ actors: { leo: st({ loc: [3, 3, -1] }) } })) };
  const extras = buildExtras(bake, { leo: rig }, {});
  precomputeHoles(extras, bake);                       // setup: nothing else is visible yet
  const puff = new THREE.Mesh(new THREE.BoxGeometry(8, 8, 0.2), new THREE.MeshBasicMaterial());
  puff.position.set(3, 3, 0.45);                       // an effect puff that now sits under the rim rays
  scene.add(puff);
  poseExtras(extras, 'leo', bake.frames[2].actors.leo, 2 / 24);
  near(extras.actors.leo.hole.position.z, 0.3, 1e-6);
});
