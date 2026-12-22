import assert from 'node:assert/strict';
import test from 'node:test';
import { openMotionInSplice, videoHash } from './video-routes.ts';

test('old browser Motion links select the unified Splice timeline exactly once', () => {
  const route = videoHash('#/apps/motion');
  assert.equal(route, '#/apps/splice?workspace=motion');
  assert.equal(videoHash(route), route);
  assert.equal(openMotionInSplice('web', undefined, 'motion'), true);
  assert.equal(openMotionInSplice('web', undefined, 'splice'), false);
});

test('standalone, native and document links keep their original engine', () => {
  for (const platform of ['android', 'ios']) assert.equal(openMotionInSplice(platform, undefined, 'motion'), false);
  assert.equal(openMotionInSplice('web', 'motion', 'motion'), false);
  assert.equal(openMotionInSplice('web', undefined, 'motion', 'nfd'), false);
  assert.equal(videoHash('#/apps/motion?mode=nfd'), '#/apps/motion/nfd');
  for (const hash of ['#/apps/motion/nfd', '#/apps/splice/nfd', '#/apps/splice', '#/apps/folio', '#/']) {
    assert.equal(videoHash(hash), hash);
  }
});
