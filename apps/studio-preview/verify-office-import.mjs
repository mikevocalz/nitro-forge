import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { editors, openEditor, saved, until } from './verify-office-safety.mjs';

const workspace = createRequire(new URL('../../packages/studio-workspace/package.json', import.meta.url));
const { PDFDocument, StandardFonts, degrees } = workspace('pdf-lib');

/** Page n is a full-page photo whose colour gives its number away: red rises by 6 a page, and the left edge is darker. */
const red = page => page * 6;
async function album(page, count, width = 1240, height = 1754) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let n = 1; n <= count; n++) {
    const photo = await page.evaluate(([red, width, height]) => {
      const canvas = document.createElement('canvas');
      Object.assign(canvas, { width, height });
      const ink = canvas.getContext('2d');
      const image = ink.createImageData(width, height);
      for (let i = 0, seed = red + 1; i < image.data.length; i += 4) {
        // Grain, so the file is as heavy as a real photo.
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        const grain = (seed >> 16) % 24 - 12;
        const top = (i / 4 / width) < height / 2;
        image.data.set([red, (top ? 180 : 90) + grain, 150 + grain, 255], i);
      }
      ink.putImageData(image, 0, 0);
      return canvas.toDataURL('image/jpeg', 0.92);
    }, [red(n), width, height]);
    const sheet = doc.addPage([595, 842]);
    sheet.drawImage(await doc.embedJpg(photo), { x: 0, y: 0, width: 595, height: 842 });
    sheet.drawText('Photo ' + n, { x: 40, y: 40, size: 18, font });
    if (n === 3) sheet.setRotation(degrees(90));
  }
  return Buffer.from(await doc.save());
}

/** Average colours at points of a PNG, given as shares of its size. */
const colours = (page, png, points) => page.evaluate(async ([png, points]) => {
  const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob());
  const canvas = new OffscreenCanvas(image.width, image.height);
  const ink = canvas.getContext('2d');
  ink.drawImage(image, 0, 0);
  return points.map(([x, y]) => {
    const { data } = ink.getImageData(Math.floor(x * image.width) - 4, Math.floor(y * image.height) - 4, 9, 9);
    return [0, 1, 2].map(channel => { let sum = 0; for (let i = channel; i < data.length; i += 4) sum += data[i]; return Math.round(sum / 81); });
  });
}, [png, points]);

