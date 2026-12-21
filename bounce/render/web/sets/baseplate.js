// baseplate and baseplate_night: the studded Roblox baseplate with stepped pillar walls, voxel pines, small block
// builds and a hazed far ring. Ported number for number from the original bounce/render/sets.py _baseplate_set. The night
// version keeps the lime floor bright to the horizon and adds pink neon gems with lights that tint the floor.
import { Batch, mat, emitMat, point } from '../kit.js';
import { baseplate, steppedWall, voxelPine, midground, laneOk, tiltBox } from './outdoor.js';

function buildBaseplate(rng, look, night) {
  baseplate(1600.0, undefined, night);
  const B = new Batch('set');
  const leaf = mat('leaf', night ? '#2c3e37' : '#3f9c3c', night ? 0.85 : 0.8);
  const trunk = mat('trunk', night ? '#6a1c24' : '#6b4630', 0.8);
  const pillar = mat('pillar', night ? '#a69ee0' : '#b9b5d9', 0.7);
  const pillar2 = mat('pillar2', night ? '#8e88c4' : '#a3a2a5', 0.7);
  // a wall of stepped pillars on screen-left (+x) and behind-left, like the slap arena
  steppedWall(B, 9.0, -30.0, 34.0, 16.0, pillar, 6.0, 0, rng, [4.0, 8.0]);
  steppedWall(B, 44.0, -30.0, 40.0, 18.0, pillar2, 6.0, 90, rng, [4.0, 8.0]);
  steppedWall(B, -40.0, 60.0, 50.0, 18.0, pillar, 6.0, -60, rng, [4.0, 8.0]);
  steppedWall(B, -70.0, -50.0, 40.0, 22.0, pillar2, 6.0, 20, rng, [4.0, 8.0]);
  // mid-ground 24-60 studs (clear 22-stud radius around the action, a narrow lane toward the default camera)
  for (let i = 0; i < 46; i++) {
    const a = rng.uniform(0, 2 * Math.PI);
    const r = i < 30 ? rng.uniform(26, 60) : rng.uniform(60, 92);
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (x > 0 && x < 50 && y > -40 && y < -6) continue;      // leave the pillar wall readable
    if (!laneOk(x, y, 11.0)) continue;
    voxelPine(B, x, y, rng.uniform(1.1, 1.9), leaf, trunk, 5, rng.uniform(-0.3, 0.3));
  }
  midground(B, rng, night);
  for (let i = 0; i < 90; i++) {                             // far ring (hazed): fills the horizon everywhere
    const a = rng.uniform(0, 2 * Math.PI), r = rng.uniform(95, 220);
    voxelPine(B, Math.cos(a) * r, Math.sin(a) * r, rng.uniform(2.0, 3.6), leaf, trunk);
  }
  if (!night) {
    const cm = ['#f2c14e', '#e86a5c', '#7cc3e8', '#b58be0', '#f5f0e6', '#8fd18b'].map((c, i) => mat('bldg' + i, c, 0.7));
    for (let i = 0; i < 26; i++) {
      const a = rng.uniform(0, 2 * Math.PI), r = rng.uniform(140, 260);
      B.box([Math.cos(a) * r, Math.sin(a) * r, 0], [rng.uniform(12, 26), rng.uniform(12, 26), 2 * rng.uniform(14, 40)],
        rng.choice(cm), rng.uniform(0, 90));
    }
  }
  B.build();
  if (night) {
    // neon glows: a pink gem + magenta lamps that tint the floor
    const gem = emitMat('gem', '#ff4fd8', 6.0);
    for (const [x, y] of [[-14.0, -16.0], [18.0, 22.0], [-26.0, 10.0]]) {
      tiltBox('gem', [x, y, 1.4], [0.9, 0.9, 1.3], gem, [45, 0, 45]).castShadow = false;
      point([x, y, 1.6], '#ff5ae0', 900.0);
    }
  }
}

export const build = (rng, look) => buildBaseplate(rng, look, false);
export const buildNight = (rng, look) => buildBaseplate(rng, look, true);
