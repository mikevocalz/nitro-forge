import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { checkIosBootStatusFile, iosRuntimeIdentity } from './proof.mjs';

// bootstatus may report "already booted" while CoreSimulator is tearing
// down the device. Only recover before install, on the same owned UDID.
export async function waitForIosInstallReady(run, { identity, output, now = Date.now, pause = sleep }) {
  const { udid, runtimeIdentifier } = identity;
  let deadline = now() + 420000;
  let sequence = 0, recovered = false, state;
  function remaining(limit) {
    const left = deadline - now();
    if (left <= 0) throw new Error(`Timed out waiting for iOS install readiness on ${udid} (last state: ${state})`);
    return Math.min(limit, left);
  }
  function boot(log) {
    // Start and monitor in one operation to observe migration from the outset.
    run('xcrun', ['simctl', 'bootstatus', udid, '-b'], { log, timeout: remaining(420000) });
    checkIosBootStatusFile(resolve(output, log));
  }
  function currentState() {
    let raw;
    try {
      raw = run('xcrun', ['simctl', 'list', 'devices', '--json'],
        { log: `before-install-${++sequence}-devices.log`, timeout: remaining(90000) });
    } catch (error) {
      // A timed-out observation says nothing about device state. Discard it
      // and require another full identity and service check before install.
      if (error.cause?.code === 'ETIMEDOUT') return 'Inventory timeout';
      throw error;
    }
    const inventory = JSON.parse(raw);
    assert.deepEqual(iosRuntimeIdentity(inventory, udid), identity, 'Created iOS simulator identity changed');
    return inventory.devices[runtimeIdentifier].find(device => device.udid === udid).state;
  }
  boot('simulator-bootstatus.log');
  // On the 7 GiB Xcode runner, even ps timed out after migration and the
  // device answered again 451 s later. Give post-boot checks their own
  // bounded window. A recovery boot must fit inside this same window.
  deadline = now() + 540000;
  for (;;) {
    state = currentState();
    if (state === 'Shutdown') {
      assert.ok(!recovered, 'Owned simulator shut down twice before install');
      recovered = true;
      boot('simulator-recovery-bootstatus.log');
      continue;
    }
    if (state === 'Booted') {
      const probe = (args, name) => run('xcrun', ['simctl', ...args],
        { optional: true, log: `before-install-${sequence}-${name}.log`, timeout: remaining(30000) }).trim();
      // Check both the guest and its app registry, then recheck the state
      // immediately before handing control to the one install command.
      if (probe(['spawn', udid, 'launchctl', 'list'], 'device-services') && probe(['listapps', udid], 'apps')) {
        state = currentState();
        if (state === 'Booted') return;
      }
    }
    await pause(remaining(3000));
  }
}
