import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { URL } from 'node:url';

test('switching between suite and Quill isolates cached Expo manifests', () => {
  const buildEnv = { ...process.env };
  delete buildEnv.FORGE_BRAND_FILE;
  const cacheKey = (brand: string) => execFileSync(process.execPath, ['-p', 'require("./metro.config.cjs").cacheVersion'], {
    cwd: new URL('../../', import.meta.url), env: { ...buildEnv, FORGE_BRAND: brand }, encoding: 'utf8',
  }).trim();
  const quill = cacheKey('quill');
  assert.notEqual(quill, cacheKey('suite'));
  assert.equal(quill, cacheKey('quill'));
});
