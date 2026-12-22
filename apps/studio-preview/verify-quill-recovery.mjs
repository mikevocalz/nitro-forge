import assert from 'node:assert/strict';

/** Exercise the actual WordCraft encoder and decoder, including recovery after reload. */
export async function verifyQuillRecovery(page, base) {
  await page.addInitScript(() => {
    window.showSaveFilePicker = async () => {
      if (!window.retryQuillSave) throw new DOMException('Cancelled', 'AbortError');
      return { createWritable: async () => ({
        write: async bytes => { window.savedQuillBytes = bytes.byteLength; }, close: async () => {},
      }) };
    };
  });
  const downloads = [];
  page.on('download', download => downloads.push(download.suggestedFilename()));
  await page.goto(new URL('#/apps/quill', base).href);
  const button = name => page.getByRole('button', { name, exact: true });
  const saved = page.getByText('Saved in browser', { exact: true });
  // A cold WordCraft download and WASM compilation can exceed the default 30 seconds.
  await button('New blank document').click({ timeout: 120_000 });
  await button('AutoSave').waitFor({ timeout: 120_000 });
  const runtime = await (await page.locator('iframe').elementHandle()).contentFrame();
  await runtime.waitForFunction(() => !!window.wordcraft);
  await page.waitForFunction(() => document.activeElement === document.querySelector('iframe'));
  await page.keyboard.press('Alt+q');
  const search = page.getByRole('searchbox', { name: 'Search commands' });
  await search.waitFor();
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Search commands');
  await button('Close panel').click();
  await page.waitForFunction(() => document.activeElement === document.querySelector('iframe'));
  await page.keyboard.press('Control+b');
  await page.keyboard.type('First draft');
  await saved.waitFor();
  await page.keyboard.type(' with edits');
  await saved.waitFor({ state: 'hidden' });
  await saved.waitFor();
  await button('Documents').click();
  const drafts = page.getByRole('region', { name: 'Saved drafts' });
  await drafts.locator('summary').first().waitFor();
  assert.deepEqual(downloads, [], 'AutoSave should never trigger a download');
  await page.reload();
  await drafts.locator('summary').first().click();
  await drafts.locator('details button').last().click();
  await button('AutoSave').waitFor({ timeout: 120_000 });
  const restored = await (await page.locator('iframe').elementHandle()).contentFrame();
  await restored.waitForFunction(async () =>
    (await window.wordcraft.docInspect({})).blocks.some(block => block.text === 'First draft'));
  await page.keyboard.press('Control+Home');
  await restored.waitForFunction(async () => (await window.wordcraft.execute('format.state', {})).bold);
  await button('Documents').click();
  await drafts.getByRole('button', { name: /^Restore (?!.* from ).* as a copy$/ }).first().click();
  await restored.waitForFunction(async () =>
    (await window.wordcraft.docInspect({})).blocks.some(block => block.text === 'First draft with edits'));
  await button('AutoSave').click();
  assert.equal(await button('AutoSave').getAttribute('aria-pressed'), 'false');
  await button('Export').click();
  await button('PDF').click();
  await page.getByText('Save cancelled. Retry from Export.').waitFor();
  await restored.evaluate(() => { window.retryQuillSave = true; });
  await button('Export').click();
  await button('Retry save').click();
  await restored.waitForFunction(() => window.savedQuillBytes > 100);
}
