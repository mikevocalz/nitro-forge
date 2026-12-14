import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { preview } from 'vite';

// Run from apps/studio-preview after both web exports. Pass the Expo output
// directory as the first argument and the Vite output directory as the second.
async function verify(browser, outDir, path) {
  await access(resolve(outDir, 'index.html'));
  const server = await preview({
    configFile: false,
    preview: { host: '127.0.0.1', port: 0 },
    build: { outDir },
  });
  const base = 'http://127.0.0.1:' + server.httpServer.address().port + '/';
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(60000);
  try {
    await page.goto(base);
    const splice = page.getByRole('link', { name: /^Open Splice/ });
    await splice.waitFor();
    assert.equal(await splice.count(), 1);
    assert.equal(await page.getByRole('link', { name: /^Open Motion/ }).count(), 0);
    await page.goto(base + path + 'motion');
    await page.waitForURL(base + path + 'splice?workspace=motion');
    const modes = page.getByRole('radiogroup', { name: 'Splice workspace' });
    const motion = modes.getByRole('radio', { name: 'Motion', checked: true, exact: true });
    await motion.waitFor();
    assert.equal(await page.getByRole('slider', { name: 'Playhead', exact: true }).count(), 1);
    if (path === '#/apps/') {
      // Re-enter an already mounted editor without resetting its playhead.
      await modes.getByRole('radio', { name: 'Edit', exact: true }).click();
      const playhead = page.getByRole('slider', { name: 'Playhead', exact: true });
      await playhead.press('ArrowRight');
      const before = await playhead.inputValue();
      assert.ok(Number(before) > 0);
      await page.goto(base + '#/');
      await page.getByRole('link', { name: /^Continue in Splice/ }).waitFor();
      await page.goto(base + path + 'motion');
      await motion.waitFor();
      assert.equal(await playhead.inputValue(), before);
    }
    assert.deepEqual(errors, []);
    console.log(path, 'one launcher card and legacy Motion link passed');
  } catch (error) {
    console.error(page.url(), errors, (await page.locator('body').innerText()).slice(0, 1000));
    throw error;
  } finally {
    await page.close();
    await server.close();
  }
}

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
  args: ['--disable-gpu'],
});
try {
  await verify(browser, resolve(process.argv[3] ?? 'dist'), '#/apps/');
  await verify(browser, resolve(process.argv[2] ?? '../example/dist'), 'editor/');
} finally {
  await browser.close();
}
