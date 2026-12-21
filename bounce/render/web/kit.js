// Set-building kit: the three.js twin of the helpers in the original bounce/render/sets.py and sets_school.py.
// World is z up and in studs like the Blender sets, so set code ports number for number.
// Every set file builds into ctx.scene; anything that loads (textures, models, the font) pushes a promise to
// ctx.pending and never rejects: a missing file adds a line to ctx.warnings instead.
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { blenderOrder } from './camera.js';

THREE.Object3D.DEFAULT_UP.set(0, 0, 1);
RectAreaLightUniformsLib.init();

const D2R = Math.PI / 180;
const LOAD_MS = 15000;                       // longest wait for one file before it counts as missing

// occluders: free-standing props that may block the subject (the original sets.occluder), hidden per shot (occlusion.js).
export const ctx = { scene: null, pending: [], cutaways: [], shadowLights: [], occluders: [], mirrors: [], warnings: [] };

export function resetCtx(scene) {
  ctx.scene = scene;
  ctx.pending = [];
  ctx.cutaways = [];
  ctx.shadowLights = [];
  ctx.occluders = [];
  ctx.mirrors = [];
  ctx.warnings = [];
}

function pend(promise) {
  ctx.pending.push(promise.catch((e) => { ctx.warnings.push(String((e && e.message) || e)); }));
}

// ------------------------------------------------------------------ loading

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    const timer = setTimeout(() => { im.src = ''; reject(new Error('image ' + url + ' timed out')); }, LOAD_MS);
    im.onload = () => { clearTimeout(timer); resolve(im); };
    im.onerror = () => { clearTimeout(timer); reject(new Error('image ' + url + ' missing')); };
    im.src = url;
  });
}

async function fetchJSON(url) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), LOAD_MS);
  try {
    const r = await fetch(url, { signal: ac.signal });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function repeatTex(t, srgb) {
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 16;
  t.needsUpdate = true;
  return t;
}

// ------------------------------------------------------------------ materials

// Polygon offset layers so coplanar decals win without moving geometry: 0 = surface, 1 = text and posters,
// 2 = glows (emitMat), 3 = a part stuck on a glow (a window bar on glowing glass). Half layers (0.5, 1.5) stack
// decals on decals. Two faces in the same place on the same layer flicker: flicker.js finds them.
export function setLayer(m, layer) {
  m.userData.layer = layer;
  m.polygonOffset = layer > 0;
  m.polygonOffsetFactor = layer > 0 ? -layer : 0;
  m.polygonOffsetUnits = layer > 0 ? -4 * layer : 0;
  return m;
}

// Principled BSDF -> MeshPhysicalMaterial. Blender "Specular IOR Level" 0.5 is the default F0 0.04, which is
// three's specularIntensity 1, so specularIntensity = 2 * spec.
function principled(name, { color = '#ffffff', rough = 0.6, spec = 0.5 } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: 0, specularIntensity: 2 * spec });
  m.name = name;
  return m;
}

export function mat(name, color, rough = 0.6, emit = 0, spec = 0.35) {
  const m = principled(name, { color, rough, spec });
  if (emit) {
    m.emissive.set(color);
    m.emissiveIntensity = emit;
  } else {
    m.emissiveIntensity = 0;
  }
  return m;
}

// Pure emission (glows, glass panes, stars): no shading, no haze, optional alpha, drawn over coplanar faces.
export function emitMat(name, color, strength = 1, alpha = 1) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), fog: false });
  m.name = name;
  if (alpha < 1) { m.transparent = true; m.opacity = alpha; m.depthWrite = false; }
  return setLayer(m, 2);
}

const _lin = new Float32Array(256).map((_, i) => {
  const v = i / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
});
const toSrgb8 = (v) => {
  v = Math.min(1, Math.max(0, v));
  return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
};

// Blender's Mix "Color" blend (svm_mix_color): keep the value of a, take hue and saturation of b.
const _hsvA = { h: 0, s: 0, v: 0 }, _hsvB = { h: 0, s: 0, v: 0 }, _out = [0, 0, 0];
function rgbToHsv(r, g, b, o) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  o.v = mx; o.s = mx !== 0 ? d / mx : 0; o.h = 0;
  if (o.s !== 0) {
    const cr = (mx - r) / d, cg = (mx - g) / d, cb = (mx - b) / d;
    let h = r === mx ? cb - cg : g === mx ? 2 + cr - cb : 4 + cg - cr;
    h /= 6; if (h < 0) h += 1;
    o.h = h;
  }
  return o;
}
function hsvToRgb(h, s, v, o) {
  if (s === 0) { o[0] = o[1] = o[2] = v; return o; }
  if (h === 1) h = 0;
  h *= 6;
  const i = Math.floor(h), f = h - i, p = v * (1 - s), q = v * (1 - s * f), t = v * (1 - s * (1 - f));
  const k = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i];
  o[0] = k[0]; o[1] = k[1]; o[2] = k[2];
  return o;
}


