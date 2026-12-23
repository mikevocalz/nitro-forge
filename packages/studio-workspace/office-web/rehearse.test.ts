import assert from 'node:assert/strict';
import test from 'node:test';
import { bank, clockTime, elapsed, pace, startRun, total, verdict } from './rehearse.ts';

const slides = [{ title: 'Hello', words: 60 }, { title: '', words: 0 }];
const show = (run: ReturnType<typeof startRun>, slide: number, now: number) => ({ ...bank(run, now, slides), slide });

test('time lands on the slide that was up, and coming back adds to it', () => {
  let run = show(startRun(60000), 0, 1000);
  run = show(run, 1, 21000);
  assert.deepEqual(elapsed(run, 26000), { slide: 5000, total: 25000 });
  run = show(run, 0, 31000);
  run = bank(run, 41000, slides);
  assert.deepEqual(run.laps, [{ slide: 0, title: 'Hello', words: 60, time: 30000 }, { slide: 1, title: 'Slide 2', words: 0, time: 10000 }]);
  assert.equal(pace(run.laps), 120, 'slides without notes do not count');
  assert.equal(verdict({ laps: run.laps, target: 60000 }), 'You took 0:40, 0:20 under your 1:00.');
});

test('a pause does not count', () => {
  let run = show(startRun(0), 0, 0);
  run = { ...bank(run, 5000, slides), paused: true };
  assert.equal(elapsed(run, 90000).total, 5000);
  run = { ...bank(run, 90000, slides), paused: false };
  assert.equal(total(bank(run, 92000, slides).laps), 7000);
  assert.equal(pace([]), undefined);
  assert.equal(clockTime(3599600), '60:00');
});
