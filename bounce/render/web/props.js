// The prop library: the three.js twin of the original bounce/render/proplib.py. Every builder makes its parts around a root
// group: base at z = 0, front facing +y, 1 unit = 1 stud. Sizes and grips live in bounce/core/propinfo.py.
//   const root = buildProp('cookie_jar')      // -> THREE.Group added to the scene (move it with position / rotation)
// Layers (kit.js setLayer): glowing parts are 2; a thin part lying on another (labels, paper, rings) is 1.
import * as THREE from 'three';
import { ctx, mat, setLayer, rng, bevelledBox } from './kit.js';
import { blenderOrder } from './camera.js';
import { Smith, greatsword, plainSword, wizardStaff } from './armor.js';

const D2R = Math.PI / 180;
const _mats = new Map();

function partMat(color, rough, emit, layer) {
  const key = [color, rough, emit, layer, ctx.scene && ctx.scene.uuid].join('|');
  if (!_mats.has(key)) {
    const m = mat('prop_' + color.replace('#', ''), color, rough, emit, 0.35);
    if (layer) setLayer(m, layer);
    _mats.set(key, m);
  }
  return _mats.get(key);
}

function boxGeo(size, bevel) {
  const w = Math.min(bevel, Math.min(...size) * 0.3);
  if (!(w > 0)) return new THREE.BoxGeometry(size[0], size[1], size[2]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(bevelledBox(size[0] / 2, size[1] / 2, size[2] / 2, w), 3));
  g.computeVertexNormals();                       // not indexed: flat faces, like the Blender boxes
  return g;
}

export class Kit {
  constructor(name) {
    this.name = name;
    this.root = new THREE.Group();
    this.root.name = name;
    ctx.scene.add(this.root);
  }

  _add(geo, color, loc, rot, rough, emit, thin, scale = [1, 1, 1]) {
    const layer = emit > 0 ? 2 : thin ? 1 : 0;
    const o = new THREE.Mesh(geo, partMat(color, rough, emit, layer));
    o.name = this.name + '_part';
    o.position.set(loc[0], loc[1], loc[2]);
    o.rotation.set(rot[0] * D2R, rot[1] * D2R, rot[2] * D2R, blenderOrder('XYZ'));
    o.scale.set(scale[0], scale[1], scale[2]);
    o.castShadow = true;
    o.receiveShadow = true;
    this.root.add(o);
    return o;
  }

  box(size, loc, color, rot = [0, 0, 0], rough = 0.5, emit = 0, bevel = 0.05) {
    return this._add(boxGeo(size, bevel), color, loc, rot, rough, emit, Math.min(...size) <= 0.07);
  }

  // Cylinder / frustum centred on loc (axis = local z before rot).
  cyl(r, h, loc, color, rot = [0, 0, 0], r2 = null, sides = 24, rough = 0.5, emit = 0) {
    const g = new THREE.CylinderGeometry(r2 === null ? r : r2, r, h, sides);
    g.rotateX(Math.PI / 2);
    return this._add(g, color, loc, rot, rough, emit, h <= 0.07);
  }

  torus(R, r, loc, color, rot = [0, 0, 0], seg = 28, ring = 10, rough = 0.6, emit = 0) {
    return this._add(new THREE.TorusGeometry(R, r, ring, seg), color, loc, rot, rough, emit, r <= 0.05);
  }

  sphere(r, loc, color, scale = [1, 1, 1], rough = 0.5, emit = 0) {
    const g = new THREE.SphereGeometry(r, 20, 12);
    g.rotateX(Math.PI / 2);
    return this._add(g, color, loc, [0, 0, 0], rough, emit, false, scale);
  }
}

const sin = Math.sin, cos = Math.cos, rad = (d) => d * D2R;

// ------------------------------------------------------------------ hand props

function controller(k) {
  k.box([1.1, 0.55, 0.32], [0, 0, 0.16], '#2b2f3a', [0, 0, 0], 0.5, 0, 0.12);
  for (const sx of [-1, 1]) k.box([0.36, 0.5, 0.36], [sx * 0.52, -0.15, 0.16], '#2b2f3a', [0, 0, sx * 18], 0.5, 0, 0.14);
  k.cyl(0.11, 0.12, [-0.28, 0.08, 0.36], '#111318');                           // sticks
  k.cyl(0.11, 0.12, [0.12, -0.1, 0.36], '#111318');
  for (const [x, y, c] of [[0.38, 0.14, '#ef4444'], [0.48, 0.04, '#3b82f6'], [0.28, 0.04, '#22c55e'], [0.38, -0.06, '#facc15']]) {
    k.cyl(0.05, 0.06, [x, y, 0.34], c);
  }
  k.box([0.3, 0.12, 0.04], [0, 0.12, 0.33], '#60a5fa', [0, 0, 0], 0.5, 0.8, 0.01);   // light bar
}

function mug(k) {
  k.cyl(0.32, 0.8, [0, 0, 0.4], '#f8fafc');
  k.cyl(0.27, 0.05, [0, 0, 0.78], '#5b3a1e');                                  // coffee
  k.torus(0.2, 0.06, [0.36, 0, 0.42], '#f8fafc', [90, 0, 0]);
  k.cyl(0.325, 0.12, [0, 0, 0.5], '#ef4444');                                  // stripe
}

function knife(k) {
  k.box([0.16, 0.8, 0.12], [0, -0.55, 0.06], '#3a2416');                       // handle
  k.box([0.2, 0.08, 0.16], [0, -0.13, 0.06], '#9ca3af', [0, 0, 0], 0.5, 0, 0.02);   // bolster
  k.box([0.22, 1.05, 0.03], [0, 0.45, 0.06], '#e5e7eb', [0, 0, 0], 0.2, 0, 0.01);   // blade
  k.box([0.12, 0.25, 0.03], [0.04, 0.95, 0.06], '#e5e7eb', [0, 0, 20], 0.2, 0, 0.01);
}

function soda(k) {
  k.cyl(0.26, 0.95, [0, 0, 0.475], '#dc2626', [0, 0, 0], null, 24, 0.3);
  k.cyl(0.2, 0.05, [0, 0, 0.97], '#d1d5db', [0, 0, 0], null, 24, 0.25);
  k.cyl(0.265, 0.25, [0, 0, 0.55], '#f8fafc');                                 // label band
}

function toothbrush(k) {
  k.box([0.12, 1.2, 0.1], [0, 0, 0.05], '#38bdf8', [0, 0, 0], 0.5, 0, 0.04);
  k.box([0.16, 0.32, 0.12], [0, 0.55, 0.15], '#f8fafc', [0, 0, 0], 0.5, 0, 0.03);    // bristles
  k.box([0.14, 0.2, 0.05], [0, 0.6, 0.24], '#7dd3fc', [0, 0, 0], 0.5, 0, 0.02);      // toothpaste
}

