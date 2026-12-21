import * as THREE from 'three';
import { test, eq, near, ok } from './harness.js';
import {
  ctx, resetCtx, mat, emitMat, texMat, grassMat, brickMat, checkerMat, setLayer, Batch, box, plane, text, place,
  sun, ambient, areaLight, point, cutaway, rng, halfFloatMipmaps, penumbraWidth,
} from '../kit.js';
import { followShadows } from '../camera.js';
import { lookFor } from '../looks.js';

const fresh = () => resetCtx(new THREE.Scene());
const positions = (mesh) => mesh.geometry.attributes.position;
const settle = () => Promise.all(ctx.pending);

test('kit: Batch.box at yaw 90 turns local +x into world +y', () => {
  fresh();
  const B = new Batch('b');
  B.box([10, 20, 1], [4, 2, 2], mat('m', '#ff0000'), 90);
  const p = positions(B.build()[0]);
  // vertex 0 is the local (-x, -y, -z) corner (-2, -1, -1): at yaw +90 it lands at (11, 18, 0), at -90 at (9, 22, 0)
  near(p.getX(0), 11, 1e-5); near(p.getY(0), 18, 1e-5); near(p.getZ(0), 0, 1e-5);
  let maxX = -1e9, maxY = -1e9;
  for (let i = 0; i < p.count; i++) { maxX = Math.max(maxX, p.getX(i)); maxY = Math.max(maxY, p.getY(i)); }
  near(maxY, 22, 1e-5, 'half the x size along +y');
  near(maxX, 11, 1e-5, 'half the y size along +x');
});

test('kit: one unbevelled box is 12 triangles, added to the scene', () => {
  fresh();
  const o = box('b', [0, 0, 0], [1, 1, 1], mat('m', '#ffffff'), 0, 0);
  eq(positions(o).count, 36);
  ok(ctx.scene.children.includes(o));
  ok(o.castShadow && o.receiveShadow);
});

test('kit: a cone with r1 0 has sides + (sides - 2) triangles', () => {
  fresh();
  const B = new Batch('c');
  B.cone([0, 0, 0], 2, 0, 5, mat('m', '#00ff00'), 7);
  eq(positions(B.build(false)[0]).count, 7 * 3 + 5 * 3);
  const F = new Batch('f');
  F.cone([0, 0, 0], 2, 1, 5, mat('m', '#00ff00'), 6);
  eq(positions(F.build()[0]).count, 6 * 6 + 2 * 4 * 3);
});

test('kit: Batch keeps one mesh per material', () => {
  fresh();
  const a = mat('a', '#ffffff'), b = mat('b', '#000000');
  const B = new Batch('x');
  B.box([0, 0, 0], [1, 1, 1], a); B.box([3, 0, 0], [1, 1, 1], b); B.box([6, 0, 0], [1, 1, 1], a);
  const out = B.build();
  eq(out.length, 2);
  eq(positions(out[0]).count, 72);
});

function uvAt(mesh, x, y, z) {
  const p = positions(mesh), uv = mesh.geometry.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(p.getX(i) - x) < 1e-6 && Math.abs(p.getY(i) - y) < 1e-6 && Math.abs(p.getZ(i) - z) < 1e-6) {
      return [uv.getX(i), uv.getY(i)];
    }
  }
  throw new Error('no vertex at ' + [x, y, z]);
}

test('kit: checker world UVs, tile 3', () => {
  fresh();
  const o = plane('floor', 0, 0, 6, 6, 0, checkerMat('ck', '#ffffff', '#000000', 3));
  const [u, v] = uvAt(o, 6, 0, 0);
  near(u, 1); near(v, 0);
  eq(o.material.roughness, 0.22);
});

