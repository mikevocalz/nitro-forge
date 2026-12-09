#!/usr/bin/env node
const assert = require('node:assert/strict');
const { prepareWordCraftWeb } = require('../../packages/quill/embedding/wordcraft-web-assets.cjs');

// Expo also evaluates app config for native prebuilds, typegen and metadata.
function expoServesWeb(args) {
  const [command] = args;
  if (command === 'start' || command === '--web') return !args.includes('--ios') && !args.includes('--android');
  if (command !== 'export') return false;
  const platforms = args.flatMap((arg, index) => {
    if (arg === '--platform' || arg === '-p') return [args[index + 1]];
    return arg.startsWith('--platform=') ? [arg.slice('--platform='.length)] : [];
  });
  return !platforms.length || platforms.includes('web') || platforms.includes('all');
}

module.exports = { prepareWordCraftWeb, expoServesWeb };
if (require.main === module) {
  const [dest, zip, ...extra] = process.argv.slice(2);
  assert.ok(dest && !extra.length, 'Usage: node tooling/upstream/wordcraft-web.cjs <public/engines/wordcraft> [official-release.zip]');
  prepareWordCraftWeb(dest, zip);
}
