// Looks: light, haze and grade per set. Same numbers as the original bounce/render/sets.py LOOKS and SET_LOOK.
//   day       Roblox Future daylight: warm sun, blue-violet ambient, bloom 0.3, sat 1.1x, pale-cyan haze from 60 studs.
//   night     moonlit baseplate: strong key, dark navy ambient, bloom 0.6, dark blue haze.
//   interior  pastel high key: +0.7 EV, soft key, sat 0.85, warm-pink lift.
//   hall      school interiors: bright even fluorescent key, no sun.     hall_night  same rooms after hours.
//   room      bedroom: warm lamp + window daylight.                        dusk        sunset sky, low warm sun.
//   aerial    day without haze or depth of field.
//   spooky    horror night for any set ("look": "spooky", or a set named <set>_spooky): near black blue-green fog from
//             14 studs, cold moon from the front-left so faces stay lit, strong bloom (glowing prints and eyes pop).
// Colours are sRGB hex. dof = [[framed height in studs, background blur px at 540 wide], ...].
// Optional ao: false turns ambient occlusion off (default on).

const DAY = {
  exposure: 0.0, sat: 1.1, contrast: 0.04, lift: [0.0, 0.0, 0.0],
  bloom: 0.3, bloom_threshold: 0.9, bloom_size: 0.55,
  haze: { color: '#cfe6f4', start: 60.0, scale: 160.0, max: 0.72 },
  dof: [[18.0, 0.0], [10.0, 3.0], [5.5, 6.0]],
  sun: { energy: 2.75, elev: 52.0, az: -38.0, color: '#fff1dc', angle: 2.0 },
  ambient: { color: '#a7aef0', strength: 0.62 },
};

export const LOOKS = {
  day: DAY,
  night: {
    exposure: 0.0, sat: 1.12, contrast: 0.1, lift: [0.0, 0.0, 0.0],
    bloom: 0.6, bloom_threshold: 0.9, bloom_size: 0.6,
    haze: { color: '#0f2029', start: 30.0, scale: 50.0, max: 0.85 },
    dof: [[18.0, 1.5], [10.0, 6.5], [5.5, 10.0]],
    sun: { energy: 4.5, elev: 50.0, az: 35.0, color: '#eef0ff', angle: 2.0 },
    ambient: { color: '#565cb0', strength: 0.36 },
  },
  interior: {
    exposure: 0.7, sat: 0.85, contrast: -0.06, lift: [0.035, 0.012, 0.02],
    bloom: 0.4, bloom_threshold: 0.85, bloom_size: 0.5,
    haze: null,
    dof: [[16.0, 0.0], [10.0, 2.0], [5.5, 4.0]],
    sun: { energy: 1.8, elev: 60.0, az: -20.0, color: '#fff4ec', angle: 6.0 },
    ambient: { color: '#f2e4ec', strength: 0.9 },
  },
  hall: {
    exposure: 0.05, sat: 1.05, contrast: 0.04, lift: [0.0, 0.0, 0.0],
    bloom: 0.35, bloom_threshold: 0.92, bloom_size: 0.5, haze: null,
    dof: [[16.0, 0.0], [10.0, 2.5], [5.5, 5.0]],
    sun: { energy: 0.0, elev: 70.0, az: -30.0, color: '#fff6ea', angle: 8.0, shadow: false },
    ambient: { color: '#eef0ff', strength: 0.55 }, lights: 1.0,
  },
  hall_night: {
    exposure: 0.0, sat: 1.1, contrast: 0.08, lift: [0.0, 0.0, 0.0],
    bloom: 0.6, bloom_threshold: 0.85, bloom_size: 0.6, haze: null,
    dof: [[16.0, 1.5], [10.0, 5.0], [5.5, 8.0]],
    sun: { energy: 0.0, elev: 40.0, az: 40.0, color: '#9fb4ff', angle: 4.0, shadow: false },
    ambient: { color: '#5a6cc0', strength: 0.9 }, lights: 0.4, night: true,
  },
  room: {
    exposure: 0.3, sat: 1.05, contrast: 0.04, lift: [0.01, 0.0, 0.0],
    bloom: 0.4, bloom_threshold: 0.9, bloom_size: 0.5, haze: null,
    dof: [[16.0, 0.0], [10.0, 3.0], [5.5, 5.5]],
    sun: { energy: 0.0, elev: 40.0, az: -30.0, color: '#fff1dc', angle: 4.0, shadow: false },
    ambient: { color: '#f6ecf0', strength: 0.6 }, lights: 1.0,
  },
  dusk: {
    exposure: 0.05, sat: 1.15, contrast: 0.06, lift: [0.01, 0.0, 0.0],
    bloom: 0.45, bloom_threshold: 0.85, bloom_size: 0.6,
    haze: { color: '#f2a37a', start: 50.0, scale: 140.0, max: 0.7 },
    dof: [[18.0, 0.0], [10.0, 3.0], [5.5, 6.0]],
    sun: { energy: 3.2, elev: 14.0, az: -70.0, color: '#ffb070', angle: 2.5 },
    ambient: { color: '#b48ad8', strength: 0.55 },
    sky: [[0.0, '#ffcf8a'], [0.05, '#ff9a62'], [0.2, '#e2607a'], [0.55, '#6a4aa8'], [1.0, '#2d2a6e']],
    clouds: [[0.5, '#d9879a'], [0.75, '#ffd2a8']],
  },
  spooky: {
    exposure: 0.15, sat: 0.92, contrast: 0.14, lift: [0.0, 0.012, 0.018],
    bloom: 1.0, bloom_threshold: 0.75, bloom_size: 0.75,
    haze: { color: '#0b1a22', start: 14.0, scale: 42.0, max: 0.93 },
    dof: [[18.0, 1.5], [10.0, 5.0], [5.5, 8.0]],
    sun: { energy: 4.2, elev: 36.0, az: 48.0, color: '#b9ccff', angle: 3.0 },
    ambient: { color: '#4d5fa6', strength: 0.55 }, night: true,
  },
  aerial: { ...DAY, haze: null, dof: [[18.0, 0.0], [10.0, 0.0], [5.5, 0.0]] },
};

export const SET_LOOK = {
  baseplate: 'day', baseplate_night: 'night', driveway: 'day', interior: 'interior',
  school_hall: 'hall', school_hall_night: 'hall_night', cafeteria: 'hall', bedroom: 'room',
  park: 'day', school_front: 'day',
};

const isDict = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Look for a set, as the original sets.look_for. override: a look name, or keys to replace (nested dicts are merged).
// savedLook: the "look" of setlib/<name>.json, used only for sets not in SET_LOOK.
export function lookFor(setName, override, savedLook) {
  let base = SET_LOOK[setName] || (String(setName).endsWith('night') ? 'night' : 'day');
  if (!(setName in SET_LOOK) && savedLook) base = savedLook;
  if (String(setName).endsWith('_spooky')) base = 'spooky';
  if (typeof override === 'string') { base = override; override = null; }
  if (!LOOKS[base]) throw new Error("look '" + base + "' does not exist");
  const lk = structuredClone(LOOKS[base]);
  lk.name = base;
  for (const [k, v] of Object.entries(override || {})) {
    if (isDict(v) && isDict(lk[k])) Object.assign(lk[k], v);
    else lk[k] = v;
  }
  return lk;
}
