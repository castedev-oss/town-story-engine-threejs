// Bug creatures for the cooties story: chunky Roblox-style bugs built from bevelled parts. The three.js twin of the original
// bounce/render/creatures.py. Styles (all face +y at yaw 0, base at z = 0, kid-sized so `scale` sets the size):
//   beetle ("beetle:#ef4444" adds a cap)  ladybug ("ladybug:sash")  firefly  cootie  queen  dog
//   gatekeeper ("gatekeeper[:reach|:wide][:red]", the maze's stone giant, use scale 3.5-4.5)
// Wing pivots are groups named bugwing_L / bugwing_R (userData.side); sceneProps.js flaps them along a prop's path.
import * as THREE from 'three';
import { Kit } from './props.js';
import { blenderOrder } from './camera.js';
import { cloud, dragon, horse, pigeon } from './beasts.js';

export const STYLES = ['beetle', 'ladybug', 'firefly', 'cootie', 'queen', 'dog', 'gatekeeper', 'nose', 'dragon', 'horse', 'pigeon', 'cloud'];
export const isBug = (style) => STYLES.includes(String(style).split(':')[0]);

const D2R = Math.PI / 180;
const box = (k, size, loc, color, { rot = [0, 0, 0], rough = 0.5, emit = 0, bevel = 0.05 } = {}) =>
  k.box(size, loc, color, rot, rough, emit, bevel);
const sph = (k, r, loc, color, { scale = [1, 1, 1], rough = 0.5, emit = 0 } = {}) =>
  k.sphere(r, loc, color, scale, rough, emit);

function eyes(k, x0, y, z, r = 0.32, angry = false) {
  for (const sx of [-1, 1]) {
    sph(k, r, [sx * x0, y, z], '#ffffff', { scale: [1, 0.55, 1.15], rough: 0.3 });
    sph(k, r * 0.48, [sx * x0 * 0.92, y + r * 0.42, z - r * 0.15], '#111111', { scale: [1, 0.5, 1], rough: 0.2 });
    sph(k, r * 0.14, [sx * x0 * 0.86, y + r * 0.62, z], '#ffffff', { rough: 0.2 });           // catch-light
    if (angry) box(k, [r * 2.2, 0.18, 0.2], [sx * x0, y + 0.05, z + r * 1.25], '#111111', { rot: [0, sx * 22, 0], bevel: 0.05 });
  }
}

function legs(k, color, n = 3, halfW = 1.1, ys = [0.9, 0.0, -0.9], z = 0.75, thick = 0.22, reach = 0.9) {
  for (const sx of [-1, 1]) {
    for (const y of ys.slice(0, n)) {
      box(k, [reach, thick, thick], [sx * (halfW + reach / 2 - 0.1), y, z], color, { rot: [0, sx * -20, 0], bevel: 0.06 });
      box(k, [thick, thick, z + 0.1], [sx * (halfW + reach - 0.15), y, (z + 0.1) / 2], color, { bevel: 0.06 });
    }
  }
}

function antennae(k, x0, y, z, color, tip, length = 1.1) {
  for (const sx of [-1, 1]) {
    box(k, [0.1, 0.1, length], [sx * x0, y + 0.25, z + length / 2], color, { rot: [-25, sx * 20, 0], bevel: 0.03 });
    sph(k, 0.16, [sx * (x0 + 0.2), y + 0.55, z + length * 0.95], tip);
  }
}

// Two wing pivots (bugwing_L / bugwing_R) at the back; each holds an oval pane and a vein.
function wings(k, x0, y, z, L, W, color = '#dff6ff', emit = 0.35, tilt = 20) {
  for (const [sx, nm] of [[-1, 'L'], [1, 'R']]) {
    const piv = new THREE.Group();
    piv.name = 'bugwing_' + nm;
    piv.userData.side = sx;
    k.root.add(piv);
    piv.position.set(sx * x0, y, z);
    const w = sph(k, 1.0, [0, 0, 0], color, { scale: [L / 2, W / 2, 0.05], rough: 0.2, emit });
    const v = box(k, [L * 0.85, 0.08, 0.07], [0, 0, 0], '#7dd3fc', { bevel: 0.02 });
    for (const o of [w, v]) {
      piv.add(o);
      o.position.set(sx * L / 2, -W * 0.3, o === w ? 0.0 : 0.05);
      o.rotation.set(0, 0, sx * -tilt * D2R, blenderOrder('XYZ'));
    }
  }
}

