import { test, eq, ok } from './harness.js';
import { LOOKS, SET_LOOK, lookFor } from '../looks.js';

test('looks: every the original look is there', () => {
  eq(Object.keys(LOOKS).sort(), ['aerial', 'day', 'dusk', 'hall', 'hall_night', 'interior', 'night', 'room', 'spooky']);
  eq(SET_LOOK.school_front, 'day');
  eq(SET_LOOK.school_hall_night, 'hall_night');
});

test('looks: set defaults', () => {
  eq(lookFor('school_front').name, 'day');
  eq(lookFor('school_hall').name, 'hall');
  eq(lookFor('north_pole').name, 'day');
});

test('looks: name override', () => eq(lookFor('school_front', 'night').name, 'night'));

test('looks: dict override merges nested keys', () => {
  const lk = lookFor('school_front', { sun: { energy: 1 }, bloom: 0.1 });
  eq(lk.sun.energy, 1);
  eq(lk.sun.elev, 52);
  eq(lk.bloom, 0.1);
  eq(lk.name, 'day');
  eq(LOOKS.day.sun.energy, 2.75, 'the shared look is not changed');
});

test('looks: saved set look and _night names', () => {
  eq(lookFor('north_pole', undefined, 'night').name, 'night');
  eq(lookFor('school_front', undefined, 'night').name, 'day', 'a built-in set ignores the saved look');
  eq(lookFor('spooky_night').name, 'night');
});

test('looks: aerial is day without haze or blur', () => {
  const a = lookFor('x', 'aerial');
  eq(a.haze, null);
  eq(a.sun.elev, 52);
  eq(a.dof, [[18, 0], [10, 0], [5.5, 0]]);
  ok(Array.isArray(LOOKS.dusk.sky) && LOOKS.dusk.sky.length === 5);
});

test('looks: spooky is dark but readable, on any set', () => {
  const a = lookFor('school_front', 'spooky');
  eq(a.name, 'spooky');
  ok(a.night && a.haze.start < 20 && a.haze.max > 0.9, 'night sky and thick near fog');
  ok(a.bloom >= 0.9, 'strong bloom for glowing prints and eyes');
  ok(a.sun.energy > 3 && a.ambient.strength >= 0.5, 'enough moon and ambient light that faces stay visible');
  eq(lookFor('stadium_spooky').name, 'spooky', 'a set named <set>_spooky');
  eq(lookFor('stadium_spooky', undefined, 'day').name, 'spooky', 'even when the saved set has its own look');
  eq(lookFor('school_front').name, 'day', 'other sets are unchanged');
});
