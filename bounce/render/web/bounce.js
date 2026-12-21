// Indoor light as Blender final draws it (raytracing, 2 diffuse bounces): bounce light from light probes baked once
// per page, and glossy floors that mirror the room. Area light shadows live in kit.areaLight.
import * as THREE from 'three';
import { LightProbeGenerator } from 'three/addons/lights/LightProbeGenerator.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { LATE_LAYER } from './post.js';

// ------------------------------------------------------------------ bounce light

// Blender final lights interiors with "fast GI" at distance 6: a ray that hits a surface within 6 studs brings back
// that surface's light (bounce, colour bleeding), a longer ray counts as the world colour (the look's ambient). The
// probes do the same: each sees the lit room in a small cube whose far plane is 6 studs away and whose background is
// the world colour. The ambient light stays as the world light; the probe holds only the difference (what nearby
// surfaces add or take away), and fades out with height (fade: full below lo, none above hi, in studs above z = 0),
// because a probe at chest height says nothing about the ceiling, whose rays reach the floor only past 6 studs.
// Probes sit under the ceiling lights. Glows and the sky stay out of the cube (the lights and the world already give
// that light). Two rounds give Blender's 2 bounces.
export const BOUNCE = { height: 3.0, cube: 32, distance: 6.0, rounds: 2, merge: 2.0, fade: [4.5, 7.5] };

// The light probe term of every lit material, faded by the height of the surface (world z). Throws at load if a
// three.js upgrade changed the line this hooks into.
const PROBE_LINE = 'irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );';
if (!THREE.ShaderChunk.lights_fragment_begin.includes(PROBE_LINE)) {
  throw new Error('three.js changed its light probe shader code');
}
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(PROBE_LINE,
  'irradiance += getLightProbeIrradiance( lightProbe, geometryNormal ) * ( 1.0 - smoothstep( '
  + BOUNCE.fade[0].toFixed(3) + ', ' + BOUNCE.fade[1].toFixed(3)
  + ', cameraPosition.z + ( vec4( geometryPosition, 0.0 ) * viewMatrix ).z ) );');

const SH_DC = 4 * Math.PI * 0.282095;            // SH coefficient 0 of a uniform radiance of 1

// Interiors lit by ceiling lights: looks with `lights` (hall, hall_night, room). Exteriors, aerial (no haze but
// outdoors) and the sunlit interior look bake nothing.
export const bounceWanted = (look) => look.lights != null;

const isGlow = (o) => o.isMesh && [].concat(o.material).some((m) => m && m.userData && m.userData.layer === 2);

function probePoints(scene) {
  const pts = [], v = new THREE.Vector3();
  scene.traverse((o) => {
    if (!o.isRectAreaLight) return;
    o.getWorldPosition(v);
    if (!pts.some((p) => Math.hypot(p[0] - v.x, p[1] - v.y) < BOUNCE.merge)) pts.push([v.x, v.y]);
  });
  if (!pts.length) {                                       // no ceiling lights: one probe in the middle of the room
    const b = new THREE.Box3();
    scene.traverse((o) => { if (o.isMesh && o.name !== 'sky') b.expandByObject(o); });
    if (b.isEmpty()) return [];
    const c = b.getCenter(v);
    pts.push([c.x, c.y]);
  }
  return pts;
}