function ticket(k) {
  k.box([1.0, 0.03, 0.5], [0, 0, 0.25], '#fbbf24', [0, 0, 0], 0.5, 0, 0.01);
  k.box([0.04, 0.035, 0.5], [0.3, 0, 0.25], '#b45309', [0, 0, 0], 0.5, 0, 0);
  k.box([0.5, 0.035, 0.12], [-0.15, 0, 0.32], '#7c2d12', [0, 0, 0], 0.5, 0, 0);
}

function remote(k) {
  k.box([0.36, 1.2, 0.16], [0, 0, 0.08], '#1f2937', [0, 0, 0], 0.5, 0, 0.08);
  k.cyl(0.07, 0.04, [0, 0.42, 0.17], '#ef4444');
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 2; j++) k.box([0.08, 0.08, 0.03], [-0.07 + j * 0.14, 0.1 - i * 0.16, 0.17], '#9ca3af', [0, 0, 0], 0.5, 0, 0.01);
  }
}

function cookie(k) {
  k.cyl(0.28, 0.12, [0, 0, 0.06], '#c98a4b', [0, 0, 0], null, 20);
  const r = rng(3);
  for (let i = 0; i < 5; i++) {
    k.box([0.06, 0.06, 0.04], [r.uniform(-0.15, 0.15), r.uniform(-0.15, 0.15), 0.13], '#3b2314', [0, 0, 0], 0.5, 0, 0.01);
  }
}

function pizza_slice(k) {
  const sh = new THREE.Shape([new THREE.Vector2(-0.5, 0.7), new THREE.Vector2(0.5, 0.7), new THREE.Vector2(0, -0.7)]);
  k._add(new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false }), '#f59e0b', [0, 0, 0], [0, 0, 0], 0.6, 0, false);
  k.box([1.0, 0.18, 0.14], [0, 0.66, 0.07], '#d97706', [0, 0, 0], 0.5, 0, 0.06);     // crust
  for (const [x, y] of [[-0.15, 0.3], [0.15, 0.25], [0.0, -0.05], [0.05, 0.45]]) k.cyl(0.09, 0.03, [x, y, 0.1], '#b91c1c');
}

function homework(k) {
  k.box([1.3, 1.7, 0.08], [0, 0, 0.04], '#2563eb', [0, 0, 0], 0.5, 0, 0.03);         // notebook cover
  k.box([1.2, 1.6, 0.04], [0.02, 0, 0.09], '#f8fafc', [0, 0, 0], 0.5, 0, 0.01);
  for (let i = 0; i < 6; i++) k.box([1.0, 0.025, 0.005], [0.05, 0.6 - i * 0.22, 0.112], '#93c5fd', [0, 0, 0], 0.5, 0, 0);
  k.box([0.08, 0.9, 0.08], [0.3, -0.1, 0.16], '#facc15', [0, 0, 30], 0.5, 0, 0.02);  // pencil
}

function homework_desk(k) {
  [[0, 0, 0], [0.25, 0.1, 12], [-0.3, -0.05, -9]].forEach(([dx, dy, r], i) => {
    k.box([1.2, 1.55, 0.02], [dx, dy, 0.012 + i * 0.022], '#f8fafc', [0, 0, r], 0.5, 0, 0);
  });
  k.box([0.08, 0.9, 0.08], [0.5, 0.2, 0.1], '#facc15', [0, 0, 30], 0.5, 0, 0.02);
}

// ------------------------------------------------------------------ table / floor props

function lamp(k) {
  k.cyl(0.55, 0.15, [0, 0, 0.075], '#374151');
  k.cyl(0.08, 2.2, [0, 0, 1.25], '#9ca3af');
  k.cyl(0.65, 0.8, [0, 0, 2.7], '#fde68a', [0, 0, 0], 0.38, 24, 0.8, 0.6);
  k.sphere(0.2, [0, 0, 2.45], '#fff7d6', [1, 1, 1], 0.5, 2.0);
}

function lamp_broken(k) {
  k.cyl(0.55, 0.15, [-0.6, 0.2, 0.075], '#374151');                                // base on its side
  k.cyl(0.08, 2.0, [0.2, -0.1, 0.12], '#9ca3af', [0, 90, 25]);                     // pole lying down
  k.cyl(0.65, 0.8, [1.2, -0.4, 0.45], '#fde68a', [80, 0, 40], 0.38, 24, 0.8);      // shade tipped over
  const r = rng(7);
  for (let i = 0; i < 6; i++) {                                                    // bulb glass shards
    const s = r.uniform(0.1, 0.22);
    k.box([s, s * 0.7, 0.03], [r.uniform(-1.2, 1.4), r.uniform(-1.0, 1.0), 0.02], '#e0f2fe', [0, 0, r.uniform(0, 90)], 0.15, 0, 0);
  }
}

function mud(k) {
  k.cyl(1.4, 0.04, [0, 0, 0.02], '#5b3a1e', [0, 0, 0], null, 14, 0.9);
  k.cyl(0.8, 0.045, [1.2, 0.6, 0.022], '#4a2e17', [0, 0, 0], null, 11, 0.9);
  for (let i = 0; i < 4; i++) {                                                     // muddy footprints leading off
    const side = i % 2 ? 0.35 : -0.35;
    k.box([0.45, 0.75, 0.02], [1.6 + i * 0.75, -0.6 + side * 0.3, 0.012], '#5b3a1e', [0, 0, -70], 0.9, 0, 0);
  }
}

function cookie_jar(k) {
  k.cyl(0.6, 1.2, [0, 0, 0.6], '#bfe3f5', [0, 0, 0], null, 28, 0.15);              // glass
  k.cyl(0.66, 0.2, [0, 0, 1.3], '#b45309', [0, 0, 0], null, 28);                    // lid
  k.sphere(0.16, [0, 0, 1.48], '#92400e');
  k.box([0.7, 0.04, 0.35], [0, 0.6, 0.65], '#fef3c7', [0, 0, 0], 0.5, 0, 0.02);     // label
  k.box([0.5, 0.045, 0.08], [0, 0.61, 0.7], '#b45309', [0, 0, 0], 0.5, 0, 0);
}

function plates_broken(k) {
  const r = rng(11);
  for (let i = 0; i < 9; i++) {
    const s = r.uniform(0.3, 0.7);
    const x = r.uniform(-1.4, 1.4), y = r.uniform(-1.1, 1.1);
    k.box([s, s * 0.6, 0.05], [x, y, 0.03], '#f8fafc', [r.uniform(-8, 8), 0, r.uniform(0, 180)], 0.7, 0, 0.01);
    k.box([s * 0.9, 0.04, 0.055], [x, y + s * 0.25, 0.035], '#2563eb', [0, 0, r.uniform(0, 180)], 0.5, 0, 0);
  }
  k.cyl(0.5, 0.06, [1.0, -0.8, 0.03], '#f8fafc', [0, 0, 0], 0.4, 24, 0.7);          // one plate still whole
}

