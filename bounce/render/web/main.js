// The render page: draws any frame of a bake.json (the original bounce/core/anim.py Scene.bake), the three.js twin of
// the original bounce/render/blender_render.py. render.py opens index.html and calls:
//   await tse.setup({bake: url, width, height, quality: 'preview'|'final', samples, blur, softwareGL, look,
//                    savedLook, dof})   dof: 0 = automatic from the look, > 0 = fixed f-stop, < 0 = off
//     -> {frames, set, look, gpu, quality, settings, warnings, bounceMs (the one-time bounce bake)}
//   softwareGL: true when WebGL has no graphics card; final then falls back to the preview settings.
//   await tse.frame(i)   i = 0-based index into bake.frames -> 'data:image/png;base64,...'
//     with blur > 0 and settings.subframes > 1, the average of the frame drawn over a shutter of `blur` frames.
//   await tse.flickerCheck(i) -> {changedPixels, boxes: [[x0, y0, x1, y1]], draws}   overlapping surfaces in frame
//     i (flicker.js), drawn in pairs without motion blur; the next tse.frame(i) is unchanged.
// One page draws one bake with one look (installHaze bakes the look into the shaders).
import * as THREE from 'three';
import { ctx, resetCtx, sun, ambient, rng } from './kit.js';
import { lookFor } from './looks.js';
import { applyCamera, followShadows } from './camera.js';
import { installHaze, addSky, makeComposer, qualitySettings, applyShadowSize } from './post.js';
import { buildEyes, poseEyes } from './spooky.js';
import { loadAvatar, cloneRig, setFace, poseRig } from './avatar.js';
import { loadSet } from './sets/index.js';
import { buildExtras, poseExtras, precomputeHoles } from './actorExtras.js';
import { buildSceneProps, poseSceneProps } from './sceneProps.js';
import { bakeBounce, placeBounce, makeReflections, makeMirrors } from './bounce.js';
import { frameFstop } from './dof.js';
import { shotSubframeTimes, lerpFrame } from './blur.js';
import { flickerCheck as checkFlicker, readCanvas } from './flicker.js';
import { buildEffects, poseEffects } from './effects.js';
import { studioSetup, studioShot } from './studio.js';
import { planShotHides, applyShotHides } from './occlusion.js';

let contextLost = false;
let renderer = null, scene = null, camera = null, composer = null, bake = null, rigs = {}, W = 0, H = 0;
let look = null, dofOpt = 0, blur = 0, sceneProps = [], extras = null, effects = [], eyes = [], hidePlan = null;

// the original sets.build: a "_night" set is its day builder with the night look (baseplate_night is its own set).
function builderName(set) {
  if (set.endsWith('_spooky')) return builderName(set.slice(0, -7));          // "<set>_spooky" = <set> with the spooky look
  return set.endsWith('_night') && set !== 'baseplate_night' ? set.slice(0, -6) : set;
}

// Every face a bake swaps in, per actor, so setup can load them (and report missing ones) before frame 1.
function facesUsed(b) {
  const faces = {};
  for (const f of b.frames) {
    for (const [name, st] of Object.entries(f.actors || {})) {
      if (st.face) (faces[name] ||= new Set()).add(st.face);
    }
  }
  return faces;
}

function gpuName(gl) {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
}

async function setup(opts) {
  const r = await fetch(opts.bake);
  if (!r.ok) throw new Error('could not read the bake file (' + r.status + ')');
  bake = await r.json();
  W = opts.width; H = opts.height;
  const setName = bake.set || 'baseplate';
  look = lookFor(setName, opts.look ?? null, opts.savedLook ?? null);
  const build = await loadSet(builderName(setName));         // an unknown set fails here, before any drawing

  renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
  renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); contextLost = true; });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(40, W / H, 0.1, 5000);  // Blender clip 0.1 .. 5000

  resetCtx(scene);
  installHaze(scene, look);
  addSky(scene, look);
  sun(look);
  ambient(look);
  build(rng(7), look);
  sceneProps = buildSceneProps(bake.props, bake.fps || 24);
  rigs = {};
  const crowd = new Set(bake.crowd || []);
  const names = Object.keys(bake.actors || {}).filter((n) => !crowd.has(n));
  const loaded = await Promise.all(names.map((n) => loadAvatar(bake.actors[n], n).catch(() => {
    ctx.warnings.push('character ' + n + ' (' + bake.actors[n] + ') not found, left out');
    return null;
  })));
  names.forEach((n, i) => { if (loaded[i]) rigs[n] = loaded[i]; });
  // crowd members: one real load per outfit, then cheap copies that share its models
  const tpl = {};
  for (const n of Object.keys(bake.actors || {}).filter((m) => crowd.has(m))) {
    const av = bake.actors[n];
    if (!(av in tpl)) {
      tpl[av] = await loadAvatar(av, n).catch(() => {
        ctx.warnings.push('character ' + n + ' (' + av + ') not found, left out');
        return null;
      });
      if (tpl[av]) rigs[n] = tpl[av];
    } else if (tpl[av]) {
      rigs[n] = cloneRig(tpl[av], n);
    }
  }
  extras = buildExtras(bake, rigs, opts.grips || {});
  effects = buildEffects(bake.effects, bake.fps || 24, bake.frames);
  eyes = buildEyes(bake.effects, rigs);
  await Promise.all(ctx.pending);
  precomputeHoles(extras, bake);                                   // floor under every hole, once, effects hidden
  hidePlan = planShotHides(bake, ctx.occluders, sceneProps);       // after the models load: needs their sizes
  for (const [n, faces] of Object.entries(facesUsed(bake))) {
    if (!rigs[n]) continue;
    for (const f of faces) await setFace(rigs[n], f);
    await setFace(rigs[n], null);
  }
  let quality = opts.quality === 'final' ? 'final' : 'preview';
  const reduced = [];
  if (quality === 'final' && opts.softwareGL) {
    quality = 'preview';
    reduced.push('this computer cannot use its graphics card, so the final look is reduced');
  }
  blur = Number(opts.blur) || 0;
  const settings = qualitySettings(quality, Number(opts.samples) || 16, blur);
  applyShadowSize(scene, settings.shadowSize);
  const t0 = performance.now();
  await bakeBounce(renderer, scene, look, Object.values(rigs).map((r) => r.root));   // interiors only, once
  const bounceMs = Math.round(performance.now() - t0);
  composer = makeComposer(renderer, scene, camera, look, W, H, settings, { softwareGL: !!opts.softwareGL });
  const mir = makeMirrors(renderer, scene, W, H, settings, ctx.mirrors);
  if (mir) composer.beforeScene.push(mir.render);
  const refl = makeReflections(renderer, scene, W, H, settings);
  if (refl) composer.beforeScene.push(refl.render);
  dofOpt = Number(opts.dof) || 0;
  const warnings = [...new Set([...reduced, ...ctx.warnings])];
  return { frames: bake.frames.length, set: setName, look: look.name, gpu: gpuName(renderer.getContext()), quality,
    settings, warnings, bounceMs };
}