// Hand-painted extras drawn on the photo texture before it is tinted (cheap: once per material, no new image files).
// Seeded, so every render looks the same. The texture covers `tile` studs each way, so the pictures repeat with it.
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const DETAIL = {
  // Paving slabs 3 studs wide: a dark joint with a light lip, each slab a touch lighter or darker, a few wear stains.
  paving(g, W, H) {
    const r = seeded(7), nx = 4, ny = 4, sw = W / nx, sh = H / ny;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const v = r() - 0.5;
      g.fillStyle = v > 0 ? 'rgba(255,255,255,' + (v * 0.26).toFixed(3) + ')' : 'rgba(30,26,40,' + (-v * 0.32).toFixed(3) + ')';
      g.fillRect(i * sw, j * sh, sw, sh);
    }
    for (let k = 0; k < 26; k++) {                                    // wear: soft darker and lighter patches
      const x = r() * W, y = r() * H, rad = (0.03 + r() * 0.07) * W;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      const dark = r() < 0.6;
      gr.addColorStop(0, dark ? 'rgba(40,34,50,0.16)' : 'rgba(255,255,255,0.14)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - rad, y - rad, 2 * rad, 2 * rad);
    }
    const lw = Math.max(2, W / 340);
    for (let i = 0; i < nx; i++) { g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(i * sw + lw, 0, lw, H); g.fillStyle = 'rgba(40,34,50,0.75)'; g.fillRect(i * sw - lw / 2, 0, lw, H); g.fillRect(W - lw / 2, 0, lw, H); }
    for (let j = 0; j < ny; j++) { g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(0, j * sh + lw, W, lw); g.fillStyle = 'rgba(40,34,50,0.75)'; g.fillRect(0, j * sh - lw / 2, W, lw); g.fillRect(0, H - lw / 2, W, lw); }
  },
  // Road: fine grain, two repaired patches, and a few faint hairline cracks.
  road(g, W, H) {
    const r = seeded(11);
    for (let k = 0; k < 9000; k++) {
      g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.14)';
      g.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2);
    }
    for (const [px, py, pw, ph] of [[0.12, 0.2, 0.22, 0.14], [0.6, 0.62, 0.18, 0.25]]) {
      g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(px * W, py * H, pw * W, ph * H);
      g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = 2; g.strokeRect(px * W, py * H, pw * W, ph * H);
    }
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let c = 0; c < 4; c++) {
      let x = r() * W * 0.8 + W * 0.1, y = r() * H * 0.8 + H * 0.1, a = r() * Math.PI * 2;
      g.strokeStyle = 'rgba(15,15,20,0.5)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x, y);
      for (let n = 0; n < 14; n++) { a += (r() - 0.5) * 1.0; x += Math.cos(a) * W * 0.03; y += Math.sin(a) * H * 0.03; g.lineTo(x, y); }
      g.stroke();
    }
  },
};

const _texCache = new Map();
// Tinted, brightened colour map for tex_mat, made once per (kind, tint, mix, bright): linear RGBA half floats, so a
// texture the original brightens above 1 keeps its highlights (no 8-bit clamp). Rows are flipped to match an image texture.
function tintedMap(kind, tint, tintMix, bright, detail) {
  const key = [kind, tint, tintMix, bright, detail || ''].join('|');
  if (!_texCache.has(key)) {
    _texCache.set(key, loadImage('/assets/textures/' + kind + '_col.jpg').then((im) => {
      const W = im.width, H = im.height;
      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const g = cv.getContext('2d', { willReadFrequently: true });
      g.drawImage(im, 0, 0);
      if (detail && DETAIL[detail]) DETAIL[detail](g, W, H);
      const p = g.getImageData(0, 0, W, H).data, out = new Uint16Array(W * H * 4);
      const add = bright - 1, doAdd = Math.abs(add) > 1e-3;
      const tc = new THREE.Color(tint);                         // linear, like Blender's hexcol
      rgbToHsv(tc.r, tc.g, tc.b, _hsvB);
      const doTint = tintMix > 0 && _hsvB.s !== 0;
      const half = THREE.DataUtils.toHalfFloat, one = half(1);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = 4 * (y * W + x), o = 4 * ((H - 1 - y) * W + x);
          let r = _lin[p[i]], gg = _lin[p[i + 1]], b = _lin[p[i + 2]];
          if (doTint) {
            rgbToHsv(r, gg, b, _hsvA);
            hsvToRgb(_hsvB.h, _hsvB.s, _hsvA.v, _out);
            r += (_out[0] - r) * tintMix; gg += (_out[1] - gg) * tintMix; b += (_out[2] - b) * tintMix;
          }
          if (doAdd) { r += add; gg += add; b += add; }            // Bright/Contrast node, contrast 0
          out[o] = half(Math.max(0, r)); out[o + 1] = half(Math.max(0, gg)); out[o + 2] = half(Math.max(0, b));
          out[o + 3] = one;
        }
      }
      return { data: out, width: W, height: H };
    }));
  }
  return _texCache.get(key);
}

