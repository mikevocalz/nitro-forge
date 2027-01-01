// Maestro 2.12.1 iOS driver lifecycle, read from its bytecode
// (xcuitest/installer/LocalXCTestInstaller, util/XCRunnerCLIUtils):
// - start() reuses any runner that answers on 127.0.0.1:22087/status, even
//   one a previous CLI session left behind ("UI Test runner already running").
// - close() only uninstalls the runner when reinstallDriver is true, and
//   uninstall() only kills it if the channel is still alive. With
//   --no-reinstall-driver the runner is never stopped, so its
//   `xcodebuild test-without-building -destination id=<udid>` process and the
//   runner app outlive every session and the next session drives a runner
//   whose parent JVM is gone.
// Each Maestro session here must start its own runner, so stop every runner
// for the owned simulator before a session and after it, and prove the port
// is free before handing over. The flows and their checks are unchanged.

export const RUNNER_BUNDLE_ID = 'dev.mobile.maestro-driver-iosUITests.xctrunner';
export const RUNNER_PORT = 22087;
const UDID = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/i;

function requireUdid(udid) {
  if (typeof udid !== 'string' || !UDID.test(udid)) throw new Error('Owned iOS simulator UDID required');
  return udid;
}

/** Host processes that belong to a Maestro XCTest runner on this simulator only. */
export function runnerProcesses(psOutput, udid) {
  requireUdid(udid);
  const found = [];
  for (const line of psOutput.split(/\r?\n/)) {
    const match = /^\s*(\d+)\s+(\d+)\s+(.+?)\s*$/.exec(line);
    if (!match) continue;
    const [, pid, ppid, command] = match;
    const xcodebuild = /(?:^|\/)xcodebuild\s/.test(command) && /\stest-without-building(?:\s|$)/.test(command) &&
      command.includes(`id=${udid}`);
    // Simulator apps run as host processes from the device's own data volume.
    const runnerApp = command.includes('maestro-driver-iosUITests-Runner') && command.includes(`/Devices/${udid}/`);
    if (xcodebuild || runnerApp) found.push({ pid: Number(pid), ppid: Number(ppid), kind: xcodebuild ? 'xcodebuild' : 'runner-app', command });
  }
  return found;
}

/** `lsof +c0 -nP -iTCP:<port> -sTCP:LISTEN -Fpc` output: one record per listening process. */
export function portListeners(lsofOutput) {
  const listeners = [];
  let current;
  for (const line of lsofOutput.split(/\r?\n/)) {
    if (line.startsWith('p') && /^p\d+$/.test(line)) listeners.push(current = { pid: Number(line.slice(1)), command: '' });
    else if (line.startsWith('c') && current) current.command = line.slice(1);
  }
  return listeners;
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
function defaultKill(pid, signal) {
  try { process.kill(pid, signal); return true; } catch (error) {
    if (error.code === 'ESRCH') return false;
    throw error;
  }
}

/**
 * Stop every Maestro XCTest runner for `udid` and wait, within `timeoutMs`,
 * until none is left and nothing listens on the driver port. Throws when the
 * runner survives SIGKILL or the port stays taken, so a session never starts
 * against a stale runner.
 */
export function stopIosXcTestRunners(run, { udid, label, timeoutMs = 30000, kill = defaultKill, now = Date.now, pause = sleepSync } = {}) {
  requireUdid(udid);
  if (typeof label !== 'string' || !/^[A-Za-z0-9_-]+$/.test(label)) throw new Error('Runner cleanup label required');
  const deadline = now() + timeoutMs;
  const record = { label, udid, port: RUNNER_PORT, found: [], signalled: [], killed: [], listeners: [] };
  const processes = () => runnerProcesses(run('ps', ['-axww', '-o', 'pid=,ppid=,command='], { timeout: 10000 }), udid);
  const listeners = () => portListeners(run('lsof', ['+c0', '-nP', `-iTCP:${RUNNER_PORT}`, '-sTCP:LISTEN', '-Fpc'], { optional: true, timeout: 10000 }));
  const alive = pids => processes().filter(item => pids.includes(item.pid));
  function waitGone(pids, until) {
    let left = alive(pids);
    while (left.length && now() < until) { pause(500); left = alive(pids); }
    return left;
  }

  record.found = processes();
  // Ask the simulator first so the runner app closes its socket cleanly.
  run('xcrun', ['simctl', 'terminate', udid, RUNNER_BUNDLE_ID], { optional: true, timeout: 30000 });
  for (const item of record.found) if (kill(item.pid, 'SIGTERM')) record.signalled.push(item.pid);
  const pids = record.found.map(item => item.pid);
  let survivors = waitGone(pids, Math.min(deadline, now() + Math.max(1000, timeoutMs / 2)));
  for (const item of survivors) if (kill(item.pid, 'SIGKILL')) record.killed.push(item.pid);
  survivors = waitGone(pids, deadline);
  if (survivors.length) {
    throw new Error(`Maestro XCTest runner for ${udid} survived SIGKILL (${label}): ` +
      survivors.map(item => `${item.pid} ${item.command}`).join('; '));
  }

  let held = listeners();
  while (held.length && now() < deadline) {
    // Only a Maestro runner may be stopped here; anything else is reported.
    for (const item of held) {
      if (/maestro-driver|xctrunner/i.test(item.command) && kill(item.pid, 'SIGKILL')) record.killed.push(item.pid);
    }
    pause(500);
    held = listeners();
  }
  record.listeners = held;
  if (held.length) {
    throw new Error(`Port ${RUNNER_PORT} is still taken before a fresh Maestro session (${label}): ` +
      held.map(item => `${item.pid} ${item.command}`).join('; '));
  }
  return record;
}
