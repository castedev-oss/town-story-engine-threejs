// Haze, sky and the post chain (exposure, bloom, display transform, grade): the original sets.apply_haze, sets.sky
// and blender_render.build_compositor.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { DofPass } from './dof.js';

// Distance haze per pixel: f = max * (1 - exp(-max(d - start, 0) / scale)), d = view distance of the fragment.
// Replaces three's fog chunks (fogNear = start, fogFar = scale; max is baked in), so it applies to every material
// with fog on: actors, emitMat glows and the sky turn fog off. One look per page: shaders compiled before a second
// call keep the first max.
export function installHaze(scene, look) {
  const hz = look.haze;
  if (!hz) return;
  // the chunks replaced below must still be the ones three's lit and unlit shaders include (a three upgrade check)
  for (const c of ['fog_pars_vertex', 'fog_vertex', 'fog_pars_fragment', 'fog_fragment']) {
    if (!(c in THREE.ShaderChunk) || !THREE.ShaderLib.physical[/vertex/.test(c) ? 'vertexShader' : 'fragmentShader']
      .includes('#include <' + c + '>')) throw new Error('three.js changed its fog shader code (' + c + ')');
  }
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n\tvarying vec3 vFogPos;\n#endif';
  THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n\tvFogPos = mvPosition.xyz;\n#endif';
  THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n\tuniform vec3 fogColor;\n\tvarying vec3 vFogPos;\n'
    + '\tuniform float fogNear;\n\tuniform float fogFar;\n#endif';
  THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\n'
    + `\tfloat fogFactor = ${Number(hz.max).toFixed(6)} * ( 1.0 - exp( -max( length( vFogPos ) - fogNear, 0.0 ) / fogFar ) );\n`
    + '\tgl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );\n#endif';
  scene.fog = new THREE.Fog(hz.color, hz.start, hz.scale);
}

const DAY_SKY = [[0.0, '#cfe9f6'], [0.06, '#a9d6f6'], [0.25, '#5aa6f2'], [0.7, '#2a78e6']];
const DAY_CLOUDS = [[0.5, '#c8d6ea'], [0.75, '#ffffff']];
const NIGHT_SKY = [[0.0, '#0f2029'], [0.06, '#08141f'], [0.3, '#040c16'], [1.0, '#02060c']];
const MAX_STOPS = 8;