// Mipmaps of a half-float texture are drawn by the GPU, which needs a renderable half-float format. Without it the
// texture would sample black, so it gets plain linear filtering instead. Checked once; force = true/false or null
// (check again) is for tests.
let _halfMips = null;
export function halfFloatMipmaps(force) {
  if (force !== undefined) _halfMips = force;
  if (_halfMips === null) {
    const gl = document.createElement('canvas').getContext('webgl2');
    _halfMips = Boolean(gl && (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')));
    const lose = gl && gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
  }
  return _halfMips;
}

function colourTexture({ data, width, height }) {
  const t = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  t.colorSpace = THREE.LinearSRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  const mips = halfFloatMipmaps();
  t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.generateMipmaps = mips;
  t.anisotropy = 16;
  t.needsUpdate = true;
  return t;
}

function normalImage(kind) {
  const key = 'nrm|' + kind;
  if (!_texCache.has(key)) _texCache.set(key, loadImage('/assets/textures/' + kind + '_nrm.jpg'));
  return _texCache.get(key);
}

// Image-textured ground (assets/textures/<kind>_col.jpg + _nrm.jpg), tiled every `tile` studs in world space,
// optionally tinted toward a colour. A missing colour image leaves the flat tint colour and a warning.
export function texMat(name, kind, { tile = 10, tint = '#ffffff', tintMix = 0, bright = 1, rough = 0.85, normal = 0.6, detail = '' } = {}) {
  const m = principled(name, { color: '#ffffff', rough, spec: 0.25 });
  m.userData.uv = { mode: 'xy', scale: 1 / tile };
  pend((async () => {
    let img;
    try {
      img = await tintedMap(kind, tint, tintMix, bright, detail);
    } catch (e) {
      m.color.set(tint);
      throw new Error('texture ' + kind + ' missing');
    }
    m.map = colourTexture(img);
    if (normal) {
      try {
        const nm = await normalImage(kind);
        m.normalMap = repeatTex(new THREE.Texture(nm), false);
        m.normalScale.set(normal, normal);
      } catch (e) { /* no normal map: the original skips it too */ }
    }
    m.needsUpdate = true;
  })());
  return m;
}

export const grassMat = (n = 'grass') =>
  texMat(n, 'grass', { tile: 9, tint: '#7fd13b', tintMix: 0.5, bright: 1.28, rough: 0.95, normal: 0.8 });
export const concreteMat = (n = 'concrete', tint = '#c9c5cf') =>
  texMat(n, 'concrete', { tile: 12, tint, tintMix: 0.25, bright: 1, rough: 0.9, normal: 0.5, detail: 'paving' });
export const asphaltMat = (n = 'asphalt') =>
  texMat(n, 'asphalt', { tile: 10, tint: '#44444c', tintMix: 0.2, bright: 1, rough: 0.85, normal: 0.5, detail: 'road' });

const BUMP_LINE = 'normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );';
// Blender's Bump node: Distance scales the height (three's bumpScale, in studs, same surface-gradient formula) and
// Strength blends the bumped normal with the original one: normal = normalize(mix(N, bumped, strength)).
export function blenderBump(m, strength, distance) {
  m.bumpScale = distance;
  m.userData.bumpStrength = strength;
  m.onBeforeCompile = (sh) => {
    const chunk = THREE.ShaderChunk.normal_fragment_maps;
    if (!chunk.includes(BUMP_LINE)) throw new Error('three.js bump chunk changed');
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', chunk.replace(BUMP_LINE,
      'normal = normalize( mix( normal, perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection ), '
      + strength.toFixed(6) + ' ) );'));
  };
  m.customProgramCacheKey = () => 'blender_bump_' + strength;
  return m;
}

// Bricks on vertical faces, uv = (x + y, z) * scale like the Blender node setup: brick width 1.1, row height 0.42,
// mortar 0.035 on each edge, every other row offset by half a brick, each brick a random mix of c1 and c2.
export function brickMat(name = 'brick', c1 = '#a66a5c', c2 = '#97604f', mortar = '#d4c6c0', scale = 1.7) {
  const BW = 1.1, RH = 0.42, MS = 0.035, NB = 8, NR = 16, PX = 128;
  const cv = document.createElement('canvas');
  cv.width = NB * PX; cv.height = Math.round(NR * PX * RH / BW);
  const g = cv.getContext('2d'), bw = cv.width / NB, rh = cv.height / NR;
  const ex = MS / BW * bw, ey = MS / RH * rh;
  g.fillStyle = new THREE.Color(mortar).getStyle();
  g.fillRect(0, 0, cv.width, cv.height);
  // the height for the bump: Blender's brick Fac, 1 on the mortar, 0 on the bricks
  const hv = document.createElement('canvas');
  hv.width = cv.width; hv.height = cv.height;
  const hg = hv.getContext('2d');
  hg.fillStyle = '#ffffff';
  hg.fillRect(0, 0, hv.width, hv.height);
  hg.fillStyle = '#000000';
  const a = new THREE.Color(c1), b = new THREE.Color(c2), c = new THREE.Color();
  const r = rng(7);
  for (let row = 0; row < NR; row++) {
    for (let k = -1; k < NB; k++) {
      const x = (k + (row % 2 ? 0.5 : 0)) * bw;
      g.fillStyle = c.copy(a).lerp(b, r.random()).getStyle();
      g.fillRect(x + ex, row * rh + ey, bw - 2 * ex, rh - 2 * ey);
      hg.fillRect(x + ex, row * rh + ey, bw - 2 * ex, rh - 2 * ey);
    }
  }
  const m = principled(name, { rough: 0.85, spec: 0.5 });
  m.map = repeatTex(new THREE.CanvasTexture(cv), true);
  m.bumpMap = repeatTex(new THREE.CanvasTexture(hv), false);
  blenderBump(m, 0.35, 0.03);
  m.userData.uv = { mode: 'brick', su: scale / (NB * BW), sv: scale / (NR * RH) };
  return m;
}

// Checker floor as Blender's checker at Scale 1/tile/2 on object coords: squares 2*tile studs wide in world x/y.
// UV runs 1 per 2*tile studs and the canvas holds 2x2 cells, so the map repeats every 2 UV units.
export function checkerMat(name, c1, c2, tile, rough = 0.22) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  // Blender's checker gives color2 where floor(x), floor(y) have the same parity at z = 0 (the cell at the origin)
  // and color1 where they differ. With flipY the canvas's bottom-left and top-right quarters are cells (0,0) and
  // (1,1): base c2, then c1 in the top-left and bottom-right quarters.
  g.fillStyle = new THREE.Color(c2).getStyle(); g.fillRect(0, 0, 64, 64);
  g.fillStyle = new THREE.Color(c1).getStyle(); g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32);
  const t = repeatTex(new THREE.CanvasTexture(cv), true);
  t.magFilter = THREE.NearestFilter;
  t.repeat.set(0.5, 0.5);
  const m = principled(name, { rough, spec: 0.5 });
  m.map = t;
  m.userData.uv = { mode: 'xy', scale: 1 / (2 * tile) };
  return m;
}

