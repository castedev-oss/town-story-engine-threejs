import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { test, eq, near, ok } from './harness.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { installHaze, addSky, makeComposer, qualitySettings, applyShadowSize } from '../post.js';
import { emitMat } from '../kit.js';
import { lookFor } from '../looks.js';

let renderer = null;
function getRenderer() {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: false });
    renderer.setPixelRatio(1);
    renderer.setSize(8, 8);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
  }
  return renderer;
}

test('post: haze is per pixel, by view distance', () => {
  const lk = lookFor('school_front');
  const scene = new THREE.Scene();
  installHaze(scene, lk);
  eq(scene.fog.near, 60);
  eq(scene.fog.far, 160);
  // a black wall 100 studs away, seen from a camera at the origin looking down -z
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  wall.position.z = -100;
  scene.add(wall);
  const cam = new THREE.PerspectiveCamera(10, 1, 0.1, 1000);
  const rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.FloatType });
  const r = getRenderer();
  r.setRenderTarget(rt);
  r.render(scene, cam);
  r.setRenderTarget(null);
  const px = new Float32Array(8 * 8 * 4);
  r.readRenderTargetPixels(rt, 0, 0, 8, 8, px);
  const i = (4 * 8 + 4) * 4;
  const d = 100;                    // the pixel centre is 0.9 degrees off axis: d grows by 0.012, well inside tolerance
  const f = 0.72 * (1 - Math.exp(-(d - 60) / 160));
  const hz = new THREE.Color('#cfe6f4');
  near(px[i], f * hz.r, 2e-3, 'red');
  near(px[i + 2], f * hz.b, 2e-3, 'blue');
  rt.dispose();
});

test('post: no haze when the look has none', () => {
  const scene = new THREE.Scene();
  installHaze(scene, lookFor('school_hall'));
  eq(scene.fog, null);
});

test('post: sky uses the look stops or the day defaults', () => {
  const scene = new THREE.Scene();
  const s = addSky(scene, lookFor('school_front'));
  ok(scene.children.includes(s));
  eq(s.material.fog, false);
  eq(s.material.uniforms.count.value, 4);
  const dusk = addSky(new THREE.Scene(), lookFor('x', 'dusk'));
  eq(dusk.material.uniforms.count.value, 5);
  near(dusk.material.uniforms.pos.value[4], 1.0);
  near(dusk.material.uniforms.cloudLo.value, 0.5);
  ok(dusk.material.uniforms.k1.value.equals(new THREE.Color('#ffd2a8')));
});

test('post: composer passes follow the look', () => {
  const r = getRenderer();
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera();
  const day = makeComposer(r, scene, cam, lookFor('school_front'), 8, 8, 'preview');
  eq(day.post.passes.map((p) => p.constructor.name), ['ShaderPass', 'UnrealBloomPass', 'OutputPass', 'ShaderPass']);
  eq(day.sceneTarget.samples, 4);
  eq(day.sceneTarget.texture.type, THREE.HalfFloatType);
  ok(day.sceneTarget.depthTexture, 'the scene stage keeps its depth for AO and depth of field');
  near(day.post.passes[0].uniforms.k.value, 1, 1e-9, 'no exposure: k = 1');
  const bloom = day.post.passes[1];
  ok(bloom instanceof UnrealBloomPass);
  near(bloom.strength, 0.3 * 0.55); near(bloom.radius, 0.55 * 0.7); near(bloom.threshold, 0.9);
  const grade = day.post.passes[3];
  near(grade.uniforms.sat.value, 1.1); near(grade.uniforms.contrast.value, 0.04);
  day.render();
  const hall = makeComposer(r, scene, cam, lookFor('school_hall'), 8, 8, 'final');
  eq(hall.post.passes.length, 4);
  near(hall.post.passes[0].uniforms.k.value, 2 ** 0.05);
  eq(hall.sceneTarget.samples, 8);
  hall.render();
});

