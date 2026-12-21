import * as THREE from 'three';
import { test, eq, ok } from './harness.js';
import { ctx, resetCtx, rng, mat, box, plane, areaLight, checkerMat, mirror } from '../kit.js';
import { lookFor } from '../looks.js';
import { SETS } from '../sets/index.js';
import { makeComposer } from '../post.js';
import { bakeBounce, placeBounce, makeReflections, makeMirrors } from '../bounce.js';

let renderer = null;
function getRenderer() {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: false });
    renderer.setPixelRatio(1);
    renderer.setSize(8, 8);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  return renderer;
}

const probes = (scene) => {
  const out = [];
  scene.traverse((o) => { if (o.isLightProbe) out.push(o); });
  return out;
};

// Draw scene from cam into a float target; return a lookup (world point -> linear rgb).
function draw(scene, cam, S, composer = null) {
  const r = getRenderer();
  const rt = new THREE.WebGLRenderTarget(S, S, { type: THREE.FloatType });
  if (composer) composer.renderScene(rt);
  else { r.setRenderTarget(rt); r.render(scene, cam); r.setRenderTarget(null); }
  const px = new Float32Array(S * S * 4);
  r.readRenderTargetPixels(rt, 0, 0, S, S, px);
  rt.dispose();
  cam.updateMatrixWorld();
  return (p) => {
    const v = p.clone().project(cam);
    const i = (Math.round((v.y * 0.5 + 0.5) * S - 0.5) * S + Math.round((v.x * 0.5 + 0.5) * S - 0.5)) * 4;
    return [px[i], px[i + 1], px[i + 2]];
  };
}

test('bounce: an area light with shadow registers a shadow caster, without shadow none', () => {
  resetCtx(new THREE.Scene());
  const A = areaLight([0, 0, 11.7], [7, 2.2], 900, '#fff4e6', false);
  eq(ctx.shadowLights, []);
  ok(A.children.every((c) => !c.castShadow), 'no shadow light under a shadowless area light');
  const B = areaLight([0, 0, 11.7], [7, 2.2], 900, '#fff4e6', true);
  eq(ctx.shadowLights.length, 1);
  const S = ctx.shadowLights[0];
  ok(S.castShadow && S.isSpotLight, 'a spot light casts the shadow');
  ok(B.children.includes(S), 'the shadow light rides on the area light');
  // shadow only: its unshadowed twin takes the same light away again, so lit surfaces are unchanged
  const twin = B.children.find((c) => c.isSpotLight && c !== S);
  ok(twin && !twin.castShadow && twin.intensity === -S.intensity, 'a negative twin cancels the light');
  areaLight([0, 0, 11.7], [7, 2.2], 900);
  eq(ctx.shadowLights.length, 2, 'shadows are on by default, like the original area_light');
});

async function buildSet(name, look) {
  const scene = new THREE.Scene();
  resetCtx(scene);
  SETS[name](rng(7), look);
  await Promise.all(ctx.pending);
  return scene;
}

test('bounce: school_hall gets light probes, school_front none', async () => {
  const r = getRenderer();
  const hall = await buildSet('school_hall', lookFor('school_hall'));
  await bakeBounce(r, hall, lookFor('school_hall'));
  ok(probes(hall).length >= 1, 'the hallway has a light probe');
  const sh = probes(hall)[0].sh.coefficients;
  ok(sh.some((c) => c.length() > 0.01), 'the probe holds bounce light: ' + sh[0].toArray());
  placeBounce(hall, [30, 0, 3]);
  const front = await buildSet('school_front', lookFor('school_front'));
  await bakeBounce(r, front, lookFor('school_front'));
  eq(probes(front).length, 0, 'outdoors: no bounce');
  const aerial = await buildSet('school_front', lookFor('school_front', 'aerial'));
  await bakeBounce(r, aerial, lookFor('school_front', 'aerial'));
  eq(probes(aerial).length, 0, 'aerial (no haze, but outdoors): no bounce');
});

// A closed white room (12 x 12 x 8) lit by an area light and a white world, with the +x wall red; a white box
// stands near it.
function redRoom() {
  const scene = new THREE.Scene();
  resetCtx(scene);
  const white = mat('white', '#ffffff', 0.9), red = mat('red', '#ff0000', 0.9);
  box('floor', [0, 0, -0.5], [12, 12, 1], white, 0, 0);
  box('ceiling', [0, 0, 8.5], [12, 12, 1], white, 0, 0);
  box('wall_w', [-6.5, 0, 4], [1, 12, 8], white, 0, 0);
  box('wall_n', [0, 6.5, 4], [12, 1, 8], white, 0, 0);
  box('wall_s', [0, -6.5, 4], [12, 1, 8], white, 0, 0);
  box('wall_e', [6.5, 0, 4], [1, 12, 8], red, 0, 0);
  box('cube', [3.5, 0, 1], [2, 2, 2], white, 0, 0);
  areaLight([0, 0, 7.7], [3, 3], 900, '#ffffff', false);
  scene.add(new THREE.AmbientLight('#ffffff', 0.3));
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
  cam.up.set(0, 0, 1);
  cam.position.set(3.5, -5.5, 1.5);
  cam.lookAt(3.5, 0, 1);
  return { scene, cam };
}

