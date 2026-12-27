import assert from 'node:assert/strict';
import { test } from 'node:test';
import { verifiedReceipt, receiverOrigin, fileUri, personaRequest } from './transfer.ts';
import { poseMatches, CAPTURE_SOURCE } from './steps.ts';

test('a handoff requires an exact, epoch-bound receipt', () => {
  assert.equal(CAPTURE_SOURCE, 'companion_phone');
  const acknowledgement = 'a'.repeat(32);
  assert.equal(verifiedReceipt({ acknowledgement, epoch: 5 }, 5), acknowledgement);
  for (const value of [null, {}, { acknowledgement, epoch: 4 }, { epoch: 5, acknowledgement: '../x' }]) {
    assert.throws(() => verifiedReceipt(value, 5));
  }
});

test('HTTPS origin only, local camera file URI only', () => {
  assert.equal(receiverOrigin('https://host:443/'), 'https://host');
  for (const origin of [undefined, 'http://host', 'https://user@host', 'https://host/path']) {
    assert.equal(receiverOrigin(origin), null);
  }
  assert.equal(fileUri('/capture.jpg'), 'file:///capture.jpg');
  assert.equal(fileUri('file:///capture.jpg'), 'file:///capture.jpg');
  assert.throws(() => fileUri('https://host/path'));
});

test('frontal shots cannot count as turns and unknown yaw needs confirmation', () => {
  assert.equal(poseMatches('front', null), null);
  assert.equal(poseMatches('front', 0), true);
  assert.equal(poseMatches('turn_left', 0), false);
  assert.equal(poseMatches('turn_left', 19), true);
  assert.equal(poseMatches('turn_right', 19), false);
  assert.equal(poseMatches('turn_right', -20), true);
  assert.equal(poseMatches('smile_closed', -20), false);
});

test('save requires explicit server confirmation and discard tolerates an absent draft', async t => {
  const signal = new AbortController().signal;
  const args = ['https://host/personas/id', 'secret', signal];
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({ state: 'review' }));
  await assert.rejects(personaRequest(...args, 'save', {}), /not confirmed/);
  mock.mock.mockImplementation(async () => Response.json({ state: 'saved' }));
  assert.equal(await personaRequest(...args, 'save', {}), 'saved');
  const [url, init] = mock.mock.calls[1].arguments;
  assert.equal(url, args[0] + '/save');
  assert.equal(init.headers.authorization, 'Bearer secret');
  assert.equal(init.signal, signal);
  mock.mock.mockImplementation(async () => new Response(null, { status: 404 }));
  assert.equal(await personaRequest(...args, 'discard'), 'deleted');
  await assert.rejects(personaRequest(...args, 'status'), /404/);
});