function beetle(k, cap = null, shell = '#2fa84f', dots = false) {
  const dark = dots ? '#111111' : '#14532d';
  box(k, [2.3, 3.0, 0.6], [0, -0.1, 0.75], '#1f2937', { bevel: 0.2 });                       // belly
  sph(k, 1.45, [0, -0.25, 1.35], shell, { scale: [0.95, 1.2, 0.62], rough: 0.25 });          // shell
  box(k, [0.09, 3.2, 0.12], [0, -0.25, 2.25], dark, { bevel: 0.02 });                        // wing-case split
  if (dots) {
    for (const [x, y] of [[-0.7, 0.4], [0.7, 0.4], [-0.85, -0.7], [0.85, -0.7], [-0.4, -1.5], [0.4, -1.5], [0, 0.9]]) {
      sph(k, 0.28, [x, y - 0.25, 2.0 - 0.15 * Math.abs(x)], '#111111', { scale: [1, 1, 0.45], rough: 0.3 });
    }
  }
  box(k, [1.5, 1.2, 1.15], [0, 1.7, 1.3], '#1f2937', { bevel: 0.3 });                        // head
  eyes(k, 0.42, 2.25, 1.55, 0.3);
  box(k, [0.5, 0.1, 0.12], [0, 2.32, 0.95], '#111111', { bevel: 0.03 });                     // mouth
  antennae(k, 0.35, 1.9, 1.85, '#111111', '#111111');
  legs(k, '#111111', 3, 1.0, [0.8, -0.1, -1.0], 0.7);
  if (cap) {                                                                                  // the kid's cap
    box(k, [1.3, 1.2, 0.45], [0, 1.65, 2.05], cap, { bevel: 0.15 });
    box(k, [1.2, 0.8, 0.12], [0, 2.4, 1.86], cap, { bevel: 0.04 });
  }
}

function ladybug(k, sash = false) {
  beetle(k, null, '#e11d2e', true);
  if (sash) box(k, [0.35, 0.12, 2.6], [0, 0.5, 1.75], '#facc15', { rot: [55, 0, 90], bevel: 0.04 });
}

function firefly(k) {
  box(k, [1.3, 1.4, 1.1], [0, 0.4, 1.5], '#3f2a1d', { bevel: 0.3 });                         // thorax
  box(k, [1.15, 1.8, 1.0], [0, -1.1, 1.35], '#fde047', { emit: 3.0, bevel: 0.35 });          // glowing tail
  box(k, [1.1, 1.0, 1.0], [0, 1.5, 1.6], '#1f2937', { bevel: 0.3 });                         // head
  box(k, [1.25, 0.5, 0.25], [0, 1.3, 2.15], '#ef4444', { bevel: 0.08 });                     // red head shield
  eyes(k, 0.32, 2.0, 1.65, 0.26);
  antennae(k, 0.25, 1.6, 2.0, '#111111', '#111111', 1.0);
  legs(k, '#111111', 3, 0.6, [0.7, 0.2, -0.3], 0.85, 0.16, 0.6);
  wings(k, 0.35, 0.2, 2.1, 2.3, 1.3);
}

