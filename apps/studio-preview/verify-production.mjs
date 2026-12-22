import { verifySmallForm, verifyTempo } from './verify-forms-tempo.mjs';
import assert from 'node:assert/strict';
import { expect } from 'playwright/test';
import { readFile } from 'node:fs/promises';
import { verifyFolioSignatures } from './verify-folio-signatures.mjs';

// A status label can still describe the previous save. Read the committed
// history and the revision used by the delete dialog in a single transaction.
async function savedFolioRevision(page, name, zoom, cursor, after = 0, pageNumber = 2) {
  await page.locator('.folio-status').filter({ hasText: 'Saved locally' }).waitFor();
  // Poll the resolved number. An async predicate can return a truthy Promise
  // before the autosave debounce has even started its transaction.
  const read = () => page.evaluate(({ name, zoom, cursor, after, pageNumber }) =>
    new Promise((resolve, reject) => {
      const open = indexedDB.open('forge.folio.drafts');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction(['history', 'index'], 'readonly');
        const history = tx.objectStore('history').getAll();
        const index = tx.objectStore('index').getAll();
        tx.onabort = () => reject(tx.error);
        tx.oncomplete = () => {
          const draft = history.result.find(d => d.name === name && d.zoom === zoom &&
            d.page === pageNumber && d.cursor === cursor && d.updated > after);
          const entry = draft && index.result.find(i => i.id === draft.id && i.updated === draft.updated);
          resolve(entry?.updated ?? 0);
        };
        db.close();
      };
    }), { name, zoom, cursor, after, pageNumber });
  let revision;
  await expect.poll(async () => {
    revision = await read();
    return revision;
  }, { timeout: 15000, message: 'Waiting for committed ' + name + ' at zoom ' + zoom }).toBeGreaterThan(after);
  return revision;
}