test('post: quality settings', () => {
  eq(qualitySettings('preview', 8, 0), { msaa: 4, aoScale: 0.5, shadowSize: 2048, subframes: 1 });
  eq(qualitySettings('final', 24, 0.5), { msaa: 8, aoScale: 1, shadowSize: 4096, subframes: 12 });
  eq(qualitySettings('final', 64, 0.5).subframes, 12);
  eq(qualitySettings('final', 2, 0.5).subframes, 12, 'samples do not change the sub-frame count');
  eq(qualitySettings('final', 24, 0).subframes, 1);
  eq(qualitySettings('preview', 64, 0.5).subframes, 1);
});

test('post: the composer has ambient occlusion unless the look turns it off', () => {
  const r = getRenderer();
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera();
  const fin = makeComposer(r, scene, cam, lookFor('school_front'), 16, 16, 'final');
  ok(fin.ao instanceof GTAOPass, 'final has an AO pass');
  eq([fin.ao.width, fin.ao.height], [16, 16]);
  const pre = makeComposer(r, scene, cam, lookFor('school_front'), 16, 16, qualitySettings('preview', 16, 0));
  ok(pre.ao instanceof GTAOPass, 'preview has an AO pass');
  eq([pre.ao.width, pre.ao.height], [8, 8], 'preview AO at half resolution');
  const off = makeComposer(r, scene, cam, { ...lookFor('school_front'), ao: false }, 16, 16, 'final');
  eq(off.ao, null);
  eq(off.aoInput, null);
  // AO reads a resolved single-sample copy, never the MSAA target it then draws into (safe on any driver)
  ok(fin.aoInput && fin.aoInput !== fin.sceneTarget && fin.aoInput.samples === 0, 'AO reads its own copy');
});

// A white floor lit by a sun at 45 degrees from +x; a glow block floats over it, so its shadow falls 3 studs to the
// -x side; a red box sits on camera layer 5. The camera looks straight down.
function shadowScene(look) {
  const scene = new THREE.Scene();
  const sunL = new THREE.DirectionalLight('#ffffff', 2);
  sunL.position.set(50, 0, 50);
  sunL.castShadow = true;
  Object.assign(sunL.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 200 });
  sunL.shadow.camera.updateProjectionMatrix();
  scene.add(sunL, sunL.target, new THREE.AmbientLight('#ffffff', 0.5));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
  floor.receiveShadow = true;
  const glow = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 0.2), emitMat('glow', '#ffffff', 1));
  glow.position.set(-1, 0, 3);
  glow.castShadow = true;
  const hidden = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial({ color: '#ff0000' }));
  hidden.position.set(4, 4, 1);
  hidden.layers.set(5);
  scene.add(floor, glow, hidden);
  addSky(scene, look);
  const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 5000);
  cam.position.set(0, 0, 20);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  return { scene, cam };
}

test('post: glows cast shadows with AO on and off; layers not in use stay hidden', () => {
  const S = 64, r = getRenderer();
  r.shadowMap.enabled = true;
  for (const ao of [true, false]) {
    const lk = { ...lookFor('school_hall'), name: 'test', bloom: 0, ao };
    const { scene, cam } = shadowScene(lk);
    const c = makeComposer(getRenderer(), scene, cam, lk, S, S, 'final');
    const rt = new THREE.WebGLRenderTarget(S, S, { type: THREE.FloatType });
    c.renderScene(rt);
    const px = new Float32Array(S * S * 4);
    getRenderer().readRenderTargetPixels(rt, 0, 0, S, S, px);
    rt.dispose();
    const at = (x, y, z) => {
      const v = new THREE.Vector3(x, y, z).project(cam);
      const i = (Math.round((v.y * 0.5 + 0.5) * S - 0.5) * S + Math.round((v.x * 0.5 + 0.5) * S - 0.5)) * 4;
      return [px[i], px[i + 1], px[i + 2]];
    };
    const shade = at(-4, 0, 0), open = at(-4, 5, 0), red = at(4, 4, 2), floor = at(4, -4, 0);
    ok(shade[0] < 0.7 * open[0], 'the glow casts a shadow (ao ' + ao + '): ' + shade[0] + ' vs ' + open[0]);
    ok(Math.abs(red[0] - floor[0]) < 0.02 && Math.abs(red[1] - floor[1]) < 0.02,
      'the layer 5 box is not drawn (ao ' + ao + '): ' + red + ' vs ' + floor);
  }
  r.shadowMap.enabled = false;
});

