import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isUpright, UPRIGHT_MS, UprightTimer } from '../src/gravity.ts';

const upright = { x: 0.4, y: 8.9, z: 3.9 };
const sideways = { x: 9.5, y: 0.6, z: 2 };
const flat = { x: 0.1, y: 0.2, z: 9.8 };

test('only an upright phone counts, either way up', () => {
  assert.equal(isUpright(upright), true);
  assert.equal(isUpright({ ...upright, y: -8.9 }), true);
  assert.equal(isUpright(sideways), false);
  assert.equal(isUpright(flat), false);
  assert.equal(isUpright({ x: 6.5, y: 7, z: 2 }), false);
  assert.equal(isUpright({ x: null, y: null, z: null }), false);
});

test('needs an unbroken stretch of upright readings', () => {
  const timer = new UprightTimer();
  assert.equal(timer.update(upright, 0), false);
  assert.equal(timer.update(upright, UPRIGHT_MS - 1), false);
  assert.equal(timer.update(sideways, UPRIGHT_MS), false);
  assert.equal(timer.update(upright, UPRIGHT_MS + 1), false);
  assert.equal(timer.update(upright, 2 * UPRIGHT_MS + 1), true);
});
