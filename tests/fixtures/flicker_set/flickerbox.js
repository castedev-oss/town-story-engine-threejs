// Test-only set: two boxes with the same top at the same height, so their tops overlap and flicker.
import { Batch, mat, plane } from '/kit.js';

export function build(rng, look) {
  plane('fb_floor', -40, -40, 40, 40, 0.0, mat('fb_floor', '#88aa66', 0.8));
  const m1 = mat('fb_a', '#cc3333', 0.6), m2 = mat('fb_b', '#3333cc', 0.6);
  const B = new Batch('fb_boxes');
  B.box([0, -6, 1.0], [6, 6, 2.0], m1);
  B.box([0, -6, 1.0], [6, 6, 2.0], m2);                  // same place: coplanar faces
  B.build();
}
