// Pieces shared by the school sets: the three.js twin of the helpers in the original bounce/render/sets_school.py.
// Numbers are the Blender ones, so the sets match the original layouts. Keep rng calls in the same order as the original.
import * as THREE from 'three';
import { Batch, mat, emitMat, setLayer, text, place, ctx } from '../kit.js';

// Roblox model ids (assets/models). Sets name props by key: placeProp('lamp', ...).
export const M = {
  bus: '9680600452', caf_table: '14012601044', tray: '14281230139', desk: '13060448511',
  mailbox: '16368315268', fence: '115166383514065', hedge: '14355085874', vending: '10904552162',
  playground: '118079122259276', park_bench: '14874085291', picnic: '393609716', bin: '9523877223',
  lamp: '15077974482', trophy: '11518282299', trophy2: '246291205', flowers: '9053621191',
  bookshelf: '15077805709', alarm: '109259926195185', clock: '116789605263815',
  houses: ['8881398029', '9870718323', '8990504731'], bush: '1353190583', bush2: '5003870763',
};

// Place a model by key from M (or a raw Roblox id): kit.js place() plus `occ` and `layer`. occ: a free-standing prop
// that may block the subject; it is listed in ctx.occluders (occlusion.js hides it for a whole shot). layer: once loaded, this placement's parts get their own copies of the model's materials on that
// layer (kit.js setLayer), e.g. a prop hung over a poster; other placements of the model keep the shared ones.
export function placeProp(key, loc, { yaw = 0, scale = 1, shadows = true, occ = false, layer = 0 } = {}) {
  const root = place(key in M ? M[key] : key, loc, { yaw, scale, shadows });
  if (occ) ctx.occluders.push(root);
  if (layer) {
    ctx.pending.push(Promise.all(ctx.pending).then(() => root.traverse((o) => {
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map((m) => layered(m, layer)) : layered(o.material, layer);
    })));
  }
  return root;
}

function layered(m, layer) {
  if ((m.userData.layer ?? 0) >= layer) return m;        // never lower a glow (2) to a decal (1)
  const c = m.clone();
  c.onBeforeCompile = m.onBeforeCompile;                 // not copied by clone (the neon emission hook)
  c.customProgramCacheKey = m.customProgramCacheKey;
  c.name = m.name;
  return setLayer(c, layer);
}

// Poster colours sit on a wall face, so they draw on the decal layer (1) and never flicker into it.
export function posterMats(prefix, colors, rough) {
  return colors.map((c, i) => setLayer(mat(prefix + i, c, rough), 1));
}

// Bright posters between z0 and z1 along a wall at y (facing +1: front toward +y).
export function posters(B, rng, x0, x1, y, z0, z1, facing, cols, every = [6, 10]) {
  let x = x0 + rng.uniform(0, 3);
  while (x < x1 - 2) {
    const w = rng.uniform(2.0, 3.2), h = rng.uniform(2.4, 3.4);
    const z = rng.uniform(z0 + h / 2, Math.max(z0 + h / 2, z1 - h / 2));
    const c = rng.choice(cols);
    B.box([x, y + facing * 0.04, z], [w, 0.08, h], c);
    const inner = rng.choice(cols);                       // a smaller panel in another colour on top
    if (inner !== c) B.box([x, y + facing * 0.09, z + rng.uniform(-0.3, 0.3)], [w * 0.55, 0.05, h * 0.4], inner);
    x += rng.uniform(every[0], every[1]);
  }
}

// A round leafy tree: a trunk and three stacked, slightly offset leaf tiers. s = scale.
export function roundTree(B, x, y, s, leaf, trunk, rng) {
  B.cone([x, y, 0], 0.5 * s, 0.4 * s, 3.2 * s, trunk, 6);
  for (let k = 0; k < 3; k++) {
    const ox = rng.uniform(-1, 1) * s, oy = rng.uniform(-1, 1) * s;
    const z = (3.0 + k * 1.3) * s, r = (2.8 - k * 0.5) * s;
    B.cone([x + ox, y + oy, z], r, r * 0.9, 1.4 * s, leaf, 9, rng.uniform(0, 1));
    B.cone([x + ox, y + oy, z + 1.4 * s], r * 0.9, r * 0.35, 1.2 * s, leaf, 9, rng.uniform(0, 1));
  }
}

