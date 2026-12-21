// Studio mode: no set, a transparent background, studio key/fill/rim lights (the original bounce/tools/thumb_blender.py),
// no haze, no depth of field, no motion blur. Used for character stills (thumbs) and the cast lineup.
//   await tse.studioSetup({bake, width, height})  -> {shots: [{name, file}], limit, warnings}
//   await tse.studioShot(i)                       -> {url: 'data:image/png;base64,...', width, height}
// bake.studio = {mode: 'render'|'lineup', res, cam_az: {name: deg}}; the actors' last frame is the pose.
import * as THREE from 'three';
import { ctx, resetCtx, place } from './kit.js';
import { loadAvatar, setFace, poseRig } from './avatar.js';

const D2R = Math.PI / 180;
const LENS_FOV = 2 * Math.atan(18 / 85) / D2R;       // 85 mm lens, 36 mm sensor on the long side
let renderer, scene, bake, rigs, lights, shots, limit;

// Unit vector from the character toward a light or the camera; fwd = character -> camera (horizontal).
function dirFrom(fwd, az, elev) {
  const f = new THREE.Vector3(fwd[0], fwd[1], 0).normalize();
  const side = new THREE.Vector3(-f.y, f.x, 0);
  const a = az * D2R, e = elev * D2R;
  const h = f.multiplyScalar(Math.cos(a)).add(side.multiplyScalar(Math.sin(a)));
  return h.multiplyScalar(Math.cos(e)).add(new THREE.Vector3(0, 0, Math.sin(e))).normalize();
}

function makeLights() {
  const mk = (energy, color) => { const L = new THREE.DirectionalLight(color, energy); scene.add(L, L.target); return L; };
  const amb = new THREE.AmbientLight(new THREE.Color().setRGB(0.62, 0.68, 0.82, THREE.LinearSRGBColorSpace), Math.PI * 0.55);
  scene.add(amb);
  return { key: mk(2.7, 0xfff7eb), fill: mk(0.7, 0xd9e6ff), rimL: mk(3.2, 0xfff2e6), rimR: mk(2.6, 0xd9ebff) };
}

function lightFor(fwd, c) {
  const put = (L, az, elev) => { L.target.position.copy(c); L.position.copy(c).addScaledVector(dirFrom(fwd, az, elev), 50); L.target.updateMatrixWorld(); };
  put(lights.key, 35, 42); put(lights.fill, -50, 12); put(lights.rimL, 140, 30); put(lights.rimR, -145, 28);
}

function points(rig, zmin = null) {
  rig.root.updateMatrixWorld(true);
  const out = [], v = new THREE.Vector3();
  rig.root.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      if (zmin === null || v.z >= zmin) out.push(v.clone());
    }
  });
  return out;
}

// Camera on the +viewDir side of the points, looking at them, far enough that all fit, then backed off by `margin`.
function frame(camera, pts, viewDir, aspect, margin) {
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 0, 1), viewDir).normalize();
  const up = new THREE.Vector3().crossVectors(viewDir, right);
  const ty = Math.tan(LENS_FOV * D2R / 2), tx = ty * aspect;
  const box = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 };
  for (const p of pts) {
    const x = p.dot(right), y = p.dot(up);
    box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x); box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y);
  }
  const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
  let d = 0;
  for (const p of pts) {
    const z = p.dot(viewDir);
    d = Math.max(d, z + Math.abs(p.dot(right) - cx) / tx, z + Math.abs(p.dot(up) - cy) / ty);
  }
  const mid = new THREE.Vector3().addScaledVector(right, cx).addScaledVector(up, cy);
  const centre = pts.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(pts.length);
  mid.addScaledVector(viewDir, centre.dot(viewDir));
  camera.up.set(0, 0, 1);
  camera.fov = LENS_FOV; camera.aspect = aspect;
  camera.position.copy(mid).addScaledVector(viewDir, d * (1 + margin));
  camera.lookAt(mid.clone().addScaledVector(viewDir, 0));
  camera.updateProjectionMatrix();
  return mid;
}