// ------------------------------------------------------------------ geometry

// UVs from world positions for materials that ask for them (userData.uv): Blender's object coordinates.
function worldUV(m, pos) {
  const u = m.userData.uv;
  if (!u) return null;
  const n = pos.length / 3, uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
    if (u.mode === 'xy') { uv[2 * i] = x * u.scale; uv[2 * i + 1] = y * u.scale; }
    else { uv[2 * i] = (x + y) * u.su; uv[2 * i + 1] = z * u.sv; }
  }
  return uv;
}

function meshFrom(name, pos, m, shadows) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const uv = worldUV(m, pos);
  if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();                       // not indexed: flat faces, like the Blender boxes
  const o = new THREE.Mesh(g, m);
  o.name = name;
  o.castShadow = shadows;
  o.receiveShadow = true;
  ctx.scene.add(o);
  return o;
}

const BOX_F = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];

// Many boxes and prisms merged into one mesh per material.
export class Batch {
  constructor(name) { this.name = name; this.parts = new Map(); }

  _out(m) {
    if (!this.parts.has(m)) this.parts.set(m, []);
    return this.parts.get(m);
  }

  _poly(out, vs) {
    for (let k = 1; k + 1 < vs.length; k++) out.push(...vs[0], ...vs[k], ...vs[k + 1]);
  }

  box([cx, cy, cz], [sx, sy, sz], m, yaw = 0) {
    const c = Math.cos(yaw * D2R), s = Math.sin(yaw * D2R);
    sx /= 2; sy /= 2; sz /= 2;
    const v = [[-sx, -sy, -sz], [sx, -sy, -sz], [sx, sy, -sz], [-sx, sy, -sz],
      [-sx, -sy, sz], [sx, -sy, sz], [sx, sy, sz], [-sx, sy, sz]]
      .map(([x, y, z]) => [cx + x * c - y * s, cy + x * s + y * c, cz + z]);
    const out = this._out(m);
    for (const f of BOX_F) this._poly(out, f.map((i) => v[i]));
  }

  // Frustum (r1 = 0: cone) standing on center (bottom centre).
  cone([cx, cy, cz], r0, r1, h, m, sides = 7, rot = 0) {
    const out = this._out(m), bot = [], top = [];
    for (let k = 0; k < sides; k++) {
      const a = rot + 2 * Math.PI * k / sides;
      bot.push([cx + r0 * Math.cos(a), cy + r0 * Math.sin(a), cz]);
      top.push([cx + r1 * Math.cos(a), cy + r1 * Math.sin(a), cz + h]);
    }
    for (let k = 0; k < sides; k++) {
      const k2 = (k + 1) % sides;
      if (r1 > 1e-4) this._poly(out, [bot[k], bot[k2], top[k2], top[k]]);
      else this._poly(out, [bot[k], bot[k2], [cx, cy, cz + h]]);
    }
    if (r1 > 1e-4) this._poly(out, top);
    this._poly(out, [...bot].reverse());
  }

  build(shadows = true) {
    return [...this.parts].map(([m, pos]) => meshFrom(this.name, pos, m, shadows));
  }
}

// Directions for the bevel grid across one face: the two arc ends sit on the face (0), the arc middles lean 45
// degrees out over the edge (-1, +1); with 2 segments each face is a 3 x 3 grid of quads.
const BEVEL_T = [[-1, -1], [-1, 0], [1, 0], [1, 1]];

// Corner points of a bevelled box (the original sets.box: Blender bevel modifier, width `bevel`, 2 segments, circular
// profile, clamp overlap), centred on the origin, as triangles with outward winding. Flat faces as in Blender.
export function bevelledBox(hx, hy, hz, w) {
  const h = [hx, hy, hz], out = [];
  const inner = h.map((v) => v - w);
  const vert = (a, s, gu, gv) => {
    // a: face normal axis, s: its sign; gu, gv: grid indices along the two other axes
    const b = (a + 1) % 3, c = (a + 2) % 3, d = [0, 0, 0], p = [0, 0, 0];
    d[a] = s; d[b] = BEVEL_T[gu][1]; d[c] = BEVEL_T[gv][1];
    const len = Math.hypot(d[0], d[1], d[2]);
    p[a] = s * inner[a]; p[b] = BEVEL_T[gu][0] * inner[b]; p[c] = BEVEL_T[gv][0] * inner[c];
    return [p[0] + w * d[0] / len, p[1] + w * d[1] / len, p[2] + w * d[2] / len];
  };
  for (let a = 0; a < 3; a++) {
    for (const s of [1, -1]) {
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          let q = [vert(a, s, i, j), vert(a, s, i + 1, j), vert(a, s, i + 1, j + 1), vert(a, s, i, j + 1)];
          if (s < 0) q = q.reverse();
          out.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
        }
      }
    }
  }
  return out;
}