function tray(k) {
  k.box([1.8, 1.3, 0.1], [0, 0, 0.05], '#ff7a59', [0, 0, 0], 0.5, 0, 0.05);
  for (const sx of [-1, 1]) k.box([0.08, 1.3, 0.16], [sx * 0.86, 0, 0.12], '#e8663f', [0, 0, 0], 0.5, 0, 0.03);
  k.cyl(0.35, 0.08, [-0.45, 0.15, 0.14], '#f8fafc', [0, 0, 0], null, 24, 0.6);       // plate
  k.sphere(0.24, [-0.45, 0.15, 0.24], '#fbbf24', [1, 1, 0.5]);                       // mac and cheese
  k.box([0.55, 0.4, 0.22], [0.35, 0.25, 0.21], '#7cb342', [0, 0, 0], 0.5, 0, 0.06);  // salad cup
  k.box([0.3, 0.3, 0.45], [0.45, -0.35, 0.32], '#f8fafc', [0, 0, 0], 0.5, 0, 0.05);  // milk carton
  k.box([0.31, 0.31, 0.12], [0.45, -0.35, 0.4], '#3b82f6', [0, 0, 0], 0.5, 0, 0.02);
  k.box([0.5, 0.35, 0.1], [-0.3, -0.35, 0.15], '#c98a4b', [0, 0, 0], 0.5, 0, 0.04);  // cookie
}

function plate_stack(k) {
  for (let i = 0; i < 5; i++) {
    k.cyl(0.75, 0.08, [0, 0, 0.05 + i * 0.1], '#f8fafc', [0, 0, 0], 0.65, 24, 0.7);
    k.cyl(0.76, 0.02, [0, 0, 0.08 + i * 0.1], '#60a5fa');
  }
}

function pizza_box(k) {
  k.box([2.4, 2.4, 0.3], [0, 0, 0.15], '#d4a373', [0, 0, 0], 0.8);
  k.box([2.4, 0.06, 2.4], [0, -1.2, 1.3], '#d4a373', [-15, 0, 0], 0.8);              // open lid
  k.box([1.2, 0.07, 0.5], [0, -1.22, 1.6], '#dc2626', [-15, 0, 0], 0.8);
  k.cyl(1.05, 0.08, [0, 0, 0.34], '#d97706');
  k.cyl(0.95, 0.06, [0, 0, 0.39], '#f59e0b');
  for (let a = 0; a < 8; a++) {
    const r = a % 2 ? 0.55 : 0.3;
    k.cyl(0.13, 0.04, [r * cos(a), r * sin(a), 0.43], '#b91c1c');
  }
}

function nest(k) {
  ['#7a5230', '#8b6238', '#6b4423'].forEach((c, i) => k.torus(0.7 - i * 0.05, 0.16, [0, 0, 0.18 + i * 0.13], c));
  k.cyl(0.62, 0.12, [0, 0, 0.12], '#6b4423');
  for (const [x, y] of [[-0.18, 0.1], [0.15, 0.12], [0.0, -0.18]]) k.sphere(0.17, [x, y, 0.32], '#bfdbfe', [1, 1, 1.3]);   // eggs
}

function night_light(k) {
  k.box([0.5, 0.15, 0.5], [0, 0, 0.25], '#f8fafc', [0, 0, 0], 0.5, 0, 0.06);
  k.sphere(0.2, [0, 0.1, 0.3], '#fff3a0', [1, 0.6, 1], 0.5, 4.0);
}

function consoleProp(k) {
  k.box([3.0, 1.4, 1.2], [0, 0, 0.6], '#8b5a2b', [0, 0, 0], 0.7);                    // TV stand
  k.box([2.8, 0.25, 1.6], [0, -0.2, 2.0], '#111318', [0, 0, 0], 0.3, 0, 0.06);        // TV
  k.box([2.5, 0.05, 1.35], [0, -0.06, 2.0], '#38bdf8', [0, 0, 0], 0.5, 1.2, 0);       // game on screen
  k.box([1.6, 0.06, 0.35], [0, -0.04, 2.25], '#22c55e', [0, 0, 0], 0.5, 1.4, 0);
  k.box([0.9, 0.8, 0.25], [0.6, 0.1, 1.33], '#f8fafc', [0, 0, 0], 0.5, 0, 0.06);      // console
}

function skateboard(k) {
  k.box([0.8, 2.6, 0.08], [0, 0, 0.36], '#7c3aed', [0, 0, 0], 0.5, 0, 0.04);
  k.box([0.78, 2.4, 0.01], [0, 0, 0.405], '#1f2937', [0, 0, 0], 0.5, 0, 0);           // grip tape
  for (const y of [-0.85, 0.85]) {
    k.box([0.6, 0.12, 0.12], [0, y, 0.26], '#9ca3af', [0, 0, 0], 0.5, 0, 0.02);
    for (const x of [-0.33, 0.33]) k.cyl(0.12, 0.12, [x, y, 0.13], '#facc15', [0, 90, 0]);
  }
}

function bike(k) {
  for (const y of [-1.6, 1.6]) {
    k.torus(0.8, 0.12, [0, y, 0.92], '#111318', [0, 90, 0]);
    k.cyl(0.08, 0.2, [0, y, 0.92], '#9ca3af', [0, 90, 0]);
    for (let a = 0; a < 180; a += 45) k.box([0.03, 1.5, 0.03], [0, y, 0.92], '#d1d5db', [a, 0, 0], 0.5, 0, 0);   // spokes
  }
  const col = '#ef4444';
  k.box([0.14, 2.1, 0.14], [0, 0.1, 1.75], col, [-8, 0, 0], 0.5, 0, 0.05);           // top tube
  k.box([0.14, 1.8, 0.14], [0, -0.6, 1.25], col, [38, 0, 0], 0.5, 0, 0.05);           // down tube
  k.box([0.14, 0.14, 1.3], [0, -0.55, 1.55], col, [-15, 0, 0], 0.5, 0, 0.05);         // seat tube
  k.box([0.14, 0.14, 1.2], [0, 1.35, 1.45], col, [18, 0, 0], 0.5, 0, 0.05);           // fork
  k.box([0.4, 0.8, 0.14], [0, -0.75, 2.27], '#1f2937', [0, 0, 0], 0.5, 0, 0.06);       // seat
  k.box([1.4, 0.12, 0.12], [0, 1.15, 2.2], '#1f2937', [0, 0, 0], 0.5, 0, 0.04);        // handlebar
  k.cyl(0.18, 0.2, [0, -0.1, 0.92], '#9ca3af', [0, 90, 0]);                            // pedals hub
}

