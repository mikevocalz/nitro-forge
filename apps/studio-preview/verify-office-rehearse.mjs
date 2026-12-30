import assert from 'node:assert/strict';
import { editors, frame, openEditor, until } from './verify-office-safety.mjs';

/** A timed run through the example deck, and the result it leaves behind. */
export async function verifyRehearsal(browser, base) {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const errors = [];
  const { execute } = editors.pitch;
  try {
    const page = await openEditor(context, base, 'pitch', errors);
    const dialog = page.getByRole('dialog');
    const idle = () => page.waitForFunction(() => !document.querySelector('button[aria-label="Save"]').disabled);
    const files = async name => { await idle(); await page.getByRole('tab', { name: 'File', exact: true }).click(); await dialog.getByRole('button', { name, exact: true }).click(); };
    await files('Open example');
    await until(page, async () => (await execute(page, 'document.inspect')).slides.length === 3, 'the example opens');
    await files('Rehearse');
    await dialog.getByLabel('Target time, in minutes').fill('0.05');
    await dialog.getByRole('button', { name: 'Start rehearsal' }).click();
    const timer = page.getByRole('group', { name: 'Rehearsal timer' });
    await timer.waitFor();
    const showing = () => frame(page).evaluate(async () => (await window.deckcraft.uiInspect()).showing);
    await until(page, async () => (await showing())?.slide === 0, 'the show starts');
    const [stage, bar] = [await page.locator('.nf-stage').boundingBox(), await timer.boundingBox()];
    assert.ok(bar.y >= stage.y + stage.height - 1, 'the timer is under the show');
    await page.waitForTimeout(4200);
    await timer.getByText('Over by').waitFor();
    await frame(page).locator('canvas').first().focus();
    await page.keyboard.press('ArrowRight');
    await until(page, async () => (await showing())?.slide === 1, 'the next slide shows');
    await timer.getByRole('button', { name: 'Pause timer' }).click();
    await page.waitForTimeout(10000);
    await timer.getByRole('button', { name: 'Resume timer' }).click();
    await page.waitForTimeout(1500);
    await timer.getByRole('button', { name: 'End rehearsal' }).click();
    const rows = dialog.locator('tbody tr');
    await rows.nth(1).waitFor();
    const seconds = async row => { const [minutes, rest] = (await rows.nth(row).locator('td').first().textContent()).split(':').map(Number); return minutes * 60 + rest; };
    assert.equal(await rows.count(), 2, 'only slides that were shown are listed');
    assert.ok(await seconds(0) >= 4 && await seconds(0) < 15, 'the first slide was up for over four seconds');
    assert.ok(await seconds(1) >= 1 && await seconds(1) < 9, 'the pause is left out: ' + await seconds(1));
    await dialog.getByText(/^You took \d+:\d\d(, (on target|\d+:\d\d (over|under) your 0:03))?\. Read in full, your notes came to \d+ words a minute\.$/).waitFor();
    assert.equal(await rows.nth(0).locator('td').nth(1).textContent(), '16');
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('nitro-pitch.rehearsals')));
    assert.equal(kept[0].laps.length, 2);
    await dialog.getByRole('button', { name: 'Delete this result' }).click();
    assert.equal(await rows.count(), 0);
    assert.deepEqual(errors, [], 'no uncaught errors');
  } finally { await context.close(); }
  console.log('pitch rehearsal passed');
}