export async function verifyProduction(browser, base, route = '#/apps/') {
  for (const id of ['folio', 'cadence', 'splice']) {
    const context = await browser.newContext({ viewport: { width: 1366, height: 820 }, acceptDownloads: true });
    const page = await context.newPage();
    const errors = [];
    page.setDefaultTimeout(60000);
    page.on('pageerror', e => errors.push(e.message));
    const button = name => page.getByRole('button', { name, exact: true });
    const click = name => { console.log(id, name); return button(name).click(); };
    async function download(action, signature) {
      const [file] = await Promise.all([page.waitForEvent('download'), click(action)]);
      const bytes = await readFile(await file.path());
      assert.equal(bytes.subarray(0, signature.length).toString('latin1'), signature);
      assert.ok(bytes.length > 1024);
      return bytes;
    }
    try {
      if (id === 'cadence') {
        // Exercise the production Web MIDI handler with deterministic hotplug
        // and channel messages, without claiming physical device verification.
        await page.addInitScript(() => {
          const makeInput = () => ({ state: 'connected', onmidimessage: null, close: async () => {} });
          const ports = [makeInput(), makeInput()];
          const access = Object.assign(new EventTarget(), { inputs: new Map(ports.map((p, i) => [i, p])) });
          const midi = {
            requests: [],
            send(index, ...bytes) { ports[index].onmidimessage?.({ data: Uint8Array.from(bytes) }); },
            disconnect(index) {
              ports[index].state = 'disconnected';
              access.inputs.delete(index);
              access.dispatchEvent(new Event('statechange'));
            },
          };
          Object.defineProperty(navigator, 'requestMIDIAccess', {
            value: async options => { midi.requests.push(options); return access; },
          });
          window.cadenceTestMidi = midi;
        });
      }
      await page.goto(base + route + id);
      await page.locator('.nf-desk').waitFor();
      if (id === 'folio') {
        await click('Find in PDF');
        const find = page.getByRole('searchbox', { name: 'Find text' });
        await find.fill('field');
        await find.press('Escape');
        assert.equal(await find.count(), 0);
        // Extra modifiers do not invoke a shorter command or consume the key.
        const folioKey = (key, mods = {}) => page.evaluate(({ key, mods }) =>
          window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true, ...mods })), { key, mods });
        assert.equal(await folioKey('f', { ctrlKey: true, shiftKey: true }), true);
        assert.equal(await find.count(), 0);
        assert.equal(await folioKey('ArrowRight', { altKey: true }), true);
        assert.equal(await page.getByLabel('Page number').inputValue(), '1');
        assert.equal(await folioKey('f', { ctrlKey: true }), false);
        await find.waitFor();
        await find.press('Escape');
        await click('Next page');
        assert.equal(await page.getByLabel('Page number').inputValue(), '2');
        await page.getByRole('radio', { name: 'Ink', exact: true }).click();
        await page.getByRole('radio', { name: 'Read', exact: true }).click();
        await click('Move page earlier');
        assert.equal(await page.getByLabel('Page number').inputValue(), '1');
        await click('Undo');
        await click('Rotate page clockwise');
        await click('Undo');
        await click('Redo');
        await click('Zoom in');
        const firstRevision = await savedFolioRevision(page, 'Field Notes.pdf', 1.25, 1);
        const other = await page.context().newPage();
        try {
          other.on('pageerror', e => errors.push(e.message));
          await other.goto(base + route + id);
          const action = name => other.getByRole('button', { name, exact: true }).click();
          const restore = async () => {
            await action('Local drafts');
            await action('Restore Field Notes.pdf');
            await other.getByText('Field Notes.pdf •', { exact: true }).waitFor();
            await other.locator('.folio-status').filter({ hasText: 'Saved locally' }).waitFor();
          };
          await restore();
          const scale = other.getByRole('button', { name: 'Fit width' });
          assert.equal((await scale.innerText()).trim(), '125%');
          assert.equal(await other.getByLabel('Page number').inputValue(), '2');
          await action('Local drafts');
          // Capture the old revision before the first tab starts the new save.
          await other.getByRole('button', { name: 'Delete Field Notes.pdf', exact: true }).waitFor();
          await click('Zoom in');
          await savedFolioRevision(page, 'Field Notes.pdf', 1.5, 1, firstRevision);
          // Chromium can suppress a native confirmation in a background tab.
          await other.bringToFront();
          let confirmation;
          other.once('dialog', dialog => {
            confirmation = [dialog.type(), dialog.message()];
            return dialog.accept();
          });
          await action('Delete Field Notes.pdf');
          assert.deepEqual(confirmation, ['confirm', 'Delete this local draft and its history?']);
          await other.getByRole('alert').filter({ hasText: 'The draft changed' }).waitFor();
          await action('Rotate page clockwise');
          await other.getByRole('alert').filter({ hasText: 'Another tab' }).waitFor();
          await action('Save separate draft');
          await savedFolioRevision(other, 'Field Notes (copy).pdf', 1.25, 2);
          await other.getByText('Field Notes (copy).pdf •', { exact: true }).waitFor();
          await restore();
          assert.equal((await scale.innerText()).trim(), '150%');
        } finally { await other.close(); }
        const buffer = await download('Export PDF', '%PDF-');
        await page.locator('input[type=file]').setInputFiles({ name: 'reviewed.pdf', mimeType: 'application/pdf', buffer });
        await page.getByText('reviewed.pdf', { exact: true }).first().waitFor();
        await click('Next page');
        await verifyFolioSignatures(page, click, download, savedFolioRevision);
      } else {
        await click('Play');
        await page.waitForFunction(() => Number(document.querySelector('[aria-label="Playhead"]')?.value) > .2);
        await click('Pause');
        if (id === 'cadence') {
          await click('Return to start');
          const countIn = page.getByLabel('Count-in bars');
          await countIn.selectOption('1');
          await click('Play');
          assert.equal(await button('Cancel count-in').count(), 1);
          await page.waitForTimeout(120);
          assert.equal(Number(await page.getByLabel('Playhead').inputValue()), 0);
          await click('Cancel count-in');
          assert.equal(await button('Play').count(), 1);
          await countIn.selectOption('0');
          const tempo = page.getByLabel('Project tempo');
          await verifyTempo(tempo);
          await click('New MIDI track');
          await page.locator('.cd-roll').waitFor();
          // Live audition is read-only and explicitly scoped to the roll.
          const held = page.locator('.cd-key[data-held=true]');
          await expect(held).toHaveCount(0);
          assert.equal(await page.evaluate(() => window.cadenceTestMidi.requests.length), 0);
          await click('Audition keyboard');
          await page.keyboard.down('a');
          await expect(held).toHaveCount(1);
          await expect(held.locator('span')).toHaveText('C4');
          await page.keyboard.down('w');
          await expect(held).toHaveCount(2);
          await page.keyboard.up('a');
          await expect(held.locator('span')).toHaveText('C♯4');
          await page.keyboard.up('w');
          await expect(held).toHaveCount(0);
          await page.keyboard.down('a');
          await page.getByLabel('Note length in beats').focus();
          await expect(held).toHaveCount(0);
          await page.keyboard.up('a');
          await page.keyboard.press('a');
          await expect(held).toHaveCount(0);
          await page.locator('.cd-roll').focus();
          await page.keyboard.press('Control+Meta+a');
          await expect(held).toHaveCount(0);
          await page.keyboard.down('a');
          await expect(held).toHaveCount(1);
          await page.evaluate(() => window.dispatchEvent(new Event('blur')));
          await expect(held).toHaveCount(0);
          await page.keyboard.up('a');
          await click('Enable MIDI audition');
          await page.getByText('2 MIDI inputs', { exact: true }).waitFor();
          assert.deepEqual(await page.evaluate(() => window.cadenceTestMidi.requests), [{ sysex: false }]);
          await page.evaluate(() => {
            window.cadenceTestMidi.send(0, 0x90, 60, 96);
            window.cadenceTestMidi.send(0, 0x91, 60, 96);
            window.cadenceTestMidi.send(1, 0x90, 60, 96);
            window.cadenceTestMidi.send(0, 0x80, 60, 0);
          });
          await expect(held.locator('span')).toHaveText('C4');
          await page.evaluate(() => window.cadenceTestMidi.disconnect(0));
          await expect(held.locator('span')).toHaveText('C4');
          await page.evaluate(() => window.cadenceTestMidi.send(1, 0x90, 60, 0));
          await expect(held).toHaveCount(0);
          await page.evaluate(() => window.cadenceTestMidi.send(1, 0x90, 61, 100));
          await expect(held.locator('span')).toHaveText('C♯4');
          await click('Disable MIDI audition');
          await expect(held).toHaveCount(0);
          await click('Audition keyboard');
          assert.equal(await page.locator('.cd-note').count(), 1);
          await page.locator('.cd-roll').focus();
          await page.keyboard.press('Control+Meta+z');
          await expect(page.locator('.cd-note')).toHaveCount(1);
          await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', shiftKey: true, bubbles: true })));
          await expect(button('Play')).toBeVisible();
          // Undoing insertion must not leave a dangling index. Undoing deletion
          // must restore the previous note, even after changing tracks.
          const selectedNote = async name => {
            assert.equal(await button(name).getAttribute('aria-pressed'), 'true');
            assert.equal(await page.locator('.cd-note[aria-pressed=true]').count(), 1);
          };
          await click('Next bar');
          await click('Higher octave');
          assert.equal(await button('Delete note').count(), 0);
          await click('Add D5 step 5');
          await selectedNote('Select D5 beat 6');
          await click('Undo');
          await selectedNote('Select C4 beat 1');
          assert.equal(await page.getByLabel('Note length in beats').inputValue(), '1');
          await click('Redo');
          await selectedNote('Select D5 beat 6');
          await page.keyboard.press('Control+z');
          await selectedNote('Select C4 beat 1');
          await page.keyboard.press('Control+Shift+z');
          await selectedNote('Select D5 beat 6');
          await click('Undo');
          await click('Add D4 step 5');
          assert.equal(await button('Redo').isDisabled(), true);
          await click('Delete note');
          await selectedNote('Select C4 beat 1');
          await click('Undo');
          await selectedNote('Select D4 beat 2');
          await click('Duplicate track');
          await click('Undo');
          await selectedNote('Select D4 beat 2');
          await click('Redo');
          await selectedNote('Select C4 beat 1');
          await click('Undo');
          await selectedNote('Select D4 beat 2');
          // Exercise the actual key + native clipboard event pair. Pasting
          // in an inspector field must not create notes or consume Undo.
          await click('Select D4 beat 2');
          await page.keyboard.press('ControlOrMeta+c');
          const length = page.getByLabel('Note length in beats');
          await length.press('ControlOrMeta+v');
          assert.equal(await page.locator('.cd-note').count(), 2);
          await button('Select D4 beat 2').evaluate(el => {
            const data = new DataTransfer();
            data.setData('text/plain', 'Cadence note v1 {"pitch":67,"velocity":90,"length":1e-30}');
            el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
          });
          assert.equal(await page.locator('.cd-note').count(), 2);
          await button('Select D4 beat 2').focus();
          await page.keyboard.press('ControlOrMeta+v');
          await selectedNote('Select D4 beat 2.25');
          assert.equal(await page.locator('.cd-note').count(), 3);
          assert.equal(await length.inputValue(), '0.25');
          await page.keyboard.press('ControlOrMeta+x');
          assert.equal(await page.locator('.cd-note').count(), 2);
          await button('Add D4 step 9').focus();
          // On macOS, Chromium dispatches paste for Shift+Insert but not Command+Shift+V.
          await page.keyboard.press(process.platform === 'darwin' ? 'Shift+Insert' : 'Control+Shift+v');
          await selectedNote('Select D4 beat 3');
          await click('Undo');
          await selectedNote('Select D4 beat 2');
          await click('Undo');
          await selectedNote('Select D4 beat 2.25');
          await click('Undo');
          await selectedNote('Select D4 beat 2');
          const beforeAdd = await page.locator('.cd-note').count();
          const addStep = button('Add D4 step 9');
          await addStep.click();
          const afterAdd = await page.locator('.cd-note').count();
          assert.equal(afterAdd, beforeAdd + 1);
          await addStep.press('Enter');
          assert.equal(await page.locator('.cd-note').count(), afterAdd);
          await click('Undo');
          await click('Piano roll');
          const level = page.getByRole('slider', { name: 'Low kick level' });
          await level.press('ArrowRight');
          assert.equal(await level.inputValue(), '76');
          assert.equal(await button('Redo').isDisabled(), true);
          await page.keyboard.press('Control+z');
          assert.equal(await level.inputValue(), '75');
          await page.keyboard.press('Control+y');
          assert.equal(await level.inputValue(), '76');
          const rect = await level.boundingBox();
          const y = rect.y + rect.height / 2;
          await page.mouse.move(rect.x + 10, y);
          await page.mouse.down();
          await page.mouse.move(rect.x + rect.width / 2, y, { steps: 10 });
          await page.mouse.up();
          assert.notEqual(await level.inputValue(), '76');
          await click('Undo');
          assert.equal(await level.inputValue(), '76');
          await click('Mute Low kick');
          await click('Duplicate track');
          await click('Undo');
          await page.getByText('Saved locally', { exact: true }).first().waitFor();
          await page.getByLabel('WAV channels').selectOption('mono');
          const mono = await download('Export WAV', 'RIFF');
          assert.equal(mono.readUInt16LE(22), 1);
          assert.equal(mono.readUInt16LE(32), 2);
          await page.getByLabel('WAV channels').selectOption('stereo');
          await (await import("./verify-stems.mjs")).verifyStems({ download, click, button });
          await page.getByText('Saved locally', { exact: true }).first().waitFor();
          await page.reload();
          await button('Mute Low kick').waitFor();
          assert.equal(await tempo.inputValue(), '132');
          assert.equal(await button('Mute Low kick').getAttribute('aria-pressed'), 'true');
          assert.equal(await level.inputValue(), '76');
          // A second window may export its unsaved mix, never replace the newer edit.
          const stale = await page.context().newPage();
          try {
            await stale.goto(base + route + id);
            await stale.getByText('Saved locally', { exact: true }).first().waitFor();
            await page.bringToFront();
            await click('Mute Low kick');
            await page.getByText('Saved locally', { exact: true }).first().waitFor();
            await stale.bringToFront();
            await stale.getByRole('button', { name: 'Solo Low kick', exact: true }).click();
            await stale.getByRole('alert').filter({ hasText: 'Another tab saved this mix' }).waitFor();
            assert.equal(await stale.getByRole('button', { name: 'Export WAV', exact: true }).isEnabled(), true);
          } finally {
            await stale.close();
          }
          await page.reload();
          assert.equal(await button('Mute Low kick').getAttribute('aria-pressed'), 'false');
          assert.equal(await button('Solo Low kick').getAttribute('aria-pressed'), 'false');
          if (route === '#/apps/') {
            // The preview keeps hidden editors mounted. Use generated audio
            // through the real recorder and decoder without microphone access.
            await page.evaluate(() => {
              navigator.mediaDevices.getUserMedia = async () => {
                const ctx = new AudioContext();
                const tone = ctx.createOscillator();
                const output = ctx.createMediaStreamDestination();
                tone.connect(output);
                tone.start();
                await ctx.resume();
                window.testMic = { ctx, stream: output.stream };
                return output.stream;
              };
            });
            await click('Select Paper hats');
            assert.equal(await button('Select Paper hats').getAttribute('aria-pressed'), 'true');
            await click('Record microphone');
            await button('Stop recording').filter({ hasText: /[1-9]\d*s/ }).waitFor();
            await page.evaluate(() => { location.hash = '#/'; });
            await page.waitForFunction(() => window.testMic.stream.getTracks().every(t => t.readyState === 'ended'));
            await page.evaluate(async () => {
              await window.testMic.ctx.close();
              location.hash = '#/apps/cadence';
            });
            await button('Select Take 8').waitFor();
            assert.equal(await button('Select Take 8').getAttribute('aria-pressed'), 'true');
            await page.getByText('Saved locally', { exact: true }).first().waitFor();
            await page.reload();
            await button('Select Take 8').waitFor();
            assert.equal(await page.getByLabel('Take 8 output').inputValue(), 'Bus A');
          }
        } else {
          const { verifySpliceConflict } = await import('./verify-splice-conflict.mjs');
          await verifySpliceConflict(browser, base, route);
          // Start from a known interior frame, independent of playback speed.
          await page.getByRole('slider', { name: 'Playhead', exact: true }).press('Home');
          await page.getByRole('slider', { name: 'Playhead', exact: true }).press('ArrowRight');
          const spliceKey = (key, mods = {}) => page.evaluate(({ key, mods }) =>
            window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true, ...mods })), { key, mods });
          assert.equal(await spliceKey('S', { shiftKey: true }), true);
          assert.equal(await spliceKey('s', { repeat: true }), true);
          assert.equal(await button('Go to shot 4').count(), 0);
          assert.equal(await spliceKey('s'), false);
          await button('Go to shot 4').waitFor();
          await click('Undo');
          assert.equal(await button('Go to shot 4').count(), 0);
          await page.evaluate(() => {
            const dialog = document.createElement('dialog');
            dialog.className = 'shortcut-test';
            dialog.tabIndex = -1;
            dialog.open = true;
            document.querySelector('.sp')?.append(dialog);
            dialog.focus();
          });
          await page.keyboard.press('s');
          assert.equal(await button('Go to shot 4').count(), 0);
          await page.locator('.shortcut-test').evaluate(element => element.remove());
          await click('Split at playhead');
          await button('Go to shot 4').waitFor();
          await click('Undo');
          assert.equal(await button('Go to shot 4').count(), 0);
          await download('Save frame as PNG', '\x89PNG');
          const mode = name => page.getByRole(name === '1080p' ? 'radio' : 'tab', { name, exact: true }).click();
          const playhead = page.getByRole('slider', { name: 'Playhead', exact: true });
          const position = await playhead.inputValue();
          await mode('Motion');
          assert.equal(await playhead.inputValue(), position);
          await click('Add keyframe');
          await click('Next frame');
          await page.getByLabel('Position X', { exact: true }).press('ArrowRight');
          assert.equal(await page.locator('.sp-marker').count(), 2);
          const key = page.getByTestId('motion-key-pose-2');
          await key.press('ArrowRight');
          await page.getByRole('radio', {name:'Key list',exact:true}).click();
          const second = page.getByRole('checkbox', {name:'Select Pose key 2'});
          if (await second.getAttribute('aria-checked') !== 'true') await second.click();
          await click('Delete selected motion keys');
          assert.equal(await page.locator('.sp-marker').count(), 1);
          await click('Undo');
          assert.equal(await page.locator('.sp-marker').count(), 2);
          await click('Previous keyframe');
          await click('Add bar layer');
          await click('Add particles layer');
          await click('Undo');
          assert.equal(await page.getByLabel('Motion layer').locator('option').count(), 2);
          await mode('Color');
          await click('Mono');
          await mode('Deliver');
          await mode('1080p');
          const still = await download('Download still', '\x89PNG');
          assert.equal(still.readUInt32BE(16), 1920);
          assert.equal(still.readUInt32BE(20), 1080);
          await page.getByText('Saved locally', {exact: true}).waitFor();
          await page.reload();
          await mode('Motion');
          await page.locator('.sp-marker').first().waitFor();
          assert.equal(await page.locator('.sp-marker').count(), 2);
          await mode('Color');
          assert.equal(await button('Mono').getAttribute('aria-pressed'), 'true');
          await mode('Edit');
          // Import a second of silent PCM and verify that the lane participates in undo.
          const buffer = Buffer.alloc(16044);
          buffer.write('RIFF');
          buffer.writeUInt32LE(buffer.length - 8, 4);
          buffer.write('WAVEfmt ', 8);
          buffer.writeUInt32LE(16, 16);
          buffer.writeUInt16LE(1, 20);
          buffer.writeUInt16LE(1, 22);
          buffer.writeUInt32LE(8000, 24);
          buffer.writeUInt32LE(16000, 28);
          buffer.writeUInt16LE(2, 32);
          buffer.writeUInt16LE(16, 34);
          buffer.write('data', 36);
          buffer.writeUInt32LE(16000, 40);
          const { verifySpliceDrafts } = await import('./verify-splice-drafts.mjs');
          await verifySpliceDrafts(browser, base, route);
          const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click('Soundtrack')]);
          await chooser.setFiles({ name: 'soundtrack.wav', mimeType: 'audio/wav', buffer });
          await click('Reel versions');
          await click('Save version');
          await page.getByText('Version saved in this browser.').waitFor();
          await click('Close versions');
          await click('Mute soundtrack');
          await page.getByText('Saved locally', { exact: true }).waitFor();
          await page.reload();
          await click('Reel versions');
          await click('Restore version 1');
          await page.getByRole('dialog', { name: 'Reel versions' }).waitFor({ state: 'hidden' });
          await page.reload();
          await click('Soundtrack');
          assert.equal(await button('Mute soundtrack').getAttribute('aria-pressed'), 'false');
          await click('Mute soundtrack');
          await click('Undo');
          assert.equal(await button('Mute soundtrack').getAttribute('aria-pressed'), 'false');
          await mode('Motion');
          await page.setViewportSize({ width: 320, height: 568 });
          await mode('Edit');
          await mode('Motion');
          const slider = page.getByLabel('Position X', { exact: true });
          await slider.evaluate(el => el.scrollIntoView({block:'center'}));
          const before = await slider.inputValue();
          const rect = await slider.boundingBox();
          assert.ok(rect);
          await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
          await page.mouse.down();
          await page.mouse.move(rect.x + rect.width * 0.87, rect.y + rect.height / 2, {steps: 10});
          await page.mouse.up();
          assert.notEqual(await slider.inputValue(), before);
          await click('Undo');
          assert.equal(await slider.inputValue(), before);
          assert.ok(await page.locator('.sp-head-modes').evaluate(el =>
            el.clientHeight < 80 && el.scrollWidth <= el.clientWidth + 1));
          await page.setViewportSize({ width: 1280, height: 820 });
          await mode('Deliver');
          await mode('1080p');
          const [movie] = await Promise.all([page.waitForEvent('download', {timeout: 90000}), click('Render sequence')]);
          const movieBytes = await readFile(await movie.path());
          assert.ok(movieBytes.length > 8192);
          await page.evaluate(() => {
            const input = document.createElement('input');
            input.type = 'file';
            input.id = 'movie-roundtrip';
            input.hidden = true;
            document.body.appendChild(input);
          });
          const movieInput = page.locator('#movie-roundtrip');
          await movieInput.setInputFiles(await movie.path());
          const size = await movieInput.evaluate(async input => {
            const media = document.createElement('video');
            const url = URL.createObjectURL(input.files[0]);
            try {
              await new Promise((resolve, reject) => {
                media.onloadeddata = resolve;
                media.onerror = () => reject(new Error('Movie decoder rejected export'));
                media.src = url;
              });
              return [media.videoWidth, media.videoHeight];
            } finally { URL.revokeObjectURL(url); }
          });
          assert.deepEqual(size, [1920, 1080]);
          await (await import('./verify-offline.mjs')).verifyOffline(browser, base, route);
        }
      }
      await page.setViewportSize({ width: 390, height: 844 });
      if (id === 'folio') await verifySmallForm(page);
      await page.waitForFunction(() => document.querySelector('.nf-desk')?.clientWidth <= 390);
      assert.equal(await page.locator('.nf-desk').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
      assert.deepEqual(errors, [], id);
      console.log(id + ' playback or navigation, edits, export and mobile width passed');
    } finally {
      await context.close();
    }
  }
}
