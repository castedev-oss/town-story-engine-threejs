// Outfits worn over a character ("wear" in plan.json): plate armor and robes built from real metal-looking plates, one
// merged mesh per material and body part, so a crowd of knights stays light. Every piece hangs on the body part it
// covers, so it follows each pose, "grow" and jump.
//   buildWear(style, rig) -> {set(on), sway(t)}    style: hero | knight | knight_dark | wizard
//   metal(kind)           -> a shiny material (props.js uses it for the swords)
// Units: studs. A body part's own box (arm 1 x 1 x 2, torso 2 x 1 x 2) is centred on its mesh; +y is the front.
import * as THREE from 'three';
import { ctx, bevelledBox, setLayer } from './kit.js';
import { blenderOrder } from './camera.js';

const D2R = Math.PI / 180;
export const STYLES = ['hero', 'knight', 'knight_dark', 'wizard'];

// ------------------------------------------------------------------ materials

// A small painted sky (bright horizon band, dark ground) that the metal reflects: without it metal looks black.
let _env = null;
function envMap() {
  if (_env) return _env;
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 128;
  const g = cv.getContext('2d');
  const G = g.createLinearGradient(0, 0, 0, 128);
  for (const [s, c] of [[0, '#8fb8ea'], [0.3, '#dbeaff'], [0.46, '#ffffff'], [0.52, '#a99b8c'], [0.62, '#5d5a63'], [1, '#34343d']]) G.addColorStop(s, c);
  g.fillStyle = G; g.fillRect(0, 0, 256, 128);
  g.fillStyle = 'rgba(255,255,255,0.95)';                    // two soft windows of light, for crisp highlights
  g.fillRect(28, 18, 34, 26); g.fillRect(150, 12, 22, 34);
  g.fillStyle = 'rgba(40,48,70,0.55)'; g.fillRect(84, 30, 26, 30); g.fillRect(200, 26, 30, 34);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.mapping = THREE.EquirectangularReflectionMapping;
  _env = t;
  return t;
}

const LOOKS = {
  silver: ['#dfe5ee', 0.9, 0.24], steel: ['#9aa5b5', 0.9, 0.34], iron: ['#5b6474', 0.85, 0.42], black: ['#2a2e3a', 0.8, 0.36],
  gold: ['#ffc23a', 0.95, 0.24], darkgold: ['#c98a1e', 0.9, 0.36], edge: ['#f7fbff', 0.95, 0.12],
  leather: ['#5a3522', 0, 0.8], cloth_red: ['#c4152c', 0, 0.85], cloth_deep: ['#7d0d1f', 0, 0.9], cloth_blue: ['#24479b', 0, 0.85],
  robe: ['#4a2aa8', 0, 0.85], robe_dark: ['#2f1a75', 0, 0.9], beard: ['#f2f2f4', 0, 0.95], wood: ['#6b4226', 0, 0.85],
};
// Colours for the animals in beasts.js, drawn with the same smith.
Object.assign(LOOKS, {
  scale: ['#b3162a', 0.25, 0.45], scale_dark: ['#6d0c1c', 0.25, 0.5], belly: ['#f0b04a', 0.1, 0.55], horn: ['#f3e6c8', 0, 0.5],
  membrane: ['#e8542a', 0, 0.7], mouth: ['#3a0610', 0, 0.8], pupil: ['#0c0c10', 0, 0.3], white: ['#ffffff', 0, 0.5],
  horse: ['#9a5a2c', 0, 0.75], horse_dark: ['#4a2814', 0, 0.85], hoof: ['#26201d', 0, 0.6],
  bird: ['#8b95a8', 0, 0.7], bird_dark: ['#566074', 0, 0.7], bird_neck: ['#3fa58a', 0.4, 0.4], beak: ['#f0a03a', 0, 0.5], cloud: ['#ffffff', 0, 0.9], blush: ['#ff9ab0', 0, 0.8],
});
const GLOWS = { fire: ['#ff4a08', 1.25], eye: ['#ffe14a', 3.0],  gem: ['#35c8ff', 2.6], ruby: ['#ff3050', 2.0], star: ['#ffd84a', 1.3] };
const _mats = new Map();
export function metal(kind) {
  const key = kind + '|' + (ctx.scene && ctx.scene.uuid);
  if (!_mats.has(key)) {
    let m;
    if (GLOWS[kind]) {
      const [c, e] = GLOWS[kind];
      m = setLayer(new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: e, roughness: 0.25, fog: false }), 2);
    } else {
      const [c, metalness, roughness] = LOOKS[kind];
      m = new THREE.MeshStandardMaterial({ color: c, metalness, roughness, fog: false, side: THREE.DoubleSide });
      if (metalness) { m.envMap = envMap(); m.envMapIntensity = 1.15; }
    }
    m.name = 'wear_' + kind;
    _mats.set(key, m);
  }
  return _mats.get(key);
}

