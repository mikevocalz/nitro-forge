import assert from 'node:assert/strict';
import { test } from 'node:test';
import { portListeners, RUNNER_BUNDLE_ID, RUNNER_PORT, runnerProcesses, stopIosXcTestRunners } from './xctest-runner.mjs';

const UDID = '11111111-2222-3333-4444-555555555555';
const OTHER = 'AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE';
const XCODEBUILD = pid => `${pid} 1 /Applications/Xcode_27.app/Contents/Developer/usr/bin/xcodebuild test-without-building ` +
  `-xctestrun /var/folders/t/maestro-driver-ios-config.xctestrun -destination id=${UDID} -derivedDataPath /var/folders/t/maestro_xctestrunner_xcodebuild_output123`;
const RUNNER_APP = pid => `${pid} 1 /Users/runner/Library/Developer/CoreSimulator/Devices/${UDID}/data/Containers/Bundle/Application/X/` +
  'maestro-driver-iosUITests-Runner.app/maestro-driver-iosUITests-Runner';

test('selects only Maestro runners for the owned simulator', () => {
  const ps = [
    XCODEBUILD(4101),
    RUNNER_APP(4102),
    `4103 1 /usr/bin/xcodebuild test-without-building -xctestrun x.xctestrun -destination id=${OTHER}`,
    `4104 1 /usr/bin/xcodebuild -workspace App.xcworkspace -scheme App -destination id=${UDID} build`,
    `4105 1 /Users/runner/Library/Developer/CoreSimulator/Devices/${OTHER}/data/maestro-driver-iosUITests-Runner.app/maestro-driver-iosUITests-Runner`,
    '  4106     1 node tooling/release/native-ui/run.mjs --platform ios',
  ].join('\n');
  assert.deepEqual(runnerProcesses(ps, UDID).map(({ pid, kind }) => [pid, kind]), [[4101, 'xcodebuild'], [4102, 'runner-app']]);
  assert.throws(() => runnerProcesses(ps, 'booted'), /UDID required/);
});

test('parses lsof field output for the driver port', () => {
  assert.deepEqual(portListeners('p4102\ncmaestro-driver-iosUITests-Runner\nf8\np77\ncnode\n'),
    [{ pid: 4102, command: 'maestro-driver-iosUITests-Runner' }, { pid: 77, command: 'node' }]);
  assert.deepEqual(portListeners(''), []);
});

function host({ processes = [], listeners = [], ignoreTerm = [], ignoreKill = [] } = {}) {
  const alive = new Map(processes.map(line => [Number(line.trim().split(/\s+/)[0]), line]));
  const listening = new Map(listeners.map(item => [item.pid, item.command]));
  const calls = [], signals = [];
  let clock = 0;
  function run(file, args, options) {
    calls.push([file, ...args]);
    assert.ok(options.timeout > 0, 'Every host command is bounded');
    if (file === 'ps') return [...alive.values()].join('\n');
    if (file === 'lsof') {
      assert.ok(options.optional, 'No listener makes lsof exit 1');
      assert.deepEqual(args, ['+c0', '-nP', `-iTCP:${RUNNER_PORT}`, '-sTCP:LISTEN', '-Fpc']);
      return [...listening].map(([pid, command]) => `p${pid}\nc${command}\n`).join('');
    }
    if (file === 'xcrun') {
      assert.deepEqual(args, ['simctl', 'terminate', UDID, RUNNER_BUNDLE_ID]);
      assert.ok(options.optional, 'A runner that is not running is not an error');
      return '';
    }
    throw new Error('Unexpected command ' + file);
  }
  function kill(pid, signal) {
    signals.push([pid, signal]);
    if (!alive.has(pid) && !listening.has(pid)) return false;
    if (signal === 'SIGTERM' && ignoreTerm.includes(pid)) return true;
    if (signal === 'SIGKILL' && ignoreKill.includes(pid)) return true;
    alive.delete(pid); listening.delete(pid);
    return true;
  }
  return { run, kill, calls, signals, now: () => clock, pause: ms => { clock += ms; } };
}

test('stops a leftover runner and its xcodebuild before a session', () => {
  const h = host({ processes: [XCODEBUILD(4101), RUNNER_APP(4102)] });
  const record = stopIosXcTestRunners(h.run, { udid: UDID, label: 'before-session-2-flow-pass-1', kill: h.kill, now: h.now, pause: h.pause });
  assert.deepEqual(record.found.map(item => item.pid), [4101, 4102]);
  assert.deepEqual(record.signalled, [4101, 4102]);
  assert.deepEqual(record.killed, []);
  assert.deepEqual(h.signals, [[4101, 'SIGTERM'], [4102, 'SIGTERM']]);
  assert.equal(h.calls.findIndex(call => call[0] === 'xcrun') < h.calls.findIndex(call => call[0] === 'lsof'), true);
});

test('does nothing harmful when no runner is left', () => {
  const h = host();
  const record = stopIosXcTestRunners(h.run, { udid: UDID, label: 'before-session-1-flow-picker', kill: h.kill, now: h.now, pause: h.pause });
  assert.deepEqual(record, { label: 'before-session-1-flow-picker', udid: UDID, port: RUNNER_PORT, found: [], signalled: [], killed: [], listeners: [] });
  assert.deepEqual(h.signals, []);
});

test('escalates to SIGKILL within the bound when SIGTERM is ignored', () => {
  const h = host({ processes: [XCODEBUILD(4101)], ignoreTerm: [4101] });
  const record = stopIosXcTestRunners(h.run, { udid: UDID, label: 'after-session-1-flow-picker', timeoutMs: 10000, kill: h.kill, now: h.now, pause: h.pause });
  assert.deepEqual(record.killed, [4101]);
  assert.ok(h.now() <= 10000, 'Escalation stays inside the timeout');
});

test('fails, never continues, when the runner survives SIGKILL', () => {
  const h = host({ processes: [XCODEBUILD(4101)], ignoreTerm: [4101], ignoreKill: [4101] });
  assert.throws(() => stopIosXcTestRunners(h.run, { udid: UDID, label: 'before-session-3-hierarchy-picker', timeoutMs: 6000, kill: h.kill, now: h.now, pause: h.pause }),
    /survived SIGKILL \(before-session-3-hierarchy-picker\): 4101 /);
  assert.ok(h.now() <= 6500, 'The wait is bounded');
});

test('frees the driver port from a runner app that ps did not show', () => {
  const h = host({ listeners: [{ pid: 4200, command: 'maestro-driver-i' }] });
  const record = stopIosXcTestRunners(h.run, { udid: UDID, label: 'before-session-4-flow-pass-2', kill: h.kill, now: h.now, pause: h.pause });
  assert.deepEqual(record.killed, [4200]);
  assert.deepEqual(record.listeners, []);
});

test('reports, and never kills, a foreign process holding the driver port', () => {
  const h = host({ listeners: [{ pid: 300, command: 'node' }] });
  assert.throws(() => stopIosXcTestRunners(h.run, { udid: UDID, label: 'before-session-5-flow-pass-2', timeoutMs: 3000, kill: h.kill, now: h.now, pause: h.pause }),
    /Port 22087 is still taken .*: 300 node/);
  assert.deepEqual(h.signals, []);
});

test('requires an owned UDID and a safe label', () => {
  const h = host();
  assert.throws(() => stopIosXcTestRunners(h.run, { udid: 'booted', label: 'x', kill: h.kill }), /UDID required/);
  assert.throws(() => stopIosXcTestRunners(h.run, { udid: UDID, label: '../x', kill: h.kill }), /label required/);
});
