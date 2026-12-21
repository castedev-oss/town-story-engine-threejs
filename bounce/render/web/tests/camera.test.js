import * as THREE from 'three';
import { test, eq, near, ok } from './harness.js';
import { applyCamera, blenderOrder, followShadows } from '../camera.js';

const cam = (over) => ({ pos: [0, 10, 0], target: [0, 0, 0], roll: 0, fov: 40, sx: 0, sy: 0, ...over });

test('camera: Blender euler order is reversed', () => {
  eq(blenderOrder('XZY'), 'YZX');
  eq(blenderOrder('XYZ'), 'ZYX');
  eq(blenderOrder('ZXY'), 'YXZ');
});

test('camera: lens shift goes into the projection matrix', () => {
  const c = new THREE.PerspectiveCamera();
  applyCamera(c, cam({ sx: 0.1, sy: -0.05 }), 540, 960);
  const e = c.projectionMatrix.elements;
  near(e[8], 2 * 0.1 * 960 / 540);
  near(e[9], -0.1);
  const inv = new THREE.Matrix4().copy(c.projectionMatrix).invert();
  ok(inv.equals(c.projectionMatrixInverse), 'inverse kept in step');
});

test('camera: aim, vertical fov and aspect', () => {
  const c = new THREE.PerspectiveCamera();
  applyCamera(c, cam({ fov: 50 }), 540, 960);
  eq(c.fov, 50);
  near(c.aspect, 540 / 960);
  c.updateMatrixWorld(true);
  const p = new THREE.Vector3(0, 0, 0).project(c);
  near(p.x, 0); near(p.y, 0);
  const up = new THREE.Vector3(0, 0, 1).project(c);
  ok(up.y > 0, 'world +z is up on screen');
  near(up.x, 0);
  // a point at the top edge of the vertical fov lands at ndc y = 1
  const top = new THREE.Vector3(0, 0, 10 * Math.tan(25 * Math.PI / 180)).project(c);
  near(top.y, 1, 1e-6);
});

test('camera: roll 90 turns the camera up axis to world +x (Blender convention)', () => {
  const c = new THREE.PerspectiveCamera();
  applyCamera(c, cam({ roll: 90 }), 540, 960);
  c.updateMatrixWorld(true);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(c.quaternion);
  near(up.x, 1, 1e-6); near(up.y, 0, 1e-6); near(up.z, 0, 1e-6);
});

test('camera: straight down uses the shots.py fallback basis', () => {
  const c = new THREE.PerspectiveCamera();
  applyCamera(c, cam({ pos: [0, 0, 30] }), 540, 960);
  c.updateMatrixWorld(true);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(c.quaternion);
  near(right.x, 1, 1e-6);
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion);
  near(fwd.z, -1, 1e-6);
});

test('camera: shadow lights follow the target', () => {
  const L = new THREE.DirectionalLight();
  L.userData.dir = new THREE.Vector3(0, 0.6, 0.8);
  followShadows([L], [1, 2, 3]);
  near(L.position.x, 1); near(L.position.y, 2 + 150); near(L.position.z, 3 + 200);
  eq(L.target.position.toArray(), [1, 2, 3]);
});
