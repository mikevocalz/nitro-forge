import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { flat, loudness } from '../../packages/studio-workspace/production-web/cadence-fx.ts';

const rate = 44100;
const db = v => 20 * Math.log10(v);
const rms = (x, from = 0, to = x.length) => { let s = 0; for (let i = from; i < to; i++) s += x[i] ** 2; return Math.sqrt(s / (to - from)); };
const peak = x => x.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
// First difference: a cheap way to weigh the highs.
const highs = x => rms(x.map((v, i) => v - (x[i - 1] ?? 0)));

/** Checks Cadence's effects, automation and mastering in the files it exports. */
export async function verifyCadenceSound(browser, base, route = '#/apps/') {
  const context = await browser.newContext({ viewport: { width: 1366, height: 820 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.setDefaultTimeout(60000);
  page.on('pageerror', e => errors.push(e.message));
  const button = name => page.getByRole('button', { name, exact: true });
  const click = name => { console.log('cadence sound', name); return button(name).click(); };
  const saved = () => page.getByText(/^Saved (locally|\d)/).waitFor();
  async function wav() {
    const [file] = await Promise.all([page.waitForEvent('download'), click('Export WAV')]);
    const bytes = await readFile(await file.path());
    const n = (bytes.length - 44) / 4, out = [new Float32Array(n), new Float32Array(n)];
    for (let i = 0; i < n; i++) for (const c of [0, 1]) out[c][i] = bytes.readInt16LE(44 + i * 4 + c * 2) / 32767;
    return out;
  }
  // Write exact settings into the saved session, then reopen it.
  async function saveAs(patches) {
    await page.evaluate(patches => new Promise((done, fail) => {
      const open = indexedDB.open('nf.cadence.mix', 1);
      open.onsuccess = () => {
        const tx = open.result.transaction('mix', 'readwrite'), store = tx.objectStore('mix'), read = store.get('current');
        read.onsuccess = () => store.put(read.result.map((t, i) => ({ ...t, fx: undefined, auto: undefined, solo: false, master: undefined, ...patches.all, ...patches[i] })), 'current');
        tx.oncomplete = () => { open.result.close(); done(); };
        tx.onabort = () => fail(tx.error);
      };
    }), patches);
    await page.reload();
    await page.locator('.cd-row').nth(6).waitFor();
  }
  try {
    await page.goto(base + route + 'cadence');
    await page.locator('.cd-row').nth(6).waitFor();
    const plain = await wav();

    // The simple controls, meters and undo.
    await click('Select Sub bass');
    await click('Sound');
    await click('Solid bass');
    assert.equal(await button('Solid bass').getAttribute('aria-pressed'), 'true');
    await page.getByRole('slider', { name: 'Space' }).press('PageUp');
    assert.equal(await page.getByRole('slider', { name: 'Space' }).inputValue(), '10');
    await saved();
    const shaped = await wav();
    assert.ok(shaped[0].length > plain[0].length, 'reverb rings past the last bar');
    await page.reload();
    await click('Select Sub bass');
    await click('Sound');
    assert.equal(await page.getByRole('slider', { name: 'Space' }).inputValue(), '10', 'sound survives a reload');
    await click('Play');
    // Turning an effect on rebuilds the graph without stopping the song.
    await click('Reset sound');
    await click('Mixer');
    await page.waitForFunction(() => ['t0', 't3', 'o0', 'o1'].every(k => Number(getComputedStyle(document.querySelector(`[data-meter=${k}]`)).getPropertyValue('--level')) > .3));
    assert.equal(await page.locator('[data-meter=t5]').evaluate(e => Number(getComputedStyle(e).getPropertyValue('--level'))), 0, 'a silent track shows no signal');
    await click('Pause');
    await saved();

    // A compressor that has nothing to do must not change or delay the sound.
    const idle = { ...flat, comp: { ...flat.comp, on: true, thresholdDb: 0, ratio: 4, kneeDb: 0 } };
    await saveAs({ 0: { fx: idle }, 3: { fx: idle } });
    const same = await wav();
    const drift = plain[0].map((v, i) => v - same[0][i]);
    assert.ok(db(rms(drift) / rms(plain[0])) < -50, `an idle compressor changed the mix by ${db(rms(drift) / rms(plain[0])).toFixed(1)} dB`);

    const only = { solo: true };
    await saveAs({ 1: only });
    const hats = await wav();
    await saveAs({ 1: { ...only, fx: { ...flat, eq: { on: true, bands: flat.eq.bands.map((b, i) => i === 4 ? { ...b, gainDb: -18, freqHz: 4000 } : b) } } } });
    const dull = await wav();
    assert.ok(db(highs(dull[0]) / highs(hats[0])) < -9, 'the high shelf takes the highs down');

    await saveAs({ 0: only });
    const kick = await wav();
    await saveAs({ 0: { ...only, fx: { ...flat, comp: { ...flat.comp, on: true, thresholdDb: -40, ratio: 10, attack: 1 } } } });
    const squeezed = await wav();
    assert.ok(db(peak(squeezed[0]) / peak(kick[0])) < -8, 'the compressor holds the peaks down');

    // Level and pan drawn over time.
    const beat = 60 / 104 * rate;
    await saveAs({ 0: { ...only, auto: { level: [{ beat: 0, value: 100 }, { beat: 8, value: 0 }], pan: [{ beat: 0, value: -100 }] } } });
    const faded = await wav();
    assert.equal(peak(faded[1]), 0, 'panned hard left');
    const bars = [0, 4, 8].map(b => rms(faded[0], Math.round(b * beat), Math.round((b + 1) * beat)));
    assert.ok(Math.abs(bars[1] / bars[0] - .5) < .1, 'halfway down at beat 5');
    assert.equal(peak(faded[0].subarray(Math.round(8.01 * beat))), 0, 'silent after the fade');

    // Drawing it by hand, with undo.
    await saveAs({});
    await click('Automation');
    const lane = page.getByRole('group', { name: 'Sub bass level automation' }), box = await lane.boundingBox();
    await page.mouse.click(box.x + box.width * .25, box.y + box.height * .5);
    await page.mouse.move(box.x + box.width * .75, box.y + box.height * .3);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * .75, box.y + box.height * .7, { steps: 5 });
    await page.mouse.up();
    assert.equal(await lane.getByRole('button').count(), 2);
    await lane.getByRole('button').first().press('ArrowUp');
    await click('Undo');
    await click('Undo');
    assert.equal(await lane.getByRole('button').count(), 1, 'adding and dragging a point is one step');
    await lane.getByRole('button').first().press('Delete');
    assert.equal(await lane.getByRole('button').count(), 0);
    await click('Automation');

    // Mastering, measured on the exported file rather than on the panel.
    await click('Master');
    await click('Loud');
    await click('Match −14 LUFS');
    await page.waitForFunction(() => /LUFS/.test(document.querySelector('.cd-loud output').textContent));
    const loud = await wav(), measured = loudness(loud, rate);
    assert.ok(Math.abs(measured + 14) < .4, `mastered to ${measured.toFixed(2)} LUFS`);
    assert.ok(db(Math.max(...loud.map(peak))) <= -.99, 'nothing passes the -1 dB ceiling');
    assert.ok(loudness(plain, rate) < measured, 'mastering raised the level');
    assert.deepEqual(errors, []);
    console.log(`Cadence sound: idle compressor ${db(rms(drift) / rms(plain[0])).toFixed(0)} dB, mastered ${measured.toFixed(2)} LUFS from ${loudness(plain, rate).toFixed(2)}`);
  } finally { await context.close(); }
}
