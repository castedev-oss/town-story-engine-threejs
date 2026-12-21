// Camera and shadow-light placement from bake.json camera samples, matching Blender (z up, studs).
import * as THREE from 'three';

const D2R = Math.PI / 180;
const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _b = new THREE.Vector3();
const _m = new THREE.Matrix4();
const Z_UP = new THREE.Vector3(0, 0, 1);

// Blender euler order -> three.js order: the same rotation reads the axes the other way round.
export function blenderOrder(order) {
  return order.split('').reverse().join('');
}

// cam = {pos, target, roll (deg), fov (vertical deg), sx, sy}. The basis is bounce/camera/shots.py _basis
// (Blender to_track_quat('-Z', 'Y'), right = forward x z, straight up or down falls back to right = +x),
// then roll about the view axis like Blender's Euler(0, 0, roll). Lens shift: 1.0 = the larger frame side.
export function applyCamera(camera, cam, W, H) {
  camera.up.set(0, 0, 1);
  camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
  _f.set(cam.target[0] - cam.pos[0], cam.target[1] - cam.pos[1], cam.target[2] - cam.pos[2]).normalize();
  _r.crossVectors(_f, Z_UP);
  if (_r.lengthSq() < 1e-9) _r.set(1, 0, 0);
  _r.normalize();
  _u.crossVectors(_r, _f);
  _b.copy(_f).negate();
  camera.quaternion.setFromRotationMatrix(_m.makeBasis(_r, _u, _b));
  if (cam.roll) camera.rotateZ(cam.roll * D2R);
  camera.fov = cam.fov;
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  const e = camera.projectionMatrix.elements, big = Math.max(W, H);
  e[8] = 2 * (cam.sx || 0) * big / W;
  e[9] = 2 * (cam.sy || 0) * big / H;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

// Keep each shadow-casting directional light (those with userData.dir = unit vector toward the light) centred on
// the target, so the fixed-size shadow box always covers what the camera looks at.
export function followShadows(lights, target) {
  for (const L of lights) {
    if (!L.userData.dir) continue;                // spot lights (area light shadows) stay where they are
    L.target.position.set(target[0], target[1], target[2]);
    L.position.copy(L.target.position).addScaledVector(L.userData.dir, 250);
    L.target.updateMatrixWorld();
  }
}
