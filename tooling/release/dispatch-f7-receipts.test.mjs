import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { F7_RECEIPTS, plan, triggers } from './dispatch-f7-receipts.mjs';

test('reads dispatch and push-to-master triggers from the on: block', () => {
  assert.deepEqual(triggers('name: x\non:\n  pull_request:\n  push:\n    branches: [master]\njobs:\n  a:\n'), { dispatch: false, pushMaster: true });
  assert.deepEqual(triggers('on:\n  pull_request:\n    paths:\n      - "a/**"\n  workflow_dispatch:\njobs:\n'), { dispatch: true, pushMaster: false });
  assert.deepEqual(triggers('on:\n  push:\n    branches:\n      - master\n  workflow_dispatch:\n'), { dispatch: true, pushMaster: true });
  assert.deepEqual(triggers('on: [push, workflow_dispatch]\n'), { dispatch: true, pushMaster: true });
  assert.deepEqual(triggers('on:\n  push:\n    branches-ignore:\n      - master\n'), { dispatch: false, pushMaster: false });
  assert.deepEqual(triggers('on:\n  push:\n    branches: [main]\n    paths:\n      - master\n'), { dispatch: false, pushMaster: false });
  // A job step named workflow_dispatch is not a trigger.
  assert.deepEqual(triggers('on:\n  pull_request:\njobs:\n  workflow_dispatch:\n'), { dispatch: false, pushMaster: false });
});

test('every listed workflow in this repository still has the trigger the list relies on', () => {
  const entries = plan({ sha: 'a'.repeat(40) });
  assert.equal(entries.length, F7_RECEIPTS.length);
  assert.deepEqual(entries.flatMap(entry => entry.problems.map(problem => entry.workflow + ': ' + problem)), []);
  const ci = entries.find(entry => entry.workflow === 'ci.yml');
  assert.equal(ci.dispatch, null, 'ci.yml has no workflow_dispatch, so it is checked, not dispatched');
  assert.match(ci.check, /--commit a{40} /);
});

test('reports a missing file or a lost trigger', () => {
  const dir = mkdtempSync(join(tmpdir(), 'f7-'));
  mkdirSync(join(dir, '.github/workflows'), { recursive: true });
  writeFileSync(join(dir, '.github/workflows/d.yml'), 'on:\n  pull_request:\n');
  const entries = plan({ rootDir: dir, receipts: [
    { workflow: 'd.yml', mode: 'dispatch', surfaces: [] },
    { workflow: 'gone.yml', mode: 'push', surfaces: [] },
  ] });
  assert.deepEqual(entries.map(entry => entry.problems), [['has no workflow_dispatch trigger'], ['workflow file is missing', 'no longer runs on push to master']]);
});

test('rejects a ref or sha that would be unsafe to print into a command', () => {
  assert.throws(() => plan({ ref: 'master; rm -rf /' }), /--ref/);
  assert.throws(() => plan({ sha: '680346e' }), /--sha/);
});
