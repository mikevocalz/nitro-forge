import assert from 'node:assert/strict';
import test from 'node:test';
import { androidTransport, observedCommand, waitForAndroidInstallReady } from './transport.mjs';

test('offline serial cannot be accepted because its ADB server remains reachable', () => {
  const logs = [];
  const run = (file, args, options) => {
    logs.push({ file, args, options });
    if (args.includes('get-state')) return 'offline\n';
    if (args[0] === 'devices') return 'List of devices attached\nemulator-5554 offline transport_id:1\n';
    return 'reachable host process\n';
  };
  assert.throws(() => androidTransport(run, { adb: '/sdk/adb', device: 'emulator-5554', prefix: 'probe', requireOnline: true }), /serial offline/);
  assert.equal(logs.length, 5);
  assert.ok(logs.every(entry => entry.options.timeout === 10000 && entry.options.optional));
  assert.ok(logs.every(entry => !entry.args.includes('kill-server') && !entry.args.includes('reconnect')));
});

test('CLI boundary diagnostics preserve an original driver failure without retrying it', () => {
  const original = new Error('host:transport:emulator-5554: device offline'), observations = [];
  let actions = 0;
  assert.throws(() => observedCommand(() => { actions++; throw original; }, (phase, required) => {
    observations.push([phase, required]);
    if (phase === 'after') throw new Error('subsequent diagnostic failure');
  }), error => error === original);
  assert.equal(actions, 1);
  assert.deepEqual(observations, [['before', true], ['after', false]]);
});

test('offline transition stops execution before a command or immediately after it', () => {
  let actions = 0;
  assert.throws(() => observedCommand(() => actions++, () => { throw new Error('offline before'); }), /offline before/);
  assert.equal(actions, 0);
  assert.throws(() => observedCommand(() => ++actions, phase => { if (phase === 'after') throw new Error('offline after'); }), /offline after/);
  assert.equal(actions, 1);
  assert.equal(observedCommand(() => 'actual result', () => {}), 'actual result');
});

function preflight(sample) {
  let time = 0;
  const run = (file, args, options) => {
    assert.equal(file, '/sdk/adb');
    assert.ok(options.optional && options.timeout > 0 && options.timeout <= 5000);
    const { id, uid = '0', state = 'device' } = sample(time);
    if (args[0] === 'devices') {
      assert.deepEqual(args, ['devices', '-l']);
      return `List of devices attached\nother device transport_id:1\nemulator-5554 ${state} model:API35 transport_id:${id}\n`;
    }
    assert.deepEqual(args, ['-t', id, 'shell', 'id', '-u']);
    return uid + '\n';
  };
  return waitForAndroidInstallReady(run, {
    adb: '/sdk/adb', device: 'emulator-5554', now: () => time, pause: ms => { time += ms; },
  }).then(() => time);
}

test('serial stays online but a new transport restarts the pre-install stability window', async () => {
  assert.equal(await preflight(time => ({ id: time < 48000 ? '2' : '3' })), 108000);
});

test('offline or unprivileged samples break continuity before install', async () => {
  assert.equal(await preflight(time => ({ id: '2', state: time === 30000 ? 'offline' : 'device' })), 93000);
  assert.equal(await preflight(time => ({ id: '2', uid: time === 30000 ? '2000' : '0' })), 93000);
});

test('a flapping transport exhausts the fixed preflight budget without recovery commands', async () => {
  await assert.rejects(preflight(time => ({ id: String(time + 1) })), /Timed out waiting for stable rooted Android/);
});
