#!/usr/bin/env node
// Prints the gate F7 ("Platform evidence") re-run list for one candidate commit.
// It reads .github/workflows only and changes nothing: no network, no dispatch.
// Each printed `gh workflow run` line is for a person to run. The push entries
// run by themselves when the candidate merges to master; check them, and use
// the dispatch fallback only where one is printed.
//
//   node tooling/release/dispatch-f7-receipts.mjs [--ref master] [--sha <full sha>] [--json]
//
// Exit 1 when a listed workflow is missing or has lost the trigger this list
// relies on, so the list cannot silently go stale.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * Workflows whose runs are F7 receipts, the surfaces each covers, and how the
 * receipt is produced: `push` runs on every push to master, `dispatch` needs
 * workflow_dispatch. Recorded at 680346e in
 * docs/release/evidence/2026-11-29-680346e-f7-emulator/README.md.
 */
export const F7_RECEIPTS = [
  { workflow: 'ci.yml', mode: 'push', surfaces: ['rust-engines', 'rust-c-abi', 'web'], proves: 'cargo test --locked --workspace (nf-sys included); every package typecheck and test' },
  { workflow: 'studio-layout-ci.yml', mode: 'push', surfaces: ['rust-engines', 'ios', 'android', 'web'], proves: 'Rust session contracts; Expo Metro export for ios, android and web; studio-preview Chromium integration' },
  { workflow: 'editor-controls-browser.yml', mode: 'push', surfaces: ['web'], proves: 'editor-controls rendered acceptance in Chromium' },
  { workflow: 'adaptive-layout.yml', mode: 'push', surfaces: ['web'], proves: 'adaptive layout fold geometry (pure TypeScript)' },
  { workflow: 'completion-plan.yml', mode: 'dispatch', surfaces: ['ledger'], proves: 'completion ledger and Tron component program checks (push is path-filtered)' },
  { workflow: 'v1-readiness.yml', mode: 'dispatch', surfaces: ['ledger'], proves: 'validate-v1, v1 component scope derivation and radius checks' },
  { workflow: 'forge-clean-consumer.yml', mode: 'dispatch', surfaces: ['ios', 'android'], proves: 'clean tarball consumer: Release compile, then Maestro OS touches across all 7 studios on an iOS simulator and an Android emulator' },
  { workflow: 'cadence-native-consumer.yml', mode: 'dispatch', surfaces: ['ios', 'android'], proves: 'Expo 58 native consumer compile for iOS Simulator and Android' },
  { workflow: 'ignition-v1-integration.yml', mode: 'dispatch', surfaces: ['rust-c-abi'], proves: 'nf_v1.h headers, nf-sys tests and the C++ session linked to Rust' },
  { workflow: 'app-identity.yml', mode: 'dispatch', surfaces: ['ios', 'android'], proves: 'rebranded iOS simulator and Android builds' },
  { workflow: 'audio-sdk58-native-build.yml', mode: 'dispatch', surfaces: ['ios', 'android'], proves: 'audio lab native builds' },
  { workflow: 'media-ui-cross-platform.yml', mode: 'dispatch', surfaces: ['web'], proves: 'media-ui TypeScript and contract tests on ubuntu, macos and windows hosts' },
  { workflow: 'audio-ui-cross-platform.yml', mode: 'dispatch', surfaces: ['web'], proves: 'audio-ui TypeScript, lifecycle contracts and web bundle on ubuntu, macos and windows hosts' },
];

const FULL_SHA = /^[0-9a-f]{40}$/;
// A branch or tag name: no spaces or shell metacharacters, since it is printed into commands.
const REF = /^[A-Za-z0-9._/-]+$/;