test('post: shadow maps follow the quality', () => {
  const scene = new THREE.Scene();
  const a = new THREE.DirectionalLight(); a.castShadow = true; a.shadow.mapSize.set(4096, 4096);
  const b = new THREE.SpotLight(); b.castShadow = true;
  const c = new THREE.PointLight();
  const g = new THREE.Group(); g.add(b);
  scene.add(a, g, c);
  applyShadowSize(scene, 2048);
  eq([a.shadow.mapSize.x, a.shadow.mapSize.y], [2048, 2048]);
  eq([b.shadow.mapSize.x, b.shadow.mapSize.y], [2048, 2048]);
  eq([c.shadow.mapSize.x, c.shadow.mapSize.y], [512, 512], 'lights without shadows are left alone');
});

// A white floor meeting a white wall, lit only by ambient light, seen from the front and above; a glow pane sits
// on the wall right at the corner, and the sky fills the top. Draw the scene stage into a float target.
function cornerScene(look) {
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight('#ffffff', 1));
  const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 1), white);
  floor.position.set(0, 0, -0.5);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(20, 1, 3), white);
  wall.position.set(0, 4.5, 1.5);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), emitMat('glow', '#ffffff', 0.5));
  glow.rotation.x = Math.PI / 2;
  glow.position.set(-2, 4, 0.6);
  scene.add(floor, wall, glow);
  addSky(scene, look);
  const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 5000);
  cam.up.set(0, 0, 1);
  cam.position.set(0, -6, 7);
  cam.lookAt(0, 3, 1.5);
  return { scene, cam };
}

function drawScene(look, size) {
  const { scene, cam } = cornerScene(look);
  const c = makeComposer(getRenderer(), scene, cam, look, size, size, 'final');
  const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.FloatType });
  ok(c.renderScene(rt) === rt, 'renderScene returns the target it drew into');
  const px = new Float32Array(size * size * 4);
  getRenderer().readRenderTargetPixels(rt, 0, 0, size, size, px);
  rt.dispose();
  return { px, scene, cam };
}

test('post: AO darkens the corner, not open floor, glows or the sky', () => {
  const S = 96;
  const lk = { ...lookFor('school_hall'), name: 'test', bloom: 0 };
  const on = drawScene(lk, S).px, off = drawScene({ ...lk, ao: false }, S).px;
  const { cam } = cornerScene(lk);
  cam.updateMatrixWorld();
  const at = (x, y, z) => {
    const v = new THREE.Vector3(x, y, z).project(cam);
    const i = (Math.round((v.y * 0.5 + 0.5) * S - 0.5) * S + Math.round((v.x * 0.5 + 0.5) * S - 0.5)) * 4;
    return [on[i], off[i]];
  };
  let corner = 1;                                   // the darkest ratio along the foot of the wall
  for (let y = 3.8; y < 4; y += 0.02) {
    const [cOn, cOff] = at(3, y, 0.02);
    corner = Math.min(corner, cOn / cOff);
  }
  ok(corner < 0.95, 'the corner is darker with AO: ' + corner);
  const [fOn, fOff] = at(3, 0.5, 0);              // open floor far from the wall
  ok(fOn > 0.97 * fOff, 'open floor is not darkened: ' + fOn + ' vs ' + fOff);
  const [gOn, gOff] = at(-2, 3.99, 0.4);          // the glow pane, low in the corner
  near(gOn, gOff, 1e-3, 'the glow is not darkened');
  near(gOn, 0.5, 1e-2, 'the glow pixel is the glow');
  let sky = 0;
  for (let y = S - 6; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      sky = Math.max(sky, Math.abs(on[i] - off[i]), Math.abs(on[i + 2] - off[i + 2]));
    }
  }
  ok(sky < 1e-3, 'the sky is not darkened: ' + sky);
});

