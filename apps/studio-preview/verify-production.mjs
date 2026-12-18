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
          await tempo.fill('132');
          await tempo.press('Enter');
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
          // Start from a known interior frame, independent of playback speed.
          await page.getByRole('slider', { name: 'Playhead', exact: true }).press('Home');
          await page.getByRole('slider', { name: 'Playhead', exact: true }).press('ArrowRight');
          await click('Split at playhead');
          await button('Go to shot 4').waitFor();
          await click('Undo');
          assert.equal(await button('Go to shot 4').count(), 0);
          await download('Save frame as PNG', '\x89PNG');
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
        }
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForFunction(() => document.querySelector('.nf-desk')?.clientWidth <= 390);
      assert.equal(await page.locator('.nf-desk').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
      assert.deepEqual(errors, [], id);
      console.log(id + ' playback or navigation, edits, export and mobile width passed');
    } finally {
      await page.close();
    }
  }
}