// Poses the scene from one bake frame (whole or from lerpFrame): camera, actors, faces, cutaway walls, the shadow box,
// the bounce lights and the depth of field (from this camera, so focus, f-stop and fov always agree). Cutaway walls
// are decided from cutCam, the whole frame's camera, as the original's frame handler does.
async function pose(fr, cutCam = fr.cam, t = 0, cut = fr.cut ?? 0) {
  const cam = fr.cam;
  poseSceneProps(sceneProps, t / (bake.fps || 24));
  applyShotHides(hidePlan, cut, t / (bake.fps || 24));       // per shot, never mid-shot
  poseEffects(effects, t, cam.pos, cut);
  poseEyes(eyes, t / (bake.fps || 24));
  applyCamera(camera, cam, W, H);
  for (const [n, st] of Object.entries(fr.actors || {})) {
    const rig = rigs[n];
    if (!rig) continue;
    poseRig(rig, st, bake.joint_order || {});
    poseExtras(extras, n, st, t / (bake.fps || 24));
    await setFace(rig, st.face || null);
  }
  for (const g of ctx.cutaways) {          // a wall the camera stands behind is hidden (sitcom set)
    const c = cutCam.pos;
    const d = (c[0] - g.p[0]) * g.n[0] + (c[1] - g.p[1]) * g.n[1] + (c[2] - g.p[2]) * g.n[2];
    for (const o of g.objs) o.visible = !(d < g.m);
  }
  followShadows(ctx.shadowLights, cam.target);
  placeBounce(scene, cam.target);
  // depth of field as the original: focus on the camera target, f-stop fixed (--dof > 0) or from the look's table (0)
  const [px, py, pz] = cam.pos, [tx, ty, tz] = cam.target;
  composer.dof.focus = Math.hypot(px - tx, py - ty, pz - tz);
  composer.dof.fstop = frameFstop(cam, look, dofOpt, W, H);
}

function checkIndex(i) {
  if (!bake.frames[i]) throw new Error('frame ' + i + ' is outside the bake (0 to ' + (bake.frames.length - 1) + ')');
}

// Motion blur as the original: the frame is drawn at each sub-frame time over the shutter and the scene stage results are
// averaged before exposure and bloom. Sub-frames stay inside frame i's shot (no blur across a cut); sub-frames that
// land on the same pose (held at a shot's or the bake's ends) draw once.
async function frame(i) {
  checkIndex(i);
  const whole = bake.frames[i].cam, cut = bake.frames[i].cut ?? 0;
  const times = shotSubframeTimes(bake, i, composer.settings.subframes, blur);
  const poses = times.map((t) => lerpFrame(bake, t));
  const runs = [];
  for (const [k, p] of poses.entries()) {
    if (runs.length && runs[runs.length - 1].fr === p) runs[runs.length - 1].n++;
    else runs.push({ fr: p, n: 1, t: times[k] });
  }
  if (runs.length === 1) {
    await pose(runs[0].fr, whole, runs[0].t, cut);
    composer.render();
  } else {
    let sum = null;
    for (const [k, { fr, n, t }] of runs.entries()) {
      await pose(fr, whole, t, cut);
      composer.renderScene();
      sum = composer.accumulate(composer.sceneTarget, n / poses.length, k === 0);
    }
    composer.renderPost(sum);
  }
  // A graphics driver reset makes toDataURL return a blank picture: stop instead of saving black frames.
  if (contextLost || renderer.getContext().isContextLost()) throw new Error('the graphics card stopped drawing');
  return renderer.domElement.toDataURL('image/png');
}

// The overlapping-surfaces check on frame i: one sub-frame (no motion blur), no AO and no depth of field, so the
// draws differ only where the push changes which face is in front (soft shadows and the post stage are the same in
// every draw). AO rebuilds normals from depth, so the push would change it along every depth step; depth of field would
// blur a one-pixel edge into an area.
async function flickerCheck(i) {
  checkIndex(i);
  const fr = bake.frames[i];
  return checkFlicker(scene, async () => {
    await pose(fr, fr.cam, i, fr.cut ?? 0);
    composer.render({ ao: false, dof: false });
    return readCanvas(renderer);
  });
}

window.tse = { setup, frame, flickerCheck, studioSetup, studioShot };
