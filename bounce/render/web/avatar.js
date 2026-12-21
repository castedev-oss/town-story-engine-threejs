// Posable Roblox R6 avatars: the three.js twin of the original blender/rbx_import.py import_avatar, plus the per-frame
// pose that the original blender_render.py applies (root loc and yaw, joint eulers, visibility, face swap).
// Roblox (x, y up, -z forward) -> world (x, -z, y), studs, z up. The avatar faces +y. Actors are never hazed (fog:false).
import * as THREE from 'three';
import { ctx } from './kit.js';
import { blenderOrder } from './camera.js';

const LOAD_MS = 15000;                       // longest wait for one file before it counts as missing
const ROUGH_BODY = 0.62;
const ROUGH_ACC = 0.7;
const conv = (p) => new THREE.Vector3(p[0], -p[2], p[1]);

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

async function loadTexture(url) {
  const t = new THREE.Texture(await loadImage(url));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

// the original make_mesh: vertices converted, v flipped, faces fan-triangulated, custom normals when there is one per vertex.
function geometry(g) {
  const pos = [], uv = [], nor = [];
  for (const v of g.verts) { const c = conv(v); pos.push(c.x, c.y, c.z); }
  for (const [u, v] of g.uvs) uv.push(u, 1 - v);
  const G = new THREE.BufferGeometry();
  G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const hasNormals = g.normals && g.normals.length === g.verts.length;
  if (hasNormals) {
    for (const n of g.normals) { const c = conv(n).normalize(); nor.push(c.x, c.y, c.z); }
    G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  }
  const idx = [];
  for (const f of g.faces) for (let k = 1; k + 1 < f.length; k++) idx.push(f[0], f[k], f[k + 1]);
  G.setIndex(idx);
  if (!hasNormals) G.computeVertexNormals();
  return G;
}

// Skin colour with the face decal alpha-blended on top (how Roblox draws faces). Never rejects with a missing
// image: it rejects and the caller decides (own face stays).
const faceCache = new Map();
function faceTexture(url, skin) {
  const key = url + '|' + skin;
  if (!faceCache.has(key)) {
    faceCache.set(key, loadImage(url).then((im) => {
      const cv = document.createElement('canvas');
      cv.width = im.width; cv.height = im.height;
      const g = cv.getContext('2d');
      g.fillStyle = skin; g.fillRect(0, 0, cv.width, cv.height);
      g.drawImage(im, 0, 0);
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    }));
    faceCache.get(key).catch(() => faceCache.delete(key));
  }
  return faceCache.get(key);
}

const srgbHex = (c) => '#' + new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace).getHexString(THREE.SRGBColorSpace);

async function readAvatar(avatar) {
  for (const base of ['/assets/avatars_classic/', '/assets/avatars/']) {
    const data = await fetchJSON(base + avatar + '/avatar.json');
    if (data) return { data, dir: base + avatar + '/' };
  }
  throw new Error('avatar ' + avatar + ' not found');
}

// Rig = {root, joints, parts, head: {mat, skin, own} | null, faces: {}}. root sits at the feet.
export async function loadAvatar(avatar, name) {
  const { data, dir } = await readAvatar(avatar);
  const root = new THREE.Group();
  root.name = name + '_root';
  const parts = {}, joints = {}, bodyMats = {};
  let head = null;
  const order = Object.keys(data.parts).sort((a, b) => (data.parts[a].parent !== null) - (data.parts[b].parent !== null));
  for (const pname of order) {
    const p = data.parts[pname];
    let m;
    if (p.texture === 'body.png' || p.texture.startsWith('limb_')) {
      if (!bodyMats[p.texture]) {
        bodyMats[p.texture] = new THREE.MeshStandardMaterial({ name: name + '_' + p.texture, map: await loadTexture(dir + p.texture), roughness: ROUGH_BODY, metalness: 0, fog: false });
      }
      m = bodyMats[p.texture];
    } else {
      const skin = srgbHex(p.color);
      let own;
      try { own = await faceTexture(dir + p.texture, skin); } catch (e) { ctx.warnings.push('face ' + p.texture + ' missing'); own = null; }
      m = new THREE.MeshStandardMaterial({ name: name + '_head', color: own ? 0xffffff : skin, map: own, roughness: ROUGH_BODY, metalness: 0, fog: false });
      head = { mat: m, skin, own };
    }
    const joint = new THREE.Group();
    joint.name = name + '_' + pname + '_joint';
    const ob = new THREE.Mesh(geometry(p), m);
    ob.name = name + '_' + pname;
    ob.castShadow = ob.receiveShadow = true;
    joint.add(ob);
    if (p.parent === null) {
      joint.position.copy(conv(p.center)).add(new THREE.Vector3(0, 0, 3));   // torso centre is 3 studs above the feet
      root.add(joint);
    } else {
      joint.position.copy(conv(p.pivot));
      parts[p.parent].add(joint);
      ob.position.copy(conv(p.center)).sub(conv(p.pivot));
    }
    parts[pname] = ob; joints[pname] = joint;
  }
  for (const a of data.accessories || []) {
    const tint = new THREE.Color().setRGB(a.tint[0], a.tint[1], a.tint[2], THREE.SRGBColorSpace);
    const m = new THREE.MeshStandardMaterial({ name: name + '_acc_' + a.id, color: tint, roughness: ROUGH_ACC, metalness: 0, fog: false });
    if (a.texture) {
      try { m.map = await loadTexture(dir + a.texture); } catch (e) { ctx.warnings.push('accessory ' + a.texture + ' missing'); }
    }
    const ob = new THREE.Mesh(geometry(a), m);
    ob.name = name + '_' + a.name;
    ob.castShadow = ob.receiveShadow = true;
    parts[a.part].add(ob);
  }
  ctx.scene.add(root);
  return { root, joints, parts, head, faces: {} };
}