export async function verifyImport(browser, base, id) {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 }, acceptDownloads: true });
  const errors = [];
  try {
    const page = await openEditor(context, base, id, errors);
    const heavy = await album(page, 40);
    assert.ok(heavy.length > 15e6, 'the test file is heavy: ' + heavy.length);
    const file = { name: 'photos.pdf', mimeType: 'application/pdf', buffer: heavy };
    const dialog = page.getByRole('dialog');
    const button = name => dialog.getByRole('button', { name, exact: true });
    const idle = () => page.waitForFunction(() => !document.querySelector('button[aria-label="Save"]').disabled);
    const start = async () => {
      await idle();
      if (id === 'folio') {
        await page.getByRole('tab', { name: 'Organize', exact: true }).click();
        await page.getByRole('tab', { name: 'Organize', exact: true, selected: true }).waitFor();
        await idle();
        await page.getByRole('button', { name: 'Import pages', exact: true }).click();
      } else {
        await page.getByRole('tab', { name: 'File', exact: true }).click();
        await page.getByRole('button', { name: 'Slides from PDF', exact: true }).click();
      }
      await dialog.getByLabel('PDF', { exact: true }).setInputFiles(file);
      await dialog.locator('.nf-sheets li').nth(39).waitFor({ state: 'attached', timeout: 90_000 });
    };
    const { execute, request } = editors[id];
    await start();
    assert.equal(await dialog.getByLabel('Pages', { exact: true }).inputValue(), '1-40');
    await until(page, async () => await dialog.locator('.nf-sheet canvas').count() >= 8, 'pages are drawn as they come into view');
    // The pictures are the pages: page 2 is redder than page 1 by six.
    const shown = await dialog.locator('.nf-sheet canvas').evaluateAll(list => list.slice(0, 2).map(canvas => canvas.getContext('2d').getImageData(canvas.width / 2, canvas.height / 4, 1, 1).data[0]));
    assert.ok(Math.abs(shown[0] - red(1)) < 8 && shown[1] > shown[0], 'thumbnails show their own page: ' + shown);
    await dialog.getByLabel('Pages', { exact: true }).fill('41');
    await dialog.getByText('Use page numbers from 1 to 40').waitFor();
    assert.ok(await button('Import').or(dialog.getByRole('button', { name: /^Import \d/ })).isDisabled());

    if (id === 'folio') {
      const pages = async () => (await request(page, 'ui.state')).documents.find(doc => doc.active).pages;
      const exported = async () => {
        await idle();
        const [saved] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export', exact: true }).click()]);
        return PDFDocument.load(await readFile(await saved.path()));
      };
      await request(page, 'ui.set', { key: 'page', value: '1' });
      await dialog.getByLabel('Pages', { exact: true }).fill('5, 3, 40');
      await button('Turn page 5').click();
      await button('Import 3 pages').click();
      await dialog.waitFor({ state: 'detached', timeout: 120_000 });
      assert.equal(await pages(), 6);
      const one = await exported();
      // Field Notes pages are 540 wide, and the photos are 595.
      assert.deepEqual(one.getPages().map(sheet => [Math.round(sheet.getWidth()), sheet.getRotation().angle]), [[540, 0], [595, 90], [595, 90], [595, 0], [540, 0], [540, 0]]);
      await idle();
      await page.getByRole('button', { name: 'Undo', exact: true }).click();
      await until(page, async () => await pages() === 3, 'one undo takes the pages back');
      // Every page, four to a sheet, before the first page.
      await start();
      await dialog.getByLabel('Pages on a sheet').selectOption('4');
      await dialog.getByLabel('Put them').selectOption('before');
      await request(page, 'ui.set', { key: 'page', value: '1' });
      await button('Import 10 pages').click();
      await dialog.waitFor({ state: 'detached', timeout: 180_000 });
      await saved(page).waitFor();
      const sheets = await exported();
      assert.deepEqual(sheets.getPages().map(sheet => Math.round(sheet.getWidth())), [...Array(10).fill(595), 540, 540, 540]);
    } else {
      const slides = async () => (await execute(page, 'document.inspect')).slides.length;
      const render = async slide => (await execute(page, 'file.render', { slide, scale: 1 })).png;
      // Cancel part of the way: nothing is added.
      await dialog.getByLabel('Pages', { exact: true }).fill('1-40');
      await button('Import 40 slides').click();
      await dialog.getByRole('button', { name: /^Cancel, [1-9]/ }).dispatchEvent('click', {}, { timeout: 60_000 });
      await dialog.getByText('Stopped. Nothing was added.').waitFor();
      assert.equal(await slides(), 1);
      await button('Import 40 slides').click();
      await dialog.waitFor({ state: 'detached', timeout: 300_000 });
      assert.equal(await slides(), 41);
      const [side, middle] = await colours(page, await render(40), [[.05, .5], [.5, .25]]);
      assert.ok(side.every(value => value > 245), 'the whole page fits, with white beside it');
      assert.ok(Math.abs(middle[0] - red(40)) < 8, 'slide 41 is page 40: ' + middle);
      await idle();
      await page.getByRole('button', { name: 'Undo', exact: true }).click();
      await until(page, async () => await slides() === 1, 'one undo takes the slides back');
      await start();
      await dialog.getByLabel('Pages', { exact: true }).fill('9-6');
      await dialog.getByLabel('Pages on a slide').selectOption('2');
      await dialog.getByLabel('Copy the page text to the speaker notes').check();
      await button('Import 2 slides').click();
      await dialog.waitFor({ state: 'detached', timeout: 120_000 });
      const [left, right] = await colours(page, await render(1), [[.25, .25], [.75, .25]]);
      assert.ok(Math.abs(left[0] - red(9)) < 8 && Math.abs(right[0] - red(8)) < 8, `two pages share a slide in order: ${left} ${right}`);
      assert.match((await execute(page, 'slide.inspect', { index: 1 })).notes, /Photo 9\s+Photo 8/);
      await start();
      await dialog.getByLabel('Pages', { exact: true }).fill('2');
      await dialog.getByLabel('Page size').selectOption('fill');
      await button('Import 1 slide').click();
      await dialog.waitFor({ state: 'detached', timeout: 120_000 });
      const { slide } = (await execute(page, 'document.inspect')).selection;
      const [corner] = await colours(page, await render(slide), [[.03, .1]]);
      assert.ok(Math.abs(corner[0] - red(2)) < 8, 'the page fills the slide: ' + corner);
    }
    assert.deepEqual(errors, [], 'no uncaught errors in ' + id);
  } finally { await context.close(); }
  console.log(id + ' PDF import passed');
}