// Bake the bounce light once, after the set is built (and before the first frame): when the look is an interior,
// adds one LightProbe to the scene holding a baked probe per ceiling light (placeBounce blends them for each shot).
// Objects in `hide` (the characters) stay out of the bake. Async: the probes read the cube back from the GPU.
export async function bakeBounce(renderer, scene, look, hide = []) {
  if (!bounceWanted(look)) return;
  const pts = probePoints(scene);
  if (!pts.length) return;
  scene.updateMatrixWorld(true);
  const hidden = [];
  scene.traverse((o) => { if ((o.name === 'sky' || isGlow(o)) && o.visible) hidden.push(o); });
  for (const o of hide) if (o && o.visible) hidden.push(o);
  for (const o of hidden) o.visible = false;
  const ambients = [];
  scene.traverse((o) => { if (o.isAmbientLight) ambients.push(o); });
  // the world colour as radiance: an ambient light of intensity k gives the irradiance of a sky of radiance k / pi
  const world = new THREE.Color(0, 0, 0);
  for (const A of ambients) world.add(A.color.clone().multiplyScalar(A.intensity / Math.PI));
  const cubeRT = new THREE.WebGLCubeRenderTarget(BOUNCE.cube, { type: THREE.HalfFloatType });
  const cubeCam = new THREE.CubeCamera(0.1, BOUNCE.distance, cubeRT);
  scene.add(cubeCam);
  const probe = new THREE.LightProbe(new THREE.SphericalHarmonics3(), 1);
  probe.name = 'bounce';
  const autoShadow = renderer.shadowMap.autoUpdate, clear = renderer.getClearColor(new THREE.Color());
  const clearAlpha = renderer.getClearAlpha();
  renderer.shadowMap.autoUpdate = false;                   // shadow maps do not depend on the camera: draw them once
  renderer.shadowMap.needsUpdate = true;
  renderer.setClearColor(world, 1);
  let sh = [];
  try {
    for (let round = 0; round < BOUNCE.rounds; round++) {
      if (round === 1) scene.add(probe);                   // round 2 sees the room lit by round 1's probes
      const next = [];
      for (let i = 0; i < pts.length; i++) {
        if (round > 0) probe.sh.copy(sh[i]);
        cubeCam.position.set(pts[i][0], pts[i][1], BOUNCE.height);
        cubeCam.updateMatrixWorld(true);
        cubeCam.update(renderer, scene);
        const got = (await LightProbeGenerator.fromCubeRenderTarget(renderer, cubeRT)).sh;
        got.coefficients[0].x -= SH_DC * world.r;          // keep only what nearby surfaces change
        got.coefficients[0].y -= SH_DC * world.g;
        got.coefficients[0].z -= SH_DC * world.b;
        next.push(got);
      }
      sh = next;
    }
  } finally {
    renderer.shadowMap.autoUpdate = autoShadow;
    renderer.setClearColor(clear, clearAlpha);
    for (const o of hidden) o.visible = true;
    scene.remove(cubeCam);
    cubeRT.dispose();
  }
  if (!probe.parent) scene.add(probe);
  probe.userData.bounce = { pts, sh, spread: spacing(pts) };
  probe.sh.copy(sh[0]);
}

// Typical distance between neighbouring probes (the blend width); 10 studs for a single probe.
function spacing(pts) {
  if (pts.length < 2) return 10;
  const d = pts.map((p) => Math.min(...pts.filter((q) => q !== p).map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))));
  d.sort((a, b) => a - b);
  return d[Math.floor(d.length / 2)];
}

// Blend the baked probes for a shot looking at target (x, y, z): nearby probes weigh most.
export function placeBounce(scene, target) {
  const probe = scene.getObjectByName('bounce');
  const b = probe && probe.userData.bounce;
  if (!b) return;
  probe.sh.zero();
  let total = 0;
  const s2 = 2 * b.spread * b.spread;
  const tmp = new THREE.SphericalHarmonics3();
  b.pts.forEach((p, i) => {
    const w = Math.exp(-((p[0] - target[0]) ** 2 + (p[1] - target[1]) ** 2) / s2) + 1e-9;
    probe.sh.add(tmp.copy(b.sh[i]).scale(w));
    total += w;
  });
  probe.sh.scale(1 / total);
}

// ------------------------------------------------------------------ glossy floor reflections

// Glossy floors (roughness under REFLECT.rough on a horizontal plane) mirror the room like Blender's raytraced
// reflections: the scene is drawn once more from the camera mirrored under the floor (at half size in final, a
// quarter in preview), blurred by the floor roughness, and the floor shader takes it as its environment light, so
// the reflection gets the usual Fresnel (strong at grazing angles, faint looking straight down). The floor's diffuse
// light is dimmed by the same specular layer, as in Blender's principled BSDF.
export const REFLECT = { rough: 0.3, blur: 0.1, stretch: 2.0 };