// Blender's own hash (Jenkins lookup3), Perlin noise, fBm and 2D Voronoi F1 (gpu_shader_common_hash.glsl,
// gpu_shader_material_noise.glsl, gpu_shader_material_voronoi.glsl), so the clouds and stars match Blender's.
const BLENDER_NOISE = `
  #define ROT(x, k) (((x) << (k)) | ((x) >> (32u - (k))))
  #define FINAL(a, b, c) { c ^= b; c -= ROT(b, 14u); a ^= c; a -= ROT(c, 11u); b ^= a; b -= ROT(a, 25u); \
    c ^= b; c -= ROT(b, 16u); a ^= c; a -= ROT(c, 4u); b ^= a; b -= ROT(a, 14u); c ^= b; c -= ROT(b, 24u); }
  uint hash3u(uint kx, uint ky, uint kz) {
    uint a, b, c; a = b = c = 0xdeadbeefu + (3u << 2u) + 13u;
    c += kz; b += ky; a += kx; FINAL(a, b, c); return c;
  }
  uint hash2u(uint kx, uint ky) {
    uint a, b, c; a = b = c = 0xdeadbeefu + (2u << 2u) + 13u;
    b += ky; a += kx; FINAL(a, b, c); return c;
  }
  float hashv2(vec2 k) { return float(hash2u(floatBitsToUint(k.x), floatBitsToUint(k.y))) / float(0xFFFFFFFFu); }
  float hashv3(vec3 k) {
    return float(hash3u(floatBitsToUint(k.x), floatBitsToUint(k.y), floatBitsToUint(k.z))) / float(0xFFFFFFFFu);
  }
  float ngrad(uint hash, float x, float y, float z) {
    uint h = hash & 15u;
    float u = h < 8u ? x : y;
    float vt = (h == 12u || h == 14u) ? x : z;
    float v = h < 4u ? y : vt;
    return ((h & 1u) != 0u ? -u : u) + ((h & 2u) != 0u ? -v : v);
  }
  float fade(float t) { return t * t * t * (t * (t * 6.0 - 15.0) + 10.0); }
  uint hi(int x) { return uint(x); }
  float perlin(vec3 p) {
    vec3 fl = floor(p), f = p - fl;
    int X = int(fl.x), Y = int(fl.y), Z = int(fl.z);
    float u = fade(f.x), v = fade(f.y), w = fade(f.z);
    float n000 = ngrad(hash3u(hi(X), hi(Y), hi(Z)), f.x, f.y, f.z);
    float n100 = ngrad(hash3u(hi(X + 1), hi(Y), hi(Z)), f.x - 1.0, f.y, f.z);
    float n010 = ngrad(hash3u(hi(X), hi(Y + 1), hi(Z)), f.x, f.y - 1.0, f.z);
    float n110 = ngrad(hash3u(hi(X + 1), hi(Y + 1), hi(Z)), f.x - 1.0, f.y - 1.0, f.z);
    float n001 = ngrad(hash3u(hi(X), hi(Y), hi(Z + 1)), f.x, f.y, f.z - 1.0);
    float n101 = ngrad(hash3u(hi(X + 1), hi(Y), hi(Z + 1)), f.x - 1.0, f.y, f.z - 1.0);
    float n011 = ngrad(hash3u(hi(X), hi(Y + 1), hi(Z + 1)), f.x, f.y - 1.0, f.z - 1.0);
    float n111 = ngrad(hash3u(hi(X + 1), hi(Y + 1), hi(Z + 1)), f.x - 1.0, f.y - 1.0, f.z - 1.0);
    float x0 = mix(mix(n000, n100, u), mix(n010, n110, u), v);
    float x1 = mix(mix(n001, n101, u), mix(n011, n111, u), v);
    return 0.9820 * mix(x0, x1, w);
  }
  // Noise Texture, fBm, normalized, lacunarity 2, integer detail FBM_DETAIL (a define, so the loop bound is exact and
  // small for slow shader compilers): Fac in 0..1.
  float fbm(vec3 p, float roughness) {
    float fscale = 1.0, amp = 1.0, maxamp = 0.0, sum = 0.0;
    for (int i = 0; i <= FBM_DETAIL; i++) {
      sum += perlin(fscale * p) * amp;
      maxamp += amp; amp *= roughness; fscale *= 2.0;
    }
    return 0.5 * sum / maxamp + 0.5;
  }
  // Voronoi 2D F1, euclidean: the nearest feature point (in input space) and its cell colour.
  void voronoi(vec2 co, float scale, float randomness, out vec2 position, out vec3 color) {
    vec2 coord = co * scale, cell = floor(coord), local = coord - cell;
    float best = 8.0; vec2 off = vec2(0.0), pt = vec2(0.0);
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 o = vec2(float(i), float(j)), c = cell + o;
        vec2 pp = o + vec2(hashv2(c), hashv3(vec3(c, 1.0))) * randomness;
        float d = distance(pp, local);
        if (d < best) { best = d; off = o; pt = pp; }
      }
    }
    vec2 c = cell + off;
    color = vec3(hashv2(c), hashv3(vec3(c, 1.0)), hashv3(vec3(c, 2.0)));
    position = (pt + cell) / scale;
  }
`;

const isNight = (look) => Boolean(look.night) || look.name === 'night' || look.name === 'hall_night';