function swing_set(k) {
  const wood = '#8b5a2b', rope = '#d6c4a8';
  for (const x of [-4.8, 4.8]) {
    for (const dy of [-1.6, 1.6]) {
      k.box([0.35, 0.35, 7.3], [x, dy * 0.5, 3.4], wood, [Math.atan2(dy, 7.0) / D2R * -1, 0, 0], 0.5, 0, 0.06);
    }
  }
  k.box([10.0, 0.4, 0.4], [0, 0, 6.9], wood, [0, 0, 0], 0.5, 0, 0.06);
  for (const x of [-2.2, 2.2]) {
    for (const dx of [-0.55, 0.55]) k.cyl(0.05, 5.2, [x + dx, 0, 4.25], rope, [0, 0, 0], null, 8);
    k.box([1.4, 0.6, 0.12], [x, 0, 1.6], x < 0 ? '#ef4444' : '#3b82f6', [0, 0, 0], 0.5, 0, 0.04);   // seats
  }
}

function bleachers(k) {
  for (let i = 0; i < 4; i++) {
    const z = 0.9 + i * 1.0, y = 2.0 - i * 1.3;
    k.box([12.0, 1.0, 0.18], [0, y, z], '#cbd5e1', [0, 0, 0], 0.3, 0, 0.03);          // bench plank
    k.box([12.0, 0.12, z - 0.1], [0, y + 0.55, (z - 0.1) / 2], '#64748b', [0, 0, 0], 0.5, 0, 0);   // riser
  }
  for (const x of [-5.8, -2, 2, 5.8]) k.box([0.2, 5.4, 0.2], [x, 0.0, 2.2], '#475569', [-37, 0, 0], 0.5, 0, 0.03);
}

function stairs(k) {
  for (let i = 0; i < 6; i++) k.box([5.0, 1.0, 0.5 * (i + 1)], [0, 2.5 - i * 1.0, 0.25 * (i + 1)], '#d6d3d1', [0, 0, 0], 0.8, 0, 0.04);
  for (const x of [-2.6, 2.6]) {
    k.box([0.15, 6.4, 0.15], [x, 0, 3.4], '#9ca3af', [-26, 0, 0], 0.5, 0, 0.04);      // rails
    for (let i = 0; i < 4; i++) k.box([0.12, 0.12, 1.2], [x, 2.2 - i * 1.6, 0.5 * (2 + i * 1.6) + 0.6], '#9ca3af', [0, 0, 0], 0.5, 0, 0.03);
  }
}

// ------------------------------------------------------------------ cooties props (2026-11-19)

function marker(k) {
  k.cyl(0.24, 1.9, [0, 0, 0.95], '#f8fafc', [0, 0, 0], null, 16);                    // barrel
  k.cyl(0.26, 0.7, [0, 0, 2.15], '#16a34a', [0, 0, 0], null, 16);                     // cap
  k.cyl(0.25, 0.3, [0, 0, 0.6], '#16a34a', [0, 0, 0], null, 16);                      // colour band
  k.cyl(0.11, 0.24, [0, 0, 2.62], '#16a34a', [0, 0, 0], 0.04, 12);                    // nib
}

function pool_noodle(k) {
  k.cyl(0.32, 5.0, [0, 1.9, 0.32], '#f472b6', [90, 0, 0], null, 10, 0.7);
  k.cyl(0.12, 5.02, [0, 1.9, 0.32], '#be185d', [90, 0, 0], null, 10);                 // hollow core
}

function oven_mitt(k) {
  k.box([0.75, 0.6, 1.0], [0, 0, 0.5], '#ef4444', [0, 0, 0], 0.9, 0, 0.22);
  k.box([0.3, 0.45, 0.55], [0.42, 0.05, 0.62], '#ef4444', [0, 25, 0], 0.9, 0, 0.12);  // thumb
  k.box([0.8, 0.65, 0.25], [0, 0, 0.05], '#fde68a', [0, 0, 0], 0.9, 0, 0.08);         // cuff
}

function mailbag(k) {
  k.box([1.5, 0.6, 1.2], [0, 0, 0.6], '#1e3a8a', [0, 0, 0], 0.8, 0, 0.15);
  k.box([1.52, 0.62, 0.45], [0, 0.02, 1.0], '#1e40af', [0, 0, 0], 0.8, 0, 0.1);       // flap
  ['#f8fafc', '#fde68a', '#f8fafc'].forEach((c, i) => k.box([0.5, 0.06, 0.4], [-0.4 + i * 0.4, -0.1, 1.3], c, [0, 0, 6 - i * 6], 0.5, 0, 0.01));
}

function microphone(k) {
  k.cyl(0.6, 0.12, [0, 0, 0.06], '#1f2937', [0, 0, 0], null, 20);
  k.cyl(0.07, 4.2, [0, 0, 2.15], '#4b5563', [0, 0, 0], null, 10);
  k.cyl(0.12, 0.6, [0, 0.1, 4.35], '#111827', [-25, 0, 0], null, 12);
  k.sphere(0.2, [0, 0.25, 4.65], '#9ca3af', [1, 1, 1], 0.3);
}

// The hand-held microphone (the "mic" hand prop): a grip handle and a round mesh head, base at z 0.
function mic(k) {
  k.cyl(0.13, 0.85, [0, 0, 0.42], '#1f2937', [0, 0, 0], null, 14);                   // handle
  k.cyl(0.16, 0.12, [0, 0, 0.9], '#9ca3af', [0, 0, 0], null, 14);                    // collar
  k.sphere(0.27, [0, 0, 1.12], '#6b7280', [1, 1, 1], 0.3);                            // mesh head
  k.cyl(0.14, 0.07, [0, 0, 0.25], '#ef4444', [0, 0, 0], null, 14);                   // red band
}

// A teacher's desk: wooden top (2 studs high), a drawer block on one side, a panel at the back, a pencil cup.
function desk(k) {
  const wood = '#8b5a2b', dark = '#5c3a1c';
  k.box([4.4, 2.2, 0.2], [0, 0, 1.9], wood, [0, 0, 0], 0.6, 0, 0.06);                 // top
  k.box([0.25, 2.0, 1.8], [-2.0, 0, 0.9], dark, [0, 0, 0], 0.7, 0, 0.05);             // left leg slab
  k.box([1.3, 2.0, 1.8], [1.45, 0, 0.9], dark, [0, 0, 0], 0.7, 0, 0.05);              // drawer block
  k.box([2.4, 0.15, 1.3], [-0.55, -0.9, 1.15], wood, [0, 0, 0], 0.7, 0, 0.05);        // back panel
  for (const z of [0.5, 1.3]) {
    k.box([1.1, 0.08, 0.6], [1.45, 1.03, z], wood, [0, 0, 0], 0.6, 0, 0.03);          // drawer fronts
    k.box([0.3, 0.1, 0.08], [1.45, 1.1, z], '#d4a017', [0, 0, 0], 0.3, 0, 0.02);      // handles
  }
  k.cyl(0.22, 0.5, [-1.6, -0.5, 2.25], '#2563eb', [0, 0, 0], null, 12);               // pencil cup
}