function cootie(k) {
  sph(k, 1.0, [0, -0.1, 1.15], '#5fd13f', { scale: [1.0, 1.2, 0.85], rough: 0.4 });          // round body
  for (const p of [[-0.55, -0.6, 1.7], [0.6, -0.2, 1.8], [0.0, -1.1, 1.3], [0.7, -0.9, 1.1]]) {
    sph(k, 0.22, p, '#3c9a2a', { scale: [1, 1, 0.5], rough: 0.4 });
  }
  sph(k, 0.75, [0, 1.05, 1.4], '#7ee05a', { rough: 0.4 });                                     // head
  eyes(k, 0.3, 1.62, 1.55, 0.3);
  box(k, [0.45, 0.1, 0.1], [0, 1.78, 1.05], '#14532d', { bevel: 0.03 });
  antennae(k, 0.3, 1.05, 2.0, '#14532d', '#a3e635', 0.9);
  legs(k, '#14532d', 3, 0.85, [0.6, -0.1, -0.8], 0.6, 0.17, 0.7);
}

function queen(k) {
  const body = '#4fbf35', spot = '#7c3aed', dark = '#14532d', gold = '#facc15';
  sph(k, 1.3, [0, -1.4, 1.5], body, { scale: [1.0, 1.35, 0.8], rough: 0.35 });                // abdomen
  box(k, [2.1, 1.6, 1.6], [0, 0.4, 1.7], body, { bevel: 0.4 });                                // thorax
  for (const p of [[-0.7, -1.2, 2.3], [0.75, -1.8, 2.1], [0.1, -2.5, 1.8], [-0.9, -2.2, 1.3], [0.9, -0.7, 2.2]]) {
    sph(k, 0.3, p, spot, { scale: [1, 1, 0.5], rough: 0.3 });
  }
  box(k, [2.0, 1.7, 1.7], [0, 1.75, 2.35], '#5fd13f', { bevel: 0.45 });                        // big head
  eyes(k, 0.48, 2.6, 2.55, 0.38, true);
  box(k, [1.0, 0.12, 0.2], [0, 2.66, 1.85], '#111111', { bevel: 0.04 });                       // frown
  for (const sx of [-1, 1]) box(k, [0.25, 0.8, 0.25], [sx * 0.45, 2.75, 1.55], dark, { rot: [0, 0, sx * 25], bevel: 0.08 });   // mandibles
  box(k, [1.5, 1.2, 0.3], [0, 1.75, 3.35], gold, { bevel: 0.08 });                             // crown band
  [-0.55, 0.0, 0.55].forEach((x, i) => {
    k.cyl(0.22, 0.6, [x, 1.75 + (i === 1 ? 0.35 : 0.0), 3.75], gold, [0, 0, 0], 0.02, 4);
    sph(k, 0.1, [x, 2.3, 3.4], ['#ef4444', '#3b82f6', '#ef4444'][i]);
  });
  antennae(k, 0.55, 1.75, 3.3, dark, '#a3e635', 1.3);
  legs(k, dark, 3, 1.0, [0.9, 0.0, -0.9], 1.0, 0.3, 1.2);
  wings(k, 0.6, -0.2, 2.6, 3.2, 1.8, '#e9d5ff', 0.4, 25);
}

// A long Pinocchio nose for a face (origin = the middle of the nose base, so give the prop "z": 4.35 and it
// scales about the face). Grows along +y; scale it with scale_keys. arg = skin colour.
function nose(k, skin = '#e8b88a') {
  const N = 9;
  for (let i = 0; i < N; i++) {
    const t = i / N, w = 0.62 - 0.32 * t;
    box(k, [w, 0.8, w], [0, 0.55 + i * 0.7 + 0.4, 0], skin, { bevel: 0.1 });
  }
  sph(k, 0.34, [0, 0.55 + N * 0.7 + 0.35, 0], '#ef6a6a', { rough: 0.4 });                    // rosy tip
}