// Painted skybox as the original sets.sky: a gradient by elevation, then either day clouds (fBm noise on the dome, look.clouds
// shading, else grey-blue to white) or, for night looks, the navy ramp with sparse 4-point stars. No haze, drawn
// behind everything (at the far plane).
export function addSky(scene, look) {
  const night = isNight(look);
  const stops = night ? NIGHT_SKY : (look.sky || DAY_SKY), clouds = look.clouds || DAY_CLOUDS;
  if (stops.length > MAX_STOPS) throw new Error('a sky has at most ' + MAX_STOPS + ' colour stops');
  const cols = [], pos = [];
  for (let i = 0; i < MAX_STOPS; i++) {
    const s = stops[Math.min(i, stops.length - 1)];
    cols.push(new THREE.Color(s[1]));
    pos.push(s[0]);
  }
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    defines: night ? { NIGHT: 1, FBM_DETAIL: 7 } : { CLOUDS: 1, FBM_DETAIL: 7 },   // the original clouds: detail 7
    uniforms: {
      stops: { value: cols }, pos: { value: pos }, count: { value: stops.length },
      k0: { value: new THREE.Color(clouds[0][1]) }, k1: { value: new THREE.Color(clouds[1][1]) },
      cloudLo: { value: clouds[0][0] }, cloudHi: { value: clouds[1][0] },
      starColor: { value: new THREE.Color('#8a90b8') },
    },
    vertexShader: `varying vec3 vWorld;
      void main() { vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `varying vec3 vWorld;
      uniform vec3 stops[${MAX_STOPS}]; uniform float pos[${MAX_STOPS}]; uniform int count;
      uniform vec3 k0, k1, starColor; uniform float cloudLo, cloudHi;
      ${BLENDER_NOISE}
      vec3 ramp(float z) {
        vec3 c = stops[0];
        if (z <= pos[0]) return c;
        for (int i = 1; i < ${MAX_STOPS}; i++) {
          if (i >= count) break;
          if (z <= pos[i]) return mix(stops[i - 1], stops[i], (z - pos[i - 1]) / max(pos[i] - pos[i - 1], 1e-6));
          c = stops[i];
        }
        return c;
      }
      void main() {
        vec3 dir = normalize(vWorld - cameraPosition);
        float z = dir.z;
        vec3 c = ramp(z);
        vec2 dome = dir.xy / max(z + 0.12, 0.02);                 // the original: p = xy / (z + 0.12)
      #ifdef NIGHT
        const float A = 0.29670597283903605;                        // 17 degrees about z
        vec2 q = vec2(cos(A) * dome.x - sin(A) * dome.y, sin(A) * dome.x + cos(A) * dome.y);
        vec2 vp; vec3 vc;
        voronoi(q, 1.5, 0.7, vp, vc);
        vec2 d = q - vp;
        float star = pow(max(1.0 - (sqrt(abs(d.x)) + sqrt(abs(d.y))) / 0.42, 0.0), 1.6);
        star *= (vc.r > 0.78 ? 1.0 : 0.0) * (0.45 + 0.5 * vc.g) * (z > 0.06 ? 1.0 : 0.0);
        c = mix(c, starColor, clamp(star, 0.0, 1.0));
      #endif
      #ifdef CLOUDS
        float f = fbm(vec3(dome * 0.9, 0.0), 0.58);
        float cloud = clamp((f - 0.48) / 0.14, 0.0, 1.0) * clamp((z - 0.015) * 9.0, 0.0, 1.0);
        vec3 shade = mix(k0, k1, clamp((f - cloudLo) / max(cloudHi - cloudLo, 1e-6), 0.0, 1.0));
        c = mix(c, shade, cloud * 0.95);
      #endif
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 24), m);
  s.name = 'sky';
  s.frustumCulled = false;
  s.renderOrder = 1e6;      // after every opaque object: at depth 1 it fills only what nothing covers (saves shading)
  scene.add(s);
  return s;
}

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