export async function studioSetup(opts) {
  const r = await fetch(opts.bake);
  if (!r.ok) throw new Error('could not read the bake file (' + r.status + ')');
  bake = await r.json();
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 0);
  document.body.appendChild(renderer.domElement);
  const gl = renderer.getContext();
  const vp = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  limit = Math.min(vp[0], vp[1], gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), gl.getParameter(gl.MAX_TEXTURE_SIZE), 8192);
  scene = new THREE.Scene();
  resetCtx(scene);
  lights = makeLights();
  rigs = {};
  const names = Object.keys(bake.actors || {});
  const loaded = await Promise.all(names.map((n) => loadAvatar(bake.actors[n], n).catch(() => {
    ctx.warnings.push('character ' + n + ' (' + bake.actors[n] + ') not found, left out');
    return null;
  })));
  names.forEach((n, i) => { if (loaded[i]) rigs[n] = loaded[i]; });
  await Promise.all(ctx.pending);
  const last = bake.frames[bake.frames.length - 1].actors;
  for (const [n, rig] of Object.entries(rigs)) {
    poseRig(rig, last[n], bake.joint_order || {});
    await setFace(rig, last[n].face || null);
  }
  const mode = bake.studio.mode;
  shots = mode === 'models' ? bake.studio.ids.map((id) => ({ name: String(id), file: id + '.png' }))
    : mode === 'lineup' ? [{ name: 'lineup', file: 'lineup.png' }]
    : Object.keys(rigs).flatMap((n) => [{ name: n, view: 'full', file: n + '_full.png' }, { name: n, view: 'close', file: n + '_close.png' }]);
  return { shots, limit, warnings: [...new Set(ctx.warnings)] };
}

// Size to draw at: the asked size, scaled down (same shape) when the graphics card cannot make it.
function fit(w, h) {
  const k = Math.min(1, limit / Math.max(w, h));
  return [Math.max(1, Math.floor(w * k)), Math.max(1, Math.floor(h * k)), k < 1];
}

// One model alone (plus a character beside it for scale when the bake has one), 3/4 from the front on a plain
// backdrop (the original model_preview.py). A model that is missing or fails to load gives {error} and no picture.
async function modelShot(shot) {
  const res = bake.studio.res, id = shot.name;
  ctx.warnings = []; ctx.pending = [];
  const root = place(id, [0, 0, 0], { shadows: false });
  await Promise.all(ctx.pending);
  if (ctx.warnings.length) { scene.remove(root); return { error: ctx.warnings[0] }; }
  for (const g of Object.values(rigs)) g.root.visible = false;
  const pts = points({ root });
  if (!pts.length) { scene.remove(root); return { error: 'model ' + id + ' has no shape' }; }
  const box = new THREE.Box3().setFromPoints(pts), size = box.getSize(new THREE.Vector3());
  const view = new THREE.Vector3(0.7, -0.75, 0.45).normalize();
  const rig = Object.values(rigs)[0];
  if (rig) {      // beside the model on the left of the picture, turned toward the camera
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 0, 1), view).normalize();
    const mid = box.getCenter(new THREE.Vector3());
    const half = Math.max(...pts.map((p) => Math.abs(p.clone().sub(mid).dot(right))));
    const at = mid.clone().addScaledVector(right, -(half + 2.5));
    const yaw = Math.atan2(-view.x, view.y);   // radians, as the bake has them
    rig.root.visible = true;
    poseRig(rig, { ...bake.frames[bake.frames.length - 1].actors[Object.keys(rigs)[0]], loc: [at.x, at.y, 0], yaw }, bake.joint_order || {});
    pts.push(...points(rig));
  }
  const [w, h, scaled] = fit(res, res);
  renderer.setSize(w, h);
  renderer.setClearColor(new THREE.Color().setRGB(0.55, 0.6, 0.7, THREE.SRGBColorSpace), 1);
  const camera = new THREE.PerspectiveCamera(LENS_FOV, 1, 0.1, 4000);
  const c = frame(camera, pts, view, 1, 0.12);
  lightFor([view.x, view.y], c);
  renderer.render(scene, camera);
  scene.remove(root);
  return { url: renderer.domElement.toDataURL('image/png'), width: w, height: h, scaled, size: [size.x, size.y, size.z] };
}

