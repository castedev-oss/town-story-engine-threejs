import * as THREE from 'three';
import { test, eq, near, ok } from './harness.js';
import { interpDof, autoFstop, cocPixels, frameFstop, DofPass, gatherStep, gatherTaps, DOF_TAPS } from '../dof.js';
import { lookFor } from '../looks.js';

const DAY_TABLE = [[18, 0], [10, 3], [5.5, 6]];

test('dof: the table is interpolated as the original _interp', () => {
  eq(interpDof(DAY_TABLE, 20), 0);
  eq(interpDof(DAY_TABLE, 18), 0);
  eq(interpDof(DAY_TABLE, 10), 3);
  near(interpDof(DAY_TABLE, 7.75), 4.5, 1e-9);
  near(interpDof(DAY_TABLE, 14), 1.5, 1e-9);
  eq(interpDof(DAY_TABLE, 4), 6);
});

test('dof: autoFstop equals the original auto_fstop', () => {
  // the original, at --res 1080x1920: f = 12 / tan(20 deg); Dm, Db = 10000, 22000; coc = 3 * (1080 / 540) / 1920 * 24;
  // N = f * f * (Db - Dm) / (coc * Db * max(Dm - f, 1)) = 0.793162695945186 (Python)
  near(autoFstop(10, 40, 3, 1080, 1920), 0.793162695945186, 1e-12);
  eq(autoFstop(10, 40, 0.05, 1080, 1920), 0);
  eq(autoFstop(10, 40, 0, 540, 960), 0);
  eq(autoFstop(10, 40, 1e6, 540, 960), 0.02);        // clamped to [0.02, 64]
  eq(autoFstop(10, 10, 0.06, 540, 960), 64);
});

test('dof: cocPixels round trip gives the table blur 12 studs behind focus', () => {
  for (const [D, fov, px] of [[10, 40, 3], [7.6, 50, 4.1], [14.6, 50, 1.65], [5, 30, 6]]) {
    const N = autoFstop(D, fov, px, 540, 960);
    const c = cocPixels(D + 12, D, N, fov, 960);
    ok(Math.abs(c - px) / px < 0.02, `D ${D}: ${c} vs ${px}`);
    near(cocPixels(D, D, N, fov, 960), 0, 1e-12);
  }
});

test('dof: per frame f-stop: auto, fixed, off, no table', () => {
  const cam = { pos: [0, -7.6, 3], target: [0, 0, 3], fov: 50 };
  const hall = lookFor('school_hall');
  const h = 2 * 7.6 * Math.tan(25 * Math.PI / 180);
  near(frameFstop(cam, hall, 0, 540, 960), autoFstop(7.6, 50, interpDof(hall.dof, h), 540, 960), 1e-12);
  eq(frameFstop(cam, hall, 4, 540, 960), 4);
  eq(frameFstop(cam, hall, -1, 540, 960), 0);
  eq(frameFstop(cam, lookFor('school_hall', { dof: null }), 0, 540, 960), 0);
  eq(frameFstop(cam, lookFor('school_hall', { dof: null }), 2.5, 540, 960), 2.5);
  eq(frameFstop({ ...cam, pos: [0, -40, 3] }, hall, 0, 540, 960), 0);      // a wide shot: no blur
});

const S = 256;

// Vertical stripes (2 px period at S px wide) on a plane at distance z, filling the given x range of the view.
function stripes(z, x0, x1, color) {
  const data = new Uint8Array(64 * 4);
  for (let i = 0; i < 64; i++) {
    const v = i % 2 ? 255 : 0;
    data.set([v * color[0], v * color[1], v * color[2], 255], i * 4);
  }
  const tex = new THREE.DataTexture(data, 64, 1);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  const w = (x1 - x0) * z * Math.tan(Math.PI / 8);              // fov 45, square view: half width = z tan(22.5)
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 2 * z), new THREE.MeshBasicMaterial({ map: tex }));
  m.position.set((x0 + x1) / 2 * z * Math.tan(Math.PI / 8), 0, -z);
  tex.repeat.set((x1 - x0) * S / 128, 1);
  tex.wrapS = THREE.RepeatWrapping;
  return m;
}

function contrast(px, x0, x1) {
  let lo = 1e9, hi = -1e9;
  for (let y = S / 2 - 8; y < S / 2 + 8; y++) {
    for (let x = x0; x < x1; x++) {
      const v = px[(y * S + x) * 4];
      lo = Math.min(lo, v); hi = Math.max(hi, v);
    }
  }
  return hi - lo;
}

test('dof: the far half blurs, the focused half stays sharp, fstop 0 draws nothing', () => {
  const r = new THREE.WebGLRenderer({ antialias: false });
  r.setPixelRatio(1);
  r.setSize(S, S);
  const scene = new THREE.Scene();
  scene.add(stripes(10, -1, 0, [1, 1, 1]));          // left half in focus at 10 studs
  scene.add(stripes(400, 0, 1, [1, 1, 1]));          // right half far behind
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);
  const depthTexture = new THREE.DepthTexture(S, S);
  const src = new THREE.WebGLRenderTarget(S, S, { type: THREE.HalfFloatType, depthTexture });
  const out = new THREE.WebGLRenderTarget(S, S, { type: THREE.FloatType });
  r.setRenderTarget(src);
  r.render(scene, cam);
  const dof = new DofPass(scene, cam, S, S, 'final');
  dof.focus = 10;
  dof.fstop = 0;
  eq(dof.render(r, src.texture, depthTexture, out), false);
  dof.fstop = 0.12;                                    // about 3.7 px far radius at S px high
  ok(dof.farRadius() > 2 && dof.farRadius() < 20, 'far radius ' + dof.farRadius());
  eq(dof.render(r, src.texture, depthTexture, out), true);
  const px = new Float32Array(S * S * 4);
  r.readRenderTargetPixels(out, 0, 0, S, S, px);
  r.setRenderTarget(null);
  ok(contrast(px, 16, 112) > 0.9, 'focused stripes keep their contrast: ' + contrast(px, 16, 112));
  ok(contrast(px, 160, 240) < 0.3, contrast(px, 160, 240) + ' far stripes are blurred');
  dof.dispose(); src.dispose(); out.dispose(); r.dispose();
});

test('dof: the gather stays within its tap budget, and auto blur keeps the fine step', () => {
  // the worst case: a tiny fixed --dof on a close-up reaches Blender's 60 px at 1920 high
  for (const [level, base] of [['final', 0.5], ['preview', 1.0], ['software', 1.0]]) {
    const budget = DOF_TAPS[level];
    for (const R of [4, 16, 30, 45, 60]) {
      const taps = gatherTaps(R, gatherStep(R, base, budget));
      ok(taps <= budget, `${level} radius ${R}: ${taps} taps over ${budget}`);
    }
  }
  ok(DOF_TAPS.final <= 1024 && DOF_TAPS.software <= 128, 'budgets');
  // the demo's automatic blur (radius under 17 px at 1920 high) keeps the T7 steps, so its frames do not change
  eq(gatherStep(17, 0.5, DOF_TAPS.final), 0.5);
  eq(gatherStep(30, 1.0, DOF_TAPS.preview), 1.0);       // preview at 960 high never reaches past 30 px
  ok(gatherStep(60, 0.5, DOF_TAPS.final) > 0.5);
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);
  eq(new DofPass(null, cam, 64, 64, 'final').taps, DOF_TAPS.final);
  eq(new DofPass(null, cam, 64, 64, 'preview').taps, DOF_TAPS.preview);
  eq(new DofPass(null, cam, 64, 64, 'preview', true).taps, DOF_TAPS.software);
});