function dog(k, coat = '#c58a50') {
  box(k, [1.3, 2.6, 1.2], [0, 0, 1.55], coat, { bevel: 0.3 });                                // body
  box(k, [1.15, 1.1, 1.05], [0, 1.55, 2.35], coat, { bevel: 0.3 });                           // head
  box(k, [0.7, 0.7, 0.5], [0, 2.25, 2.15], '#e8c79c', { bevel: 0.18 });                       // snout
  sph(k, 0.16, [0, 2.62, 2.3], '#111111', { rough: 0.3 });                                     // nose
  box(k, [0.4, 0.04, 0.12], [0, 2.6, 1.98], '#7f1d1d', { bevel: 0.03 });                      // mouth
  box(k, [0.3, 0.15, 0.32], [0, 2.5, 1.8], '#f472b6', { bevel: 0.08 });                       // tongue
  for (const sx of [-1, 1]) {
    sph(k, 0.13, [sx * 0.3, 2.1, 2.6], '#111111', { rough: 0.2 });                            // eyes
    sph(k, 0.04, [sx * 0.27, 2.21, 2.65], '#ffffff', { rough: 0.2 });
    box(k, [0.3, 0.45, 0.7], [sx * 0.62, 1.4, 2.5], '#7c4a24', { rot: [0, sx * -15, 0], bevel: 0.1 });   // floppy ears
    for (const y of [0.9, -0.9]) {
      box(k, [0.38, 0.38, 1.0], [sx * 0.4, y, 0.5], coat, { bevel: 0.1 });                    // legs
      box(k, [0.42, 0.5, 0.18], [sx * 0.4, y + 0.08, 0.09], '#e8c79c', { bevel: 0.06 });      // paws
    }
  }
  box(k, [0.22, 0.9, 0.22], [0, -1.6, 2.2], coat, { rot: [-40, 0, 0], bevel: 0.08 });         // tail
  box(k, [1.2, 0.2, 0.25], [0, 1.0, 2.0], '#ef4444', { bevel: 0.06 });                        // collar
}

