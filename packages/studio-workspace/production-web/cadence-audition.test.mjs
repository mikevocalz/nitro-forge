import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudition } from './cadence-audition-core.ts';

function host() {
  const oscillators = [], gains = [];
  const ctx = {
    currentTime: 0, destination: {},
    createOscillator() {
      const node = { context: ctx, frequency: { value: 0 }, start() { this.started = true; },
        stop() { this.stopped = true; }, connect(target) { return target; }, disconnect() { this.disconnected = true; } };
      oscillators.push(node);
      return node;
    },
    createGain() {
      const node = { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} },
        connect(target) { return target; }, disconnect() { this.disconnected = true; } };
      gains.push(node);
      return node;
    },
  };
  let pitches = [];
  return { audition: createAudition(() => ctx, held => { pitches = held; }), held: () => pitches,
    live: () => oscillators.filter(node => !node.disconnected), oscillators, gains };
}

test('shared pitch requires release from each exact input and channel', () => {
  const { audition, held, oscillators } = host();
  const first = {}, second = {};
  audition.down(first, 60, 60, 96);
  audition.down(first, 60, 60, 96); // Same source key: no extra voice.
  audition.down(first, 128 + 60, 60, 96);
  audition.down(second, 60, 60, 96);
  assert.equal(oscillators.length, 3);
  assert.ok(oscillators.every(osc => osc.started));
  assert.deepEqual(held(), [60]);
  audition.up(first, 60);
  assert.deepEqual(held(), [60]);
  audition.clear(first, 1);
  assert.deepEqual(held(), [60]);
  audition.clear(second);
  assert.deepEqual(held(), []);
  audition.clear();
  assert.ok(oscillators.every(osc => osc.stopped && osc.disconnected));
});

test('polyphony includes release tails and panic removes every node', () => {
  const { audition, held, live, gains } = host();
  const source = {};
  for (let n = 0; n < 32; n++) audition.down(source, n, n, 96);
  assert.equal(live().length, 16);
  assert.equal(held().length, 16);
  audition.up(source, 0);
  assert.equal(live().length, 16); // The release envelope is not free yet.
  audition.down(source, 64, 64, 96);
  assert.equal(live().length, 16);
  assert.ok(held().includes(64));
  audition.clear();
  assert.equal(live().length, 0);
  assert.ok(gains.every(gain => gain.disconnected));
  assert.deepEqual(held(), []);
});