const ExposureShader = {
  name: 'ExposureShader',
  uniforms: { tDiffuse: { value: null }, k: { value: 1 } },
  vertexShader: VERT,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float k; varying vec2 vUv;
    void main() { vec4 c = texture2D(tDiffuse, vUv); gl_FragColor = vec4(c.rgb * k, c.a); }`,
};

// Display-space grade (after OutputPass), like Roblox ColorCorrection: saturation, contrast around mid grey, lift.
const GradeShader = {
  name: 'GradeShader',
  uniforms: { tDiffuse: { value: null }, sat: { value: 1 }, contrast: { value: 0 }, lift: { value: new THREE.Vector3() } },
  vertexShader: VERT,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float sat, contrast; uniform vec3 lift; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(lum), c, sat);
      c = c * (1.0 + contrast) - 0.5 * contrast;
      c += lift;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

// Quality settings (global constraints): preview = MSAA 4x, AO at half resolution, shadow maps 2048, no motion blur;
// final = MSAA 8x, AO at full resolution, shadow maps 4096, motion blur in FINAL_SUBFRAMES sub-frames when blur > 0
// (enough that a fast move reads as a smear like Blender's, not as separate copies; samples do not change it).
export const FINAL_SUBFRAMES = 12;
export function qualitySettings(quality, samples, blur) {
  if (quality !== 'final') return { msaa: 4, aoScale: 0.5, shadowSize: 2048, subframes: 1 };
  const subframes = blur > 0 ? FINAL_SUBFRAMES : 1;
  return { msaa: 8, aoScale: 1, shadowSize: 4096, subframes };
}

// Every shadow-casting light in the scene gets size x size shadow maps (call before the first frame), except lights
// that keep their own size (userData.shadowSize: the soft area light shadows of kit.areaLight).
export function applyShadowSize(scene, size) {
  scene.traverse((o) => {
    if (!o.isLight || !o.castShadow || !o.shadow) return;
    const n = o.userData.shadowSize || size;
    o.shadow.mapSize.set(n, n);
    if (o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
  });
}

// Ambient occlusion (three GTAO on the scene depth, normals rebuilt from depth, Poisson denoise). Radius and
// thickness in studs; intensity mixes the result in (0 = none, 1 = full GTAO). See the task 4 report for the tuning.
const AO = {
  final: { radius: 1.0, distanceExponent: 1, thickness: 1, distanceFallOff: 1, scale: 1, samples: 16 },
  preview: { radius: 1.0, distanceExponent: 1, thickness: 1, distanceFallOff: 1, scale: 1, samples: 8 },
  denoise: { final: { samples: 16, radius: 8 }, preview: { samples: 8, radius: 4 } },
  intensity: 1.0,
};

// Glows (layer 2 materials) and the sky are drawn after the AO (camera layer LATE_LAYER), so AO never darkens them.
export const LATE_LAYER = 2;

const isLate = (o) => o.name === 'sky'
  || (o.isMesh && [].concat(o.material).some((m) => m && m.userData && m.userData.layer === 2));

// GTAOPass.generateNoise with a seeded random instead of Math.random, so every page draws the same frame.
function denoiseNoise(size = 64) {
  let seed = 7;
  const simplex = new SimplexNoise({ random: () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32) });
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      const k = (i * size + j) * 4;
      data[k] = (simplex.noise(i, j) * 0.5 + 0.5) * 255;
      data[k + 1] = (simplex.noise(i + size, j) * 0.5 + 0.5) * 255;
      data[k + 2] = (simplex.noise(i, j + size) * 0.5 + 0.5) * 255;
      data[k + 3] = (simplex.noise(i + size, j + size) * 0.5 + 0.5) * 255;
    }
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

const ApplyAOShader = {
  name: 'ApplyAOShader',
  uniforms: { tDiffuse: { value: null }, tAO: { value: null }, intensity: { value: 1 } },
  vertexShader: VERT,
  fragmentShader: `uniform sampler2D tDiffuse, tAO; uniform float intensity; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float ao = texture2D(tAO, vUv).r;
      gl_FragColor = vec4(c.rgb * mix(1.0, ao, intensity), c.a);
    }`,
};

const CopyLinearShader = {
  name: 'CopyLinearShader',
  uniforms: { tDiffuse: { value: null } },
  vertexShader: VERT,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main() { gl_FragColor = texture2D(tDiffuse, vUv); }`,
};

function quadMaterial(shader) {
  return new THREE.ShaderMaterial({
    name: shader.name, uniforms: THREE.UniformsUtils.clone(shader.uniforms),
    vertexShader: shader.vertexShader, fragmentShader: shader.fragmentShader,
    blending: THREE.NoBlending, depthTest: false, depthWrite: false,
  });
}

