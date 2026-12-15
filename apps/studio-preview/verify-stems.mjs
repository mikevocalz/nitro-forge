import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';

function readStems(bytes, names) {
  const end = bytes.length - 22;
  assert.equal(bytes.readUInt32LE(end), 0x06054b50);
  assert.equal(bytes.readUInt16LE(end + 10), names.length);
  let directory = bytes.readUInt32LE(end + 16);
  let frames;
  const waves = [];
  for (const name of names) {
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
    assert.equal(wave.readUInt32LE(44), frames);
    waves.push(wave);
    directory += 46 + len;
  }
  assert.equal(directory, end);
  return waves;
}

export async function verifyStems({ download, click, button }) {
  await click('Solo Low kick'); // muted
  await click('Solo Paper hats');
  await click('Solo Sub bass');
  const page = button('Undo').page();
  const output = name => page.getByRole('combobox', { name: name + ' output', exact: true });
  await click('Play');
  await output('Paper hats').selectOption('Bus A');
  await output('Sub bass').selectOption('Bus A');
  assert.equal(await button('Mute Bus A').count(), 1);
  await click('Mute Bus A');
  await click('Pause');
  const silent = await download('Export WAV', 'RIFF');
  assert.ok(!silent.subarray(44).some(Boolean));
  await click('Export WAV stems');
  await page.getByRole('alert').filter({ hasText: 'Unmute a track or bus' }).waitFor();
  await click('Dismiss');
  await click('Export bus stems');
  await page.getByRole('alert').filter({ hasText: 'Unmute a track or bus' }).waitFor();
  await click('Dismiss');
  await click('Undo');
  assert.equal(await button('Mute Bus A').getAttribute('aria-pressed'), 'false');
  const level = page.getByRole('slider', { name: 'Bus A level' });
  await page.getByRole('slider', { name: 'Bus A pan' }).press('Home');
  const unity = await download('Export WAV', 'RIFF');
  for (let i = 0; i < 5; i++) await level.press('PageDown');
  assert.equal(await level.inputValue(), '50');
  await output('Sub bass').selectOption('');
  assert.equal(await output('Sub bass').inputValue(), '');
  await click('Undo');
  await page.getByText('Saved locally', { exact: true }).first().waitFor();
  await page.reload();
  for (const track of ['Paper hats', 'Sub bass']) assert.equal(await output(track).inputValue(), 'Bus A');
  assert.equal(await level.inputValue(), '50');
  const mixed = await download('Export WAV', 'RIFF');
  const sum = new Float32Array((mixed.length - 44) / 4);
  const tracks = readStems(await download('Export WAV stems', 'PK'), ['02 Paper hats.wav', '04 Sub bass.wav']);
  const frames = sum.length;
  for (const [index, wave] of tracks.entries()) {
    assert.equal(wave.readUInt32LE(44), frames);
    assert.equal(wave.subarray(56, 56 + 44100 * 8).some(Boolean), index === 1);
    assert.ok(wave.subarray(56).some(Boolean));
    for (let i = 0; i < frames; i++) {
      const left = wave.readFloatLE(56 + i * 8);
      sum[i] += left;
      assert.ok(Math.abs(wave.readFloatLE(60 + i * 8)) < 1e-6);
    }
  }
  for (let i = 0; i < frames; i++) {
    const left = mixed.readInt16LE(44 + 4 * i);
    assert.ok(Math.abs(left - sum[i] * 32767) < 2);
    assert.ok(Math.abs(2 * left - unity.readInt16LE(44 + 4 * i)) <= 1);
    assert.equal(mixed.readInt16LE(46 + 4 * i), 0);
  }
  // A bus is a single post-fader output even when two tracks feed it.
  const include = page.getByRole('checkbox', { name: 'Include master', exact: true });
  assert.equal(await include.isChecked(), false);
  const [bus] = readStems(await download('Export bus stems', 'PK'), ['Bus A.wav']);
  assert.equal(bus.readUInt32LE(44), frames);
  for (let i = 0; i < frames; i++) {
    assert.ok(Math.abs(bus.readFloatLE(56 + i * 8) - sum[i]) < 1e-6);
    assert.ok(Math.abs(bus.readFloatLE(60 + i * 8)) < 1e-6);
  }

  // A late, unrouted entrance stays aligned through the silent gap. The
  // optional reference mix must equal the two outputs summed once each.
  await click('Solo Glass bells');
  await include.check();
  const [routed, direct, master] = readStems(await download('Export bus stems', 'PK'),
    ['Bus A.wav', 'Direct.wav', 'Master.wav']);
  assert.deepEqual(routed, bus);
  assert.equal(direct.subarray(56, 56 + 44100 * 4 * 8).some(Boolean), false);
  assert.ok(direct.subarray(56 + Math.floor(frames * 0.9) * 8).some(Boolean));
  for (let i = 56; i < master.length; i += 4)
    assert.ok(Math.abs(master.readFloatLE(i) - routed.readFloatLE(i) - direct.readFloatLE(i)) < 1e-6);
  await click('Undo');
  assert.equal(await button('Solo Glass bells').getAttribute('aria-pressed'), 'false');
  await click('Clear all solos');
  assert.equal(await button('Clear all solos').count(), 0);
  await click('Undo');
  for (const name of ['Low kick', 'Paper hats', 'Sub bass'])
    assert.equal(await button('Solo ' + name).getAttribute('aria-pressed'), 'true');
  await click('Redo');
  assert.equal(await button('Clear all solos').count(), 0);
}