/** Top-level triggers of a workflow, read from its `on:` block. */
export function triggers(text) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex(line => /^(on|"on"|'on'):\s*$/.test(line));
  if (start === -1) {
    const inline = lines.find(line => /^(on|"on"|'on'):\s*\S/.test(line));
    if (!inline) return { dispatch: false, pushMaster: false };
    const value = inline.replace(/^[^:]+:\s*/, '');
    // `on: [push, ...]` with no branch filter runs on every branch, master included.
    return { dispatch: /\bworkflow_dispatch\b/.test(value), pushMaster: /\bpush\b/.test(value) };
  }
  const block = [];
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) break;
    block.push(line);
  }
  const keys = block.filter(line => /^  [A-Za-z_]+:/.test(line)).map(line => line.trim().replace(/:.*$/, ''));
  const pushAt = block.findIndex(line => /^  push:/.test(line));
  let pushMaster = false;
  if (pushAt !== -1) {
    const body = [];
    for (const line of block.slice(pushAt + 1)) {
      if (/^  \S/.test(line)) break;
      body.push(line);
    }
    // Only the `branches:` filter counts; `branches-ignore` or `paths` items naming master do not.
    const at = body.findIndex(line => /^\s+branches:/.test(line));
    if (at === -1) pushMaster = !body.some(line => /^\s+branches-ignore:/.test(line));
    else if (/branches:\s*\[.*\bmaster\b.*\]/.test(body[at])) pushMaster = true;
    else {
      const indent = body[at].search(/\S/);
      for (const line of body.slice(at + 1)) {
        if (line.trim() === '') continue;
        if (line.search(/\S/) <= indent) break;
        if (/^\s+-\s*['"]?master['"]?\s*$/.test(line)) pushMaster = true;
      }
    }
  }
  return { dispatch: keys.includes('workflow_dispatch'), pushMaster };
}

/** The re-run plan for one ref. Each entry says what to run or check, and any problem. */
export function plan({ ref = 'master', sha = null, rootDir = root, receipts = F7_RECEIPTS } = {}) {
  if (!REF.test(ref)) throw new Error('--ref must be a branch or tag name');
  if (sha !== null && !FULL_SHA.test(sha)) throw new Error('--sha must be a full 40-character commit');
  const commit = sha ?? '<candidate sha>';
  return receipts.map(entry => {
    const path = join(rootDir, '.github/workflows', entry.workflow);
    const problems = [];
    let found = { dispatch: false, pushMaster: false };
    if (!existsSync(path)) problems.push('workflow file is missing');
    else found = triggers(readFileSync(path, 'utf8'));
    if (entry.mode === 'dispatch' && !found.dispatch) problems.push('has no workflow_dispatch trigger');
    if (entry.mode === 'push' && !found.pushMaster) problems.push('no longer runs on push to master');
    const check = `gh run list --workflow ${entry.workflow} --commit ${commit} --json databaseId,event,conclusion,url`;
    const dispatch = found.dispatch ? `gh workflow run ${entry.workflow} --ref ${ref}` : null;
    return { ...entry, dispatchable: found.dispatch, runsOnPush: found.pushMaster, check, dispatch, problems };
  });
}

function format(entries, { ref, sha }) {
  const out = [`F7 platform receipts for ref ${ref}${sha ? ' at ' + sha : ''}`, ''];
  out.push('Dispatch (once each, after the candidate is on ' + ref + '):');
  for (const entry of entries.filter(item => item.mode === 'dispatch')) out.push('  ' + (entry.dispatch ?? '# cannot dispatch ' + entry.workflow));
  out.push('', 'Runs on push to master; confirm a run exists at the candidate:');
  for (const entry of entries.filter(item => item.mode === 'push')) {
    out.push('  ' + entry.check);
    out.push(entry.dispatch ? '    fallback: ' + entry.dispatch : '    no workflow_dispatch: re-run only by a new push or by rerunning the push run');
  }
  out.push('', 'Then check each run at the candidate:');
  for (const entry of entries.filter(item => item.mode === 'dispatch')) out.push('  ' + entry.check);
  const problems = entries.flatMap(entry => entry.problems.map(problem => entry.workflow + ': ' + problem));
  if (problems.length) out.push('', ...problems.map(problem => 'error: ' + problem));
  out.push('', 'Physical iOS and Android devices are not in CI and stay NOT RUN.');
  return out.join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const options = { ref: 'master', sha: null, json: false };
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--json') options.json = true;
    else if ((args[i] === '--ref' || args[i] === '--sha') && args[i + 1]) options[args[i].slice(2)] = args[++i];
    else {
      console.error('usage: node tooling/release/dispatch-f7-receipts.mjs [--ref <branch>] [--sha <full sha>] [--json]');
      process.exit(2);
    }
  }
  let entries;
  try {
    entries = plan(options);
  } catch (error) {
    console.error('error: ' + error.message);
    process.exit(2);
  }
  console.log(options.json ? JSON.stringify(entries, null, 2) : format(entries, options));
  process.exit(entries.some(entry => entry.problems.length) ? 1 : 0);
}