test('bounce: a white box next to a red wall reads redder with bounce on', async () => {
  const { scene, cam } = redRoom();
  const look = { ...lookFor('school_hall'), name: 'test' };
  const at = new THREE.Vector3(3.5, -1, 1);                // the face of the box toward the camera
  const off = draw(scene, cam, 64)(at);
  await bakeBounce(getRenderer(), scene, look);
  ok(probes(scene).length >= 1, 'the room has a light probe');
  placeBounce(scene, [3.5, 0, 1]);
  const on = draw(scene, cam, 64)(at);
  const ratio = (c) => c[0] / c[1];
  ok(on[1] > 0.5 * off[1], 'the box is still lit: ' + on + ' vs ' + off);
  ok(ratio(on) > 1.05 * ratio(off), 'redder with bounce: r/g ' + ratio(on) + ' vs ' + ratio(off));
});

// A glossy grey floor with a red box standing on it, seen at a low angle: the box's mirror image lies in the floor.
function glossyFloor(rough) {
  const scene = new THREE.Scene();
  resetCtx(scene);
  plane('floor', -40, -40, 40, 40, 0, mat('floor', '#808080', rough));
  box('red', [0, 8, 2], [4, 1, 4], mat('red', '#ff0000', 0.9, 1.0), 0, 0);   // self-lit, so its mirror is clear
  scene.add(new THREE.AmbientLight('#ffffff', 1));
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
  cam.up.set(0, 0, 1);
  cam.position.set(0, -6, 2);
  cam.lookAt(0, 8, 0);
  return { scene, cam };
}

test('bounce: glossy floors reflect what stands on them, rough floors do not', () => {
  const S = 64, r = getRenderer();
  const look = { ...lookFor('school_hall'), name: 'test', bloom: 0, ao: false };
  const { scene, cam } = glossyFloor(0.16);
  const mirrorPt = new THREE.Vector3(0, 8, -2);               // the box centre mirrored below the floor
  const C = cam.position.clone(), t = C.z / (C.z - mirrorPt.z);
  const onFloor = C.clone().lerp(mirrorPt, t);                // where the line of sight crosses the floor
  const plain = makeComposer(r, scene, cam, look, S, S, 'final');
  const off = draw(scene, cam, S, plain)(onFloor);
  const refl = makeReflections(r, scene, S, S, plain.settings);
  ok(refl, 'a glossy horizontal plane gets reflections');
  const c = makeComposer(r, scene, cam, look, S, S, 'final');
  c.beforeScene.push(refl.render);
  const on = draw(scene, cam, S, c)(onFloor);
  ok(on[0] > off[0] + 0.02 && on[0] - off[0] > 3 * Math.abs(on[1] - off[1]),
    'the red box shows in the floor: ' + on + ' vs ' + off);
  eq(refl.uniforms.reflOn.value, 1);
  const under = cam.clone();
  under.position.z = -1;
  eq(refl.render(under), false, 'no mirror from under the floor');
  eq(refl.uniforms.reflOn.value, 0, 'and the floor stops sampling the last mirror');
  const rough = glossyFloor(0.6);
  eq(makeReflections(r, rough.scene, S, S, plain.settings), null, 'a rough floor gets none');
  const ck = new THREE.Scene();
  resetCtx(ck);
  plane('hall_floor', -10, -10, 10, 10, 0, checkerMat('hall_floor', '#f3ead6', '#a9bfdc', 3.0, 0.16));
  ok(makeReflections(r, ck, S, S, plain.settings), 'the hall checker floor reflects');
});

test('bounce: the bedroom mirror shows the room, and a mirror without the pass is plain silver', () => {
  const S = 64, r = getRenderer();
  const scene = new THREE.Scene();
  resetCtx(scene);
  mirror([0, -5, 3], 4, 4);                                   // faces +y
  const red = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#ff0000' }));
  red.position.set(2, 0, 3);
  scene.add(red);
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  cam.position.set(0, 14, 3);
  cam.lookAt(0, -5, 3);
  const spot = new THREE.Vector3(2 * 19 / 24, -5, 3);          // where the mirror shows the box (its image is at y = -10)
  const plain = draw(scene, cam, S)(spot);
  const mm = makeMirrors(r, scene, S, S, { msaa: 8 }, ctx.mirrors);
  ok(mm, 'a set with a mirror gets the pass');
  eq(mm.render(cam), true);
  const shown = draw(scene, cam, S)(spot);
  ok(shown[0] > 0.3 && shown[0] > 4 * shown[1], 'the red box shows in the mirror: ' + shown + ' vs ' + plain);
  ok(Math.abs(plain[0] - plain[1]) < 0.05, 'without the pass the panel is grey: ' + plain);
  eq(makeMirrors(r, scene, S, S, { msaa: 8 }, []), null);
});
