// Every set the three.js renderer can build. A set module exports build(rng, look), like the original setlib/<name>.py.
// Sets saved later live in bounce/render/setlib/<name>.js (served at /setlib/).
import { build as school_front } from './school_front.js';
import { build as school_hall } from './school_hall.js';
import { build as baseplate, buildNight as baseplate_night } from './baseplate.js';
import { build as driveway } from './driveway.js';
import { build as park } from './park.js';
import { build as cafeteria } from './cafeteria.js';
import { build as bedroom } from './bedroom.js';

export const SETS = { school_front, school_hall, baseplate, baseplate_night, driveway, park, cafeteria, bedroom };

// The build function for a set: a built-in one, else a saved set, else a plain error.
export async function loadSet(name) {
  if (Object.hasOwn(SETS, name)) return SETS[name];
  const missing = new Error("set '" + name + "' is not available in three.js yet");
  if (!/^[A-Za-z0-9_-]+$/.test(String(name))) throw missing;
  const url = '/setlib/' + name + '.js';
  let found = false;
  try {
    found = (await fetch(url)).ok;
  } catch (e) { /* no server answer: treat as missing */ }
  if (!found) throw missing;
  let mod;
  try {
    mod = await import(url);                      // a broken saved set throws its own error here
  } catch (e) {
    throw new Error("set '" + name + "' failed to build: " + oneLine(e));
  }
  if (typeof mod.build !== 'function') throw new Error("set '" + name + "' has no build function");
  return (rng, look) => {
    try {
      return mod.build(rng, look);
    } catch (e) {
      throw new Error("set '" + name + "' failed to build: " + oneLine(e));
    }
  };
}

function oneLine(e) {
  const t = String((e && e.message) || e).trim().split('\n')[0];
  return t || 'unknown error';
}