// One box as its own mesh. bevel > 0 rounds every edge like the original sets.box (default 0.06); 0 gives a plain box.
export function box(name, loc, size, m, yaw = 0, bevel = 0.06) {
  const w = Math.min(bevel, ...size.map((v) => v / 2));
  if (!(w > 0)) {
    const b = new Batch(name);
    b.box(loc, size, m, yaw);
    return b.build()[0];
  }
  const local = bevelledBox(size[0] / 2, size[1] / 2, size[2] / 2, w);
  const c = Math.cos(yaw * D2R), s = Math.sin(yaw * D2R), pos = new Array(local.length);
  for (let i = 0; i < local.length; i += 3) {
    const x = local[i], y = local[i + 1];
    pos[i] = loc[0] + x * c - y * s; pos[i + 1] = loc[1] + x * s + y * c; pos[i + 2] = loc[2] + local[i + 2];
  }
  return meshFrom(name, pos, m, true);
}

// Horizontal rectangle at height z, facing up. Casts no shadow (it is a floor).
export function plane(name, x0, y0, x1, y1, z, m) {
  return meshFrom(name, [x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z], m, false);
}

// A real mirror (the original mirror(): metallic glass, roughness 0, base colour 0.92 0.95 0.98, plus a planar probe). The panel
// shows the room drawn from the camera's mirror image (bounce.js makeMirrors), so no floor or wall is needed. It faces
// +y at yaw 0, turned by yaw degrees about z. Without that pass (a test, a still) the panel is a plain silver.
export function mirror(loc, w, h, yaw = 0.0) {
  const m = new THREE.ShaderMaterial({
    uniforms: { tMirror: { value: null }, mirrorMatrix: { value: new THREE.Matrix4() }, on: { value: 0 },
      tint: { value: new THREE.Color(0.92, 0.95, 0.98) } },
    vertexShader: 'uniform mat4 mirrorMatrix; varying vec4 vProj;\n'
      + 'void main() { vProj = mirrorMatrix * vec4( position, 1.0 );\n'
      + 'gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: 'uniform sampler2D tMirror; uniform vec3 tint; uniform float on; varying vec4 vProj;\n'
      + 'void main() { vec3 c = on > 0.5 ? texture2DProj( tMirror, vProj ).rgb : vec3( 0.7 );\n'
      + 'gl_FragColor = vec4( c * tint, 1.0 ); }',
    fog: false,
  });
  m.name = 'mirror';
  const o = box('mirror', loc, [w, 0.05, h], m, yaw, 0);
  const a = yaw * D2R;
  ctx.mirrors.push({ mesh: o, normal: [-Math.sin(a), Math.cos(a), 0], point: loc });
  return o;
}

// ------------------------------------------------------------------ text

const FONT = 'TSE Montserrat';
let fontReady = null;
function loadFont() {
  if (!fontReady) {
    const face = new FontFace(FONT, 'url(/assets/fonts/Montserrat-800.ttf)', { weight: '800' });
    fontReady = Promise.race([
      face.load().then((f) => { document.fonts.add(f); return true; }),
      new Promise((resolve) => setTimeout(() => resolve(false), LOAD_MS)),
    ]).catch(() => false);
  }
  return fontReady;
}

// Upright text, centred on loc, facing +y with the default rot (Blender euler degrees XYZ, as sets_school.text).
// size = font size in studs. emit > 0: a glowing sign (no shading, no haze).
export function text(body, loc, size, color, rot = [90, 0, 180], emit = 0) {
  const grp = new THREE.Group();
  grp.name = 'txt';
  grp.position.set(loc[0], loc[1], loc[2]);
  grp.rotation.set(rot[0] * D2R, rot[1] * D2R, rot[2] * D2R, blenderOrder('XYZ'));
  ctx.scene.add(grp);
  pend((async () => {
    const ok = await loadFont();
    if (!ok) ctx.warnings.push('font Montserrat-800 missing');
    const px = 160, font = `800 ${px}px "${ok ? FONT : 'sans-serif'}"`;
    const cv = document.createElement('canvas'), g = cv.getContext('2d');
    g.font = font;
    const w = Math.ceil(g.measureText(body).width) + 20;
    cv.width = w; cv.height = Math.round(px * 1.25);
    g.font = font;
    g.fillStyle = new THREE.Color(color).getStyle();
    g.textBaseline = 'middle'; g.textAlign = 'center';
    g.fillText(body, w / 2, cv.height / 2);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 16;
    let m;
    if (emit) {
      m = new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1, 1, 1).multiplyScalar(emit), transparent: true, fog: false });
    } else {
      m = mat('txt', '#ffffff', 0.5);
      m.map = t; m.transparent = true; m.alphaTest = 0.3;
    }
    setLayer(m, 1);
    const o = new THREE.Mesh(new THREE.PlaneGeometry(size * w / px, size * cv.height / px), m);
    o.receiveShadow = true;
    grp.add(o);
  })());
  return grp;
}

// ------------------------------------------------------------------ Roblox models (served by FileServer /model/<id>.json)

const _models = new Map();

function vertexColours(p) {
  const n = p.f.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const vi = p.f[i], t = Math.floor(i / 3);
    pos[3 * i] = p.v[3 * vi]; pos[3 * i + 1] = p.v[3 * vi + 1]; pos[3 * i + 2] = p.v[3 * vi + 2];
    c.setRGB(p.c[3 * t], p.c[3 * t + 1], p.c[3 * t + 2], THREE.SRGBColorSpace);   // one sRGB colour per face
    col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();                                                       // flat, as in the original props.py
  let m;
  if (p.kind === 'neon') {
    // the original props.py: the lit part material (roughness 0.65) with the vertex colour as emission, strength 3.0
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0, emissive: 0xffffff,
      emissiveIntensity: 3.0 });
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n#ifdef USE_COLOR\n\ttotalEmissiveRadiance *= vColor.rgb;\n#endif');
    };
    m.customProgramCacheKey = () => 'rbx_neon';
  } else {
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: p.kind === 'glass' ? 0.08 : 0.65, metalness: 0 });
    if (p.kind === 'glass') { m.transparent = true; m.opacity = 0.35; }
  }
  m.name = 'rbx_' + p.kind;
  return [g, m];
}