// A ladder: two rails leaning back a little, five rungs, rubber feet. Climb it on the front (+y) side.
function ladder(k) {
  const lean = 9;                                             // degrees: the top leans back (-y), away from the front
  for (const x of [-0.65, 0.65]) {
    k.box([0.2, 0.2, 4.5], [x, 0, 2.25], '#f59e0b', [lean, 0, 0], 0.5, 0, 0.05);      // rail
    k.box([0.3, 0.45, 0.12], [x, 0.36, 0.06], '#1f2937', [0, 0, 0], 0.8, 0, 0.03);      // foot
  }
  for (let i = 0; i < 6; i++) {
    const z = 0.55 + i * 0.75;
    k.box([1.3, 0.16, 0.16], [0, -(z - 2.25) * Math.tan(lean * D2R), z], '#d6d3d1', [0, 0, 0], 0.5, 0, 0.04);   // rung
  }
}

function soccer_ball(k) {
  k.sphere(0.65, [0, 0, 0.65], '#f8fafc', [1, 1, 1], 0.4);
  for (let i = 0; i < 12; i++) {                      // small dark patches spread over the whole ball
    const th = Math.acos(1 - 2 * (i + 0.5) / 12), ph = Math.PI * (1 + 5 ** 0.5) * i;
    const x = sin(th) * cos(ph), y = sin(th) * sin(ph), z = cos(th);
    k.sphere(0.13, [0.6 * x, 0.6 * y, 0.65 + 0.6 * z], '#111827', [1, 1, 1], 0.4);
  }
}

function cereal_bowl(k) {
  k.cyl(0.65, 0.5, [0, 0, 0.25], '#60a5fa', [0, 0, 0], 0.8, 24);
  k.cyl(0.72, 0.06, [0, 0, 0.47], '#fef3c7');                                          // milk
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7;
    k.torus(0.1, 0.04, [cos(a) * 0.4 * (i % 3) / 2, sin(a) * 0.4 * (i % 3) / 2, 0.52], ['#f59e0b', '#ef4444', '#22c55e'][i % 3], [0, 0, 0], 10, 6);
  }
  k.box([0.12, 1.1, 0.06], [0.35, 0.2, 0.62], '#d1d5db', [20, 0, 30], 0.25, 0, 0.02);   // spoon
}

function wedding_arch(k) {
  for (const x of [-3.4, 3.4]) k.box([0.4, 0.4, 6.0], [x, 0, 3.0], '#f8fafc', [0, 0, 0], 0.5, 0, 0.08);
  for (let i = 0; i < 9; i++) {                                                        // arched top
    const a = rad(180 * i / 8);
    k.box([0.5, 0.5, 0.9], [-3.4 * cos(a), 0, 6.0 + 1.6 * sin(a)], '#f8fafc', [0, -90 + 180 * i / 8, 0], 0.5, 0, 0.08);
  }
  for (let i = 0; i < 14; i++) {                                                       // flowers
    const a = rad(180 * i / 13);
    k.sphere(0.32, [-3.4 * cos(a), 0.25, 6.0 + 1.6 * sin(a)], ['#f9a8d4', '#fde68a', '#f8fafc'][i % 3]);
  }
  for (const x of [-3.4, 3.4]) for (let j = 0; j < 4; j++) k.sphere(0.28, [x, 0.25, 1.2 + j * 1.3], ['#f9a8d4', '#86efac'][j % 2]);
}

function rocking_chair(k) {
  const wood = '#92400e';
  for (const x of [-0.9, 0.9]) {
    k.box([0.2, 2.6, 0.2], [x, 0, 0.15], wood, [0, 0, 0], 0.5, 0, 0.06);               // rockers
    k.box([0.2, 0.2, 1.4], [x, 0.8, 0.85], wood, [0, 0, 0], 0.5, 0, 0.05);
    k.box([0.2, 0.2, 3.4], [x, -0.8, 1.9], wood, [-8, 0, 0], 0.5, 0, 0.05);
    k.box([0.18, 1.6, 0.18], [x, 0.05, 2.3], wood, [0, 0, 0], 0.5, 0, 0.05);           // arms
  }
  k.box([2.0, 1.8, 0.25], [0, 0, 1.55], wood, [0, 0, 0], 0.5, 0, 0.06);                 // seat
  k.box([1.6, 0.18, 2.0], [0, -0.85, 2.9], wood, [-8, 0, 0], 0.5, 0, 0.06);             // back
  k.box([1.7, 1.5, 0.2], [0, 0.05, 1.75], '#dc2626', [0, 0, 0], 0.9, 0, 0.08);         // cushion
}

function shelf_photo(k) {
  k.box([3.0, 0.9, 0.18], [0, 0, 0], '#a16207', [0, 0, 0], 0.5, 0, 0.04);
  k.box([1.0, 0.12, 1.2], [-0.6, 0.0, 0.7], '#78350f', [-8, 0, 0], 0.5, 0, 0.04);      // frame
  k.box([0.8, 0.04, 1.0], [-0.6, 0.07, 0.7], '#93c5fd', [-8, 0, 0], 0.5, 0, 0);        // photo
  k.box([0.3, 0.05, 0.45], [-0.6, 0.1, 0.6], '#ef4444', [-8, 0, 0], 0.5, 0, 0);        // kid in the photo
  k.box([0.22, 0.05, 0.22], [-0.6, 0.1, 0.92], '#facc15', [-8, 0, 0], 0.5, 0, 0);
}

function sandbox(k) {
  for (const [sx, sy, x, y] of [[9.0, 0.6, 0, 3.9], [9.0, 0.6, 0, -3.9], [0.6, 8.4, 4.2, 0], [0.6, 8.4, -4.2, 0]]) {
    k.box([sx, sy, 0.9], [x, y, 0.45], '#a16207', [0, 0, 0], 0.8, 0, 0.08);
  }
  k.box([7.8, 7.2, 0.5], [0, 0, 0.3], '#f2d48a', [0, 0, 0], 1.0, 0, 0);                 // sand
  k.box([1.0, 1.0, 0.8], [-2.5, 1.5, 0.75], '#ef4444', [0, 0, 20], 0.5, 0, 0.12);       // toy bucket
  k.box([0.4, 1.2, 0.15], [2.0, -1.8, 0.6], '#3b82f6', [10, 0, -30], 0.5, 0, 0.05);     // spade
  for (let i = 0; i < 5; i++) k.sphere(0.9, [-2.6 + i * 1.3, -0.6 + (i % 2) * 1.4, 0.45], '#ebc877', [1, 1, 0.45], 1.0);   // mounds
}

