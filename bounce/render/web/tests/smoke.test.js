import * as THREE from 'three';
import { test, eq } from './harness.js';

test('three loads', () => eq(THREE.REVISION, '170'));

if (new URLSearchParams(location.search).get('fail') === '1') {
  test('deliberate failure (proves failures are reported)', () => eq(1, 2));
}
