// The overlapping-surfaces rule: two faces in the same place on the same layer flicker (z-fight) as the camera moves.
// The check gives the materials of each layer distinct ranks 0, 1, 2, ... and, for every bit b of the rank, draws the
// frame twice: once with the materials whose bit b is 1 pushed back by one polygon offset unit, once with those
// whose bit b is 0 pushed back. Any two different materials on one layer differ in some bit, so their order swaps
// between that pair of draws: where their faces lie in the same place, the pixels change, and those are the flicker
// areas. The push is units only (no factor term) and one unit, below every layer step (half a layer is 2 units),
// so a decal on its own layer, or a face that is really in front, never changes. Smaller pushes do nothing: the
// depth buffer rounds them away (0.5 units swapped between two coplanar boxes changed 0 pixels, 1 unit 1426).
// Every material is put back exactly afterwards.

export const LEVELS = 8;          // a pixel changed when any channel moved by more than this (0..255)
export const MIN_PIXELS = 20;     // a changed area is a connected blob of more than this many pixels

const KEYS = ['polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits'];

// Every mesh material in the scene once, with its layer and its rank among the materials of that layer (scene
// order), and the number of rank bits the largest layer needs.
export function rankMaterials(scene) {
  const list = [], seen = new Set(), count = new Map();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m || seen.has(m)) continue;
      seen.add(m);
      const layer = (m.userData && m.userData.layer) || 0, rank = count.get(layer) || 0;
      count.set(layer, rank + 1);
      list.push({ m, rank, saved: KEYS.map((k) => m[k]) });
    }
  });
  const most = Math.max(0, ...count.values());
  return { list, bits: most > 1 ? Math.ceil(Math.log2(most)) : 0 };
}

// Pushes back by one unit every material whose rank bit `bit` equals `side` (on top of its own layer offset).
export function pushBit(ranked, bit, side) {
  for (const { m, rank, saved: [on, factor, units] } of ranked.list) {
    const push = ((rank >> bit) & 1) === side ? 1 : 0;
    m.polygonOffset = on || push > 0;
    m.polygonOffsetFactor = factor;
    m.polygonOffsetUnits = units + push;
  }
}

export function restoreMaterials(ranked) {
  for (const { m, saved } of ranked.list) KEYS.forEach((k, i) => { m[k] = saved[i]; });
}

// The canvas as RGBA bytes, top row first (needs preserveDrawingBuffer or a read right after drawing).
export function readCanvas(renderer) {
  const gl = renderer.getContext();
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  renderer.setRenderTarget(null);
  const up = new Uint8Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, up);
  const out = new Uint8Array(w * h * 4), row = w * 4;
  for (let y = 0; y < h; y++) out.set(up.subarray((h - 1 - y) * row, (h - y) * row), y * row);
  return { data: out, width: w, height: h };
}

// Marks in `changed` (one byte per pixel, set to 1) the pixels of a and b (RGBA, same size, top row first) whose
// colour differs by more than `levels` in any channel.
export function markChanges(a, b, changed, levels = LEVELS) {
  for (let p = 0; p < changed.length; p++) {
    const i = 4 * p;
    if (Math.abs(a[i] - b[i]) > levels || Math.abs(a[i + 1] - b[i + 1]) > levels
      || Math.abs(a[i + 2] - b[i + 2]) > levels) changed[p] = 1;
  }
  return changed;
}

// The count of changed pixels and the bounding boxes [x0, y0, x1, y1] (inclusive, top-left origin) of 8-connected
// changed blobs over `minPixels` pixels that are at least 2 pixels thick somewhere (hold a 2 x 2 square of changed
// pixels). A line one pixel thick is where two faces meet at an edge and the push moved the edge by a pixel: not an
// overlap. `changed` is used up.
export function areasOf(changed, width, height, minPixels = MIN_PIXELS) {
  const n = width * height;
  let changedPixels = 0;
  for (let p = 0; p < n; p++) if (changed[p]) { changed[p] = 1; changedPixels++; }
  const boxes = [], stack = [];
  for (let p0 = 0; p0 < n; p0++) {
    if (changed[p0] !== 1) continue;
    changed[p0] = 2;
    stack.push(p0);
    let count = 0, thick = false, x0 = width, y0 = height, x1 = -1, y1 = -1;
    while (stack.length) {
      const p = stack.pop(), x = p % width, y = (p - x) / width;
      count++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (!thick && x + 1 < width && y + 1 < height && changed[p + 1] && changed[p + width] && changed[p + width + 1]) {
        thick = true;
      }
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= width) continue;
          const q = yy * width + xx;
          if (changed[q] === 1) { changed[q] = 2; stack.push(q); }
        }
      }
    }
    if (count > minPixels && thick) boxes.push([x0, y0, x1, y1]);
  }
  return { changedPixels, boxes };
}

// Two pictures compared: markChanges then areasOf.
export function changedAreas(a, b, width, height, { levels = LEVELS, minPixels = MIN_PIXELS } = {}) {
  return areasOf(markChanges(a, b, new Uint8Array(width * height), levels), width, height, minPixels);
}

// Draws with draw() (async, returns {data, width, height} like readCanvas) twice per rank bit as described at the top
// and returns {changedPixels, boxes, draws} over the changes of every pair. The materials are restored even when a
// draw throws.
export async function flickerCheck(scene, draw, { levels = LEVELS, minPixels = MIN_PIXELS } = {}) {
  const ranked = rankMaterials(scene);
  let changed = null, width = 0, height = 0, draws = 0;
  try {
    for (let bit = 0; bit < ranked.bits; bit++) {
      pushBit(ranked, bit, 1);
      const a = await draw();
      pushBit(ranked, bit, 0);
      const b = await draw();
      draws += 2;
      ({ width, height } = a);
      changed = markChanges(a.data, b.data, changed || new Uint8Array(width * height), levels);
    }
  } finally {
    restoreMaterials(ranked);
  }
  if (!changed) return { changedPixels: 0, boxes: [], draws };
  return { ...areasOf(changed, width, height, minPixels), draws };
}
