import { verifySmallForm, verifyTempo } from './verify-forms-tempo.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

export async function verifyProduction(browser, base, route = '#/apps/') {
  for (const id of ['folio', 'cadence', 'splice']) {
    const page = await browser.newPage({ viewport: { width: 1366, height: 820 }, acceptDownloads: true });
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
      await page.goto(base + route + id);
      await page.locator('.nf-desk').waitFor();
      if (id === 'folio') {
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
        const buffer = await download('Export PDF', '%PDF-');
        await page.locator('input[type=file]').setInputFiles({ name: 'reviewed.pdf', mimeType: 'application/pdf', buffer });
        await page.getByText('reviewed.pdf', { exact: true }).first().waitFor();
        await click('Next page');
      } else {
        await click('Play');
        await page.waitForFunction(() => Number(document.querySelector('[aria-label="Playhead"]')?.value) > .2);
        await click('Pause');
        if (id === 'cadence') {
          const tempo = page.getByLabel('Project tempo');
          await verifyTempo(tempo);
          await click('New MIDI track');
          await page.locator('.cd-roll').waitFor();
          await click('Piano roll');
          await click('Mute Low kick');
          await click('Duplicate track');
          await click('Undo');
          await page.getByText('Saved locally', { exact: true }).first().waitFor();
          await download('Export WAV', 'RIFF');
          await page.reload();
          await button('Mute Low kick').waitFor();
          assert.equal(await tempo.inputValue(), '132');
          assert.equal(await button('Mute Low kick').getAttribute('aria-pressed'), 'true');
        } else {
          const { verifySpliceConflict } = await import('./verify-splice-conflict.mjs');
          await verifySpliceConflict(browser, base, route);
          // Start from a known interior frame, independent of playback speed.
          await page.getByRole('slider', { name: 'Playhead', exact: true }).press('Home');
          await page.getByRole('slider', { name: 'Playhead', exact: true }).press('ArrowRight');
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
      await page.close();
    }
  }
}