test('kit: checker cells are 2 * tile studs, like Blender', () => {
  const m = checkerMat('ck', '#ffffff', '#000000', 3);
  const t = m.map, cv = t.image, g = cv.getContext('2d');
  const frac = (v) => v - Math.floor(v);
  const colourAt = (x, y) => {               // world point -> uv (worldUV) -> texture coord -> canvas pixel
    const v = new THREE.Vector2(x * m.userData.uv.scale, y * m.userData.uv.scale);
    t.updateMatrix();
    v.applyMatrix3(t.matrix);
    const px = Math.floor(frac(v.x) * cv.width), py = Math.floor((1 - frac(v.y)) * cv.height);   // flipY
    return Array.from(g.getImageData(px, py, 1, 1).data).join(',');
  };
  const C1 = '255,255,255,255', C2 = '0,0,0,255';
  eq(colourAt(1, 1), C2, 'the cell at the origin is color2, as in Blender');
  eq(colourAt(5, 1), C2, '(5,1) is in the same cell');
  eq(colourAt(7, 1), C1, '(7,1) is the next cell along x');
  eq(colourAt(1, 7), C1, 'the next cell along y');
  eq(colourAt(7, 7), C2, 'the diagonal cell');
  eq(colourAt(-1, 1), C1, 'negative x');
});

test('kit: brick UVs run along x + y', () => {
  fresh();
  const m = brickMat('brick');
  const o = box('wall', [2, 3, 1], [2, 2, 2], m, 0, 0);
  const { su, sv } = m.userData.uv;
  const [u, v] = uvAt(o, 3, 4, 2);
  near(u, 7 * su); near(v, 2 * sv);
  const [u2] = uvAt(o, 1, 4, 0);
  near(u2, 5 * su);
});

test('kit: rng is deterministic and matches Python random.Random', () => {
  const a = rng(7), b = rng(7);
  const xs = [a.random(), a.random(), a.random()];
  eq(xs, [b.random(), b.random(), b.random()]);
  near(xs[0], 0.32383276483316237, 1e-15);
  near(xs[1], 0.15084917392450192, 1e-15);
  near(xs[2], 0.6509344730398537, 1e-15);
  const c = rng(7);
  near(c.uniform(2, 5), 2.971498294499487, 1e-12);
  eq(c.choice(['a', 'b', 'c', 'd', 'e', 'f', 'g']), 'b');
  eq(c.randint(1, 6), 4);
  eq(c.choice([10, 20, 30]), 30);
  near(rng(123456789012).random(), 0.37701448538609916, 1e-15, 'seeds above 32 bits');
});

test('kit: setLayer sets the polygon offset', () => {
  const m = setLayer(mat('m', '#ffffff'), 2);
  ok(m.polygonOffset);
  eq(m.polygonOffsetFactor, -2);
  eq(m.polygonOffsetUnits, -8);
  const z = setLayer(mat('z', '#ffffff'), 0);
  eq(z.polygonOffset, false);
});

test('kit: materials carry the original values', () => {
  const m = mat('m', '#336699', 0.4, 2, 0.35);
  eq(m.roughness, 0.4);
  near(m.specularIntensity, 0.7);
  eq(m.emissiveIntensity, 2);
  ok(m.emissive.equals(m.color));
  eq(mat('d', '#ffffff').emissiveIntensity, 0);
});

test('kit: emitMat glows without haze on layer 2', () => {
  const m = emitMat('glow', '#bfe2ff', 0.9, 0.5);
  ok(m.isMeshBasicMaterial);
  eq(m.fog, false);
  eq(m.userData.layer, 2);
  eq(m.polygonOffsetFactor, -2);
  ok(m.transparent);
  eq(m.opacity, 0.5);
  const c = new THREE.Color('#bfe2ff');
  near(m.color.r, c.r * 0.9);
});

test('kit: texMat loads its image and a missing one warns', async () => {
  fresh();
  const g = grassMat();
  const bad = texMat('nothing', 'no_such_texture', { tint: '#ff0000', tintMix: 0.5 });
  await settle();
  ok(g.map && g.map.image, 'grass colour map');
  ok(g.normalMap, 'grass normal map');
  eq(g.roughness, 0.95);
  eq(bad.map, null);
  ok(ctx.warnings.some((w) => w.includes('no_such_texture')), JSON.stringify(ctx.warnings));
  eq(ctx.warnings.length, 1);
});