function slide(k) {
  k.box([3.0, 3.0, 0.3], [0, -3.0, 5.0], '#f59e0b', [0, 0, 0], 0.5, 0, 0.08);          // deck
  for (const [x, y] of [[-1.4, -4.4], [1.4, -4.4], [-1.4, -1.6], [1.4, -1.6]]) k.cyl(0.18, 5.0, [x, y, 2.5], '#2563eb', [0, 0, 0], null, 12);
  for (let i = 0; i < 6; i++) k.box([2.0, 0.2, 0.2], [0, -4.6, 0.8 * (i + 1)], '#2563eb', [0, 0, 0], 0.5, 0, 0.05);   // ladder
  k.box([2.4, 8.0, 0.25], [0, 2.4, 2.6], '#ef4444', [-35, 0, 0], 0.5, 0, 0.06);        // chute
  for (const x of [-1.25, 1.25]) k.box([0.18, 8.0, 0.6], [x, 2.4, 2.9], '#dc2626', [-35, 0, 0], 0.5, 0, 0.05);
  for (const x of [-1.4, 1.4]) k.box([0.15, 3.0, 0.15], [x, -3.0, 6.2], '#2563eb', [0, 0, 0], 0.5, 0, 0.04);   // rails
}

function jungle_gym(k) {
  const blue = '#2563eb', yel = '#facc15';
  for (const x of [-3.0, 0.0, 3.0]) for (const y of [-1.5, 1.5]) k.cyl(0.14, 5.0, [x, y, 2.5], blue, [0, 0, 0], null, 10);
  for (const z of [1.6, 3.2, 4.8]) {
    for (const y of [-1.5, 1.5]) k.cyl(0.11, 6.0, [0, y, z], yel, [0, 90, 0], null, 10);
    for (const x of [-3.0, 0.0, 3.0]) k.cyl(0.11, 3.0, [x, 0, z], yel, [90, 0, 0], null, 10);
  }
}

function exam_bed(k) {
  k.box([2.6, 6.0, 0.5], [0, 0, 2.6], '#93c5fd', [0, 0, 0], 0.7, 0, 0.12);              // padded top
  k.box([2.7, 6.1, 0.2], [0, 0, 2.3], '#e5e7eb', [0, 0, 0], 0.5, 0, 0.05);
  for (const [x, y] of [[-1.1, -2.6], [1.1, -2.6], [-1.1, 2.6], [1.1, 2.6]]) k.box([0.25, 0.25, 2.2], [x, y, 1.1], '#9ca3af', [0, 0, 0], 0.5, 0, 0.04);
  k.box([2.4, 1.6, 0.2], [0, -2.3, 3.1], '#bfdbfe', [-20, 0, 0], 0.5, 0, 0.08);         // pillow end
  k.box([2.5, 5.8, 0.04], [0, 0.3, 2.87], '#f8fafc', [0, 0, 0], 0.9, 0, 0);              // paper sheet
}

function medical_cabinet(k) {
  k.box([4.0, 1.6, 3.2], [0, 0, 1.6], '#f8fafc', [0, 0, 0], 0.5, 0, 0.06);
  k.box([4.1, 1.7, 0.15], [0, 0, 3.25], '#cbd5e1', [0, 0, 0], 0.5, 0, 0.04);
  for (const x of [-1.0, 1.0]) {
    k.box([1.85, 0.06, 2.8], [x, 0.82, 1.6], '#e2e8f0', [0, 0, 0], 0.5, 0, 0.02);
    k.box([0.12, 0.1, 0.6], [x * 0.2, 0.88, 1.8], '#94a3b8', [0, 0, 0], 0.5, 0, 0.02);
  }
  k.box([1.2, 0.1, 1.2], [0, 0.85, 4.6], '#f8fafc', [0, 0, 0], 0.5, 0, 0.04);           // red cross sign
  k.box([0.8, 0.12, 0.25], [0, 0.9, 4.6], '#ef4444', [0, 0, 0], 0.5, 0, 0);
  k.box([0.25, 0.12, 0.8], [0, 0.9, 4.6], '#ef4444', [0, 0, 0], 0.5, 0, 0);
  k.cyl(0.3, 0.7, [1.3, 0, 3.7], '#fbbf24', [0, 0, 0], null, 12);                        // jar of lollipops
  ['#ef4444', '#22c55e', '#3b82f6', '#f472b6'].forEach((c, i) => k.sphere(0.13, [1.15 + i * 0.1, 0.1 * (i % 2), 4.25], c));
}

// ------------------------------------------------------------------ the maze (2026-11-20)

const STONE = '#8a8e93', STONE2 = '#9da0a3', GROOVE = '#55595e', IVY = '#2f8f3a';

function maze_door(k) {
  k.box([7.4, 2.0, 36.0], [0, 0, 18.0], STONE, [0, 0, 0], 0.9, 0, 0.1);
  for (let z = 3; z < 36; z += 3) k.box([7.5, 2.06, 0.18], [0, 0, z], GROOVE, [0, 0, 0], 0.9, 0, 0);
  for (const z of [6.0, 18.0, 30.0]) {
    k.box([7.6, 2.3, 0.8], [0, 0, z], '#3a3f47', [0, 0, 0], 0.45, 0, 0.06);
    for (const x of [-2.8, 0.0, 2.8]) k.sphere(0.28, [x, 1.18, z], '#2b2f36', [1, 1, 1], 0.4);
  }
  k.box([1.2, 0.3, 14.0], [2.4, 1.05, 22.0], IVY, [0, 0, 0], 0.9, 0, 0.05);
}

function maze_slab(k) {
  k.box([16.0, 3.0, 36.0], [0, 0, 18.0], STONE, [0, 0, 0], 0.9, 0, 0.1);
  for (let z = 3; z < 36; z += 3) k.box([16.1, 3.06, 0.18], [0, 0, z], GROOVE, [0, 0, 0], 0.9, 0, 0);
  k.box([16.6, 3.6, 0.8], [0, 0, 36.4], '#b9bcbf', [0, 0, 0], 0.85, 0, 0.05);
  k.box([16.5, 3.5, 1.2], [0, 0, 0.6], '#3f7d36', [0, 0, 0], 0.95, 0, 0.05);
  for (const [x, L] of [[-5.0, 16.0], [3.5, 11.0]]) k.box([2.2, 3.4, L], [x, 0, 36 - L / 2], IVY, [0, 0, 0], 0.9, 0, 0.05);
}

function door_leaf(k) {
  k.box([3.5, 0.3, 5.5], [1.8, 0, 2.75], '#7c4a24', [0, 0, 0], 0.7, 0, 0.06);
  for (const z of [1.0, 4.4]) k.box([3.6, 0.42, 0.35], [1.8, 0, z], '#3a3f47', [0, 0, 0], 0.45, 0, 0.04);
  k.sphere(0.2, [3.1, 0.28, 2.7], '#facc15', [1, 1, 1], 0.3);
}

