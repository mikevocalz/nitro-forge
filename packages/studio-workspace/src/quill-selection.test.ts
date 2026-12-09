import assert from 'node:assert/strict';
import { test } from 'node:test';
import { selectedParagraph, selectedRuns } from './quill-selection.ts';

const state = { blocks: [
  { kind: 'para', inlines: [{ text: '🙂A', style: { bold: true } }, { text: 'B' }] },
  { kind: 'h1', inlines: [{ text: 'Next' }] },
] };
const text = '🙂AB\nNext';
test('selection bridges UTF-16 to engine coordinates and excludes adjacent runs', () => {
  assert.deepEqual(selectedRuns(state, text, { start: 2, end: 3 }), {
    from: { block: 0, offset: 1 }, to: { block: 0, offset: 2 }, runs: [{ bold: true }],
  });
  assert.deepEqual(selectedRuns(state, text, { start: 3, end: 6 }), {
    from: { block: 0, offset: 2 }, to: { block: 1, offset: 1 }, runs: [{}, {}],
  });
});
test('stale text, split surrogates and paragraph breaks cannot apply formatting', () => {
  assert.equal(selectedRuns(state, 'old', { start: 0, end: 1 }), null);
  assert.equal(selectedRuns(state, text, { start: 1, end: 2 }), null);
  assert.equal(selectedRuns(state, text, { start: 4, end: 5 }), null);
});

test('paragraph styling accepts a caret or full paragraph and protects structural blocks', () => {
  assert.deepEqual(selectedParagraph(state, text, { start: 5, end: 5 }), { block: 1, kind: 'h1' });
  assert.deepEqual(selectedParagraph(state, text, { start: 0, end: 5 }), { block: 0, kind: 'para' });
  assert.equal(selectedParagraph(state, text, { start: 0, end: 6 }), null);
  assert.equal(selectedParagraph({ blocks: [{ kind: 'toc', inlines: [] }] }, '', { start: 0, end: 0 }), null);
});