test('kit: place of an unknown model warns and stays empty', async () => {
  fresh();
  const g = place('nope', [1, 2, 3], { yaw: 90 });
  await settle();
  eq(g.children.length, 0);
  ok(ctx.warnings.includes('model nope missing'), JSON.stringify(ctx.warnings));
  near(g.rotation.z, Math.PI / 2);
});

test('kit: place loads a converted Roblox model', async () => {
  fresh();
  const g = place('10904552162', [0, 0, 0], { scale: 2, shadows: false });
  await settle();
  eq(ctx.warnings, []);
  ok(g.children.length > 0);
  ok(g.children.every((o) => o.isMesh && !o.castShadow));
  eq(g.scale.x, 2);
});

test('kit: text is a layer 1 plane facing +y', async () => {
  fresh();
  const g = text('HELLO', [0, 5, 3], 1.2, '#ffffff');
  await settle();
  eq(ctx.warnings, []);
  const o = g.children[0];
  ok(o && o.isMesh);
  eq(o.material.userData.layer, 1);
  g.updateMatrixWorld(true);
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(g.getWorldQuaternion(new THREE.Quaternion()));
  near(n.y, 1, 1e-6); near(n.z, 0, 1e-6);
  near(o.geometry.parameters.height, 1.2 * 1.25, 1e-6);
});

test('kit: sun follows the look and updates its shadow camera', () => {
  fresh();
  const L = sun(lookFor('school_front'));
  ok(L.isDirectionalLight && L.castShadow);
  eq(L.intensity, 2.75);
  eq(L.shadow.mapSize.x, 4096);
  near(L.shadow.camera.projectionMatrix.elements[0], 1 / 45, 1e-9);
  eq(ctx.shadowLights, [L]);
  near(L.shadow.radius, -2 * Math.tan(Math.PI / 180), 1e-12, 'a negative radius: soft sun of angle 2');
  const d = L.userData.dir;
  near(d.z, Math.sin(52 * Math.PI / 180));
  ok(d.x > 0, 'az -38 puts the sun screen-left (+x)');
  eq(sun(lookFor('school_hall')), null);
});

test('kit: light energy conversions', () => {
  fresh();
  ambient(lookFor('school_front'));
  const amb = ctx.scene.children.find((o) => o.isAmbientLight);
  near(amb.intensity, Math.PI * 0.62);
  const A = areaLight([0, 0, 11.7], [7, 2.2], 900, '#fff4e6');
  near(A.intensity, 0.5 * 900 / (Math.PI * 7 * 2.2));
  eq([A.width, A.height], [7, 2.2]);
  const down = new THREE.Vector3(0, 0, -1).applyQuaternion(A.quaternion);
  near(down.z, -1, 1e-9, 'area light shines down');
  const P = point([0, 0, 6], '#7f97ff', 600);
  near(P.intensity, 600 / (4 * Math.PI));
  eq(P.decay, 2);
  const S = ctx.shadowLights[0];
  eq(ctx.shadowLights.length, 1, 'the area light casts a shadow by default');
  near(S.intensity, 0.5 * 900 / Math.PI, 1e-9, 'the shadow light has the panel on-axis strength');
});

test('kit: cutaway and resetCtx', () => {
  const s = new THREE.Scene();
  resetCtx(s);
  cutaway(['wall'], [0, 9, 0], [0, -1, 0]);
  eq(ctx.cutaways, [{ objs: ['wall'], p: [0, 9, 0], n: [0, -1, 0], m: 0.25 }]);
  resetCtx(s);
  eq(ctx.cutaways, []);
  eq(ctx.pending, []);
  eq(ctx.warnings, []);
  eq(ctx.scene, s);
});

function bounds(mesh) {
  mesh.geometry.computeBoundingBox();
  const b = mesh.geometry.boundingBox;
  return [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z, (b.max.x + b.min.x) / 2, (b.max.y + b.min.y) / 2,
    (b.max.z + b.min.z) / 2];
}