function statue_broken(k) {
  k.box([4.0, 4.0, 2.4], [0, 0, 1.2], STONE2, [0, 0, 0], 0.9, 0, 0.15);
  k.box([4.4, 4.4, 0.4], [0, 0, 2.5], STONE, [0, 0, 0], 0.9, 0, 0.1);
  for (const x of [-0.6, 0.6]) k.box([1.0, 1.0, 3.0], [x, 0, 4.2], STONE2, [0, 0, 0], 0.9, 0, 0.1);
  k.box([2.4, 1.2, 2.0], [0, 0, 6.6], STONE2, [0, 0, 0], 0.9, 0, 0.1);
  k.box([1.2, 1.1, 0.8], [-0.4, 0.1, 7.9], STONE2, [0, 25, 10], 0.9, 0, 0.1);
  k.box([1.0, 1.0, 1.0], [1.5, 0.2, 3.2], STONE2, [30, 10, 0], 0.9, 0, 0.1);
  k.box([1.6, 1.6, 1.6], [2.6, 2.0, 0.8], STONE2, [15, 0, 35], 0.9, 0, 0.2);
  for (const x of [2.3, 2.9]) k.box([0.3, 0.1, 0.3], [x, 2.75, 1.05], '#3b3f45', [15, 0, 35], 0.9, 0, 0);
  k.box([1.5, 0.35, 6.0], [-1.4, 2.0, 4.0], IVY, [0, 0, 0], 0.9, 0, 0.05);
}

function puddle(k) {
  k.cyl(2.2, 0.05, [0, 0, 0.04], '#1e3a5f', [0, 0, 0], null, 28, 0.05);
  k.cyl(1.4, 0.06, [0.4, -0.5, 0.045], '#27507d', [0, 0, 0], null, 24, 0.04);
  k.torus(1.0, 0.05, [0.3, 0.2, 0.08], '#9cc3e6', [0, 0, 0], 28, 10, 0.1);
  k.torus(1.6, 0.04, [0.3, 0.2, 0.08], '#7ea7cf', [0, 0, 0], 28, 10, 0.1);
}

function fallen_slab(k) {
  k.box([9.0, 1.6, 9.5], [0, -1.8, 3.6], STONE, [-48, 0, 0], 0.9, 0, 0.12);
  for (const [x, y, sz] of [[-4.0, 1.2, 1.2], [4.2, 0.8, 1.0], [3.4, 2.0, 0.7], [-3.0, 2.1, 0.6]]) {
    k.box([sz, sz, sz], [x, y, sz / 2], STONE2, [0, 0, 25], 0.9, 0, 0.1);
  }
  k.box([2.0, 0.4, 5.0], [-2.5, -0.2, 6.0], IVY, [-48, 0, 0], 0.9, 0, 0.05);
}

function mazeLines(k, w, h, y, z0, color = '#3b2f2f', seed = 3) {
  const r = rng(seed);
  for (let i = 0; i < 7; i++) {
    const horiz = r.random() < 0.5;
    const L = r.uniform(0.25, 0.7) * (horiz ? w : h);
    let x = r.uniform(-w / 2 + 0.1, w / 2 - 0.1), z = r.uniform(z0 - h / 2 + 0.1, z0 + h / 2 - 0.1);
    const [sx, sz] = horiz ? [L, 0.05] : [0.05, L];
    x = Math.max(-w / 2 + sx / 2, Math.min(w / 2 - sx / 2, x));
    z = Math.max(z0 - h / 2 + sz / 2, Math.min(z0 + h / 2 - sz / 2, z));
    k.box([sx, 0.02, sz], [x, y, z], color, [0, 0, 0], 0.8, 0, 0);
  }
}

function map_paper(k) {
  k.box([1.5, 0.04, 1.15], [0, 0, 0.58], '#f3e3bf', [0, 0, 0], 0.85, 0, 0);
  mazeLines(k, 1.4, 1.05, 0.03, 0.58);
}

function map_stack(k) {
  const r = rng(9);
  let z = 0.0;
  while (z < 9.6) {
    const t = r.uniform(0.25, 0.6);
    const x = r.uniform(-0.15, 0.15), y = r.uniform(-0.12, 0.12);
    const c = r.choice(['#f3e3bf', '#efe0bb', '#f8ecd0', '#e9d6aa']);
    k.box([2.4, 1.8, t], [x, y, z + t / 2], c, [0, 0, r.uniform(-6, 6)], 0.9, 0, 0);
    z += t;
  }
  k.box([2.0, 0.02, 1.4], [0.1, 0.92, 9.0], '#f3e3bf', [70, 0, 8], 0.9, 0, 0);
}

function map_pile(k) {
  const r = rng(4);
  for (let i = 0; i < 6; i++) {
    const x = r.uniform(-1.1, 1.1), y = r.uniform(-0.6, 0.6);
    k.box([1.5, 1.15, 0.04], [x, y, 0.05 + i * 0.045], '#f3e3bf', [0, 0, r.uniform(-20, 20)], 0.9, 0, 0);
    k.torus(0.18, 0.025, [x + 0.45, y - 0.3, 0.09 + i * 0.045], '#dc2626');
  }
}

function pizza_box_open(k) {
  k.box([2.4, 2.4, 0.3], [0, 0, 0.15], '#d4a373', [0, 0, 0], 0.8);
  k.box([2.2, 2.2, 0.04], [0, 0, 0.31], '#c08a5a', [0, 0, 0], 0.85, 0, 0);
  k.box([2.4, 0.06, 2.4], [0, -1.2, 1.3], '#d4a373', [-15, 0, 0], 0.8);
  k.box([1.2, 0.07, 0.5], [0, -1.22, 1.6], '#dc2626', [-15, 0, 0], 0.8);
  for (const [x, y] of [[0.3, 0.2], [-0.5, -0.1], [0.1, -0.6]]) k.box([0.12, 0.12, 0.06], [x, y, 0.35], '#b45309', [0, 0, 0], 0.9, 0, 0);
}

function finish_ribbon(k) {
  for (const x of [-4.0, 4.0]) k.box([0.35, 0.35, 4.6], [x, 0, 2.3], '#f8fafc', [0, 0, 0], 0.5, 0, 0.05);
  k.box([8.4, 0.2, 1.0], [0, 0, 4.3], '#16a34a', [0, 0, 0], 0.6, 0, 0.05);
  k.box([8.0, 0.06, 0.14], [0, 0, 2.7], '#ef4444', [0, 0, 0], 0.6, 0, 0);
  for (let x = -3; x < 4; x++) k.box([0.45, 0.22, 0.45], [x * 1.1, 0.02, 4.3], x % 2 ? '#111827' : '#ffffff', [0, 0, 0], 0.6, 0, 0);
}

