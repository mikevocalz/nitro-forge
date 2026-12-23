import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

// These are bounded diagnostics, never a reconnect, restart or action retry.
export function androidTransport(run, { adb, device, prefix, requireOnline }) {
  const options = suffix => ({ optional: true, timeout: 10000, log: prefix + '-' + suffix + '.log' });
  const state = run(adb, ['-s', device, 'get-state'], options('serial-state')).trim();
  run(adb, ['devices', '-l'], options('devices'));
  // No command arguments or environment values: retain process identity only.
  run('ps', ['-eo', 'pid,ppid,etime,comm'], options('host-processes'));
  run(adb, ['-s', device, 'shell', 'ps', '-A'], options('device-processes'));
  run(adb, ['-s', device, 'logcat', '-d', '-t', '200'], options('logcat'));
  if (requireOnline) assert.equal(state, 'device', 'Owned Android serial offline at CLI boundary; no action retry');
  return state;
}

export function observedCommand(command, observe) {
  observe('before', true);
  let failed = false;
  try { return command(); }
  catch (error) { failed = true; throw error; }
  finally {
    try { observe('after', !failed); }
    catch (error) { if (!failed) throw error; }
  }
}

// Run 50070447336 lost transport 2 about 47 seconds after adb root. The
// same serial was online on transport 3 by the next diagnostic. Observe
// one stable minute before installing the app, never repeat a UI action.
export async function waitForAndroidInstallReady(run, { adb, device, now = Date.now, pause = sleep }) {
  const deadline = now() + 180000;
  let transport, since, sequence = 0;
  function remaining(limit) {
    const left = deadline - now();
    if (left <= 0) throw new Error(`Timed out waiting for stable rooted Android transport on ${device}`);
    return Math.min(left, limit);
  }
  for (;;) {
    const probe = (args, label) => run(adb, args, {
      optional: true, timeout: remaining(5000), log: `before-install-${sequence}-${label}.log`,
    }).trim();
    sequence++;
    const row = probe(['devices', '-l'], 'devices').split('\n')
      .map(line => line.trim().split(/\s+/)).find(([serial, state]) => serial === device && state === 'device');
    const id = row?.find(field => /^transport_id:\d+$/.test(field))?.split(':')[1];
    // Pin the probe to this transport so a reconnect cannot satisfy it.
    if (id && probe(['-t', id, 'shell', 'id', '-u'], 'uid') === '0') {
      if (transport !== id) {
        transport = id;
        since = now();
      }
      if (now() < deadline && now() - since >= 60000) return;
    } else transport = undefined;
    await pause(remaining(3000));
  }
}