test('kit: box is bevelled by default (0.06, 2 segments) and keeps its size', () => {
  fresh();
  const o = box('b', [3, -2, 1], [2, 1, 0.5], mat('m', '#ffffff'));
  ok(positions(o).count > 36, 'more than 36 positions, got ' + positions(o).count);
  const [sx, sy, sz, cx, cy, cz] = bounds(o);
  near(sx, 2, 1e-6); near(sy, 1, 1e-6); near(sz, 0.5, 1e-6);
  near(cx, 3, 1e-6); near(cy, -2, 1e-6); near(cz, 1, 1e-6);
  const p = positions(o);
  // a bevelled corner: no vertex sits on the sharp corner (4, -1.5, 1.25)
  for (let i = 0; i < p.count; i++) {
    ok(!(Math.abs(p.getX(i) - 4) < 1e-6 && Math.abs(p.getY(i) + 1.5) < 1e-6 && Math.abs(p.getZ(i) - 1.25) < 1e-6),
      'corner is rounded off');
  }
  const thin = box('t', [0, 0, 0], [1.6, 0.12, 1.6], mat('m', '#ffffff'), 30, 0.3);   // clamped to half of 0.12
  const [tx, ty] = bounds(thin);
  ok(tx > 1.6 * Math.cos(30 * Math.PI / 180), 'thin box still spans its width');
  ok(Number.isFinite(ty));
  eq(positions(box('f', [0, 0, 0], [1, 1, 1], mat('m', '#ffffff'), 0, 0)).count, 36);
});

test('kit: Batch boxes stay unbevelled', () => {
  fresh();
  const B = new Batch('b');
  B.box([0, 0, 0], [1, 1, 1], mat('m', '#ffffff'));
  eq(positions(B.build()[0]).count, 36);
});

// Draw one material on a plane filling an 8 x 8 float target; return the centre pixel.
let _r = null;
function drawPixel(m) {
  if (!_r) { _r = new THREE.WebGLRenderer({ antialias: false }); _r.setSize(8, 8); }
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight('#ffffff', Math.PI));
  const g = new THREE.PlaneGeometry(4, 4);
  const pl = new THREE.Mesh(g, m);
  scene.add(pl);
  const cam = new THREE.PerspectiveCamera(10, 1, 0.1, 100);
  cam.up.set(0, 1, 0);
  cam.position.set(0, 0, 10);
  cam.lookAt(0, 0, 0);
  const rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.FloatType });
  _r.setRenderTarget(rt);
  _r.render(scene, cam);
  _r.setRenderTarget(null);
  const px = new Float32Array(8 * 8 * 4);
  _r.readRenderTargetPixels(rt, 0, 0, 8, 8, px);
  rt.dispose();
  const i = (4 * 8 + 4) * 4;
  return [px[i], px[i + 1], px[i + 2]];
}