// The look's render in two stages, so motion blur can draw the scene stage several times and post once:
//   renderScene(target = sceneTarget, {ao, dof}) draws the scene with MSAA, then AO, then the glows and the sky, then
//     depth of field (dof.focus and dof.fstop, set per frame; fstop 0 = off), and leaves linear (scene-referred)
//     colour in target, a W x H HalfFloat or Float render target; returns target. ao: false or dof: false skip those
//     steps (the flicker check, flicker.js: AO rebuilds normals from depth, so it would turn the check's tiny depth
//     nudge into colour changes, and the blur would spread a one-pixel edge into an area).
//     sceneTarget (MSAA, HalfFloat) also keeps the depth in sceneTarget.depthTexture (for depth of field).
//   renderPost(source = sceneTarget) runs exposure, bloom, the display transform and the grade to the canvas.
//   render({ao, dof}) = renderScene() then renderPost().
//   accumulate(source, weight, first) adds weight x source into a HalfFloat sum (cleared when first) and returns it:
//     motion blur averages its sub-frames' renderScene results there, then calls renderPost(sum) once.
// q: 'preview' | 'final' or a qualitySettings() object. look.ao === false turns AO off. softwareGL: no graphics card
// (depth of field then takes fewer samples).
export function makeComposer(renderer, scene, camera, look, W, H, q, { softwareGL = false } = {}) {
  const qs = typeof q === 'string' ? qualitySettings(q, 16, 0) : q;
  const level = qs.msaa >= 8 ? 'final' : 'preview';
  const depthTexture = new THREE.DepthTexture(W, H);
  const sceneTarget = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: qs.msaa, depthTexture });

  let ao = null;
  if (look.ao !== false) {
    const aw = Math.max(1, Math.round(W * qs.aoScale)), ah = Math.max(1, Math.round(H * qs.aoScale));
    // Built without a G-buffer first: r170's setGBuffer reads the pass's own normal target, which then stays unused
    // (never drawn, so it takes no GPU memory). No normal buffer: GTAO rebuilds normals from depth (no extra draw).
    ao = new GTAOPass(scene, camera, aw, ah);
    ao.setGBuffer(depthTexture);
    ao.output = GTAOPass.OUTPUT.Off;          // we apply it ourselves, before the glows
    ao.updateGtaoMaterial(AO[level]);
    ao.updatePdMaterial(AO.denoise[level]);
    ao.pdNoiseTexture.dispose();
    ao.pdNoiseTexture = ao.pdMaterial.uniforms.tNoise.value = denoiseNoise();
  }
  let applyAO = null, aoInput = null;
  if (ao) {
    // AO reads a resolved single-sample copy, never the MSAA target it then draws into: with implicit-resolve
    // drivers (WEBGL_multisampled_render_to_texture) sceneTarget.texture would be attached while it is read.
    aoInput = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false });
    applyAO = new FullScreenQuad(quadMaterial(ApplyAOShader));
    applyAO.material.uniforms.tAO.value = ao.gtaoMap;
    applyAO.material.uniforms.intensity.value = AO.intensity;
    applyAO.material.uniforms.tDiffuse.value = aoInput.texture;
  }
  const dof = new DofPass(scene, camera, W, H, level, softwareGL);
  const copy = new FullScreenQuad(quadMaterial(CopyLinearShader));
  function copyTo(src, dst) {
    copy.material.uniforms.tDiffuse.value = src.texture;
    renderer.setRenderTarget(dst);
    copy.render(renderer);
  }

  // Sky: late layer only. Glows: layers 0 and late, so they cast shadows in the first draw (three's shadow pass tests
  // object layers against the camera), but their colour and depth writes are off there; they are drawn in the late
  // draw. Lights: both layers, so both draws see the same lights (no shader re-checks).
  const glowMats = new Set();
  function tagLate() {
    glowMats.clear();
    scene.traverse((o) => {
      if (o.name === 'sky') o.layers.set(LATE_LAYER);
      else if (isLate(o)) {
        o.layers.set(0); o.layers.enable(LATE_LAYER);
        for (const m of [].concat(o.material)) if (m && m.userData && m.userData.layer === 2) glowMats.add(m);
      } else if (o.isLight) o.layers.enable(LATE_LAYER);
    });
  }

  // Hooks drawn first in each renderScene (camera) -> true when they drew (and so already drew this frame's shadow
  // maps), e.g. the floor reflections of bounce.js.
  const beforeScene = [];

  function renderScene(target = sceneTarget, { ao: useAO = true, dof: useDof = true } = {}) {
    const camLayers = camera.layers.mask, autoClear = renderer.autoClear, autoShadow = renderer.shadowMap.autoUpdate;
    const saved = [];
    try {
      tagLate();
      for (const hook of beforeScene) if (hook(camera)) renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(sceneTarget);
      renderer.autoClear = true;
      if (ao && useAO) {
        for (const m of glowMats) {
          saved.push([m, m.colorWrite, m.depthWrite]);
          m.colorWrite = false; m.depthWrite = false;
        }
        camera.layers.set(0);
        renderer.render(scene, camera);                     // everything but glows and sky (glows: shadows only)
        for (const [m, cw, dw] of saved.splice(0)) { m.colorWrite = cw; m.depthWrite = dw; }
        ao.render(renderer, null, sceneTarget);             // AO from the resolved depth
        copyTo(sceneTarget, aoInput);
        // the colour times AO, drawn back into the MSAA buffer (its depth stays for the late draw)
        renderer.autoClear = false;
        renderer.setRenderTarget(sceneTarget);
        applyAO.render(renderer);
        camera.layers.set(LATE_LAYER);
        renderer.shadowMap.autoUpdate = false;              // shadow maps are already drawn for this frame
        renderer.render(scene, camera);
      } else {
        camera.layers.set(0);
        camera.layers.enable(LATE_LAYER);
        renderer.render(scene, camera);
      }
      // depth of field reads the resolved colour and depth (its own packed copy) and draws straight into target
      const blurred = useDof && dof.render(renderer, sceneTarget.texture, sceneTarget.depthTexture, target);
      if (!blurred && target !== sceneTarget) {
        copyTo(sceneTarget, target);
      }
    } finally {                                             // a throw never leaves glows invisible
      for (const [m, cw, dw] of saved) { m.colorWrite = cw; m.depthWrite = dw; }
      camera.layers.mask = camLayers;
      renderer.autoClear = autoClear;
      renderer.shadowMap.autoUpdate = autoShadow;
      renderer.setRenderTarget(null);
    }
    return target;
  }

  // Post stage: an EffectComposer whose first pass reads the scene stage's output directly (exposure, k = 1 if none).
  const post = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType }));
  const source = new ShaderPass(ExposureShader, null);
  source.uniforms.k.value = 2 ** (look.exposure || 0);
  post.addPass(source);
  if (look.bloom) {
    post.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), look.bloom * 0.55, look.bloom_size * 0.7,
      look.bloom_threshold));
  }
  post.addPass(new OutputPass());
  const g = new ShaderPass(GradeShader);
  g.uniforms.sat.value = look.sat;
  g.uniforms.contrast.value = look.contrast;
  g.uniforms.lift.value.set(...(look.lift || [0, 0, 0]));
  post.addPass(g);
  post.setSize(W, H);

  function renderPost(src = sceneTarget) {
    source.uniforms.tDiffuse.value = src.texture;
    post.render();
  }

  // Motion blur: adds weight x a scene stage result (scene linear HDR, after AO and depth of field) into a half float
  // sum, cleared first when `first`; returns the sum for renderPost, so bloom runs once per output frame.
  let sum = null, add = null;
  function accumulate(src = sceneTarget, weight = 1, first = false) {
    if (!sum) {
      sum = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false });
      add = new FullScreenQuad(new THREE.ShaderMaterial({
        uniforms: { tDiffuse: { value: null }, weight: { value: 1 } }, vertexShader: VERT,
        fragmentShader: `uniform sampler2D tDiffuse; uniform float weight; varying vec2 vUv;
          void main() { gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb * weight, weight); }`,
        blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor, depthTest: false, depthWrite: false,
      }));
    }
    const autoClear = renderer.autoClear;
    renderer.setRenderTarget(sum);
    if (first) {
      const color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, false, false);
      renderer.setClearColor(color, alpha);
    }
    renderer.autoClear = false;
    add.material.uniforms.tDiffuse.value = src.texture;
    add.material.uniforms.weight.value = weight;
    add.render(renderer);
    renderer.autoClear = autoClear;
    renderer.setRenderTarget(null);
    return sum;
  }

  return {
    settings: qs, sceneTarget, depthTexture: sceneTarget.depthTexture, ao, aoInput, dof, post, beforeScene,
    renderScene, renderPost, accumulate, render(opts) { renderScene(sceneTarget, opts); renderPost(); },
  };
}