// ------------------------------------------------------------------ the smith: shapes merged by material

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
export class Smith {
  constructor() { this.by = new Map(); }

  add(geo, kind, loc = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    _e.set(rot[0] * D2R, rot[1] * D2R, rot[2] * D2R, blenderOrder('XYZ'));
    _m.compose(new THREE.Vector3(...loc), _q.setFromEuler(_e), new THREE.Vector3(...scale));
    g.applyMatrix4(_m);
    if (!this.by.has(kind)) this.by.set(kind, []);
    this.by.get(kind).push(g);
    return this;
  }

  box(size, loc, kind, rot = [0, 0, 0], bevel = 0.05) {
    const g = new THREE.BufferGeometry();
    const w = Math.min(bevel, Math.min(...size) * 0.35);
    g.setAttribute('position', new THREE.Float32BufferAttribute(bevelledBox(size[0] / 2, size[1] / 2, size[2] / 2, w), 3));
    return this.add(g, kind, loc, rot);
  }

  cyl(r, r2, h, loc, kind, rot = [0, 0, 0], sides = 12, scale = [1, 1, 1], open = false) {
    return this.add(new THREE.CylinderGeometry(r2, r, h, sides, 1, open).rotateX(Math.PI / 2), kind, loc, rot, scale);
  }

  ball(r, loc, kind, scale = [1, 1, 1], detail = 14) {
    return this.add(new THREE.SphereGeometry(r, detail, Math.ceil(detail * 0.7)).rotateX(Math.PI / 2), kind, loc, [0, 0, 0], scale);
  }

  ring(R, r, loc, kind, rot = [0, 0, 0], scale = [1, 1, 1]) {
    return this.add(new THREE.TorusGeometry(R, r, 8, 24), kind, loc, rot, scale);
  }

  // A cut gem: a stretched octahedron.
  gem(r, loc, kind, scale = [1, 1, 1], rot = [0, 0, 0]) {
    return this.add(new THREE.OctahedronGeometry(r, 0), kind, loc, rot, scale);
  }

