#!/usr/bin/env node
// Gate T3 for every Forge app: the launcher label each app actually gets,
// measured by NYC-Tron UI's launcher label check (@nyc-tron/app-identity).
//
// 1. Write one launcher config per app from the resolved Expo config:
//      node tooling/brand/launcher-check.mjs write --out <dir>
//    For each app (and each FORGE_BRAND of apps/example) it runs
//    `expo config --type introspect --json`, so the labels come from the mod
//    results the native projects are generated from: CFBundleDisplayName from
//    the Info.plist and app_name from Android strings.xml, not from the
//    manifest. Tron's check reads an Expo config and takes the Android label
//    from `name`, so the file it gets carries app_name there.
//
// 2. Run Tron's check on those files with --json, then require that the
//    measured targets passed:
//      nyc-tron-launcher-check <dir>/*.json --json > result.json
//      node tooling/brand/launcher-check.mjs verify result.json \
//        --require ios-home,ipados-home,android-launcher3
//    A required target that is NOT RUN (Apple targets off macOS), overflows
//    or fails is a failure; so is any identity problem Tron reports.

import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/** Apps and the FORGE_BRAND each is resolved with (null: its own manifest). */
export const APPS = [
  ...['suite', 'prism', 'quill', 'tally', 'pitch', 'folio', 'splice', 'cadence'].map(brand => ({ app: 'apps/example', brand })),
  { app: 'apps/forge-audio-lab', brand: null },
  { app: 'apps/forge-media-lab', brand: null },
  { app: 'examples/native-cadence', brand: null },
];

/** The config Tron's check reads, built from `expo config --type introspect` output. */
export function launcherConfig(introspected) {
  const mods = introspected._internal?.modResults ?? {};
  const strings = mods.android?.strings?.resources?.string ?? [];
  const appName = strings.find(s => s?.$?.name === 'app_name')?._;
  const plist = mods.ios?.infoPlist ?? introspected.ios?.infoPlist ?? {};
  const platforms = (introspected.platforms ?? ['ios', 'android']).filter(p => p === 'ios' || p === 'android');
  return {
    expo: {
      // Expo writes `name` to app_name unless a plugin changes it; the brand plugin does.
      name: appName ?? introspected.name,
      platforms,
      ios: { infoPlist: { CFBundleDisplayName: plist.CFBundleDisplayName ?? introspected.name } },
      extra: { appIdentity: introspected.extra?.appIdentity },
    },
  };
}

/** Failures in Tron's --json result, given the targets that must be measured. */
export function verifyResult(result, required) {
  const failures = [];
  for (const p of result.problems ?? []) failures.push(`identity: ${p}`);
  for (const target of required) {
    const rows = (result.rows ?? []).filter(r => r.target === target);
    if (!rows.length) failures.push(`${target}: no rows; the check did not reach it`);
    for (const r of rows) if (r.status !== 'PASS') failures.push(`${target} "${r.label}" (${r.source}): ${r.status}${r.reason ? ` (${r.reason})` : ''}${r.overflow ? `, over by ${r.overflow} ${r.unit}` : ''}`);
  }
  for (const r of result.rows ?? []) if (r.status === 'OVERFLOW' || r.status === 'FAIL') if (!required.includes(r.target)) failures.push(`${r.target} "${r.label}" (${r.source}): ${r.status}`);
  return failures;
}

async function main() {
  const [mode, ...rest] = process.argv.slice(2);
  const { values, positionals } = parseArgs({ args: rest, allowPositionals: true, options: { out: { type: 'string' }, require: { type: 'string', default: 'ios-home,ipados-home,android-launcher3' } } });
  if (mode === 'write') {
    if (!values.out) throw new Error('write needs --out <dir>');
    const out = resolve(values.out);
    mkdirSync(out, { recursive: true });
    for (const { app, brand } of APPS) {
      const env = { ...process.env, CI: '1', EXPO_NO_TELEMETRY: '1' };
      if (brand) env.FORGE_BRAND = brand;
      const json = execFileSync('pnpm', ['exec', 'expo', 'config', '--type', 'introspect', '--json'], { cwd: join(root, app), env, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'inherit'] });
      const config = launcherConfig(JSON.parse(json));
      const file = join(out, `${brand ?? app.split('/').pop()}.json`);
      writeFileSync(file, JSON.stringify(config, null, 2) + '\n');
      console.log(`${app}${brand ? ` (FORGE_BRAND=${brand})` : ''}: iOS "${config.expo.ios.infoPlist.CFBundleDisplayName}", Android "${config.expo.name}" -> ${file}`);
    }
    return;
  }
  if (mode === 'verify') {
    const [file] = positionals;
    if (!file) throw new Error('verify needs the result file from nyc-tron-launcher-check --json');
    const result = JSON.parse(readFileSync(file, 'utf8'));
    for (const r of result.rows ?? []) console.log(`${r.status.padEnd(8)} ${r.target.padEnd(22)} "${r.label}"${r.width !== undefined ? ` ${r.width} of ${r.box} ${r.unit}` : ''}${r.reason ? ` (${r.reason})` : ''}`);
    const failures = verifyResult(result, values.require.split(',').filter(Boolean));
    for (const f of failures) console.log(`FAIL ${f}`);
    if (failures.length) process.exit(1);
    console.log('Every required launcher target measured every Forge label inside its box.');
    return;
  }
  throw new Error('usage: launcher-check.mjs write --out <dir> | verify <result.json> [--require ids]');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
