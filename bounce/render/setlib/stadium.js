// stadium: a football pitch with full stands (saved set; metadata in stadium.json). Built from the place kit
// (sets/blocks.js). Actors stand at the middle of the pitch (origin), the camera comes from +y: big stands behind the
// actors (-y), side stands at both ends, a stand behind the camera for reverse shots, floodlight towers in the corners,
// a scoreboard, goals, mountains and clouds far away. The pitch near the origin stays clear.
import { Batch, mat, emitMat, plane, grassMat, text, point } from '/kit.js';
import { bleachers, field, mountain, cloudLayer, fence, col } from '/sets/blocks.js';
import { roundTree } from '/sets/common.js';

export function build(rng, look) {
  const night = look.name === 'night' || !!look.night;
  plane('stadium_ground', -900, -900, 900, 900, 0.0, grassMat('stadium_ground'));
  const G = new Batch('stadium_ground_parts');
  const [FW, FD] = [130, 66];
  // running track around the pitch, then the pitch itself
  G.box([0, 0, 0.02], [FW + 22, FD + 22, 0.04], col('#b5533c', 0.9));
  field(G, { pos: [0, 0, 0], size: [FW, FD], kind: 'grass' });
  // centre circle as small white bars (z 0.12 on the mown stripes), plus penalty boxes
  const white = col('#ffffff', 0.7);
  for (let k = 0; k < 36; k++) {
    const a = k / 36 * 2 * Math.PI;
    G.box([Math.cos(a) * 6.5, Math.sin(a) * 6.5, 0.12], [1.15, 0.3, 0.06], white, a * 180 / Math.PI + 90);
  }
  for (const sx of [-1, 1]) {
    G.box([sx * (FW / 2 - 8), 0, 0.12], [0.3, 24, 0.06], white);
    for (const sy of [-1, 1]) G.box([sx * (FW / 2 - 4), sy * 12, 0.12], [8.3, 0.3, 0.06], white);
    // goal: two posts, a crossbar and a back net frame
    const gx = sx * (FW / 2 + 0.2);
    for (const sy of [-1, 1]) G.box([gx, sy * 3.7, 2.4], [0.4, 0.4, 4.8], white);
    G.box([gx, 0, 4.8], [0.4, 7.8, 0.4], white);
    G.box([gx + sx * 2.0, 0, 2.4], [0.2, 7.4, 4.6], col('#e9edf2', 0.9));
  }
  // stands
  bleachers(G, { pos: [0, -46, 0], size: [118, 16, 12], rows: 7, yaw: 0, fans: rng });
  bleachers(G, { pos: [0, 46, 0], size: [118, 16, 12], rows: 7, yaw: 180, fans: rng });
  bleachers(G, { pos: [88, 0, 0], size: [70, 14, 10], rows: 6, yaw: 90, fans: rng });
  bleachers(G, { pos: [-88, 0, 0], size: [70, 14, 10], rows: 6, yaw: -90, fans: rng });
  // a roof strip on the big stand behind the actors (a dark band keeps the top of the frame calm)
  G.box([0, -57, 20.5], [122, 7, 0.8], col('#2b2f3a', 0.6));
  for (const x of [-58, 0, 58]) G.box([x, -60.2, 10.5], [0.8, 0.8, 21], col('#2b2f3a', 0.6));
  // scoreboard on the far side
  G.box([0, -62.8, 17.0], [26, 1.2, 9], col('#10131a', 0.5));
  // floodlight towers in the four corners
  const glow = emitMat('stadium_flood', '#fff6d6', 3.0);
  for (const [x, y] of [[-85, -48], [85, -48], [-85, 48], [85, 48]]) {
    G.box([x, y, 19], [1.4, 1.4, 38], col('#4b5563', 0.5));
    const face = y > 0 ? -1 : 1;                                     // lamp panel faces the pitch
    G.box([x, y + face * 1.0, 38.5], [8, 0.8, 4.5], col('#1f2430', 0.5));
    G.box([x, y + face * 1.5, 38.5], [7.2, 0.3, 3.8], glow);
    if (night) point([x, y + face * 4, 36], '#fff2cc', 4000);
  }
  G.build();
  text('HOME', [14, -62.1, 17.0], 3.2, '#ffd23f', [90, 0, 180]);
  text('GUEST', [-14, -62.1, 17.0], 3.2, '#ffd23f', [90, 0, 180]);
  text('0   :   0', [0, -62.1, 14.2], 2.4, '#ff6b6b', [90, 0, 180]);
  // low fence around the track, dugouts, trees and the far horizon
  const F = new Batch('stadium_outer');
  fence(F, { from: [-72, 41], to: [72, 41], h: 1.6, colour: '#e8e8ee', post: 6 });
  fence(F, { from: [-72, -41], to: [72, -41], h: 1.6, colour: '#e8e8ee', post: 6 });
  const leaf = [col('#3fa548', 0.8), col('#5cc24a', 0.8)], trunk = col('#7a4a2c', 0.9);
  for (let i = 0; i < 90; i++) {
    const a = rng.uniform(0, 2 * Math.PI), r = rng.uniform(150, 330);
    roundTree(F, Math.cos(a) * r, Math.sin(a) * r, rng.uniform(2.0, 3.4), rng.choice(leaf), trunk, rng);
  }
  const M = new Batch('stadium_far');
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * 2 * Math.PI + rng.uniform(-0.2, 0.2);
    mountain(M, { pos: [Math.cos(a) * 520, Math.sin(a) * 520, 0], r: rng.uniform(70, 110), h: rng.uniform(90, 150), rng });
  }
  cloudLayer(M, { z: 120, area: [-500, -500, 500, 500], n: 16, rng });
  for (const b of [F, M]) b.build(false);
}
