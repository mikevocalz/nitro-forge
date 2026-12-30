import assert from 'node:assert/strict';
import test from 'node:test';
import { scopeCss, scopeSelector } from './scope-css.mjs';

test('page-level selectors move to the studio element', () => {
  assert.equal(scopeSelector('html'), ':where(.forge-studio)');
  assert.equal(scopeSelector(':root'), ':where(.forge-studio)');
  assert.equal(scopeSelector('button'), ':where(.forge-studio) button');
  assert.equal(scopeSelector('.forge-studio .nf-desk'), '.forge-studio .nf-desk');
});

test('keyframe steps stay as they are and layered rules are scoped', () => {
  const css = scopeCss('@keyframes a{from{top:0}to{top:1px}}@layer utilities{.flex{display:flex!important}}');
  assert.match(css, /@keyframes a\{from\{top:0\}to\{top:1px\}\}/);
  assert.match(css, /:where\(\.forge-studio\) \.flex\{/);
});
