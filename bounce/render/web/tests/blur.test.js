import * as THREE from 'three';
import { test, eq, near, ok } from './harness.js';
import { subframeTimes, lerpFrame, shotRange, shotSubframeTimes } from '../blur.js';
import { makeComposer } from '../post.js';
import { lookFor } from '../looks.js';

function frameAt(k, vis = true) {
  return {
    t: k / 24, cut: k < 3 ? 1 : 2,
    cam: { pos: [k, -10 + 2 * k, 3], target: [0, k, 2], roll: k, fov: 40 + k, sx: 0.01 * k, sy: -0.02 * k },
    actors: { leo: { loc: [k, 0, 0], yaw: 0.5 * k, joints: { head: [0, 0.1 * k, 0] }, face: 'f' + k, vis } },
  };
}
const BAKE = { frames: [frameAt(0), frameAt(1), frameAt(2, true), frameAt(3, false), frameAt(4)] };

test('blur: subframeTimes is the frame itself with one sub-frame or no shutter', () => {
  eq(subframeTimes(10, 1, 0.5), [10]);
  eq(subframeTimes(10, 4, 0), [10]);
});

test('blur: subframeTimes samples the middle of n equal shutter slices, centred on the frame', () => {
  const t = subframeTimes(10, 4, 0.5);
  eq(t.length, 4);
  [9.8125, 9.9375, 10.0625, 10.1875].forEach((v, k) => near(t[k], v, 1e-9));
  const five = subframeTimes(3, 5, 1);
  [2.6, 2.8, 3, 3.2, 3.4].forEach((v, k) => near(five[k], v, 1e-9));
});

test('blur: the sub-frames spread like a continuous shutter (Blender), not wider', () => {
  // a uniform shutter of s frames has variance s^2 / 12; n slice midpoints have s^2 / 12 (1 - 1 / n^2)
  for (const n of [4, 12]) {
    const t = subframeTimes(0, n, 0.5);
    const mean = t.reduce((a, b) => a + b, 0) / n;
    const v = t.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
    near(mean, 0, 1e-12);
    near(v, 0.25 / 12 * (1 - 1 / (n * n)), 1e-12);
    ok(v <= 0.25 / 12, 'never wider than the shutter');
  }
});

test('blur: sub-frames never reach across a camera cut', () => {
  // BAKE: frames 0..2 are cut 1, frames 3..4 are cut 2
  eq(shotRange(BAKE, 1), [0, 2]);
  eq(shotRange(BAKE, 3), [3, 4]);
  eq(shotRange(BAKE, 4), [3, 4]);
  const first = shotSubframeTimes(BAKE, 3, 4, 0.5);       // the cut frame: the earlier half is held on frame 3
  eq(first.slice(0, 2), [3, 3]);
  near(first[3], 3.1875, 1e-12);
  const last = shotSubframeTimes(BAKE, 2, 4, 0.5);        // the frame before the cut does not look ahead
  eq(last.slice(2), [2, 2]);
  near(last[0], 1.8125, 1e-12);
  ok(shotSubframeTimes(BAKE, 3, 4, 0.5).every((t) => lerpFrame(BAKE, t).cut === 2));
  const noCuts = { frames: [{ cam: {} }, { cam: {} }, { cam: {} }] };   // old bakes without cut flags: one shot
  eq(shotRange(noCuts, 1), [0, 2]);
});

test('blur: lerpFrame is linear for the camera and the actors, flags from the earlier frame', () => {
  const f = lerpFrame(BAKE, 2.5);
  [2.5, -5, 3].forEach((v, k) => near(f.cam.pos[k], v, 1e-12));
  [0, 2.5, 2].forEach((v, k) => near(f.cam.target[k], v, 1e-12));
  near(f.cam.roll, 2.5, 1e-12);
  near(f.cam.fov, 42.5, 1e-12);
  near(f.cam.sx, 0.025, 1e-12);
  near(f.cam.sy, -0.05, 1e-12);
  const st = f.actors.leo;
  near(st.loc[0], 2.5, 1e-12);
  near(st.yaw, 1.25, 1e-12);
  near(st.joints.head[1], 0.25, 1e-12);
  eq(st.vis, true);                       // frame 2 is visible, frame 3 is not: hide_render is constant
  eq(st.face, 'f2');
  eq(f.cut, 1);
  eq(lerpFrame(BAKE, 3.2).actors.leo.vis, false);
  eq(BAKE.frames[2].cam.pos, [2, -6, 3]);  // the bake is not changed
});

test('blur: lerpFrame at a whole frame is that frame, and holds the ends', () => {
  ok(lerpFrame(BAKE, 1) === BAKE.frames[1]);
  ok(lerpFrame(BAKE, 4.25) === BAKE.frames[4]);       // past the last frame: the last pose
  ok(lerpFrame(BAKE, 9) === BAKE.frames[4]);
  ok(lerpFrame(BAKE, -0.25) === BAKE.frames[0]);
  const one = { frames: [frameAt(0)] };
  ok(lerpFrame(one, 0.25) === one.frames[0]);
  ok(lerpFrame(one, -0.25) === one.frames[0]);
});

test('blur: an actor missing from the next frame holds its pose', () => {
  const b = { frames: [frameAt(0), { ...frameAt(1), actors: {} }] };
  ok(lerpFrame(b, 0.5).actors.leo === b.frames[0].actors.leo);
});

test('blur: accumulate averages the scene stage results before the post chain', () => {
  const S = 8;
  const r = new THREE.WebGLRenderer({ antialias: false });
  r.setPixelRatio(1);
  r.setSize(S, S);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  const c = makeComposer(r, scene, cam, { ...lookFor('school_hall'), ao: false }, S, S, 'final');
  const colors = [[0.2, 0.4, 3.0], [1.0, 0.0, 1.0]];
  let acc = null;
  colors.forEach((rgb, k) => {
    scene.background = new THREE.Color().setRGB(...rgb, THREE.LinearSRGBColorSpace);
    c.renderScene();
    acc = c.accumulate(c.sceneTarget, 1 / colors.length, k === 0);
  });
  const px = new Uint16Array(S * S * 4);
  r.readRenderTargetPixels(acc, 0, 0, S, S, px);
  const i = (4 * S + 4) * 4;
  near(THREE.DataUtils.fromHalfFloat(px[i]), 0.6, 2e-3, 'red');
  near(THREE.DataUtils.fromHalfFloat(px[i + 1]), 0.2, 2e-3, 'green');
  near(THREE.DataUtils.fromHalfFloat(px[i + 2]), 2.0, 4e-3, 'blue, HDR kept');
  ok(acc.texture.type === THREE.HalfFloatType || acc.texture.type === THREE.FloatType);
  // starting again clears the previous frame's sum
  c.renderScene();
  acc = c.accumulate(c.sceneTarget, 1, true);
  r.readRenderTargetPixels(acc, 0, 0, S, S, px);
  near(THREE.DataUtils.fromHalfFloat(px[i]), 1.0, 2e-3, 'red after a clear');
  c.renderPost(acc);                      // the post chain reads the average
  r.dispose();
});