const BlurShader = {
  uniforms: { tDiffuse: { value: null }, dir: { value: new THREE.Vector2() } },
  vertexShader: 'varying vec2 vUv;\n'
    + 'void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  // 15-tap Gaussian; dir = sigma / 3 per tap in UV units along one axis.
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 dir; varying vec2 vUv;
    void main() {
      vec3 c = vec3(0.0); float tw = 0.0;
      for (int i = -7; i <= 7; i++) {
        float w = exp(-float(i * i) / 18.0);
        c += w * texture2D(tDiffuse, vUv + float(i) * dir).rgb; tw += w;
      }
      gl_FragColor = vec4(c / tw, 1.0);
    }`,
};

// Meshes that are glossy horizontal planes facing up, grouped by height; materials also used on anything else are
// left alone (the shader change would reach that too).
function glossyPlanes(scene) {
  scene.updateMatrixWorld(true);
  const byMat = new Map(), box = new THREE.Box3();
  scene.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    const m = o.material;
    if (!m.isMeshStandardMaterial || !(m.roughness < REFLECT.rough)) return;
    if (!byMat.has(m)) byMat.set(m, []);
    byMat.get(m).push(o);
  });
  const found = [];
  for (const [m, meshes] of byMat) {
    let ok = true;
    let users = 0;
    scene.traverse((o) => { if (o.isMesh && [].concat(o.material).includes(m)) users++; });
    const planes = [];
    for (const o of meshes) {
      box.setFromObject(o);
      const n = o.geometry.attributes.normal;
      const up = n && new THREE.Vector3().fromBufferAttribute(n, 0).transformDirection(o.matrixWorld).z > 0.999;
      const area = (box.max.x - box.min.x) * (box.max.y - box.min.y);
      if (box.max.z - box.min.z < 1e-3 && up) planes.push({ mesh: o, z: box.min.z, area });
      else ok = false;
    }
    if (ok && users === meshes.length) found.push(...planes.map((p) => ({ ...p, mat: m })));
  }
  return found;
}

const REFLECT_CHUNK = `#include <lights_fragment_maps>
  {
    vec4 rc = reflMatrix * vec4( - vViewPosition, 1.0 );
    radiance += reflOn * texture2D( tReflect, rc.xy / rc.w * 0.5 + 0.5 ).rgb;
    iblIrradiance += irradiance;            // ambient and bounce light under the specular layer too
    irradiance = vec3( 0.0 );
  }`;
const DIFFUSE_CHUNK = `#include <lights_fragment_end>
  {
    vec3 ss = vec3( 0.0 ), ms = vec3( 0.0 );
    computeMultiscattering( geometryNormal, geometryViewDir, material.specularColor, material.specularF90,
      material.roughness, ss, ms );
    reflectedLight.directDiffuse *= 1.0 - max( max( ss.r + ms.r, ss.g + ms.g ), ss.b + ms.b );
  }`;

// The area lights' own glossy highlight (LTC) would show each lit panel twice: once as the highlight, once as the
// glowing panel in the mirror. On reflective floors the highlight is kept only while the panels themselves are
// hidden (the ceiling cut away above a high camera), when the mirror cannot show them: areaSpec 0 or 1, per frame.
const RECT_FLOOR = `#if NUM_RECT_AREA_LIGHTS > 0
  void RE_Direct_RectArea_Floor( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition,
      const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal,
      const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
    ReflectedLight spec = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
    RE_Direct_RectArea_Physical( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir,
      geometryClearcoatNormal, material, spec );
    reflectedLight.directDiffuse += spec.directDiffuse;
    reflectedLight.directSpecular += areaSpec * spec.directSpecular;
  }
  #undef RE_Direct_RectArea
  #define RE_Direct_RectArea RE_Direct_RectArea_Floor
#endif`;

function patchFloor(m, uniforms) {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    Object.assign(sh.uniforms, uniforms);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n'
        + 'uniform sampler2D tReflect;\nuniform mat4 reflMatrix;\nuniform float areaSpec;\nuniform float reflOn;')
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + RECT_FLOOR)
      .replace('#include <lights_fragment_maps>', REFLECT_CHUNK)
      .replace('#include <lights_fragment_end>', DIFFUSE_CHUNK);
  };
  m.customProgramCacheKey = () => prevKey.call(m) + '|reflect';
  m.needsUpdate = true;
}

// Glow meshes right at an area light (the panel it stands for): a glow whose box holds the light's position.
function panelGlows(scene) {
  const lights = [], out = new Set(), box = new THREE.Box3(), v = new THREE.Vector3();
  scene.traverse((o) => { if (o.isRectAreaLight) lights.push(o.getWorldPosition(new THREE.Vector3())); });
  scene.traverse((o) => {
    if (!isGlow(o)) return;
    box.setFromObject(o).expandByScalar(0.5);
    if (lights.some((p) => box.containsPoint(v.copy(p)))) out.add(o);
  });
  return [...out];
}