// Blocky Roblox-style school bus, front toward +x at yaw 0, 38 x 8.6 x 10.5 studs. Returns the root group.
export function schoolBus(loc = [0, 0, 0], yaw = 0) {
  const root = new THREE.Group();
  root.name = 'bus';
  ctx.scene.add(root);
  const yel = mat('bus_yellow', '#ffb81c', 0.45), blk = mat('bus_black', '#1b1b1f', 0.5);
  const glass = setLayer(mat('bus_glass', '#1f3550', 0.08, 0.05, 0.9), 1);   // the door lies over the rub rails
  const white = mat('bus_white', '#f4f4f2', 0.5), red = mat('bus_red', '#e02424', 0.4);
  const chrome = mat('bus_chrome', '#d6dbe2', 0.2), light = emitMat('bus_light', '#fff2c0', 3.0);
  const B = new Batch('bus_body');
  const L = 30.0, W = 8.6, H = 8.4, z0 = 1.6;
  B.box([-2.0, 0, z0 + H / 2], [L, W, H], yel);                          // cabin
  B.box([-2.0, 0, z0 + H + 0.25], [L - 0.4, W - 0.4, 0.5], white);        // roof
  B.box([15.5, 0, z0 + 2.4], [5.0, W - 0.6, 4.8], yel);                   // hood
  B.box([18.1, 0, z0 + 1.0], [0.6, W + 0.2, 1.2], blk);                   // bumpers
  B.box([-17.3, 0, z0 + 1.0], [0.6, W + 0.2, 1.2], blk);
  B.box([13.05, 0, z0 + 6.6], [0.12, W - 1.4, 3.2], glass);               // windshield
  for (const side of [-1, 1]) {
    const y = side * (W / 2 + 0.03);
    for (let k = 0; k < 8; k++) B.box([-14.5 + k * 3.35, y, z0 + 6.4], [2.7, 0.08, 2.6], glass);   // windows
    for (const zz of [z0 + 4.4, z0 + 2.6, z0 + 0.9]) B.box([-2.0, y, zz], [L, 0.1, 0.32], blk);    // rub rails
    B.box([12.0, y, z0 + 4.2], [1.6, 0.1, 6.6], glass);                   // door
  }
  B.box([-17.25, 0, z0 + 6.4], [0.1, W - 2.0, 2.6], glass);               // back window
  for (const side of [-1, 1]) {
    B.box([18.0, side * 3.2, z0 + 2.6], [0.15, 1.0, 0.8], light);         // headlights
    B.box([13.0, side * 4.0, z0 + H + 0.15], [0.5, 0.8, 0.4], red);       // roof lamps
    B.box([-17.0, side * 4.0, z0 + H + 0.15], [0.5, 0.8, 0.4], red);
  }
  B.box([-6.0, -(W / 2 + 0.6), z0 + 5.0], [0.15, 1.2, 1.2], red);         // stop arm
  B.box([-2.0, 0, z0 - 0.3], [L + 2.0, W - 1.0, 0.6], blk);               // chassis
  for (const o of B.build()) root.add(o);
  // wheels: tyre and hub cylinders with their axis along y (three.js cylinders already run along local y)
  for (const wx of [12.5, -11.0]) {
    for (const side of [-1, 1]) {
      for (const [r, depth, sides, m] of [[1.7, 1.2, 20, blk], [0.8, 1.25, 16, chrome]]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, depth, sides), m);
        w.position.set(wx, side * (W / 2 - 0.3), 1.7);
        w.castShadow = w.receiveShadow = true;
        root.add(w);
      }
    }
  }
  root.add(text('SCHOOL BUS', [14.2, 0, z0 + H - 0.4], 1.0, '#111111', [90, 0, 90]));
  root.position.set(loc[0], loc[1], loc[2]);
  root.rotation.z = yaw * Math.PI / 180;
  return root;
}

// Blocky Roblox-style turkey (the original sets_school.turkey), faces +y at yaw 0, about 3.6 studs tall (a kid-sized
// character). style "pigeon": grey, no fan tail. Returns the root group.
export function turkey(loc = [0, 0, 0], yaw = 0.0, scale = 1.0, style = 'turkey') {
  const root = new THREE.Group();
  root.name = 'turkey';
  ctx.scene.add(root);
  const [brown, dark] = style === 'pigeon'
    ? [mat('pg_body', '#8c94a3', 0.7), mat('pg_dark', '#5d6573', 0.7)]
    : [mat('tk_brown', '#7a4a26', 0.7), mat('tk_dark', '#4e2e16', 0.7)];
  const orange = mat('tk_orange', '#f39a1e', 0.5), red = mat('tk_red', '#d9262c', 0.5);
  const yel = mat('tk_yellow', '#f6c445', 0.5), white = mat('tk_white', '#ffffff', 0.4), blk = mat('tk_black', '#111111', 0.4);
  const B = new Batch('turkey');
  B.box([0, 0, 1.75], [1.9, 2.1, 1.7], brown);                    // body
  B.box([0, 0.2, 2.5], [1.6, 1.6, 0.4], brown);
  B.box([0, 0.95, 2.75], [0.7, 0.7, 1.2], brown);                 // neck
  B.box([0, 1.1, 3.45], [0.85, 0.85, 0.8], dark);                 // head
  B.box([0, 1.65, 3.4], [0.3, 0.45, 0.25], orange);               // beak
  B.box([0, 1.6, 3.05], [0.22, 0.2, 0.55], red);                  // wattle
  for (const sx of [-1, 1]) {
    B.box([sx * 0.3, 1.5, 3.62], [0.2, 0.06, 0.2], white);        // eyes
    B.box([sx * 0.3, 1.53, 3.62], [0.1, 0.04, 0.12], blk);
    B.box([sx * 1.0, 0.0, 1.85], [0.3, 1.4, 1.1], dark);          // wings
    B.box([sx * 0.45, 0.1, 0.45], [0.22, 0.22, 0.9], orange);     // legs
    B.box([sx * 0.45, 0.35, 0.06], [0.5, 0.7, 0.12], orange);     // feet
  }
  const cols = [red, orange, yel, brown, yel, orange, red];
  if (style !== 'pigeon') {                                       // fan tail
    for (let k = 0; k < 7; k++) {
      const a = (-75 + k * 25) * Math.PI / 180, r = 1.9;
      const cx = Math.sin(a) * r, cz = 2.3 + Math.cos(a) * r;
      [cols[k], dark].forEach((c, j) => {
        B.box([cx * (1 - 0.18 * j), -1.15 - 0.05 * j, cz - (cz - 2.3) * 0.18 * j], [0.75, 0.15, 2.2 - 0.6 * j], c, 0);
      });
    }
  }
  for (const o of B.build()) root.add(o);
  root.position.set(loc[0], loc[1], loc[2]);
  root.rotation.z = yaw * Math.PI / 180;
  root.scale.setScalar(scale);
  return root;
}
