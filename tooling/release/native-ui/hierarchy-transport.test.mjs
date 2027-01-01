import assert from 'node:assert/strict';
import test from 'node:test';
import { captureHierarchy } from './hierarchy-transport.mjs';
import { parseHierarchy, requireSemanticLabels } from './ui-evidence.mjs';

test('collects a complete tree even when the CLI hangs after printing it', async () => {
  const tree = { attributes: { accessibilityText: 'Forge clean consumer' }, children: [] };
  const code = 'process.stdout.write(' + JSON.stringify(JSON.stringify(tree)) + '); setInterval(() => {}, 1000)';
  const result = await captureHierarchy(process.execPath, ['-e', code], { timeout: 5000 });
  requireSemanticLabels(parseHierarchy(result.stdout), ['Forge clean consumer']);
});
test('rejects truncated or absent evidence and a nonzero exit', async () => {
  await assert.rejects(captureHierarchy(process.execPath, ['-e', 'process.stdout.write("{bad")'], { timeout: 5000 }), /before a complete tree/);
  await assert.rejects(captureHierarchy(process.execPath, ['-e', 'process.exit(2)'], { timeout: 5000 }), /exit 2/);
  await assert.rejects(captureHierarchy(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { timeout: 100 }), /timed out/);
});