const shownInScene = (o) => {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
};

// Reflections for the glossy floors of scene, or null when it has none. render(camera) draws the mirror (call it
// before the frame, after tagging the layers: makeComposer's beforeScene) and returns true when it drew.
export function makeReflections(renderer, scene, W, H, qs) {
  const planes = glossyPlanes(scene);
  if (!planes.length) return null;
  const main = planes.reduce((a, b) => (b.area > a.area ? b : a));
  const floors = planes.filter((p) => Math.abs(p.z - main.z) < 1e-3);
  const h = main.z;
  const rough = Math.min(...floors.map((p) => p.mat.roughness));
  const scale = qs.msaa >= 8 ? 0.5 : 0.25;
  const w = Math.max(1, Math.round(W * scale)), hh = Math.max(1, Math.round(H * scale));
  const mirrorRT = new THREE.WebGLRenderTarget(w, hh, { type: THREE.HalfFloatType });
  const blurRT = new THREE.WebGLRenderTarget(w, hh, { type: THREE.HalfFloatType, depthBuffer: false });
  for (const t of [mirrorRT.texture, blurRT.texture]) t.minFilter = t.magFilter = THREE.LinearFilter;
  const uniforms = { tReflect: { value: mirrorRT.texture }, reflMatrix: { value: new THREE.Matrix4() },
    areaSpec: { value: 1 }, reflOn: { value: 0 } };
  const panels = panelGlows(scene);
  const mats = new Set(floors.map((p) => p.mat));
  for (const m of mats) patchFloor(m, uniforms);
  const blur = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.clone(BlurShader.uniforms), vertexShader: BlurShader.vertexShader,
    fragmentShader: BlurShader.fragmentShader, depthTest: false, depthWrite: false,
  }));
  const sigma = REFLECT.blur * rough;                      // in screen heights
  const mc = new THREE.PerspectiveCamera();
  const fwd = new THREE.Vector3(), up = new THREE.Vector3(), plane = new THREE.Plane(), q = new THREE.Vector4();
  const clip = new THREE.Vector4(), n = new THREE.Vector3(0, 0, 1), pt = new THREE.Vector3(0, 0, h);

  function render(camera) {
    camera.updateMatrixWorld();
    if (camera.position.z <= h + 1e-3) {             // under the floor: no mirror this frame, nothing stale
      uniforms.reflOn.value = 0;
      uniforms.areaSpec.value = 1;
      return false;
    }
    const flip = (v) => { v.z = 2 * h - v.z; return v; };
    mc.position.copy(flip(camera.position.clone()));
    fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
    fwd.z = -fwd.z;
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    up.z = -up.z;
    mc.up.copy(up);
    mc.lookAt(fwd.add(mc.position));
    mc.updateMatrixWorld();
    mc.matrixWorldInverse.copy(mc.matrixWorld).invert();
    // the mirror image is flipped left to right: same frustum with the horizontal lens shift reversed
    const P = mc.projectionMatrix.copy(camera.projectionMatrix), e = P.elements;
    e[8] = -e[8];
    // oblique near plane on the floor (three's Reflector), so nothing under the floor shows in the mirror
    plane.setFromNormalAndCoplanarPoint(n, pt).applyMatrix4(mc.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    q.x = (Math.sign(clip.x) + e[8]) / e[0];
    q.y = (Math.sign(clip.y) + e[9]) / e[5];
    q.z = -1.0;
    q.w = (1.0 + e[10]) / e[14];
    clip.multiplyScalar(2.0 / clip.dot(q));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1.0; e[14] = clip.w;
    mc.projectionMatrixInverse.copy(P).invert();
    mc.layers.set(0);
    mc.layers.enable(LATE_LAYER);
    const shown = floors.filter((p) => p.mesh.visible);
    for (const p of shown) p.mesh.visible = false;
    const target = renderer.getRenderTarget(), autoClear = renderer.autoClear;
    try {
      renderer.autoClear = true;
      renderer.setRenderTarget(mirrorRT);
      renderer.render(scene, mc);
      const u = blur.material.uniforms;
      u.tDiffuse.value = mirrorRT.texture; u.dir.value.set(sigma * hh / w / 3, 0);
      renderer.setRenderTarget(blurRT);
      blur.render(renderer);
      u.tDiffuse.value = blurRT.texture; u.dir.value.set(0, REFLECT.stretch * sigma / 3);
      renderer.setRenderTarget(mirrorRT);
      blur.render(renderer);
    } finally {
      for (const p of shown) p.mesh.visible = true;
      renderer.setRenderTarget(target);
      renderer.autoClear = autoClear;
    }
    uniforms.areaSpec.value = panels.length && panels.some(shownInScene) ? 0 : 1;
    uniforms.reflOn.value = 1;
    // main view space -> mirror clip space, for the floor shader
    uniforms.reflMatrix.value.multiplyMatrices(P, mc.matrixWorldInverse).multiply(camera.matrixWorld);
    return true;
  }
  return { render, height: h, materials: [...mats], target: mirrorRT, uniforms };
}

