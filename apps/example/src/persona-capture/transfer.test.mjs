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

test('upload sends the accepted photos in order and omits absent cancellation signals', async t => {
  const { buildTransferManifest, uploadCaptureBundle } = await import('./transfer.ts');
  const samples = ['front', 'turn_left', 'turn_right'].map(stepId => ({
    stepId, filePath: '/tmp/' + stepId + '.jpg',
  }));
  const manifest = buildTransferManifest(42, samples);
  const entries = [];
  const original = globalThis.FormData;
  t.after(() => { globalThis.FormData = original; });
  globalThis.FormData = class {
    append(key, value) { entries.push([key, value]); }
  };
  const acknowledgement = '2'.repeat(32);
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://owner/capture');
    assert.equal(init.headers.authorization, 'Bearer test');
    assert.equal('signal' in init, false);
    return Response.json({ epoch: 42, acknowledgement }, { status: 202 });
  });
  const result = await uploadCaptureBundle('https://owner/capture', manifest, samples, 'test');
  assert.equal(result.acknowledgement, acknowledgement);
  assert.deepEqual(entries.map(([key]) => key), ['manifest', 'sample_front', 'sample_turn_left', 'sample_turn_right']);
  assert.equal(entries[1][1].uri, 'file:///tmp/front.jpg');
});
