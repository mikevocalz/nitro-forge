import assert from 'node:assert/strict';
import test from 'node:test';
import { byteLength, fromBytes, sentenceAt, sentences } from './sentences.ts';

const read = (text: string) => sentences(text, 'en').map(({ start, end }) => text.slice(start, end));

test('splits sentences and keeps lines apart', () => {
  assert.deepEqual(read('Why share a studio?\nRent is one reason. It is not the best one!  Next'),
    ['Why share a studio?', 'Rent is one reason.', 'It is not the best one!', 'Next']);
  assert.deepEqual(read('  \n—\n***\n'), []);
});

test('starts at the sentence under the caret, or the next one', () => {
  const text = 'One. Two. Three.';
  const spans = sentences(text, 'en');
  assert.equal(sentenceAt(spans, 0), 0);
  assert.equal(sentenceAt(spans, 6), 1);
  assert.equal(sentenceAt(spans, text.length), -1);
});

test('converts to and from the byte positions WordCraft uses', () => {
  const text = 'Ünïcödé café. Next';
  const at = text.indexOf('Next');
  assert.equal(byteLength(text.slice(0, at)), at + 5);
  assert.equal(fromBytes(text, at + 5), at);
});