// Mirrors (kit.js mirror()): each panel shows the scene drawn from the camera's image behind the panel (three's
// Reflector method, with an oblique near plane on the panel). Returns null when the set has none. Call render(camera)
// before the frame, in makeComposer's beforeScene, ahead of the floor reflections.
export function makeMirrors(renderer, scene, W, H, qs, list) {
  if (!list.length) return null;
  const scale = qs.msaa >= 8 ? 0.5 : 0.25;
  const w = Math.max(1, Math.round(W * scale)), h = Math.max(1, Math.round(H * scale));
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
  rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter;
  const vc = new THREE.PerspectiveCamera();
  const rp = new THREE.Vector3(), cp = new THREE.Vector3(), nrm = new THREE.Vector3(), view = new THREE.Vector3();
  const look = new THREE.Vector3(), tg = new THREE.Vector3(), rot = new THREE.Matrix4();
  const plane = new THREE.Plane(), q = new THREE.Vector4(), clip = new THREE.Vector4();
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  for (const mi of list) mi.mesh.material.uniforms.tMirror.value = rt.texture;

  function render(camera) {
    camera.updateMatrixWorld();
    const target = renderer.getRenderTarget(), autoClear = renderer.autoClear;
    for (const mi of list) {
      const u = mi.mesh.material.uniforms, mesh = mi.mesh;
      u.on.value = 0;
      if (!mesh.visible) continue;
      let shown = true;
      for (let p = mesh; p; p = p.parent) if (!p.visible) shown = false;
      if (!shown) continue;
      mesh.updateMatrixWorld();
      nrm.set(...mi.normal);
      rp.set(...mi.point);                                      // the panel's geometry is built in world space
      cp.setFromMatrixPosition(camera.matrixWorld);
      view.subVectors(rp, cp);
      if (view.dot(nrm) > 0) continue;                          // seen from behind
      view.reflect(nrm).negate().add(rp);
      rot.extractRotation(camera.matrixWorld);
      look.set(0, 0, -1).applyMatrix4(rot).add(cp);
      tg.subVectors(rp, look).reflect(nrm).negate().add(rp);
      vc.position.copy(view);
      vc.up.set(0, 1, 0).applyMatrix4(rot).reflect(nrm);
      vc.lookAt(tg);
      vc.far = camera.far;
      vc.updateMatrixWorld();
      vc.matrixWorldInverse.copy(vc.matrixWorld).invert();
      const P = vc.projectionMatrix.copy(camera.projectionMatrix), e = P.elements;
      u.mirrorMatrix.value.copy(bias).multiply(P).multiply(vc.matrixWorldInverse).multiply(mesh.matrixWorld);
      plane.setFromNormalAndCoplanarPoint(nrm, rp).applyMatrix4(vc.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      q.x = (Math.sign(clip.x) + e[8]) / e[0];
      q.y = (Math.sign(clip.y) + e[9]) / e[5];
      q.z = -1.0;
      q.w = (1.0 + e[10]) / e[14];
      clip.multiplyScalar(2.0 / clip.dot(q));
      e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1.0; e[14] = clip.w;
      vc.projectionMatrixInverse.copy(P).invert();
      vc.layers.set(0);
      vc.layers.enable(LATE_LAYER);
      mesh.visible = false;
      try {
        renderer.autoClear = true;
        renderer.setRenderTarget(rt);
        renderer.render(scene, vc);
      } finally {
        mesh.visible = true;
        renderer.setRenderTarget(target);
        renderer.autoClear = autoClear;
      }
      u.on.value = 1;
      break;                                                    // one render target: one mirror a frame (sets have one)
    }
    return true;
  }
  return { render, target: rt };
}