async function textured(id, p) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.v, 3));
  const uv = new Float32Array(p.uv.length);
  for (let i = 0; i < uv.length; i += 2) { uv[i] = p.uv[i]; uv[i + 1] = 1 - p.uv[i + 1]; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(p.f);
  g.computeVertexNormals();                                                       // smooth, as in the original props.py
  const m = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0 });
  m.name = 'rbx_tex';
  const url = '/assets/models/' + id + '/' + p.tex;
  try {
    const t = new THREE.Texture(await loadImage(url));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 16;
    t.needsUpdate = true;
    m.map = t;
  } catch (e) {
    m.color.setRGB(p.color[0], p.color[1], p.color[2], THREE.SRGBColorSpace);
    ctx.warnings.push('model ' + id + ' texture ' + p.tex + ' missing');
  }
  return [g, m];
}

function loadModel(id) {
  if (!_models.has(id)) {
    _models.set(id, (async () => {
      const d = await fetchJSON('/model/' + encodeURIComponent(id) + '.json');
      if (!d) return null;
      const out = [];
      for (const p of d.parts) out.push(p.kind === 'tex' ? await textured(id, p) : vertexColours(p));
      return out;
    })());
  }
  return _models.get(id);
}

// A converted Roblox model (base on z = 0, centred on x/y). Missing: a warning and an empty group.
// Sets usually call sets/common.js placeProp(key, ...) instead: it takes a name from M and the `occ` flag.
export function place(modelId, loc, { yaw = 0, scale = 1, shadows = true } = {}) {
  const id = String(modelId);
  const root = new THREE.Group();
  root.name = 'model_' + id;
  root.position.set(loc[0], loc[1], loc[2]);
  root.rotation.z = yaw * D2R;
  root.scale.setScalar(scale);
  ctx.scene.add(root);
  pend(loadModel(id).then((parts) => {
    if (!parts) { _models.delete(id); throw new Error('model ' + id + ' missing'); }
    for (const [g, m] of parts) {
      const o = new THREE.Mesh(g, m);
      o.castShadow = shadows;
      o.receiveShadow = true;
      root.add(o);
    }
  }));
  return root;
}

// ------------------------------------------------------------------ lights (Blender numbers, see global constraints)

// Sun shadow box (studs): half its width, near and far; the soft sun shader below is built for these numbers.
const SUN_BOX = { half: 45, near: 1, far: 600 };

// Width (studs) of the soft edge a sun of angleDeg (Blender's sun angle, the disc's diameter) gives a shadow whose
// caster is distance studs away along the sun ray: Blender's penumbra.
export function penumbraWidth(angleDeg, distance) {
  return 2 * distance * Math.tan(angleDeg * D2R / 2);
}

