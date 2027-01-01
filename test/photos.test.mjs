import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { PHOTOS, photosFor } from '../photos.js';

const pick = (...names) => [...photosFor(names.map((name, i) => ({ id: String(i), name }))).values()];

test('known locations get their own photo, whatever the order', () => {
  assert.deepEqual(pick('OSBL', 'Jetty', 'terminal 3', 'Terminal 2', 'Terminal1').map(p => p.card), ['osbl', 'jetty', 't3', 't2', 't1']);
  assert.ok(pick('Jetty').every(p => p.top === 'jetty-top'));
});

test('no photo is used twice until all are used', () => {
  const cards = pick('Jetty', 'Jetty 2', 'Terminal 1', 'Terminal 10', 'Gate', 'Workshop').map(p => p.card);
  assert.equal(new Set(cards).size, 6);
  assert.equal(pick(...'abcdefghijk').length, 11);
});

test('every photo exists', () => {
  for (const name of PHOTOS) assert.ok(existsSync(new URL(`../img/${name}.webp`, import.meta.url)), name);
});
