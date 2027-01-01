import { spawn } from 'node:child_process';
import { parseHierarchy } from './ui-evidence.mjs';

// Maestro can print a complete iOS accessibility tree and then hang while
// shutting down its XCTest runner. Stop the CLI only after parsing the entire
// tree. Callers still validate the required labels and geometry on that tree.
export function captureHierarchy(file, args, { env = process.env, timeout = 240000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '', finishing = false;
    const timer = setTimeout(() => finish(new Error('Native accessibility hierarchy timed out')), timeout);
    function finish(error) {
      if (finishing) return;
      finishing = true;
      clearTimeout(timer);
      const done = () => error ? reject(error) : resolve({ stdout, stderr });
      if (child.exitCode !== null || child.signalCode !== null || !child.pid) { done(); return; }
      child.once('close', done);
      child.kill('SIGTERM');
      // A descendant may keep a pipe open after the CLI exits.
      child.stdout.destroy();
      child.stderr.destroy();
      const kill = setTimeout(() => child.kill('SIGKILL'), 2000);
      kill.unref();
      child.once('close', () => clearTimeout(kill));
    }
    child.on('error', error => finish(error));
    child.on('close', code => {
      if (!finishing) finish(new Error(`Native hierarchy exited before a complete tree (exit ${code}): ${stderr.slice(-1000)}`));
    });
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-1024 * 1024); });
    child.stdout.on('data', chunk => {
      stdout += chunk;
      if (stdout.length > 32 * 1024 * 1024) { finish(new Error('Native hierarchy exceeded output limit')); return; }
      if (!stdout.trimEnd().endsWith('}')) return;
      try { parseHierarchy(stdout); } catch { return; }
      finish();
    });
  });
}
