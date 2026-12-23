import assert from 'node:assert/strict';
import test from 'node:test';
import { APP_MARKS } from './app-manifest.ts';
import { workspaceThemes } from './theme.ts';
// @ts-expect-error The brand tooling is untyped JavaScript.
import { FAMILY, adaptiveForeground } from '../../../tooling/brand/icon-family.mjs';

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

test('in-app marks match the launcher icon family', () => {
  for (const [id, mark] of Object.entries(APP_MARKS)) {
    assert.equal(mark.colour, FAMILY[id].colour, id);
    assert.ok(adaptiveForeground(id).includes(mark.glyph), id + ' glyph drifted from icon-family.mjs');
  }
});

test('studio accents are readable on the chrome', () => {
  for (const [id, mark] of Object.entries(APP_MARKS))
    for (const ground of ['#28292D', '#303136', '#202125', workspaceThemes.dark.base])
      assert.ok(contrast(mark.accent, ground) >= 4.5, `${id} on ${ground}: ${contrast(mark.accent, ground).toFixed(2)}`);
});
