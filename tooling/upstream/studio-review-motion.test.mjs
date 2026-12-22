import test from 'node:test';
import assert from 'node:assert/strict';
import { studioReview } from './studio-review.mjs';

function queue(target, title) {
  return { target, commits: [{ id: title, title, kind: 'other' }],
    newSinceObservation: [title], repository: 'storytold/anicraft' };
}

test('AniCraft Motion work is reviewed as part of Splice', () => {
  const rows = studioReview({ anicraft: {
    target: 'Motion',
    commits: [
      { id: 'motion-a', title: 'restore animation keyframes', kind: 'fix' },
      { id: 'motion-b', title: 'Merge branch', kind: 'other' },
    ],
    newSinceObservation: ['motion-a'], repository: 'storytold/anicraft',
  } });

  assert.deepEqual(rows.map(row => row.id), ['motion-a', 'motion-b']);
  assert.ok(rows.every(row => row.studio === 'Splice' && row.source === 'anicraft'));
  assert.equal(rows[0].area, 'Recovery and file integrity');
});

test('recovery matching recognizes hangs without treating changes as hangs', () => {
  for (const title of ['export hangs', 'hanging during export', 'editor hung'])
    assert.equal(studioReview({ anicraft: queue('Motion', title) })[0].area,
      'Recovery and file integrity');
  for (const title of ['change selection', 'changed keyframes'])
    assert.notEqual(studioReview({ anicraft: queue('Motion', title) })[0].area,
      'Recovery and file integrity');
});