// Swords, the staff and a spoon: base (pommel) at z = 0, pointing up.
const sword_hero = (k) => greatsword(k.root);
const sword = (k) => plainSword(k.root);
const staff = (k) => wizardStaff(k.root);
function spoon(k) {
  k.box([0.12, 0.07, 1.3], [0, 0, 0.65], '#cfd6e0', [0, 0, 0], 0.25, 0, 0.03);
  k.sphere(0.27, [0, 0, 1.5], '#dfe5ee', [0.85, 0.35, 1.25], 0.2);
}

// Things to give away (story "The Free Knight"): a big sandwich, a pair of shoes, a mountain of cookies, a glowing gift.
function sandwich(k) {
  const y = '#e0a860';
  k.box([1.5, 1.3, 0.26], [0, 0, 0.14], y, [0, 0, 0], 0.8, 0, 0.1);
  k.box([1.62, 1.42, 0.12], [0, 0, 0.32], '#5cc24a', [0, 0, 6], 0.7, 0, 0.05);
  k.box([1.5, 1.3, 0.14], [0, 0, 0.44], '#ff9aa8', [0, 0, -3], 0.6, 0, 0.05);
  k.box([1.6, 1.4, 0.09], [0, 0, 0.55], '#ffd23f', [0, 0, 12], 0.5, 0, 0.03);
  k.box([1.4, 1.2, 0.12], [0, 0, 0.65], '#e63946', [0, 0, 0], 0.5, 0, 0.05);
  k.box([1.5, 1.3, 0.34], [0, 0, 0.86], y, [0, 0, 0], 0.8, 0, 0.14);
  k.box([0.06, 0.06, 1.0], [0, 0, 1.3], '#f3e6c8', [0, 0, 0], 0.7, 0, 0.02);
  k.sphere(0.15, [0, 0, 1.75], '#6b8f2a', [1, 1, 1.1], 0.5);
}
function shoes(k) {
  for (const x of [-0.42, 0.42]) {
    k.box([0.7, 1.5, 0.2], [x, 0, 0.1], '#ffffff', [0, 0, 0], 0.6, 0, 0.07);
    k.box([0.62, 1.35, 0.4], [x, 0, 0.36], '#e63946', [0, 0, 0], 0.6, 0, 0.14);
    k.box([0.6, 0.7, 0.5], [x, -0.3, 0.68], '#e63946', [0, 0, 0], 0.6, 0, 0.14);
    for (const y of [0.05, 0.22, 0.39]) k.box([0.4, 0.07, 0.06], [x, y, 0.62 - 0.1 * y], '#ffffff', [0, 0, 0], 0.7, 0, 0.02);
    k.box([0.64, 0.4, 0.14], [x, -0.3, 0.4], '#ffffff', [0, 0, 0], 0.6, 0, 0.04);
  }
}
function cookie_hill(k) {
  // cookies on the skin of a cone, each with its chips, tilted the way it slid
  let i = 0;
  for (let ring = 0; ring < 9; ring++) {
    const r = 5.2 * (1 - ring / 9), z = 0.25 + 0.72 * ring, n = Math.max(1, Math.round(r * 5.2));
    for (let j = 0; j < n; j++, i++) {
      const a = (j + (ring % 2) * 0.5) / n * 2 * Math.PI + Math.sin(i * 7.1) * 0.12, x = Math.cos(a) * r, y = Math.sin(a) * r;
      const c = ['#d79a52', '#c98a42', '#e0a860'][i % 3], t = 30 + 14 * Math.sin(i * 3.3);
      k.box([1.15, 1.15, 0.26], [x, y, z], c, [-Math.sin(a) * t, Math.cos(a) * t, i * 37], 0.85, 0, 0.12);
      for (const [dx, dy] of [[0.25, 0.2], [-0.28, 0.05], [0.05, -0.3]]) {
        k.box([0.17, 0.17, 0.1], [x + dx + Math.cos(a) * 0.12, y + dy + Math.sin(a) * 0.12, z + 0.13], '#4a2814', [-Math.sin(a) * t, Math.cos(a) * t, 0], 0.6, 0, 0.03);
      }
    }
  }
  k.box([7.6, 7.6, 1.6], [0, 0, 0.8], '#b87b3a', [0, 0, 45], 0.9, 0, 0.6);
  k.box([5.0, 5.0, 3.0], [0, 0, 2.0], '#b87b3a', [0, 0, 20], 0.9, 0, 0.8);
}
function gift(k) {
  const s = new Smith();
  s.box([1.5, 1.5, 1.1], [0, 0, 0.55], 'cloth_blue', [0, 0, 0], 0.1);
  s.box([1.66, 1.66, 0.36], [0, 0, 1.2], 'cloth_blue', [0, 0, 0], 0.08);
  s.box([0.34, 1.72, 1.42], [0, 0, 0.71], 'gold', [0, 0, 0], 0.03);
  s.box([1.72, 0.34, 1.42], [0, 0, 0.71], 'gold', [0, 0, 0], 0.03);
  for (const sx of [-1, 1]) s.ring(0.34, 0.11, [sx * 0.32, 0, 1.62], 'gold', [90, sx * 28, 0], [1.15, 0.8, 1]);
  s.gem(0.24, [0, 0, 1.62], 'gem', [1, 1, 1]);
  s.gem(0.2, [0, 0.9, 0.62], 'gem', [1.2, 0.5, 1.4]);
  const g = new THREE.Group();
  g.scale.setScalar(0.72);
  k.root.add(g);
  s.build(g, 'gift');
}

export const BUILDERS = {
  sword_hero, sword, staff, spoon, sandwich, shoes, cookie_hill, gift,
  controller, mug, knife, soda, toothbrush, ticket, remote, remote_floor: remote, cookie, pizza_slice, homework,
  homework_desk, lamp, lamp_broken, mud, cookie_jar, plates_broken, plate_stack, tray, pizza_box, nest, night_light,
  console: consoleProp, skateboard, bike, swing_set, bleachers, stairs, marker, pool_noodle, oven_mitt, mailbag,
  microphone, mic, desk, ladder, soccer_ball, cereal_bowl, wedding_arch, rocking_chair, shelf_photo, sandbox, slide, jungle_gym, exam_bed,
  medical_cabinet, maze_door, maze_slab, door_leaf, statue_broken, puddle, fallen_slab, map_paper, map_stack, map_pile,
  pizza_box_open, finish_ribbon,
};

// A prop by name (one of BUILDERS), as a group in the scene with its base at z 0. Unknown names throw.
export function buildProp(name) {
  if (!Object.hasOwn(BUILDERS, name)) throw new Error("no prop named '" + name + "'");
  const k = new Kit('prop_' + name);
  BUILDERS[name](k);
  return k.root;
}
