import assert from 'node:assert/strict';
import test from 'node:test';
import { writeFileCopySerialized, type CopyDirectory } from './native-file-copy-core.ts';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test('concurrent native copies keep both byte streams under distinct names', async () => {
  const files = new Map<string, Uint8Array>();
  const firstWrite = deferred();
  const writeStarted = deferred();
  let writes = 0;
  const directory: CopyDirectory = {
    uri: 'content://picked/project',
    list: () => [...files].map(([name]) => ({ name })),
    createFile: name => ({
      write: async bytes => {
        if (writes++ === 0) { writeStarted.resolve(); await firstWrite.promise; }
        files.set(name, bytes.slice());
      },
      delete: () => { files.delete(name); },
    }),
  };

  const first = writeFileCopySerialized(directory, 'Mix.nfc', 'application/octet-stream', Uint8Array.of(90));
  const second = writeFileCopySerialized(directory, 'Mix.nfc', 'application/octet-stream', Uint8Array.of(110));
  await writeStarted.promise;
  assert.equal(writes, 1, 'the second save waits before it chooses a filename');
  firstWrite.resolve();

  assert.deepEqual(await Promise.all([first, second]), ['Mix.nfc', 'Mix (2).nfc']);
  assert.deepEqual([...files].map(([name, bytes]) => [name, [...bytes]]), [
    ['Mix.nfc', [90]],
    ['Mix (2).nfc', [110]],
  ]);
});

test('a failed native copy removes its partial file and does not poison the queue', async () => {
  const files = new Map<string, Uint8Array>();
  let fail = true;
  const directory: CopyDirectory = {
    uri: 'file:///picked/project/',
    list: () => [...files].map(([name]) => ({ name })),
    createFile: name => {
      files.set(name, new Uint8Array());
      return {
        write: bytes => {
          if (fail) { fail = false; throw new Error('provider write failed'); }
          files.set(name, bytes.slice());
        },
        delete: () => { files.delete(name); },
      };
    },
  };

  await assert.rejects(writeFileCopySerialized(directory, 'Mix.nfc', 'application/octet-stream', Uint8Array.of(1)), /provider write failed/);
  assert.deepEqual([...files], []);
  assert.equal(await writeFileCopySerialized(directory, 'Mix.nfc', 'application/octet-stream', Uint8Array.of(2)), 'Mix.nfc');
  assert.deepEqual([...files.get('Mix.nfc')!], [2]);
});
