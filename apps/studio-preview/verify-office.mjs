import { verifyCommands } from '../../tooling/upstream/commands.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

/** Browser acceptance against the packaged editors, not a mocked command surface. */
export async function verifyOffice(page, base, studio) {
  const tally = studio === 'tally';
  const extension = tally ? '.xlsx' : '.pptx';
  const button = name => page.getByRole('button', { name, exact: true });
  const tab = name => page.getByRole('tab', { name, exact: true });
  const idle = () => page.waitForFunction(() => !document.querySelector('button[aria-label="Save"]').disabled);
  const check = async () => {
    await idle();
    const editor = page.frames()[1];
    if (tally) {
      const cell = await editor.evaluate(() => window.gridcraft.request('cell.get', { cell: 'G5' }));
      assert.equal(cell.formula, '=SUM(C5:F5)');
    } else {
      const deck = await editor.evaluate(() => window.deckcraft.docInspect());
      assert.equal(deck.slides.length, 3);
      assert.match(deck.slides[0].notes, /caught your eye/);
    }
  };
  await page.goto(new URL('#/apps/' + studio, base).href);
  await tab('Home').waitFor({ timeout: 90000 });
  assert.equal(await button('AutoSave').getAttribute('aria-pressed'), 'true');
  const target = tally ? 'Formulas' : 'Transitions';
  await tab(target).click();
  await page.getByRole('tab', { name: target, selected: true }).waitFor();
  await tab('File').click();
  await button('Open example').click();
  await page.getByText('Saved in browser', { exact: true }).waitFor();
  await check();
  await verifyCommands(page.frames()[1], studio);
  console.log(studio, 'ribbon and AutoSave passed');
  await page.keyboard.press('Alt+q');
  const input = page.getByRole('searchbox', { name: 'Search commands' });
  await input.fill(tally ? 'Bold' : 'New Slide');
  await button(tally ? 'Bold' : 'New Slide').click();
  await idle();
  await button('Undo').click();
  await check();
  await button('Redo').click();
  await idle();
  await button('Undo').click();
  await check();
  const pending = page.waitForEvent('download');
  await button('Save').click();
  const file = await pending;
  assert.ok(file.suggestedFilename().endsWith(extension));
  const bytes = await readFile(await file.path());
  assert.equal(bytes.subarray(0, 2).toString(), 'PK');
  console.log(studio, 'command search, undo, redo and export passed');
  await idle();
  await tab('File').click();
  const pick = page.waitForEvent('filechooser');
  await button(tally ? 'Open workbook' : 'Open presentation').click();
  await (await pick).setFiles({ name: 'Office test' + extension, mimeType: 'application/octet-stream', buffer: bytes });
  await page.locator('.qr-name strong').filter({ hasText: 'Office test' }).waitFor({ state: 'attached' });
  await check();
  await button('Version history').click();
  const original = tally ? 'Quarterly Sales Dashboard' : 'Presentation2';
  await button('Switch to ' + original).click();
  await page.locator('.qr-name strong').filter({ hasText: original }).waitFor({ state: 'attached' });
  await check();
  await button('AutoSave').click();
  await page.reload();
  await tab('Home').waitFor({ timeout: 90000 });
  assert.equal(await button('AutoSave').getAttribute('aria-pressed'), 'false');
  await button('Version history').click();
  await page.getByRole('button', { name: new RegExp('^Restore ' + original) }).first().click();
  await page.locator('.qr-name strong').filter({ hasText: original }).waitFor({ state: 'attached' });
  await check();
  assert.equal(await page.getByRole('alert').count(), 0);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.locator('.qr-title').evaluate(node => node.scrollWidth <= node.clientWidth + 1));
  await button('Version history').click();
  await page.getByRole('dialog', { name: 'File' }).waitFor();
  await button('Close').click();
  if (!tally) {
    await button('Next slide').click();
    await page.getByText('Slide 2 of 3', { exact: true }).waitFor();
    await button('Previous slide').click();
    await page.getByText('Slide 1 of 3', { exact: true }).waitFor();
    await button('Slides and tools').click();
    assert.equal(await button('Slides and tools').getAttribute('aria-pressed'), 'true');
    await button('Slides and tools').click();
  }
  console.log(studio, 'reopen, switch, reload, recovery and phone layout passed');
}
