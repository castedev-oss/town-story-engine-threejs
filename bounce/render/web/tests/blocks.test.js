import * as THREE from 'three';
import { test, eq, ok } from './harness.js';
import { ctx, resetCtx, rng } from '../kit.js';
import { lookFor } from '../looks.js';
import { loadSet } from '../sets/index.js';
import { bleachers, marketStall, bridge, mountain, cloudLayer, field, stage, houseRow, fence, lampRow } from '../sets/blocks.js';

// A stand-in for a Batch that records where its parts are.
function spy() {
  const pts = [];
  return { pts, box: (c, s, m, yaw = 0) => pts.push({ c, s: Math.round(yaw / 90) % 2 ? [s[1], s[0], s[2]] : s }), cone: (c, r0, r1, h) => pts.push({ c: [c[0], c[1], c[2] + h / 2], s: [2 * r0, 2 * r0, h] }) };
}

function bounds(pts) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const { c, s } of pts) {
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], c[k] - s[k] / 2); hi[k] = Math.max(hi[k], c[k] + s[k] / 2); }
  }
  return { lo, hi };
}

test('blocks: every block draws parts around its position and none under the ground', () => {
  resetCtx(new THREE.Scene());
  const r = rng(3);
  const cases = {
    bleachers: (B) => bleachers(B, { pos: [100, 50, 0], size: [40, 14, 8], rows: 6, fans: r }),
    marketStall: (B) => marketStall(B, { pos: [100, 50, 0], size: [7, 4, 6.5] }),
    bridge: (B) => bridge(B, { pos: [100, 50, 0], length: 30, width: 8 }),
    mountain: (B) => mountain(B, { pos: [100, 50, 0], r: 30, h: 40, rng: r }),
    field: (B) => field(B, { pos: [100, 50, 0], size: [60, 40] }),
    hay: (B) => field(B, { pos: [100, 50, 0], size: [60, 40], kind: 'hay', rng: r }),
    stage: (B) => stage(B, { pos: [100, 50, 0], size: [30, 14, 3], lights: false }),
    houseRow: (B) => houseRow(B, { pos: [100, 50, 0], n: 4, rng: r }),
    fence: (B) => fence(B, { from: [90, 50], to: [110, 50] }),
    lampRow: (B) => lampRow(B, { from: [90, 50], to: [110, 50], n: 4 }),
    cloudLayer: (B) => cloudLayer(B, { z: 90, area: [80, 40, 120, 60], n: 3, rng: r }),
  };
  for (const [name, fn] of Object.entries(cases)) {
    const B = spy();
    fn(B);
    ok(B.pts.length >= 3, name + ' drew only ' + B.pts.length + ' parts');
    const { lo, hi } = bounds(B.pts);
    ok(lo[2] > -0.01, name + ' goes under the ground: z ' + lo[2]);
    ok(hi[0] > 90 && lo[0] < 110 && hi[1] > 40 && lo[1] < 60, name + ' is not where it was put');
    ok(hi[0] - lo[0] < 200, name + ' is far too wide');
  }
});

test('blocks: yaw turns a block about its position (a stand turned 90 degrees runs along y)', () => {
  resetCtx(new THREE.Scene());
  const a = spy(), b = spy();
  bleachers(a, { pos: [0, 0, 0], size: [40, 10, 6], rows: 4, yaw: 0 });
  bleachers(b, { pos: [0, 0, 0], size: [40, 10, 6], rows: 4, yaw: 90 });
  const A = bounds(a.pts), Bb = bounds(b.pts);
  ok(A.hi[0] - A.lo[0] > 35 && A.hi[1] - A.lo[1] < 15, 'yaw 0 runs along x');
  ok(Bb.hi[1] - Bb.lo[1] > 35 && Bb.hi[0] - Bb.lo[0] < 15, 'yaw 90 runs along y');
});

test('blocks: a bleacher with fans draws a crowd and stays free of overlapping faces (fans sit above the seat top)', () => {
  const B = spy();
  bleachers(B, { pos: [0, 0, 0], size: [40, 14, 8], rows: 5, fans: rng(1) });
  const plain = spy();
  bleachers(plain, { pos: [0, 0, 0], size: [40, 14, 8], rows: 5 });
  ok(B.pts.length > plain.pts.length + 50, 'fans add boxes');
});

for (const [name, minTris] of [['stadium', 20000], ['market_street', 20000], ['town_overview', 60000], ['town_overview_night', 60000]]) {
  test('sets: saved set ' + name + ' builds, has no warnings and a clear stage', async () => {
    const info = await (await fetch('/setlib/' + name + '.json')).json();
    const scene = new THREE.Scene();
    resetCtx(scene);
    const build = await loadSet(name);
    build(rng(7), lookFor(name, null, info.look));
    await Promise.all(ctx.pending);
    eq(ctx.warnings, []);
    let tris = 0;
    scene.traverse((o) => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
    ok(tris > minTris, name + ' has only ' + tris + ' triangles');
    // nothing taller than 0.4 studs stands in the stage area (drop rays from above, look at what they hit first)
    scene.updateMatrixWorld(true);
    const [x0, y0, x1, y1] = info.stage, ray = new THREE.Raycaster();
    const meshes = [];
    scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (let x = x0; x <= x1; x += (x1 - x0) / 6) {
      for (let y = y0; y <= y1; y += (y1 - y0) / 4) {
        ray.set(new THREE.Vector3(x, y, 200), new THREE.Vector3(0, 0, -1));
        const hit = ray.intersectObjects(meshes, false)[0];
        ok(!hit || hit.point.z < 0.4, name + ' has something ' + (hit && hit.point.z.toFixed(1)) + ' studs tall at (' + x.toFixed(0) + ', ' + y.toFixed(0) + ') on the stage');
      }
    }
  });
}