test('kit: bricks have the mortar bump, blended by strength as in Blender', () => {
  fresh();
  const m = brickMat();
  ok(m.bumpMap || m.normalMap, 'a bump or normal map');
  near(m.bumpScale, 0.03, 1e-9, 'Blender Distance');
  near(m.userData.bumpStrength, 0.35, 1e-9, 'Blender Strength');
  const sh = { fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  m.onBeforeCompile(sh);
  ok(sh.fragmentShader.includes('normalize( mix( normal, perturbNormalArb('), 'strength mixes the bumped normal');
  const c = drawPixel(m);                                  // the patched shader compiles and draws
  ok(c.every(Number.isFinite) && Math.max(...c) > 0.05, 'brick drawn: ' + c);
});

test('kit: without renderable half floats, textures skip mipmaps and never sample black', async () => {
  fresh();
  try {
    halfFloatMipmaps(false);
    const m = texMat('nomips', 'concrete', { bright: 1.5, normal: 0 });
    await settle();
    eq(m.map.generateMipmaps, false);
    eq(m.map.minFilter, THREE.LinearFilter);
    const c = drawPixel(m);
    ok(Math.min(...c) > 0.2, 'not black: ' + c);
  } finally {
    halfFloatMipmaps(null);
  }
  ok(typeof halfFloatMipmaps() === 'boolean');
});

test('kit: a texture brightened above 1 keeps its highlights', async () => {
  fresh();
  const m = texMat('bright', 'concrete', { bright: 1.5, normal: 0 });   // brightest texel 211: 0.65 + 0.5
  await settle();
  eq(ctx.warnings, []);
  const t = m.map, d = t.image.data;
  eq(t.type, THREE.HalfFloatType);
  let mx = 0;
  for (let i = 0; i < d.length; i += 4) mx = Math.max(mx, THREE.DataUtils.fromHalfFloat(d[i]));
  ok(mx > 1.0, 'a texel above 1, max was ' + mx);
});

test('kit: Roblox neon parts are lit and glow with emission 3', async () => {
  fresh();
  const root = place('11466549093', [0, 0, 0]);
  await settle();
  const neon = [];
  root.traverse((o) => { if (o.isMesh && o.material.name === 'rbx_neon') neon.push(o.material); });
  ok(neon.length > 0, 'model 11466549093 has a neon part');
  for (const m of neon) {
    ok(m.isMeshStandardMaterial, 'lit material');
    near(m.roughness, 0.65);
    near(m.emissiveIntensity, 3.0);
    ok(m.vertexColors);
  }
});

test('kit: penumbraWidth is the width of a sun of that angle over that distance', () => {
  for (const [a, d] of [[2, 1], [8, 6], [0.5, 30], [0, 5]]) {
    near(penumbraWidth(a, d), 2 * d * Math.tan(a * Math.PI / 360), 1e-9);
  }
});

// A 1 x 1 x 10 pole on a white floor under the look's sun (az 0, elev 60: the shadow falls toward -y), seen from
// straight above, 32 pixels per stud. Returns the shadow along the scanline y = -3.5 (1 lit, 0 dark): there a floor
// point sees the pole's side edges about 6 studs away along the sun ray.
let _poleR = null;
function poleShadowRow(angle, mapSize = 4096) {
  const S = 256;
  if (!_poleR) {
    _poleR = new THREE.WebGLRenderer({ antialias: false });
    _poleR.setSize(S, S);
    _poleR.shadowMap.enabled = true;
    _poleR.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  fresh();
  const look = { sun: { energy: 3, elev: 60, az: 0, color: '#ffffff', angle } };
  const L = sun(look);
  L.shadow.mapSize.set(mapSize, mapSize);
  followShadows([L], [0, -3, 0]);
  const white = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), white);
  floor.receiveShadow = true;
  const pole = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 10), white);
  pole.position.set(0, 0, 5);
  pole.castShadow = true;
  ctx.scene.add(floor, pole);
  const cam = new THREE.OrthographicCamera(-4, 4, 4, -4, 1, 100);
  cam.up.set(0, 1, 0);
  cam.position.set(0, -4, 50);
  cam.lookAt(0, -4, 0);
  cam.updateMatrixWorld();
  const rt = new THREE.WebGLRenderTarget(S, S, { type: THREE.FloatType });
  _poleR.setRenderTarget(rt);
  _poleR.render(ctx.scene, cam);
  _poleR.setRenderTarget(null);
  const px = new Float32Array(S * 4);
  const row = Math.round((-3.5 - (-8)) / 8 * S);
  _poleR.readRenderTargetPixels(rt, 0, row, S, 1, px);
  rt.dispose();
  L.shadow.map.dispose();
  const v = [];
  for (let i = 0; i < S; i++) v.push(px[i * 4]);
  const lit = Math.max(...v);
  return v.map((x) => x / lit);
}

test('kit: a wider sun angle gives the sun shadow a wider soft edge', () => {
  const soft = (row) => row.filter((s) => s > 0.1 && s < 0.9).length;
  for (const size of [4096, 2048]) {         // final and preview shadow maps (preview takes fewer samples)
    const r2 = poleShadowRow(2, size), r8 = poleShadowRow(8, size);
    ok(Math.min(...r2) < 0.1 && Math.min(...r8) < 0.1, 'the pole casts a dark shadow on the scanline (' + size + ')');
    const w2 = soft(r2), w8 = soft(r8);
    // two edges of 2 * 6 * tan(angle / 2) studs at 32 px per stud: about 13 px for angle 2, 54 px for angle 8
    ok(w8 > 2 * w2 && w8 > 30 && w8 < 60,
      'soft edge pixels (' + size + '): angle 2 gave ' + w2 + ', angle 8 gave ' + w8);
  }
});
