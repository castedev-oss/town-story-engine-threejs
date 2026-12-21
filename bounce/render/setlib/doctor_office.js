// doctor_office: a kid's doctor's exam room (saved set; metadata in doctor_office.json). Ported from the original
// setlib/doctor_office.py. Exam bed behind the actors (y -6), medical cabinet with a red cross on screen-right,
// height chart, eye chart and a window on the back wall, a stool and a sink on screen-left. Indoor: every wall and
// the ceiling are cutaways.
import { Batch, mat, emitMat, plane, cutaway, point, areaLight } from '/kit.js';
import { noiseMat } from '/sets/outdoor.js';
import { buildProp } from '/props.js';

function lib(name, x, y, yaw = 0.0, scale = 1.0) {
  const r = buildProp(name);
  r.position.set(x, y, 0.0);
  r.rotation.z = yaw * Math.PI / 180;
  r.scale.setScalar(scale);
  return r;
}

export function build(rng, look) {
  const lights = look.lights ?? 1.0;
  const [X0, X1, Y0, Y1, H] = [-15.0, 15.0, -11.0, 10.0, 10.5];
  const floor = noiseMat('do_floor', '#b9ccd0', '#a9bfc4', { scale: 8.0, rough: 0.35, bump: 0.05 });
  plane('do_floor', X0 - 30, Y0 - 30, X1 + 30, Y1 + 30, 0.0, floor);
  const wall = mat('do_wall', '#d8f3ea', 0.8), low = mat('do_low', '#7cc8c0', 0.6), trim = mat('do_trim', '#ffffff', 0.5);
  const sky = emitMat('do_window', '#cfeaff', 1.6);

  const wallGroup = (name, [cx, cy], size, p, n, extra = null) => {
    const B = new Batch(name);
    B.box([cx, cy, 1.8], [size[0], size[1], 3.6], low);
    B.box([cx, cy, 3.6 + (H - 3.6) / 2], [size[0], size[1], H - 3.6], wall);
    if (extra) extra(B);
    cutaway(B.build(), p, n);
  };
  const ink = () => mat('ink', '#111827', 0.6);
  const back = (B) => {
    B.box([-8.0, Y0 + 0.3, 6.2], [5.0, 0.2, 4.0], trim);                    // window
    B.box([-8.0, Y0 + 0.42, 6.2], [4.4, 0.1, 3.4], sky);
    B.box([-8.0, Y0 + 0.5, 6.2], [0.2, 0.1, 3.4], trim);
    B.box([6.5, Y0 + 0.35, 6.0], [2.6, 0.12, 3.6], mat('eyechart', '#ffffff', 0.6));   // eye chart
    [1.4, 1.1, 0.9, 0.7, 0.5].forEach((w, i) => B.box([6.5, Y0 + 0.43, 7.3 - i * 0.6], [w, 0.04, 0.28], ink()));
    B.box([10.5, Y0 + 0.35, 4.5], [0.9, 0.12, 7.0], mat('heightchart', '#fde68a', 0.6));   // height chart
    for (let i = 0; i < 12; i++) B.box([10.5, Y0 + 0.43, 1.4 + i * 0.55], [i % 2 ? 0.5 : 0.8, 0.04, 0.06], ink());
    B.box([0.0, Y0 + 0.35, 7.8], [4.0, 0.12, 2.0], mat('poster', '#bfdbfe', 0.6));      // "wash your hands" poster
    for (const [x, c] of [[-1.0, '#f472b6'], [0.0, '#facc15'], [1.0, '#4ade80']]) {
      B.box([x, Y0 + 0.43, 7.8], [0.7, 0.04, 0.7], mat('poster_dot_' + c.slice(1), c, 0.6));
    }
  };
  const left = (B) => {                                                      // sink + counter on x = X0
    B.box([X0 + 1.2, -3.0, 1.6], [2.4, 6.0, 3.2], mat('do_cab', '#f8fafc', 0.5));
    B.box([X0 + 1.2, -3.0, 3.3], [2.6, 6.2, 0.25], mat('do_top', '#94a3b8', 0.3));
    B.box([X0 + 1.2, -3.0, 3.35], [1.4, 1.8, 0.15], mat('do_sink', '#e2e8f0', 0.2));
    B.box([X0 + 0.4, -3.0, 4.2], [0.25, 0.25, 1.4], mat('do_tap', '#cbd5e1', 0.25));
  };
  wallGroup('do_back', [0, Y0 - 0.25], [X1 - X0, 0.5], [0, Y0, 0], [0, 1, 0], back);
  wallGroup('do_front', [0, Y1 + 0.25], [X1 - X0, 0.5], [0, Y1, 0], [0, -1, 0]);
  wallGroup('do_left', [X0 - 0.25, (Y0 + Y1) / 2], [0.5, Y1 - Y0], [X0 + 2.6, 0, 0], [1, 0, 0], left);
  wallGroup('do_right', [X1 + 0.25, (Y0 + Y1) / 2], [0.5, Y1 - Y0], [X1, 0, 0], [-1, 0, 0]);
  lib('exam_bed', -2.0, -6.5, 90);
  lib('medical_cabinet', 9.5, -9.6, 0);
  const T = new Batch('do_stool');
  T.cone([-7.5, -2.0, 0.0], 0.9, 0.9, 0.15, mat('do_stool_base', '#334155', 0.4), 12);
  T.box([-7.5, -2.0, 0.9], [0.2, 0.2, 1.8], mat('do_stool_pole', '#94a3b8', 0.3));
  T.cone([-7.5, -2.0, 1.8], 0.85, 0.85, 0.3, mat('do_stool_seat', '#0ea5e9', 0.5), 14);
  T.build();
  const C = new Batch('do_ceiling');
  C.box([0, 0, H + 0.2], [X1 - X0 + 60, Y1 - Y0 + 60, 0.4], mat('do_ceiling', '#e6eef0', 0.8));
  C.box([0, -3.0, H - 0.15], [6.0, 2.0, 0.2], emitMat('do_panel', '#f5fbff', 1.8));
  cutaway(C.build(false), [0, 0, H], [0, 0, -1]);
  areaLight([0, -2.0, H - 0.4], [8.0, 8.0], 650.0 * lights, '#f4fbff', true);
  point([0, 4.0, 7.0], '#ffffff', 120.0);
}
