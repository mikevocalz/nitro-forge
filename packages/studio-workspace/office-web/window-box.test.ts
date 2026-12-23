import assert from 'node:assert/strict';
import test from 'node:test';
import { fitBox, stretch } from './window-box.ts';

const screen = { width: 1180, height: 820 }, now = { width: 460, height: 400 };

test('a window stays whole on screen', () => {
  assert.deepEqual(fitBox({ x: -50, y: 900 }, now, screen), { x: 8, y: 412 });
  assert.deepEqual(fitBox({ x: 700, y: 20, width: 900, height: 2000 }, now, screen), { x: 272, y: 8, width: 900, height: 804 });
});

test('a place kept from a large screen fits a small one', () => {
  assert.deepEqual(fitBox({ x: 1500, y: 700, width: 800, height: 600 }, now, { width: 740, height: 600 }), { x: 8, y: 8, width: 724, height: 584 });
});

test('stretching stops at the edge and at the smallest size', () => {
  assert.deepEqual(stretch({ x: 600, y: 300 }, now, 500, 500, screen), { x: 600, y: 300, width: 572, height: 512 });
  assert.deepEqual(stretch({ x: 600, y: 300 }, now, -400, -400, screen), { x: 600, y: 300, width: 300, height: 200 });
});
