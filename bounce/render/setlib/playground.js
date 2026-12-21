// playground: the park's playground up close (saved set; metadata in playground.json). Night by default. Ported from
// the original setlib/playground.py. The park (paths, lamps, trees, houses) with a playground built around the stage: the big
// sandbox right behind the actors (centre (0, -10): things can rise out of it), a slide on screen-left, a jungle gym
// and a swing set on screen-right, a low fence and two extra lamps so faces stay readable at night. Use
// "look": "day" on a beat for the daytime playground. Read this file as the worked example of a saved set.
import { Batch, mat, emitMat, point } from '/kit.js';
import { build as park } from '/sets/park.js';
import { buildProp } from '/props.js';

function lib(name, x, y, yaw = 0.0, scale = 1.0) {
  const r = buildProp(name);
  r.position.set(x, y, 0.0);
  r.rotation.z = yaw * Math.PI / 180;
  r.scale.setScalar(scale);
  return r;
}

export function build(rng, look) {
  park(rng, look);
  lib('sandbox', 0.0, -10.0, 0, 1.25);                 // 11 x 10.5 studs, sand top ~0.7
  lib('slide', -15.0, -9.0, 20);
  lib('jungle_gym', 14.0, -11.0, -15, 1.1);
  lib('swing_set', 27.0, -9.0, -30);
  const B = new Batch('pg_fence');
  const wood = mat('pg_fence', '#c08a4d', 0.8);
  for (let k = -14; k < 15; k++) B.box([k * 2.4, -20.0, 1.0], [0.35, 0.35, 2.0], wood);   // low picket fence
  B.box([0.0, -20.0, 1.5], [68.0, 0.25, 0.3], wood);
  B.box([0.0, -20.0, 0.7], [68.0, 0.25, 0.3], wood);
  const pole = mat('pg_pole', '#334155', 0.5), glow = emitMat('pg_bulb', '#ffe8a3', 6.0);
  for (const x of [-8.0, 8.0]) {                       // playground lamps (keep faces readable at night)
    B.box([x, -16.0, 4.0], [0.3, 0.3, 8.0], pole);
    B.box([x, -16.0, 8.1], [1.0, 1.0, 0.5], glow);
  }
  B.build();
  const night = look.name === 'night' || !!look.night;
  if (night) {
    for (const x of [-8.0, 8.0]) point([x, -15.0, 7.5], '#ffe6b3', 900.0);
    // soft moonlit front fill: faces toward the camera side; the last one lights faces turned toward the sandbox
    for (const [x, y, z, e] of [[-7.0, 12.0, 7.0, 1400.0], [7.0, 12.0, 7.0, 1400.0], [0.0, 4.0, 9.0, 700.0], [0.0, -3.0, 7.0, 900.0]]) {
      point([x, y, z], '#c7d6ff', e);
    }
  }
}
