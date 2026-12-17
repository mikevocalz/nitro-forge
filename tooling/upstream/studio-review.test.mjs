import test from 'node:test';
import assert from 'node:assert/strict';
import { studioReview } from './studio-review.mjs';

test('new direct work and older regressions stay visible and license routes survive sorting', () => {
  const commits = [
    { id: 'a', title: 'Merge branch', kind: 'other' },
    { id: 'b', title: 'avoid lost edits', kind: 'fix' },
    { id: 'c', title: 'track offset', kind: 'other' },
  ];
  const q = { target: 'Splice · Opt-in AGPL components only', commits,
    newSinceObservation: ['c'], repository: 'bearcraft-studios/capcraft-android' };
  const rows = studioReview({ 'capcraft-android': q, quill: { ...q, target: 'Quill' } });
  assert.deepEqual(rows.map(r => r.id), ['c', 'b', 'a']);
  assert.equal(rows[0].area, 'Playback and timing');
  assert.equal(rows[1].area, 'Recovery and file integrity');
  assert.equal(rows[2].area, 'General review');
  assert.ok(rows.every(r => r.scope === q.target && r.source === 'capcraft-android'));
  assert.equal(commits[0].id, 'a');
});