// Soft sun shadows (PCSS) for directional lights whose shadow.radius is negative: -radius = 2 tan(angle / 2), the
// penumbra width per stud between caster and receiver. Per pixel: look for casters in the shadow map within the
// widest soft edge we draw (search studs between caster and receiver), average their depth, then filter the shadow
// over penumbraWidth(angle, receiver depth - caster depth), never under minTexels shadow map texels (three's own soft filter). Disc
// samples turn per pixel (interleaved gradient noise) so a wide edge is smooth grain, not bands. Other lights keep
// three's PCF soft shadows. Throws at load if a three.js upgrade changed the line this hooks into.
// Samples per pixel: final (shadow maps over 2048) / preview (2048 and under, the cheaper path).
const SOFT_SUN = { search: 20, blockerSamples: [12, 6], filterSamples: [16, 8], minTexels: 1.5 };
const SUN_SHADOW_LINE = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( '
  + 'directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, '
  + 'directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
const SHADOW_PARS_END = '\treturn mix( 1.0, shadow, shadowIntensity );\n\t}\n#endif';
if (!THREE.ShaderChunk.lights_fragment_begin.includes(SUN_SHADOW_LINE)
  || !THREE.ShaderChunk.shadowmap_pars_fragment.endsWith(SHADOW_PARS_END)) {
  throw new Error('three.js changed its directional shadow shader code');
}
const glslNum = (v) => v.toFixed(6);
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(SUN_SHADOW_LINE,
  SUN_SHADOW_LINE.replace('getShadow(', 'sunShadow('));
THREE.ShaderChunk.shadowmap_pars_fragment += `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	vec2 sunDisc( int i, int n, float turn ) {
		float a = float( i ) * 2.39996323 + turn;
		return sqrt( ( float( i ) + 0.5 ) / float( n ) ) * vec2( cos( a ), sin( a ) );
	}
	float sunShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		if ( shadowRadius >= 0.0 ) return getShadow( shadowMap, shadowMapSize, shadowIntensity, shadowBias, shadowRadius, shadowCoord );
		float spread = - shadowRadius;
		const float UV_STUDS = ${glslNum(2 * SUN_BOX.half)}, DEPTH_STUDS = ${glslNum(SUN_BOX.far - SUN_BOX.near)};
		shadowCoord.xyz /= shadowCoord.w;
		shadowCoord.z += shadowBias;
		if ( shadowCoord.x < 0.0 || shadowCoord.x > 1.0 || shadowCoord.y < 0.0 || shadowCoord.y > 1.0 || shadowCoord.z > 1.0 ) return 1.0;
		float zr = shadowCoord.z;
		bool fine = shadowMapSize.x > 2048.5;
		int nb = fine ? ${SOFT_SUN.blockerSamples[0]} : ${SOFT_SUN.blockerSamples[1]};
		int nf = fine ? ${SOFT_SUN.filterSamples[0]} : ${SOFT_SUN.filterSamples[1]};
		float turn = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
		float texel = 1.0 / shadowMapSize.x;
		float searchUV = max( 0.5 * ${glslNum(SOFT_SUN.search)} * spread / UV_STUDS, ${glslNum(SOFT_SUN.minTexels)} * texel );
		float zb = unpackRGBAToDepth( texture2D( shadowMap, shadowCoord.xy ) );
		float sum = 0.0, count = 0.0;
		if ( zb < zr ) { sum += zb; count += 1.0; }
		for ( int i = 0; i < nb; i ++ ) {
			zb = unpackRGBAToDepth( texture2D( shadowMap, shadowCoord.xy + searchUV * sunDisc( i, nb, turn ) ) );
			if ( zb < zr ) { sum += zb; count += 1.0; }
		}
		if ( count == 0.0 ) return 1.0;
		float widthUV = ( zr - sum / count ) * DEPTH_STUDS * spread / UV_STUDS;
		float r = max( 0.5 * widthUV, ${glslNum(SOFT_SUN.minTexels)} * texel );
		float lit = 0.0;
		for ( int i = 0; i < nf; i ++ ) {
			lit += texture2DCompare( shadowMap, shadowCoord.xy + r * sunDisc( i, nf, turn + 1.3 ), zr );
		}
		return mix( 1.0, lit / float( nf ), shadowIntensity );
	}
#endif`;

function shadowSetup(L, size, half, far) {
  L.castShadow = true;
  L.shadow.mapSize.set(size, size);
  const cam = L.shadow.camera;
  cam.left = cam.bottom = -half; cam.right = cam.top = half;
  cam.near = SUN_BOX.near; cam.far = far;
  cam.updateProjectionMatrix();
  L.shadow.bias = -0.0004;
  L.shadow.normalBias = 0.04;
}

// Sun from look.sun: az in camera terms (0 = behind the default camera on +y, negative = screen-left, +x).
// userData.dir points toward the light; camera.followShadows keeps it centred on the shot. Its shadow edge softens
// with distance from the caster like Blender's sun of look.sun.angle degrees (see SOFT_SUN).
export function sun(look) {
  const s = look.sun;
  if (!(s.energy > 0)) return null;
  const a = s.az * D2R, e = s.elev * D2R;
  const L = new THREE.DirectionalLight(s.color, s.energy);
  L.name = 'sun';
  L.userData.dir = new THREE.Vector3(-Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e));
  L.position.copy(L.userData.dir).multiplyScalar(250);
  if (s.shadow !== false) {
    shadowSetup(L, 4096, SUN_BOX.half, SUN_BOX.far);
    if (s.angle > 0) L.shadow.radius = -penumbraWidth(s.angle, 1);
  }
  ctx.scene.add(L, L.target);
  ctx.shadowLights.push(L);
  return L;
}

export function ambient(look) {
  const L = new THREE.AmbientLight(look.ambient.color, Math.PI * look.ambient.strength);
  ctx.scene.add(L);
  return L;
}

// Area light shadows: three.js area lights cast none, so a shadow-casting light adds them. It is a spot light at the
// panel with the panel's on-axis strength (a Lambertian panel of P watts: 0.5 * P / pi, the RectAreaLight number
// times its area) and a soft cone close to the panel's cosine spread, plus an unshadowed twin of opposite strength:
// lit surfaces get exactly nothing from the pair, surfaces in shadow lose about what this panel gave them. The small
// shadow map (blurred by PCF) stands in for the soft edge of a big panel. Past ANGLE from straight down there is no
// shadow (that light is weak and far there anyway).
const AREA_SHADOW = { angle: 70 * D2R, size: 512, near: 0.5, far: 80, bias: -0.002, normalBias: 0.08 };

function areaShadow(L, energy, color) {
  const I = 0.5 * energy / Math.PI;
  const pair = [I, -I].map((v, k) => {
    const S = new THREE.SpotLight(color, v, 0, AREA_SHADOW.angle, 1, 2);
    S.name = k ? 'area_shadow_twin' : 'area_shadow';
    S.target.position.set(0, 0, -1);                       // the panel's -z, like the RectAreaLight
    L.add(S, S.target);
    return S;
  });
  const S = pair[0];
  S.castShadow = true;
  S.userData.shadowSize = AREA_SHADOW.size;
  S.shadow.mapSize.set(AREA_SHADOW.size, AREA_SHADOW.size);
  S.shadow.camera.near = AREA_SHADOW.near;
  S.shadow.camera.far = AREA_SHADOW.far;
  S.shadow.bias = AREA_SHADOW.bias;
  S.shadow.normalBias = AREA_SHADOW.normalBias;
  ctx.shadowLights.push(S);
  return S;
}

