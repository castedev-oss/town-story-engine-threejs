// market_street: a lively street market (saved set; metadata in market_street.json). Built from the place kit
// (sets/blocks.js). Actors stand on the cobbles in the middle (origin); a row of striped stalls and tall houses sits
// behind them (-y), a second row of stalls and houses behind the camera for reverse shots, lamps and crates in between.
// The stage area (y -6 to 6, x -20 to 20) is clear. Night turns the house windows and the lamps on.
import { Batch, plane, point } from '/kit.js';
import { noiseMat } from '/sets/outdoor.js';
import { marketStall, houseRow, lampRow, fence, mountain, cloudLayer, col } from '/sets/blocks.js';
import { roundTree } from '/sets/common.js';

export function build(rng, look) {
  const night = look.name === 'night' || !!look.night;
  const cobble = noiseMat('market_cobble', '#a9967a', '#c2b092', { scale: 60.0, rough: 0.9, speck: '#7b6a52', bump: 0.2 });
  plane('market_cobble', -900, -900, 900, 900, 0.0, cobble);
  const G = new Batch('market');
  // a paved street 62 studs wide with a kerb on each side
  G.box([0, 0, 0.04], [320, 62, 0.08], col('#bba88a', 0.9));
  G.box([0, 31.3, 0.1], [320, 0.6, 0.2], col('#8e8473', 0.9));
  G.box([0, -31.3, 0.1], [320, 0.6, 0.2], col('#8e8473', 0.9));
  const awnings = [['#e63946', '#ffffff'], ['#2a9d8f', '#ffffff'], ['#ffb703', '#ffffff'], ['#3a86ff', '#ffffff'], ['#9b5de5', '#fff1f2']];
  const goods = [['#e63946', '#ffd23f', '#6bbf4b'], ['#ff8c42', '#ffd23f'], ['#9b5de5', '#e63946', '#3a86ff'], ['#6bbf4b', '#2a9d8f']];
  // stalls stand behind the actors (-y) with an open lane in the middle (|x| < 10), a second row behind the camera
  // (+y); lamps stand in the gaps between stalls and the houses stand behind both rows
  let k = 0;
  const wood = col('#8a5a34', 0.8), band = col('#3b3b3b', 0.5), lamp = night ? '#ffcf7a' : '#ffe8a3';
  for (const sx of [-1, 1]) {
    for (let j = 0; j < 4; j++, k++) {
      const x = sx * (14 + 14 * j);
      marketStall(G, { pos: [x, -12, 0], yaw: 0, awning: awnings[k % awnings.length], goods: goods[k % goods.length] });
      marketStall(G, { pos: [x, 34, 0], yaw: 180, awning: awnings[(k + 2) % awnings.length], goods: goods[(k + 1) % goods.length] });
      G.cone([x + 4.6, -8.9, 0], 0.85, 0.85, 1.7, wood, 10);                  // a barrel and a crate beside each stall
      G.cone([x + 4.6, -8.9, 1.2], 0.9, 0.9, 0.18, band, 10);
      G.box([x - 4.6, -9.0, 0.55], [1.1, 1.1, 1.1], col('#b07b43', 0.8), rng.uniform(-20, 20));
      lampRow(G, { from: [x + sx * 7, -8.8], to: [x + sx * 7, -8.8], n: 1, glow: lamp });
    }
  }
  houseRow(G, { pos: [0, -34, 0], n: 10, gap: 3, yaw: 0, rng, night });
  houseRow(G, { pos: [0, -56, 0], n: 12, gap: 5, yaw: 0, rng, night, colours: ['#e8c9a0', '#c9d6ea', '#e3b7a8'] });
  houseRow(G, { pos: [0, 54, 0], n: 10, gap: 3, yaw: 180, rng, night });
  fence(G, { from: [-100, -26], to: [-66, -26], h: 2.2 });
  fence(G, { from: [66, -26], to: [100, -26], h: 2.2 });
  const leaf = [col('#3fa548', 0.8), col('#5cc24a', 0.8)], trunk = col('#7a4a2c', 0.9);
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 6; i++) roundTree(G, sx * rng.uniform(100, 140), rng.uniform(-50, 40), rng.uniform(1.6, 2.6), rng.choice(leaf), trunk, rng);
  }
  for (let i = 0; i < 60; i++) {
    const a = rng.uniform(0, 2 * Math.PI), r = rng.uniform(170, 320);
    roundTree(G, Math.cos(a) * r, Math.sin(a) * r, rng.uniform(2.0, 3.4), rng.choice(leaf), trunk, rng);
  }
  G.build();
  const M = new Batch('market_far');
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * 2 * Math.PI + rng.uniform(-0.2, 0.2);
    mountain(M, { pos: [Math.cos(a) * 480, Math.sin(a) * 480, 0], r: rng.uniform(70, 110), h: rng.uniform(90, 140), rng });
  }
  cloudLayer(M, { z: 110, area: [-450, -450, 450, 450], n: 14, rng });
  M.build(false);
  if (night) {                                              // warm light over the street so faces read
    for (const x of [-30, 0, 30]) point([x, 6, 9], '#ffd9a0', 900);
  }
}
