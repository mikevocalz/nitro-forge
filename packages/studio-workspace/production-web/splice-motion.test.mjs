import test from 'node:test';
import assert from 'node:assert/strict';
import { drawMotion, easings, entrance, ease, evaluate, keyAt, layer, layers } from './splice-motion.ts';
import { locate, shot } from './splice-project.ts';

function animation() {
  const l = layer('Title');
  l.keys = keyAt(l, 6, { ...l.base, x: 80 });
  l.keys = keyAt(l, 0, { ...l.base, x: 20 });
  return l;
}

test('Unanimated legacy shots use a centered title without editing the draft', () => {
  const old = shot(0, 'Legacy', 6, 'Intro');
  const [title] = layers(old);
  assert.equal(title.kind, 'Title');
  assert.deepEqual(evaluate(title, 1), {
    x: 50,
    y: 50,
    rotation: 0,
    scale: 100,
    opacity: 100,
    glow: 0,
    reveal: 100,
  });
  assert.equal(old.motion, undefined);
});

test('Editing a key preserves history and merges sub-millisecond seek jitter', () => {
  const l = animation();
  const changed = keyAt(l, 0.0000001, { ...l.base, x: 10 });
  assert.equal(changed.length, 2);
  assert.equal(changed[0].pose.x, 10);
  assert.deepEqual(
    l.keys.map((k) => k.pose.x),
    [20, 80],
  );
  assert.equal(evaluate(l, -1).x, 20);
  assert.equal(evaluate(l, 8).x, 80);
});

test('Split and trim retain source-time interpolation after a structured clone', () => {
  const source = { ...shot(0, 'Mountain', 6), motion: [animation()] };
  const cuts = structuredClone([
    { ...source, start: 1, end: 3 },
    { ...source, start: 3, end: 5 },
  ]);
  for (const t of [0, 1.99, 2, 2.01, 4]) {
    const { item, local } = locate(cuts, t);
    assert.ok(Math.abs(evaluate(item.motion[0], local).x - (30 + 10 * t)) < 1e-6);
  }
});

test('Hold, inverted Bezier time and damped spring map to their declared endpoints', () => {
  const hold = { kind: 'hold' };
  const curve = { kind: 'bezier', x1: 0.42, y1: 0, x2: 1, y2: 1 };
  const spring = { kind: 'spring', mass: 1, stiffness: 100, damping: 10, velocity: 0 };
  assert.equal(ease(0.999, hold), 0);
  assert.ok(Math.abs(ease(0.5, curve) - 0.31536) < 0.001);
  assert.ok(ease(0.35, spring) > 1);
  for (const mode of [hold, curve, spring]) {
    assert.equal(ease(0, mode), 0);
    assert.equal(ease(1, mode), 1);
  }
});

test('Seeking produces identical composites with deterministic particles and hidden text', () => {
  const scene = {
    ...shot(0, 'Clip', 6, 'Logo'),
    motion: [layer('Particles'), animation(), { ...layer('Text'), hidden: true }],
  };
  function draw(t) {
    const calls = [];
    const c = { canvas: { width: 1280, height: 720 } };
    for (const name of ['save', 'restore', 'scale', 'translate', 'rotate', 'fillText', 'fillRect']) {
      c[name] = (...args) => calls.push([name, ...args]);
    }
    drawMotion(c, scene, t);
    return calls;
  }
  const frame = draw(1);
  assert.notDeepEqual(frame, draw(2));
  assert.deepEqual(frame, draw(1));
  assert.equal(frame.filter(([op]) => op === 'fillRect').length, 64);
  assert.deepEqual(
    frame.filter(([op]) => op === 'fillText').map((c) => c[1]),
    ['Logo'],
  );
  assert.deepEqual(frame.filter(([op]) => op === 'translate').at(-1), ['translate', 384, 360]);
});

test('Entrance animations fit short trims and land on the current pose', () => {
  const pose = layer('Title').base;
  for (const kind of ['Rise', 'Dissolve', 'Pop', 'Spin']) {
    const keys = entrance(kind, pose, 5, 5.05);
    assert.equal(keys[0].at, 5);
    assert.equal(keys[0].pose.opacity, 0);
    assert.ok(keys.at(-1).at < 5.05);
    assert.deepEqual(keys.at(-1).pose, pose);
  }
});

test('Reveal mask follows the interpolated local bar width', () => {
  const bar = layer('Bar');
  bar.keys = [
    { at: 0, pose: { ...bar.base, reveal: 0 } },
    { at: 2, pose: bar.base },
  ];
  const calls = [];
  const c = { canvas: { width: 1920, height: 1080 } };
  for (const name of [
    'save',
    'restore',
    'scale',
    'translate',
    'rotate',
    'beginPath',
    'rect',
    'clip',
    'fillRect',
  ]) {
    c[name] = (...args) => calls.push([name, ...args]);
  }
  drawMotion(c, { ...shot(0, 'Masked bar', 2), motion: [bar] }, 1);
  assert.deepEqual(
    calls.find(([op]) => op === 'rect'),
    ['rect', -320, -360, 320, 720],
  );
  assert.deepEqual(
    calls.slice(-3).map(([op]) => op),
    ['clip', 'fillRect', 'restore'],
  );
});

test('Every offered easing starts and lands exactly, and each has its own shape', () => {
  const mid = Object.fromEntries(easings.map(e => [e.id, [0.2, 0.5, 0.8].map(t => ease(t, e.value))]));
  for (const { value } of easings) assert.deepEqual([ease(0, value), ease(1, value)], [0, 1]);
  assert.ok(mid.anticipate[0] < 0);
  assert.ok(mid.overshoot[2] > 1 || mid.overshoot[1] > 1);
  assert.ok(mid.strong[0] < mid.ease[0] && mid.strong[2] > mid.ease[2]);
  // Rebound passes the target, falls back below it and settles.
  const path = Array.from({ length: 99 }, (_, i) => ease((i + 1) / 100, easings.find(e => e.id === 'rebound').value));
  const first = path.findIndex(v => v > 1);
  assert.ok(first > 0 && path.slice(first).some(v => v < 1));
  assert.equal(new Set(Object.values(mid).map(String)).size, easings.length);
});

test('Graphics keep their place and stay readable in a vertical frame', () => {
  const calls = [];
  const c = { canvas: { width: 720, height: 1280 } };
  for (const name of ['save', 'restore', 'scale', 'translate', 'rotate', 'fillText']) c[name] = (...args) => calls.push([name, ...args]);
  drawMotion(c, { ...shot(0, 'Tall', 2, 'Title') }, 1);
  const [, unit] = calls.find(([op]) => op === 'scale');
  assert.ok(unit > 720 / 1280 && unit < 1);
  const [, x, y] = calls.find(([op]) => op === 'translate');
  assert.ok(Math.abs(x * unit - 360) < 1e-9 && Math.abs(y * unit - 640) < 1e-9);
  const [, , , , limit] = calls.find(([op]) => op === 'fillText');
  assert.ok(limit * unit <= 720);
});
