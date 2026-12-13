import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { waitForIosInstallReady } from './ios-readiness.mjs';
import { iosRuntimeIdentity } from './proof.mjs';

function simulator(t, { states = [], services = [], apps = [], bootErrors = [], bootMs = 0 } = {}) {
  const output = mkdtempSync(resolve(tmpdir(), 'forge-readiness-'));
  t.after(() => rmSync(output, { recursive: true, force: true }));
  const device = { udid: '11111111-2222-3333-4444-555555555555', name: 'Forge F6 test',
    deviceTypeIdentifier: 'com.apple.CoreSimulator.SimDeviceType.iPhone-18-Pro', isAvailable: true };
  const inventory = { devices: { 'com.apple.CoreSimulator.SimRuntime.iOS-27-2': [device] } };
  const identity = iosRuntimeIdentity(inventory, device.udid);
  const commands = [], logs = new Set();
  let elapsed = 0;
  function run(file, [tool, command, ...args], { optional, log, timeout }) {
    assert.equal(file, 'xcrun');
    assert.equal(tool, 'simctl');
    assert.ok(timeout > 0);
    assert.ok(!logs.has(log), 'Every observation must retain its own evidence');
    logs.add(log);
    commands.push(command);
    if (command === 'list') {
      assert.deepEqual(args, ['devices', '--json']);
      const state = states.shift() ?? 'Booted';
      if (state instanceof Error) {
        elapsed += timeout;
        throw state;
      }
      device.state = state;
      return JSON.stringify(inventory);
    }
    assert.equal(args[0], identity.udid);
    if (command === 'bootstatus') {
      assert.deepEqual(args, [identity.udid, '-b']);
      elapsed += bootMs;
      const status = 'Device already booted, nothing to do.\n';
      writeFileSync(resolve(output, log), status + (bootErrors.shift() ?? ''));
      return status;
    }
    assert.equal(optional, true);
    if (command === 'spawn') {
      assert.deepEqual(args, [identity.udid, 'launchctl', 'list']);
      return services.shift() ?? 'PID Status Label\n';
    }
    assert.equal(command, 'listapps');
    return apps.shift() ?? '{ "com.apple.Preferences" = {}; }';
  }
  return { commands, device, elapsed: () => elapsed, ready: () => waitForIosInstallReady(run,
    { identity, output, now: () => elapsed, pause: ms => { elapsed += ms; } }) };
}

const inventoryFailure = code => new Error('xcrun failed', { cause: Object.assign(new Error(), { code }) });

test('a slow first boot does not consume the bounded inventory recovery window', async t => {
  const sim = simulator(t, { bootMs: 96000, states: Array(5).fill(inventoryFailure('ETIMEDOUT')) });
  await sim.ready();
  assert.equal(sim.elapsed(), 96000 + 5 * (90000 + 3000));
  assert.deepEqual(sim.commands, ['bootstatus', ...Array(6).fill('list'), 'spawn', 'listapps', 'list']);
});

test('a timeout after probing the registry invalidates both prior probes', async t => {
  const sim = simulator(t, { states: ['Booted', inventoryFailure('ETIMEDOUT')] });
  await sim.ready();
  assert.deepEqual(sim.commands, ['bootstatus', 'list', 'spawn', 'listapps', 'list',
    'list', 'spawn', 'listapps', 'list']);
});

test('an unavailable inventory cannot admit a simulator or extend the post-boot deadline', async t => {
  const stuck = simulator(t, { states: Array(10).fill(inventoryFailure('ETIMEDOUT')) });
  await assert.rejects(stuck.ready(), /Timed out.*Inventory timeout/);
  assert.equal(stuck.elapsed(), 540000);
  assert.deepEqual(stuck.commands, ['bootstatus', ...Array(6).fill('list')]);
  const fatal = inventoryFailure('ENOENT');
  const missing = simulator(t, { states: [fatal] });
  await assert.rejects(missing.ready(), error => error === fatal);
  assert.deepEqual(missing.commands, ['bootstatus', 'list']);
});

test('a stale already-booted response and service timeout cannot admit a shutting-down device', async t => {
  const sim = simulator(t, { states: ['Booted', 'Shutting Down', 'Shutdown', 'Booting', 'Booted', 'Booted'], services: [''] });
  await sim.ready();
  assert.deepEqual(sim.commands, ['bootstatus', 'list', 'spawn', 'list', 'list', 'bootstatus', 'list', 'list', 'spawn', 'listapps', 'list']);
});

test('requires a responsive app registry and a fresh Booted observation after probing it', async t => {
  const sim = simulator(t, { states: ['Booted', 'Booted', 'Shutting Down', 'Shutdown'], apps: [''] });
  await sim.ready();
  assert.deepEqual(sim.commands, ['bootstatus', 'list', 'spawn', 'listapps', 'list', 'spawn', 'listapps',
    'list', 'list', 'bootstatus', 'list', 'spawn', 'listapps', 'list']);
});

test('never boots twice after an unexpected shutdown or waits indefinitely for a transition', async t => {
  const repeated = simulator(t, { states: ['Shutdown', 'Shutdown'] });
  await assert.rejects(repeated.ready(), /shut down twice/);
  assert.deepEqual(repeated.commands, ['bootstatus', 'list', 'bootstatus', 'list']);
  const stuck = simulator(t, { states: Array(200).fill('Shutting Down') });
  await assert.rejects(stuck.ready(), /Timed out.*Shutting Down/);
  assert.ok(stuck.commands.slice(1).every(command => command === 'list'));
});

test('a changed device or migration failure on either boot blocks installation', async t => {
  const changed = simulator(t);
  changed.device.name = 'Unrelated simulator';
  await assert.rejects(changed.ready(), /identity changed/);
  assert.deepEqual(changed.commands, ['bootstatus', 'list']);
  for (const bootErrors of [['Data Migration Failed'], ['', 'Data Migration Failed']]) {
    const sim = simulator(t, { states: ['Shutdown'], bootErrors });
    await assert.rejects(sim.ready(), /failed boot\/migration/);
    assert.equal(sim.commands.at(-1), 'bootstatus');
  }
});