test('post: night looks draw the starry night sky with no clouds', () => {
  for (const lk of [lookFor('school_front', 'night'), lookFor('school_hall_night'), lookFor('baseplate_night')]) {
    const s = addSky(new THREE.Scene(), lk);
    eq(s.material.defines.NIGHT, 1, lk.name);
    eq(s.material.defines.CLOUDS, undefined, lk.name);
    eq(s.material.uniforms.count.value, 4);
    ok(s.material.uniforms.stops.value[0].equals(new THREE.Color('#0f2029')));
    near(s.material.uniforms.pos.value[2], 0.3);
    ok(s.material.uniforms.starColor.value.equals(new THREE.Color('#8a90b8')));
  }
  const day = addSky(new THREE.Scene(), lookFor('school_front'));
  eq(day.material.defines.CLOUDS, 1);
  eq(day.material.defines.NIGHT, undefined);
});

// Draw the sky into a float target from a camera at the origin looking along dir; return the centre pixel.
function skyPixel(sky, dir) {
  const scene = new THREE.Scene();
  scene.add(sky);
  const cam = new THREE.PerspectiveCamera(1, 1, 0.1, 5000);
  cam.up.set(0, 0, 1);
  cam.lookAt(...dir);
  const rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.FloatType });
  const r = getRenderer();
  r.setRenderTarget(rt);
  r.render(scene, cam);
  r.setRenderTarget(null);
  const px = new Float32Array(8 * 8 * 4);
  r.readRenderTargetPixels(rt, 0, 0, 8, 8, px);
  rt.dispose();
  const i = (4 * 8 + 4) * 4;
  return [px[i], px[i + 1], px[i + 2]];
}

test('post: the night sky is the dark ramp, the day sky has white clouds somewhere', () => {
  const night = addSky(new THREE.Scene(), lookFor('school_front', 'night'));
  const zen = skyPixel(night, [0.001, 0, 1]);
  ok(Math.max(...zen) < 0.06, 'night overhead is dark: ' + zen);
  const day = addSky(new THREE.Scene(), lookFor('school_front'));
  let white = 0;
  for (let k = 0; k < 24; k++) {
    const a = k * Math.PI / 12;
    const c = skyPixel(day, [Math.cos(a), Math.sin(a), 0.5]);
    if (Math.min(...c) > 0.6) white++;
  }
  ok(white > 0 && white < 24, 'some directions are cloud, some clear sky: ' + white);
});

test('post: a throw in the middle of the scene stage leaves glows visible', () => {
  const r = getRenderer();
  r.shadowMap.enabled = true;
  const lk = { ...lookFor('school_hall'), name: 'test', bloom: 0 };
  const { scene, cam } = shadowScene(lk);
  const glow = scene.children.find((o) => o.isMesh && o.material.userData.layer === 2).material;
  const c = makeComposer(r, scene, cam, lk, 16, 16, 'final');
  const floor = scene.children.find((o) => o.isMesh && o.geometry.type === 'PlaneGeometry');
  floor.onBeforeRender = () => { throw new Error('boom'); };   // throws inside the first draw, glows switched off
  cam.layers.enable(3);
  let msg = null;
  try { c.renderScene(); } catch (e) { msg = e.message; }
  eq(msg, 'boom');
  ok(glow.colorWrite && glow.depthWrite, 'glow colour and depth writes are restored');
  eq(cam.layers.mask, 1 | 8, 'camera layers are restored');
  r.shadowMap.enabled = false;
});