// The maze's Gatekeeper: a hunched stone giant, mossy, heavy brow, glowing eyes (cyan, red when it hunts), a big
// nose and arms so long the fists hang by its ankles. About 7.3 tall at scale 1. pose: down, reach, wide.
function gatekeeper(k, pose = 'down', red = false) {
  const st = '#a2a6aa', st2 = '#b3b6b8', moss = '#4f9a3f';
  const eye = red ? '#ff2a2a' : '#5ef2ff', dark = eye;
  const R = { rough: 0.9 };
  for (const sx of [-1, 1]) {                                                                  // legs + feet
    box(k, [1.2, 1.3, 2.4], [sx * 0.8, -0.1, 1.3], st, { ...R, bevel: 0.12 });
    box(k, [1.5, 1.9, 0.6], [sx * 0.8, 0.15, 0.3], st2, { ...R, bevel: 0.12 });
    box(k, [0.7, 0.12, 0.07], [sx * 0.8, 0.56, 1.6], dark, { ...R, emit: 2.5, bevel: 0.0 });  // knee crack
  }
  box(k, [2.9, 1.5, 0.9], [0, -0.1, 2.9], st2, { ...R, bevel: 0.15 });                        // hips
  box(k, [3.8, 2.1, 2.9], [0, 0.1, 4.7], st, { ...R, rot: [10, 0, 0], bevel: 0.2 });          // hunched torso
  box(k, [1.6, 0.12, 0.08], [0.6, 1.2, 4.2], dark, { ...R, rot: [10, 0, 20], emit: 2.5, bevel: 0.0 });   // cracks
  box(k, [0.08, 0.12, 1.0], [-0.9, 1.2, 5.2], dark, { ...R, rot: [10, 12, 0], emit: 2.5, bevel: 0.0 });
  for (const sx of [-1, 1]) box(k, [1.5, 1.9, 0.5], [sx * 1.6, 0.0, 6.25], moss, { rough: 0.95, bevel: 0.15 });   // mossy shoulders
  box(k, [2.2, 2.0, 1.8], [0, 0.75, 6.8], st2, { ...R, bevel: 0.2 });                         // head
  box(k, [2.4, 0.7, 0.55], [0, 1.75, 7.35], st, { ...R, bevel: 0.12 });                       // heavy brow
  for (const sx of [-1, 1]) box(k, [0.6, 0.12, 0.3], [sx * 0.5, 1.78, 6.95], eye, { emit: 9.0, rough: 0.4, bevel: 0.03 });   // glowing eyes
  box(k, [0.55, 0.7, 0.75], [0, 1.95, 6.55], st, { ...R, bevel: 0.12 });                      // big nose
  box(k, [1.3, 0.12, 0.14], [0, 1.77, 6.0], '#2b2f36', { ...R, bevel: 0.0 });                 // stone mouth slit
  box(k, [1.2, 1.4, 0.4], [0.2, 0.6, 7.85], moss, { rough: 0.95, bevel: 0.12 });              // moss on its head
  for (const [sx, nm] of [[-1, 'L'], [1, 'R']]) {                                              // long arms on pivots
    const piv = new THREE.Group();
    piv.name = 'gk_arm_' + nm;
    k.root.add(piv);
    piv.position.set(sx * 2.35, 0.2, 6.0);
    const parts = [
      box(k, [1.1, 1.1, 2.8], [0, 0, -1.4], st, { ...R, bevel: 0.12 }),                       // upper arm
      box(k, [1.2, 1.2, 2.6], [0, 0.05, -4.0], st2, { ...R, bevel: 0.12 }),                   // forearm
      box(k, [1.6, 1.4, 1.3], [0, 0.1, -5.9], st, { ...R, bevel: 0.15 }),                     // big hand
      box(k, [0.35, 0.4, 0.8], [-0.5, 0.55, -6.7], st2, { ...R, bevel: 0.06 }),               // fingers
      box(k, [0.35, 0.4, 0.8], [0.0, 0.6, -6.75], st2, { ...R, bevel: 0.06 }),
      box(k, [0.35, 0.4, 0.8], [0.5, 0.55, -6.7], st2, { ...R, bevel: 0.06 }),
      box(k, [0.6, 0.12, 0.07], [0.1, 0.6, -2.6], dark, { ...R, emit: 2.5, bevel: 0.0 }),     // elbow crack
    ];
    for (const o of parts) piv.add(o);
    const r = pose === 'reach' ? [95, 0, sx * 6] : pose === 'wide' ? [-15, sx * 95, 0] : [6, sx * 6, 0];
    piv.rotation.set(r[0] * D2R, r[1] * D2R, r[2] * D2R, blenderOrder('XYZ'));
  }
}

// One creature as a group in the scene: "beetle:#ef4444", "ladybug:sash", "gatekeeper:wide:red", ...
export function buildCreature(styleSpec, loc = [0, 0, 0], yaw = 0.0, scale = 1.0) {
  const [style, ...rest] = String(styleSpec).split(':');
  const arg = rest.join(':');
  const k = new Kit('bug_' + style);
  if (style === 'beetle') beetle(k, arg || null);
  else if (style === 'ladybug') ladybug(k, arg === 'sash');
  else if (style === 'firefly') firefly(k);
  else if (style === 'cootie') cootie(k);
  else if (style === 'queen') queen(k);
  else if (style === 'dog') dog(k);
  else if (style === 'dragon') dragon(k.root, arg);
  else if (style === 'horse') horse(k.root);
  else if (style === 'pigeon') pigeon(k.root);
  else if (style === 'cloud') cloud(k.root, arg);
  else if (style === 'nose') nose(k, arg || undefined);
  else if (style === 'gatekeeper') {
    const opts = arg ? arg.split(':') : [];
    gatekeeper(k, opts.find((o) => ['down', 'reach', 'wide'].includes(o)) ?? 'down', opts.includes('red'));
  } else throw new Error('unknown creature style ' + styleSpec);
  k.root.position.set(loc[0], loc[1], loc[2]);
  k.root.rotation.z = yaw * D2R;
  k.root.scale.setScalar(scale);
  return k.root;
}