  // A plate cut from an outline [[x, z], ...] with a raised middle: 'mid' [x, z] stands `rise` proud (faceted, catches
  // the light like hammered steel); the back is flat at y = 0. Faces +y.
  facet(outline, mid, rise, kind, loc = [0, 0, 0], rot = [0, 0, 0], edge = 0.05) {
    const p = [], n = outline.length;
    for (let i = 0; i < n; i++) {
      const [ax, az] = outline[i], [bx, bz] = outline[(i + 1) % n];
      p.push(ax, edge, az, bx, edge, bz, mid[0], rise, mid[1]);
      p.push(ax, 0, az, bx, 0, bz, bx, edge, bz, ax, 0, az, bx, edge, bz, ax, edge, az);
      p.push(bx, 0, bz, ax, 0, az, mid[0], 0, mid[1]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    return this.add(g, kind, loc, rot);
  }

  // A blade along +z with a ridge: profile [[z, half width], ...]; t = half thickness at the ridge.
  blade(profile, t, kind, loc = [0, 0, 0], rot = [0, 0, 0]) {
    const p = [];
    for (let i = 0; i + 1 < profile.length; i++) {
      const [z0, w0] = profile[i], [z1, w1] = profile[i + 1];
      const t0 = t * Math.min(1, w0 * 5), t1 = t * Math.min(1, w1 * 5);
      for (const sy of [1, -1]) for (const sx of [1, -1]) {
        const a = [0, sy * t0, z0], b = [sx * w0, 0, z0], c = [sx * w1, 0, z1], d = [0, sy * t1, z1];
        p.push(...(sx * sy > 0 ? [...a, ...c, ...b, ...a, ...d, ...c] : [...a, ...b, ...c, ...a, ...c, ...d]));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    return this.add(g, kind, loc, rot);
  }

  // One mesh per material under `parent`; returns them.
  build(parent, name) {
    const out = [];
    for (const [kind, gs] of this.by) {
      const pos = [], nor = [];
      for (const g of gs) {
        for (const v of g.attributes.position.array) pos.push(v);
        for (const v of g.attributes.normal.array) nor.push(v);
      }
      const G = new THREE.BufferGeometry();
      G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      const o = new THREE.Mesh(G, metal(kind));
      o.name = 'wear_' + name + '_' + kind;
      o.castShadow = o.receiveShadow = true;
      parent.add(o);
      out.push(o);
    }
    return out;
  }
}

// ------------------------------------------------------------------ plate armor

// c: plate, trim, dark (undersuit), cape (or null), gem, fancy (the hero's wings, runes and layers)
const KNIGHTS = {
  hero: { plate: 'silver', trim: 'gold', dark: 'black', cape: ['cloth_red', 'cloth_deep'], gem: 'gem', fancy: true, plume: 'cloth_red' },
  knight: { plate: 'steel', trim: 'iron', dark: 'iron', cape: null, gem: null, fancy: false, plume: 'cloth_blue', tabard: 'cloth_blue' },
  knight_dark: { plate: 'black', trim: 'darkgold', dark: 'iron', cape: ['cloth_deep', 'cloth_deep'], gem: 'ruby', fancy: true, plume: 'cloth_deep' },
};

function torsoPlate(c) {
  const s = new Smith();
  s.box([2.1, 1.12, 2.04], [0, 0, 0], c.dark, [0, 0, 0], 0.06);                                // mail undersuit
  for (const sx of [-1, 1]) {                                                                  // two chest plates meeting in a ridge
    s.facet([[0, 0.98], [sx * 0.95, 0.98], [sx * 1.06, 0.55], [sx * 0.98, -0.05], [0, -0.28]].slice()[sx > 0 ? 'reverse' : 'slice'](),
      [sx * 0.42, 0.42], 0.34, c.plate, [0, 0.54, 0], [0, 0, 0], 0.16);
    s.box([0.09, 0.12, 1.25], [sx * 1.0, 0.63, 0.42], c.trim, [0, sx * -5, 0], 0.03);
    s.box([0.95, 0.13, 0.1], [sx * 0.5, 0.69, -0.2], c.trim, [0, sx * -14, 0], 0.03);
  }
  s.box([0.1, 0.14, 1.2], [0, 0.72, 0.36], c.trim, [0, 0, 0], 0.03);
  for (let i = 0; i < 3; i++) s.box([1.75 + 0.08 * i, 0.2, 0.24], [0, 0.6 - 0.02 * i, -0.42 - 0.2 * i], i % 2 ? c.trim : c.plate, [12, 0, 0], 0.05);   // belly bands
  s.box([2.16, 1.2, 1.2], [0, -0.04, 0.42], c.plate, [0, 0, 0], 0.14);                         // back and sides
  s.box([2.24, 1.3, 0.22], [0, 0, -0.93], 'leather', [0, 0, 0], 0.05);                         // belt
  s.box([0.5, 0.16, 0.36], [0, 0.68, -0.93], c.trim, [0, 0, 0], 0.06);
  s.cyl(0.66, 0.52, 0.3, [0, 0, 1.1], c.trim, [0, 0, 0], 16);                                  // neck guard
  if (c.tabard) {
    s.box([0.95, 0.06, 2.3], [0, 0.98, -0.45], c.tabard, [0, 0, 0], 0.02);
    s.box([0.16, 0.05, 0.8], [0, 1.03, 0.1], 'gold', [0, 0, 0], 0.01).box([0.55, 0.05, 0.16], [0, 1.03, 0.22], 'gold', [0, 0, 0], 0.01);
  }
  for (const sx of [-1, 1]) {                                                                  // hip plates
    s.facet([[-0.42, 0.1], [0.42, 0.1], [0.36, -0.5], [0, -0.74], [-0.36, -0.5]], [0, -0.2], 0.2, c.plate, [sx * 0.55, 0.58, -1.05], [-10, 0, 0]);
    s.box([0.8, 0.1, 0.09], [sx * 0.55, 0.68, -1.0], c.trim, [0, 0, 0], 0.03);
    s.facet([[-0.42, 0.1], [0.42, 0.1], [0.34, -0.55], [0, -0.7], [-0.34, -0.55]], [0, -0.2], 0.18, c.plate, [sx * 1.08, 0, -1.05], [-8, 0, sx * -90]);
  }
  if (c.gem) {                                                                                 // the heart gem in a gold star
    for (let k = 0; k < 8; k++) s.blade([[0.1, 0.11], [k % 2 ? 0.36 : 0.56, 0.0]], 0.09, c.trim, [0, 0.8, 0.4], [0, k * 45, 0]);
    s.ring(0.25, 0.06, [0, 0.86, 0.4], c.trim, [90, 0, 0]);
    s.gem(0.23, [0, 0.88, 0.4], c.gem, [1, 0.7, 1.15]);
    for (const sx of [-1, 1]) {                                                                // engraved glowing lines
      s.box([0.5, 0.03, 0.045], [sx * 0.55, 0.88, 0.62], c.gem, [0, sx * -24, 0], 0);
      s.box([0.36, 0.03, 0.045], [sx * 0.56, 0.85, 0.2], c.gem, [0, sx * 26, 0], 0);
    }
  }
  return s;
}

function armPlate(c, sx) {
  const s = new Smith();
  s.box([1.06, 1.06, 1.7], [0, 0, -0.1], c.dark, [0, 0, 0], 0.05);
  s.box([1.16, 1.16, 0.62], [0, 0, 0.16], c.plate, [0, 0, 0], 0.12);                           // upper arm
  s.box([1.22, 1.22, 0.1], [0, 0, -0.14], c.trim, [0, 0, 0], 0.03);
  s.cyl(0.62, 0.74, 0.62, [0, 0, -0.5], c.plate, [0, 0, 45], 4, [1.12, 1.12, 1]);              // flared gauntlet cuff
  s.cyl(0.78, 0.78, 0.09, [0, 0, -0.21], c.trim, [0, 0, 45], 4, [1.12, 1.12, 1]);
  s.box([1.14, 1.14, 0.34], [0, 0, -0.86], c.plate, [0, 0, 0], 0.1);                           // fist
  for (const x of [-0.36, -0.12, 0.12, 0.36]) s.box([0.19, 0.16, 0.24], [x, 0.58, -0.88], c.trim, [0, 0, 0], 0.04);   // knuckles
  // shoulder: stacked curved plates, biggest on top
  const n = c.fancy ? 3 : 2;
  for (let i = n - 1; i >= 0; i--) {
    const r = 0.86 - 0.05 * i, at = [sx * (0.08 + 0.06 * i), 0, 0.62 - 0.34 * i];                // a dome per plate, gold lip below
    s.add(new THREE.SphereGeometry(r, 18, 7, 0, 2 * Math.PI, 0, Math.PI / 2).rotateX(Math.PI / 2), c.plate, at, [0, 0, 0], [1, 1, 0.72]);
    s.ring(r, 0.055, at, c.trim);
  }
  s.ring(0.78, 0.055, [sx * 0.1, 0, 0.66], c.trim, [0, sx * 8, 0], [1.03, 1.03, 1]);
  if (c.fancy) {                                                                               // three steel feathers sweeping up and out
    for (let i = 0; i < 3; i++) {
      s.blade([[0, 0.2], [0.55 - 0.06 * i, 0.17], [1.25 - 0.24 * i, 0.0]], 0.08, i === 1 ? c.plate : c.trim, [sx * (0.42 + 0.1 * i), -0.1, 0.92 - 0.2 * i], [-8, sx * (26 + 24 * i), 0]);
    }
    s.gem(0.17, [sx * 0.3, 0.74, 0.74], c.gem, [1, 0.7, 1.2]);
    s.ring(0.19, 0.045, [sx * 0.3, 0.72, 0.74], c.trim, [90, 0, 0]);
    s.box([0.07, 0.04, 0.42], [0, 0.72, -0.5], c.gem, [6, 0, 0], 0);
  } else s.ball(0.12, [sx * 0.2, 0.62, 0.8], 'gold');
  return s;
}

function legPlate(c, sx) {
  const s = new Smith();
  s.box([1.05, 1.06, 1.98], [0, 0, 0], c.dark, [0, 0, 0], 0.04);
  s.box([1.08, 0.3, 0.72], [0, 0.46, 0.5], c.plate, [0, 0, 0], 0.1);                           // thigh
  s.facet([[-0.4, 0.3], [0.4, 0.3], [0.46, 0], [0, -0.36], [-0.46, 0]], [0, 0.02], 0.3, c.trim, [0, 0.56, 0.02]);   // knee
  s.facet([[-0.46, 0.42], [0.46, 0.42], [0.4, -0.5], [-0.4, -0.5]], [0, 0], 0.22, c.plate, [0, 0.54, -0.42]);       // shin with a ridge
  s.box([1.14, 1.14, 0.1], [0, 0.02, -0.1], c.trim, [0, 0, 0], 0.03);
  s.box([1.14, 1.5, 0.3], [0, 0.18, -0.86], c.plate, [0, 0, 0], 0.09);                         // boot
  s.box([0.9, 0.36, 0.2], [0, 0.9, -0.9], c.trim, [0, 0, 0], 0.07);
  s.box([1.18, 1.18, 0.09], [0, 0.0, -0.66], c.trim, [0, 0, 0], 0.03);
  if (c.fancy) {
    s.box([0.06, 0.05, 0.42], [0, 0.78, -0.42], c.gem, [0, 0, 0], 0);
    s.blade([[0, 0.14], [0.6, 0]], 0.06, c.trim, [sx * 0.56, 0, 0.02], [0, sx * 32, 0]);        // side spike at the knee
  }
  return s;
}

function helm(c) {
  const s = new Smith();
  // The head is a rounded cylinder (radius 0.6, 1.2 tall): an open helmet that leaves the whole face free.
  s.add(new THREE.SphereGeometry(0.76, 20, 10, 0, 2 * Math.PI, 0, Math.PI / 2).rotateX(Math.PI / 2), c.plate, [0, -0.03, 0.46], [0, 0, 0], [1, 1, 0.8]);
  s.add(new THREE.CylinderGeometry(0.75, 0.78, 1.21, 20, 1, true, Math.PI + 1.0, 2 * Math.PI - 2.0).rotateX(Math.PI / 2), c.plate, [0, -0.03, -0.14]);
  s.ring(0.76, 0.07, [0, -0.03, 0.47], c.trim);
  s.box([0.13, 1.5, 0.12], [0, -0.05, 1.02], c.trim, [0, 0, 0], 0.04);                          // crest rail
  for (const sx of [-1, 1]) {                                                                  // cheek guards
    s.facet([[-0.2, 0.42], [0.22, 0.42], [0.2, -0.3], [-0.02, -0.52], [-0.22, -0.2]], [0, 0], 0.12, c.plate, [sx * 0.66, 0.34, -0.12], [0, 0, sx * -62]);
    s.box([0.07, 0.12, 1.0], [sx * 0.56, 0.52, -0.04], c.trim, [0, 0, sx * -30], 0.03);
  }
  if (c.fancy) {
    s.facet([[-0.5, 0], [-0.24, 0.24], [0, 0.62], [0.24, 0.24], [0.5, 0], [0, -0.14]], [0, 0.12], 0.16, c.trim, [0, 0.66, 0.54], [-12, 0, 0]);   // brow crown
    s.gem(0.15, [0, 0.86, 0.68], c.gem, [1, 0.7, 1.4]);
    for (const sx of [-1, 1]) {                                                                // wings at the temples
      for (let i = 0; i < 4; i++) {
        s.blade([[0, 0.12], [0.5 - 0.05 * i, 0.13], [1.2 - 0.22 * i, 0]], 0.05, i % 2 ? c.plate : c.trim, [sx * 0.76, -0.12 - 0.05 * i, 0.3 - 0.12 * i], [22 + 13 * i, sx * (15 + 9 * i), 0]);
      }
      s.cyl(0.2, 0.16, 0.12, [sx * 0.8, -0.04, 0.24], c.trim, [0, 90, 0], 10);
    }
  }
  for (let i = 0; i < 7; i++) {                                                                // plume: overlapping tufts down the back
    const a = i / 6;
    s.ball(0.24, [0, 0.22 - 1.15 * a, 1.28 + 0.24 * Math.sin(a * 2.6) - 0.62 * a * a], c.plume, [0.62, 1.1, 1.15 - 0.3 * a], 10);
  }
  return s;
}

// A cape in five folds, wider at the hem, on its own hinge at the shoulders.
function cape(c, torso) {
  const piv = new THREE.Group();
  piv.name = 'wear_cape';
  piv.position.set(0, -0.66, 0.9);
  torso.add(piv);
  const p = [], q = [], n = 14, m = 10, L = 3.75;
  const at = (i, j) => {
    const u = i / n * 2 - 1, v = j / m, w = 1.02 + 0.5 * v;
    return [u * w, -0.05 - 0.55 * v - 0.13 * Math.cos(u * Math.PI * 2.5) * (0.25 + v) + 0.12 * u * u, -L * v + 0.12 * Math.abs(u) * v];
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const a = at(i, j), b = at(i + 1, j), d = at(i + 1, j + 1), e = at(i, j + 1);
    (j === m - 1 ? q : p).push(...a, ...b, ...d, ...a, ...d, ...e);
  }
  const s = new Smith();
  for (const [pts, kind] of [[p, c.cape[0]], [q, c.trim]]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    s.add(g, kind);
  }
  for (const sx of [-1, 1]) s.ball(0.2, [sx * 0.9, 0.06, 0.06], c.trim, [1, 0.7, 1]);           // shoulder clasps
  s.build(piv, 'cape');
  return piv;
}

// ------------------------------------------------------------------ the wizard

const starGeo = (r) => {
  const sh = new THREE.Shape();
  for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 + Math.PI / 2, q = k % 2 ? r * 0.45 : r; sh[k ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  return new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false }).rotateX(Math.PI / 2);
};
function wizardTorso() {
  const s = new Smith();
  s.box([2.12, 1.14, 2.06], [0, 0, 0], 'robe', [0, 0, 0], 0.1);
  s.cyl(1.28, 1.0, 1.95, [0, 0, -1.9], 'robe', [0, 0, 0], 16, [1.12, 0.86, 1], true);          // skirt over the legs
  s.ring(1.27, 0.09, [0, 0, -2.84], 'gold', [0, 0, 0], [1.12, 0.86, 1]);
  s.box([0.4, 0.08, 2.0], [0, 0.6, 0.0], 'robe_dark', [0, 0, 0], 0.02);
  s.box([2.2, 1.24, 0.24], [0, 0, -0.8], 'gold', [0, 0, 0], 0.06);
  s.ring(0.72, 0.2, [0, 0, 0.98], 'robe_dark');
  for (const [x, z, r] of [[-0.62, 0.35, 0.2], [0.68, -0.1, 0.16], [-0.7, -0.35, 0.13], [0.6, 0.6, 0.12]]) s.add(starGeo(r), 'star', [x, 0.62, z]);
  for (const [x, z, r] of [[-0.6, -1.7, 0.2], [0.5, -2.2, 0.22], [0.1, -1.4, 0.14]]) s.add(starGeo(r), 'star', [x, 1.02 + (-z - 1.4) * 0.12, z], [-8, 0, 0]);
  return s;
}
function wizardArm() {
  const s = new Smith();
  s.box([1.1, 1.1, 0.9], [0, 0, 0.55], 'robe', [0, 0, 0], 0.1);
  s.cyl(1.0, 0.76, 1.25, [0, 0, -0.1], 'robe', [0, 0, 45], 4, [1, 1, 1], true);
  s.cyl(1.04, 1.02, 0.14, [0, 0, -0.72], 'gold', [0, 0, 45], 4, [1, 1, 1], true);
  return s;
}
function wizardHead() {
  const s = new Smith();
  s.cyl(1.35, 1.3, 0.1, [0, 0, 0.42], 'robe_dark', [4, 0, 0], 24);                             // brim
  s.cyl(0.78, 0.5, 0.95, [0, -0.02, 0.92], 'robe', [4, 0, 0], 18);
  s.cyl(0.5, 0.26, 0.8, [0.06, -0.16, 1.74], 'robe', [14, 6, 0], 16);
  s.cyl(0.26, 0.02, 0.8, [0.3, -0.38, 2.36], 'robe', [24, 34, 0], 14);                         // bent tip
  s.ring(0.75, 0.1, [0, -0.02, 0.56], 'gold', [4, 0, 0]);
  s.add(starGeo(0.24), 'star', [0, 0.66, 1.0], [14, 0, 0]);
  s.add(starGeo(0.13), 'star', [0.36, 0.4, 1.45], [16, 0, -40]);
  for (const [x, z, r] of [[0, -0.62, 0.34], [-0.3, -0.48, 0.26], [0.3, -0.48, 0.26], [-0.14, -0.95, 0.28], [0.14, -0.95, 0.28], [0, -1.3, 0.24], [0.02, -1.6, 0.16]]) s.ball(r, [x, 0.56, z], 'beard', [1, 0.6, 1.15], 10);
  for (const sx of [-1, 1]) s.ball(0.17, [sx * 0.2, 0.66, -0.3], 'beard', [1.5, 0.6, 0.6], 10);   // moustache
  return s;
}

// ------------------------------------------------------------------ putting it on

export function buildWear(style, rig) {
  if (!STYLES.includes(style)) throw new Error('unknown outfit ' + style + ' (pick one of ' + STYLES.join(', ') + ')');
  const P = rig.parts, mine = [];
  rig.accessories ||= Object.values(P).flatMap((p) => p.children.filter((o) => o.isMesh));     // hair, hats: hidden under it
  const put = (part, smith) => { if (P[part]) mine.push(...smith.build(P[part], style)); };
  let piv = null;
  if (style === 'wizard') {
    put('Torso', wizardTorso()); put('Left Arm', wizardArm()); put('Right Arm', wizardArm()); put('Head', wizardHead());
  } else {
    const c = KNIGHTS[style];
    put('Torso', torsoPlate(c)); put('Head', helm(c));
    // The character's left arm is on the -x side of the mesh space or the +x side depending on the rig: read it.
    for (const side of ['Left', 'Right']) {
      const j = rig.joints[side + ' Arm'], sx = j && j.position.x < 0 ? -1 : 1;
      put(side + ' Arm', armPlate(c, sx)); put(side + ' Leg', legPlate(c, sx));
    }
    if (c.cape && P.Torso) { piv = cape(c, P.Torso); mine.push(piv); }
  }
  return {
    set(on) { for (const o of mine) o.visible = on; },
    sway(t) { if (piv) piv.rotation.x = (-5 + 3.5 * Math.sin(t * 2.6) + 1.5 * Math.sin(t * 5.3)) * D2R; },
  };
}

// ------------------------------------------------------------------ weapons (used by props.js; base at z = 0)

// The hero's greatsword: winged gold guard, a dark core with glowing runes, mirror-bright edges, a gem in the pommel.
export function greatsword(root) {
  const s = new Smith();
  s.gem(0.24, [0, 0, 0.2], 'gem', [1, 0.8, 1.1]);
  for (const a of [0, 90]) s.ring(0.25, 0.05, [0, 0, 0.22], 'gold', [90, 0, a]);
  s.cyl(0.13, 0.13, 1.25, [0, 0, 1.0], 'leather', [0, 0, 0], 10);
  for (let i = 0; i < 6; i++) s.ring(0.14, 0.03, [0, 0, 0.52 + 0.2 * i], 'gold', [14, 0, 0]);
  s.box([0.62, 0.4, 0.42], [0, 0, 1.78], 'gold', [0, 0, 0], 0.1);
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) s.blade([[0, 0.17], [0.7 - 0.1 * i, 0.14], [1.45 - 0.35 * i, 0]], 0.11, i === 1 ? 'silver' : 'gold', [sx * 0.2, 0, 1.7 + 0.15 * i], [0, sx * (84 - 23 * i), 0]);
  }
  for (const sy of [-1, 1]) { s.gem(0.22, [0, sy * 0.22, 1.8], 'gem', [1, 0.6, 1.25]); s.ring(0.22, 0.04, [0, sy * 0.21, 1.8], 'gold', [90, 0, 0]); }
  s.blade([[1.95, 0.36], [2.3, 0.5], [2.75, 0.36], [5.6, 0.44], [6.2, 0.4], [7.2, 0]], 0.13, 'edge');         // bright outer blade
  s.blade([[1.95, 0.2], [2.4, 0.26], [5.5, 0.2], [6.2, 0]], 0.17, 'black');                                  // dark core
  for (const sy of [-1, 1]) {                                                                                // runes down the core
    const y = sy * 0.165;
    s.box([0.045, 0.03, 2.9], [0, y, 4.0], 'gem', [0, 0, 0], 0);
    for (let i = 0; i < 6; i++) {
      const z = 2.75 + 0.48 * i;
      s.box([0.2, 0.03, 0.05], [0, y, z], 'gem', [0, i % 2 ? 38 : -38, 0], 0);
      if (i % 2) s.gem(0.07, [0, y, z + 0.22], 'gem', [1, 0.4, 1.4]);
    }
  }
  s.build(root, 'greatsword');
}

export function plainSword(root) {
  const s = new Smith();
  s.ball(0.18, [0, 0, 0.18], 'darkgold');
  s.cyl(0.11, 0.11, 0.95, [0, 0, 0.78], 'leather', [0, 0, 0], 10);
  s.box([1.5, 0.24, 0.2], [0, 0, 1.3], 'darkgold', [0, 0, 0], 0.06);
  for (const sx of [-1, 1]) s.ball(0.16, [sx * 0.76, 0, 1.3], 'darkgold');
  s.blade([[1.4, 0.24], [4.1, 0.2], [4.8, 0]], 0.09, 'silver');
  for (const sy of [-1, 1]) s.box([0.07, 0.02, 2.2], [0, sy * 0.09, 2.6], 'iron', [0, 0, 0], 0);
  s.build(root, 'sword');
}

export function wizardStaff(root) {
  const s = new Smith();
  s.cyl(0.13, 0.1, 5.2, [0, 0, 2.6], 'wood', [0, 0, 0], 8);
  for (const z of [0.3, 2.0, 4.6]) s.ring(0.14, 0.05, [0, 0, z], 'gold');
  for (let k = 0; k < 4; k++) s.blade([[0, 0.1], [0.5, 0.12], [1.05, 0]], 0.07, 'gold', [Math.cos(k * Math.PI / 2) * 0.16, Math.sin(k * Math.PI / 2) * 0.16, 5.1], [k === 1 ? -20 : k === 3 ? 20 : 0, k === 0 ? 20 : k === 2 ? -20 : 0, 0]);
  s.gem(0.34, [0, 0, 5.75], 'gem', [1, 1, 1.5]);
  s.build(root, 'staff');
}