export async function studioShot(i) {
  if (bake.studio.mode === 'models') return modelShot(shots[i]);
  const shot = shots[i], res = bake.studio.res;
  const camera = new THREE.PerspectiveCamera(LENS_FOV, 1, 0.1, 2000);
  let w, h, scaled;
  const draw = () => renderer.render(scene, camera);
  let labels = null;
  if (shot.name === 'lineup') {
    const names = Object.keys(rigs), cols = Math.max(1, Math.min(9, names.length)), rows = Math.ceil(names.length / cols);
    const last = bake.frames[bake.frames.length - 1].actors;
    names.forEach((n, k) => {
      poseRig(rigs[n], { ...last[n], loc: [(k % cols) * 4.2, 0, -Math.floor(k / cols) * 9.0], yaw: 0 }, bake.joint_order || {});
    });
    const fw = cols * 4.2, fh = rows * 9.0;
    [w, h, scaled] = fit(res, Math.round(res * fh / fw * 1.05));
    const cam = new THREE.OrthographicCamera(-fw * 1.05 / 2, fw * 1.05 / 2, fw * 1.05 / 2 * h / w, -fw * 1.05 / 2 * h / w, 0.1, 2000);
    cam.up.set(0, 0, 1);
    cam.position.set((cols - 1) * 4.2 / 2, 40, -(rows - 1) * 9.0 / 2 + 2.0);
    cam.lookAt(cam.position.x, 0, cam.position.z);
    renderer.setClearColor(0xe7e7e7, 1);
    lightFor([0, 1], new THREE.Vector3(cam.position.x, 0, cam.position.z));
    renderer.setSize(w, h);
    renderer.render(scene, cam);
    labels = names.map((n, k) => {
      const p = new THREE.Vector3((k % cols) * 4.2, 0.5, -Math.floor(k / cols) * 9.0 - 1.0).project(cam);
      return { n, x: (p.x + 1) / 2 * w, y: (1 - p.y) / 2 * h };
    });
  } else {
    renderer.setClearColor(0x000000, 0);
    const n = shot.name, rig = rigs[n], st = bake.frames[bake.frames.length - 1].actors[n];
    for (const [m, g] of Object.entries(rigs)) g.root.visible = m === n;
    poseRig(rig, { ...st, loc: [0, 0, st.loc[2]] }, bake.joint_order || {});
    const az = (bake.studio.cam_az || {})[n] || 0;
    const fwd = dirFrom([0, 1], az, 0);
    const full = shot.view === 'full';
    [w, h, scaled] = fit(full ? Math.round(res * 0.75) : res, res);
    renderer.setSize(w, h);
    let pts, view, margin;
    if (full) { pts = points(rig); view = dirFrom([fwd.x, fwd.y], 0, 4); margin = 0.07; }
    else {
      const torso = new THREE.Vector3(); rig.joints.Torso.getWorldPosition(torso);
      pts = points(rig, torso.z - 1.3); view = dirFrom([fwd.x, fwd.y], 0, 2); margin = 0.06;
    }
    const c = frame(camera, pts, view, w / h, margin);
    lightFor([fwd.x, fwd.y], c);
    draw();
  }
  let url = renderer.domElement.toDataURL('image/png');
  if (labels) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    const im = await new Promise((ok) => { const e = new Image(); e.onload = () => ok(e); e.src = url; });
    g.drawImage(im, 0, 0);
    g.fillStyle = '#000'; g.textAlign = 'center'; g.font = Math.round(w / 2400 * 40) + 'px sans-serif';
    for (const l of labels) g.fillText(l.n, l.x, l.y);
    url = cv.toDataURL('image/png');
  }
  return { url, width: w, height: h, scaled };
}
