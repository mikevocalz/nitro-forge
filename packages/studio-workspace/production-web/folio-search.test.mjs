import assert from 'node:assert/strict';
import test from 'node:test';
import { searchKey } from './folio-search.ts';

test('Folio Find matches full-width digits and adjacent typographic dashes', () => {
  for (const dash of '‐‑‒–—−﹣－') {
    assert.equal(searchKey(' ID   ３' + dash + '２' + dash + '８ '), 'id 3-2-8');
  }
  assert.notEqual(searchKey('３ － ２'), '3-2');
  assert.notEqual(searchKey('left–right'), 'left-right');
  assert.notEqual(searchKey('−１２'), '-12');
});
