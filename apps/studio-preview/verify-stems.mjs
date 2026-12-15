import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';

export async function verifyStems({ download, click, button }) {
  await click('Solo Low kick'); // muted
  await click('Solo Paper hats');
  await click('Solo Sub bass');
  const bytes = await download('Export WAV stems', 'PK');
  const end = bytes.length - 22;
  assert.equal(bytes.readUInt32LE(end), 0x06054b50);
  assert.equal(bytes.readUInt16LE(end + 10), 2);
  let directory = bytes.readUInt32LE(end + 16);
  let frames;
  for (const name of ['02 Paper hats.wav', '04 Sub bass.wav']) {
    assert.equal(bytes.readUInt32LE(directory), 0x02014b50);
    const start = bytes.readUInt32LE(directory + 42);
    assert.equal(bytes.readUInt32LE(start), 0x04034b50);
    const size = bytes.readUInt32LE(start + 18);
    const len = bytes.readUInt16LE(start + 26);
    assert.equal(bytes.toString('utf8', start + 30, start + 30 + len), name);
    const wave = bytes.subarray(start + 30 + len, start + 30 + len + size);
    assert.equal(crc32(wave), bytes.readUInt32LE(directory + 16));
    assert.equal(wave.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wave.readUInt16LE(20), 3);
    assert.equal(wave.readUInt32LE(24), 44100);
    assert.equal(wave.readUInt16LE(34), 32);
    frames ??= wave.readUInt32LE(44);
    assert.equal(wave.length, frames * 8 + 56);
    assert.equal(wave.subarray(56, 56 + 44100 * 8).some(Boolean), name.includes('bass'));
    assert.ok(wave.subarray(56).some(Boolean));
    directory += 46 + len;
  }
  assert.equal(directory, end);
  await click('Clear all solos');
  assert.equal(await button('Clear all solos').count(), 0);
  await click('Undo');
  for (const name of ['Low kick', 'Paper hats', 'Sub bass'])
    assert.equal(await button('Solo ' + name).getAttribute('aria-pressed'), 'true');
  await click('Redo');
  assert.equal(await button('Clear all solos').count(), 0);
}