// Blender area light (watts, w x h studs) pointing straight down, width along x; shadow as the original area_light (default
// on). Turn it afterwards with L.rotation: the shadow light turns with it.
export function areaLight(loc, [w, h], energy, color = '#fff6ea', shadow = true) {
  const L = new THREE.RectAreaLight(color, 0.5 * energy / (Math.PI * w * h), w, h);
  L.position.set(loc[0], loc[1], loc[2]);
  if (shadow) areaShadow(L, energy, color);
  ctx.scene.add(L);
  return L;
}

// Indoors: a soft, nearly overhead fill without shadows (the shadows come from the area lights). Blender final lights
// a hallway about 15% brighter on surfaces the ceiling panels reach than three.js does with the same panel watts;
// measured against the references, the fill (0.35 x the look's lights) closes most of it.
// The fill lights the room's diffuse only (Blender: the light's specular factor 0): an unshadowed overhead sun on a
// glossy floor would paint a warm streak. In the directional light loop, a light past the shadow casters keeps the
// specular the loop had before it. Interiors only (an outdoor sun casts a shadow, so it is never past them).
const DIR_LOOP_TAIL = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );\n\t}\n\t#pragma unroll_loop_end';
function fillWithoutSpecular() {
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  if (chunk.includes('fillSpecKeep')) return;
  if (!chunk.includes(DIR_LOOP_TAIL)) throw new Error('three.js changed its directional light shader code');
  const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  THREE.ShaderChunk.lights_fragment_begin = chunk.replace(DIR_LOOP_TAIL,
    '#if UNROLLED_LOOP_INDEX >= NUM_DIR_LIGHT_SHADOWS\n\t\t{ vec3 fillSpecKeep = reflectedLight.directSpecular;\n\t\t' + call
    + '\n\t\treflectedLight.directSpecular = fillSpecKeep; }\n\t#else\n\t\t' + call + '\n\t#endif\n\t}\n\t#pragma unroll_loop_end');
}

// A shadowed point keeps the unshadowed twin's negative light (see areaShadow), so a lit sum can dip under zero and
// the blur and depth of field would smear a dark fringe: the outgoing light is clamped at 0.
const OUT_LINE = 'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;';
for (const lib of [THREE.ShaderLib.physical, THREE.ShaderLib.standard]) {
  if (lib.fragmentShader.includes(OUT_LINE)) {
    lib.fragmentShader = lib.fragmentShader.replace(OUT_LINE,
      'vec3 outgoingLight = max( totalDiffuse + totalSpecular + totalEmissiveRadiance, vec3( 0.0 ) );');
  }
}

export function fillLight(intensity) {
  fillWithoutSpecular();
  const L = new THREE.DirectionalLight('#fff4e6', intensity);
  L.name = 'fill';
  L.position.set(0.15, 0.25, 1).normalize();
  ctx.scene.add(L);
  return L;
}

export function point(loc, color, energy = 300) {
  const L = new THREE.PointLight(color, energy / (4 * Math.PI), 0, 2);
  L.position.set(loc[0], loc[1], loc[2]);
  ctx.scene.add(L);
  return L;
}

// A wall group hidden on frames where the camera is behind it (outside the room). p: a point on the wall,
// n: the normal pointing into the room.
export function cutaway(objs, p, n, margin = 0.25) {
  ctx.cutaways.push({ objs, p, n, m: margin });
}

// ------------------------------------------------------------------ random

// Same numbers as Python's random.Random(seed) (MT19937, init_by_array), so set layouts match the Blender sets.
export function rng(seed) {
  const N = 624, mt = new Uint32Array(N);
  let mti = N;
  mt[0] = 19650218;
  for (let i = 1; i < N; i++) mt[i] = Math.imul(1812433253, mt[i - 1] ^ (mt[i - 1] >>> 30)) + i;
  const key = [];
  let s = Math.abs(Math.trunc(seed));
  do { key.push(s % 4294967296); s = Math.floor(s / 4294967296); } while (s > 0);
  let i = 1, j = 0;
  for (let k = Math.max(N, key.length); k; k--) {
    mt[i] = (mt[i] ^ Math.imul(mt[i - 1] ^ (mt[i - 1] >>> 30), 1664525)) + key[j] + j;
    i++; j++;
    if (i >= N) { mt[0] = mt[N - 1]; i = 1; }
    if (j >= key.length) j = 0;
  }
  for (let k = N - 1; k; k--) {
    mt[i] = (mt[i] ^ Math.imul(mt[i - 1] ^ (mt[i - 1] >>> 30), 1566083941)) - i;
    i++;
    if (i >= N) { mt[0] = mt[N - 1]; i = 1; }
  }
  mt[0] = 0x80000000;

  function next32() {
    if (mti >= N) {
      for (let k = 0; k < N; k++) {
        const y = (mt[k] & 0x80000000) | (mt[(k + 1) % N] & 0x7fffffff);
        mt[k] = mt[(k + 397) % N] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0);
      }
      mti = 0;
    }
    let y = mt[mti++];
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    y ^= y >>> 18;
    return y >>> 0;
  }
  const random = () => ((next32() >>> 5) * 67108864 + (next32() >>> 6)) / 9007199254740992;
  const below = (n) => {                         // Python _randbelow for n < 2**32
    const k = 32 - Math.clz32(n);
    let r;
    do { r = next32() >>> (32 - k); } while (r >= n);
    return r;
  };
  return {
    random,
    uniform: (a, b) => a + (b - a) * random(),
    randint: (a, b) => a + below(b - a + 1),
    choice: (arr) => {
      if (!arr.length) throw new Error('rng.choice of an empty list');
      return arr[below(arr.length)];
    },
  };
}