// name = a face image under /assets/generated/faces/, null = the avatar's own face. A missing image keeps the own face.
export async function setFace(rig, name) {
  if (!rig.head) return;
  const h = rig.head;
  if (!name) { h.mat.map = h.own; h.mat.needsUpdate = true; return; }
  if (!(name in rig.faces)) {
    try { rig.faces[name] = await faceTexture('/assets/generated/faces/' + name + '.png', h.skin); }
    catch (e) { rig.faces[name] = null; }
  }
  const t = rig.faces[name];
  if (!t) {
    const w = 'face ' + name + ' missing';
    if (!ctx.warnings.includes(w)) ctx.warnings.push(w);
  }
  h.mat.map = t || h.own;
  h.mat.needsUpdate = true;
}

// Body-part growth ({neck, arms, legs, head, body}: size multipliers, 1 = normal; plan.json "grow"). The real parts of the
// rig are scaled: arms and legs stretch down from the shoulder / hip, the head sits on a skin-coloured neck piece
// that gets longer (so it rises), long legs lift the whole body, body scales everything. Only touches the rig once
// something has grown, and puts it all back when the sizes return to 1.
const ARM_LEG = { arms: ['Left Arm', 'Right Arm'], legs: ['Left Leg', 'Right Leg'] };
export function applyGrow(rig, g) {
  const s = (k) => g[k] ?? 1;
  if (!rig.grown && !Object.keys(g).length) return;
  rig.grown = Object.keys(g).length > 0;
  const base = rig.growBase || (rig.growBase = {});
  for (const [key, names] of Object.entries(ARM_LEG)) {
    for (const n of names) {
      const ob = rig.parts[n];
      if (!ob) continue;
      base[n] ??= ob.position.z;
      ob.scale.z = s(key);                              // long axis of a limb is local z; the far end stays put
      ob.position.z = base[n] - (s(key) - 1) * 1.0;     // (a limb is 2 studs long: the top stays at the shoulder / hip)
    }
  }
  const head = rig.joints.Head, torso = rig.parts.Torso;
  if (head && torso) {
    base.head ??= head.position.z;
    const lift = 2.0 * (s('neck') - 1);                 // neck 3 = the head rises 4 studs
    head.position.z = base.head + Math.max(0, lift);
    head.scale.setScalar(s('head'));
    if (lift > 0.02 && !rig.neck) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 1), new THREE.MeshStandardMaterial({ color: rig.head?.skin || '#e8b88a', roughness: ROUGH_BODY, metalness: 0, fog: false }));
      m.name = rig.root.name.replace(/_root$/, '') + '_neck';
      m.castShadow = true;
      torso.add(m);
      rig.neck = m;
    }
    if (rig.neck) {
      rig.neck.visible = lift > 0.02;
      rig.neck.scale.z = Math.max(0.01, lift + 0.2);    // a little overlap into the torso and the head
      rig.neck.position.z = base.head + lift / 2;
    }
  }
  rig.root.scale.setScalar(s('body'));
  rig.legLift = 2.0 * (s('legs') - 1) * s('body');
  rig.root.position.z += rig.legLift;
}

// One actor frame ({vis, loc, yaw, joints: {part: [x, y, z]}, face}) onto the rig. jointOrder = bake.joint_order
// ({part: Blender euler order}, "XYZ" when absent). The face swap itself is async: call setFace(rig, frame.face).
export function poseRig(rig, st, jointOrder = {}) {
  const r = rig.root;
  r.visible = st.vis !== false;
  r.position.set(st.loc[0], st.loc[1], st.loc[2]);
  applyGrow(rig, st.grow || {});
  r.rotation.set(0, 0, st.yaw || 0);
  for (const [part, e] of Object.entries(st.joints || {})) {
    const j = rig.joints[part];
    if (!j) continue;
    j.rotation.order = blenderOrder(jointOrder[part] || 'XYZ');
    j.rotation.set(e[0], e[1], e[2]);
  }
}

// A copy of a loaded rig for a crowd: geometry and body materials are shared with `tpl` (one model per outfit, so
// 150 people stay light); only the head material is its own, so each face can change alone.
export function cloneRig(tpl, name) {
  const root = tpl.root.clone(true);
  root.name = name + '_root';
  const a = [], b = [];
  tpl.root.traverse((o) => a.push(o));
  root.traverse((o) => b.push(o));
  const at = (o) => b[a.indexOf(o)];
  const joints = {}, parts = {};
  for (const [k, j] of Object.entries(tpl.joints)) joints[k] = at(j);
  for (const [k, p] of Object.entries(tpl.parts)) parts[k] = at(p);
  let head = null;
  if (tpl.head) {
    const mat = tpl.head.mat.clone();
    root.traverse((o) => { if (o.isMesh && o.material === tpl.head.mat) o.material = mat; });
    head = { mat, skin: tpl.head.skin, own: tpl.head.own };
  }
  ctx.scene.add(root);
  return { root, joints, parts, head, faces: {} };
}
