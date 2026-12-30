import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { verifyPrismPainting } from './verify-prism-painting.mjs';

/** Exercise the browser's actual WASM, pointer gestures, drafts and interchange files. */
export async function verifyPrismStudio(page, base) {
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const tab = (name) => page.getByRole('tab', { name, exact: true });
  const open = async (name, buffer) => {
    await btn('File').click();
    const [picker] = await Promise.all([page.waitForEvent('filechooser'), btn('Open file').click()]);
    await picker.setFiles({ name, mimeType: 'application/octet-stream', buffer });
  };
  const download = async (button, suffix) => {
    const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
    assert.ok(file.suggestedFilename().endsWith('.' + suffix));
    return readFile(await file.path());
  };
  const save = async () => JSON.parse(await download(btn('Save a copy'), 'prism'));
  const drag = async (x, y, width, height) => {
    const box = await page.locator('.ps-stage .ps-sheet > canvas').boundingBox();
    const start = (a, b) => [box.x + a * box.width, box.y + b * box.height];
    await page.mouse.move(...start(x, y));
    await page.mouse.down();
    await page.mouse.move(...start(x + width, y + height), { steps: 8 });
    await page.mouse.up();
  };
  await page.goto(new URL('#/apps/prism', base).href);
  await tab('Vector').waitFor();
  assert.equal(await btn('AutoSave').getAttribute('aria-pressed'), 'true');
  await btn('Rectangle').click();
  await drag(0.2, 0.22, 0.28, 0.26);
  const rect = page.locator('.ps-layer-name').filter({ hasText: 'Rectangle' });
  await rect.waitFor();
  await btn('Undo').click();
  await rect.waitFor({ state: 'detached' });
  await btn('Redo').click();
  assert.equal((await rect.getAttribute('data-active')) ?? (await rect.getAttribute('aria-pressed')), 'true');
  await rect.waitFor();
  const color = page.getByLabel('Hex color', { exact: true });
  const changedColor = async (previous) => {
    await page.waitForFunction((before) => {
      const field = document.querySelector('input[aria-label="Hex color"]');
      return field && field.value !== before && /^[0-9A-F]{6}$/.test(field.value);
    }, previous);
    return color.inputValue();
  };
  const start = await color.inputValue();
  await page.getByLabel('Hue', { exact: true }).click({ position: { x: 76, y: 8 } });
  const tinted = await changedColor(start);
  assert.notEqual(tinted, start, 'wheel changes the selected fill');
  await page.getByLabel('Saturation and brightness', { exact: true }).click();
  const shaded = await changedColor(tinted);
  assert.notEqual(shaded, tinted, 'SV field changes the selected fill');
  await btn('Undo').click();
  assert.equal(await changedColor(shaded), tinted, 'undo restores the exact hue before the SV change');
  await page.keyboard.press('Alt+q');
  const input = page.getByRole('combobox', { name: 'Search commands' });
  await input.fill('Convert to curves');
  await input.press('Enter');
  await page.locator('.ps-nodes circle[data-node]').first().waitFor();
  await tab('Pixel').click();
  await btn('Add pixel layer').click();
  await drag(0.25, 0.3, 0.2, 0.1);
  const edited = await save();
  const layers = edited.pages[0].layers;
  assert.equal(layers.at(-2).kind, 'path');
  assert.match(layers.at(-1).src, /^data:image\/png;base64,/);
  await verifyComposition(page, { btn, tab, save, download, drag });
  await tab('Layout').click();
  await btn('Duplicate page').click();
  await page.getByText('Page 2 of 4', { exact: true }).waitFor();
  await btn('Preflight').click();
  await page.getByRole('dialog').waitFor();
  await btn('Close').click();
  await page.waitForFunction(() => document.querySelector('.ps-title')?.textContent.match(/Saved \d/));
  const saved = await save();
  assert.equal(saved.pages.length, 4);
  await page.reload();
  await btn('File').click();
  await btn('Open a copy of ' + saved.title).click();
  await btn('Page navigator').filter({ hasText: '1 / 4' }).waitFor();
  assert.deepEqual(await save(), saved);
  await open('example.prism', Buffer.from(JSON.stringify(edited)));
  await btn('Page navigator').filter({ hasText: '1 / 3' }).waitFor();
  assert.deepEqual(await save(), edited);
  const invalid = structuredClone(saved);
  invalid.pages[0].layers.at(-1).src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';
  await open('broken.prism', Buffer.from(JSON.stringify(invalid)));
  await page.getByRole('alert').waitFor();
  await btn('Close message').click();
  assert.deepEqual(await save(), edited);
  for (const [format, header] of [
    ['png', 'PNG'],
    ['svg', '<svg'],
    ['pdf', '%PDF'],
    ['psd', '8BPS'],
    ['jpeg', 'JFIF'],
    ['webp', 'WEBP'],
  ]) {
    await btn('Export').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Format', { exact: true }).selectOption(format);
    const data = await download(dialog.getByRole('button', { name: 'Export', exact: true }), format);
    assert.ok(data.subarray(0, 256).includes(header), format + ' header');
    assert.ok(data.length > 1024, format + ' content');
  }
  await verifyPrismPainting(page, { btn, tab, open, save, download });
  await open('example.prism', Buffer.from(JSON.stringify(edited)));
  await btn('Page navigator').filter({ hasText: '1 / 3' }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.ps-inspector').waitFor({ state: 'detached' });
  await tab('Layout').click();
  await btn('Toggle inspector').click();
  await btn('Add page').click();
  await page.getByText('Page 2 of 4', { exact: true }).waitFor();
  await btn('Toggle inspector').click();
  for (const width of [320, 375, 390, 430, 640, 724, 768, 880, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const fits = await page
      .locator('.ps-studio-bar')
      .evaluate((e) => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight);
    assert.ok(fits, 'entire header visible at ' + width);
  }
  await btn('AutoSave').click();
  assert.equal(await btn('AutoSave').getAttribute('aria-pressed'), 'false');
  await btn('Rectangle').click();
  await drag(0.17, 0.29, 0.2, 0.15);
  await page.locator('.ps-title').getByText(/^Not saved/).waitFor();
  const leaving = page.waitForEvent('dialog');
  const exit = btn('All apps').click();
  const prompt = await leaving;
  assert.match(prompt.message(), /unsaved edits/);
  await prompt.dismiss();
  await exit;
  await page.locator('.ps-title').getByText(/^Not saved/).waitFor();
  await btn('AutoSave').click();
  await page.locator('.ps-title').getByText(/Saved \d/).waitFor();
  await btn('Open page Cover').click();
  await tab('Layers').click();
  await page.locator('.ps-layer-name').filter({ hasText: 'Festival title' }).click();
  const alignment = page.getByRole('radiogroup', { name: 'Text alignment' });
  await alignment.getByRole('radio', { name: 'Center' }).click();
  await alignment.getByRole('radio', { name: 'Center', checked: true }).waitFor();
  assert.equal(await alignment.getByRole('radio', { checked: true }).count(), 1);
  const text = (await save()).pages[0].layers.find((l) => l.name === 'Festival title');
  assert.equal(text.textAlign, 'center');
  // A workspace preference has no place in project history, pixels or exports.
  const editGrid = async () => {
    await btn('File').click();
    await btn('Transparency grid').click();
    await page.getByRole('dialog', { name: 'Transparency grid' }).waitFor();
  };
  const sheet = page.locator('.ps-stage > .ps-sheet');
  const appearance = () => sheet.evaluate((el) => getComputedStyle(el).backgroundImage);
  const original = await appearance();
  await page.setViewportSize({ width: 320, height: 720 });
  await editGrid();
  await page.getByLabel('Checker size').selectOption('16');
  const preview = page.getByRole('img', { name: 'Transparency preview' });
  await preview.waitFor();
  assert.equal(await preview.evaluate((el) => getComputedStyle(el).backgroundSize), '32px 32px');
  await btn('Cancel').click();
  assert.equal(await sheet.evaluate((el) => getComputedStyle(el).backgroundSize), '16px 16px');
  await editGrid();
  await page.getByLabel('Checker size').selectOption('4');
  await page.getByLabel('Color 1', { exact: true }).fill('#89abcd');
  await page.getByLabel('Color 2', { exact: true }).fill('#89abcd');
  assert.equal(await preview.evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(137, 171, 205)');
  await btn('Apply').click();
  await page.setViewportSize({ width: 1280, height: 860 });
  assert.equal(await appearance(), 'none');
  assert.deepEqual((await save()).pages[0].layers.find((l) => l.name === 'Festival title'), text);
  await page.reload();
  await tab('Vector').waitFor();
  assert.equal(await sheet.evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(137, 171, 205)');
  await page.keyboard.press('Shift+g');
  assert.equal(await sheet.evaluate((el) => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
  await page.keyboard.press('Shift+g');
  await btn('File').click();
  await btn('New project').click();
  await page.getByLabel('Transparent', { exact: true }).check();
  await btn('Create').click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await btn('Rectangle').click();
  await drag(0.2, 0.2, 0.28, 0.28);
  const beforeSample = await save();
  await btn('Ellipse').click();
  await color.fill('1155BB');
  await color.press('Enter');
  const canvas = page.locator('.ps-stage canvas');
  const bounds = await canvas.boundingBox();
  assert.equal(await color.inputValue(), '1155BB');
  await canvas.click({ modifiers: ['Alt'], position: { x: bounds.width * 0.1, y: bounds.height * 0.1 } });
  assert.equal(await color.inputValue(), '1155BB', 'An empty pixel must preserve the current fill');
  await canvas.click({ modifiers: ['Alt'], position: { x: bounds.width * 0.3, y: bounds.height * 0.3 } });
  assert.deepEqual(await save(), beforeSample, 'Alt sampling must not create or recolor a layer');
  await drag(0.56, 0.55, 0.25, 0.25);
  const drawing = await save();
  const shapes = drawing.pages[0].layers;
  assert.equal(shapes.length, 2);
  assert.equal(shapes[1].kind, 'ellipse');
  assert.equal(shapes[1].fill, shapes[0].fill);
  await btn('Export').click();
  const exportDialog = page.getByRole('dialog');
  await exportDialog.getByLabel('Format', { exact: true }).selectOption('png');
  const png = await download(exportDialog.getByRole('button', { name: 'Export', exact: true }), 'png');
  const alpha = await page.evaluate(async (bytes) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    const ctx = new OffscreenCanvas(1, 1).getContext('2d');
    ctx.drawImage(image, 0, 0);
    image.close();
    return ctx.getImageData(0, 0, 1, 1).data[3];
  }, [...png]);
  assert.equal(alpha, 0, 'Workspace preview must not leak into transparent PNG pixels');
  await editGrid();
  await btn('Restore defaults').click();
  await btn('Apply').click();
  assert.equal(await appearance(), original);
  assert.deepEqual(await save(), drawing);
  console.log(
    'Prism gestures, undo, command search, pages, draft recovery, corruption, six exports and mobile panels passed'
  );
}

/** Adjustment layers, clipping, effects and geometry, read back from the exported picture. */
async function verifyComposition(page, { btn, tab, save, download, drag }) {
  const pictured = async (points) => {
    await btn('Export').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Format', { exact: true }).selectOption('png');
    const png = await download(dialog.getByRole('button', { name: 'Export', exact: true }), 'png');
    return page.evaluate(
      async ([data, points]) => {
        const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob());
        const canvas = new OffscreenCanvas(image.width, image.height);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0);
        return points.map(([x, y]) => [...ctx.getImageData(x * image.width, y * image.height, 1, 1).data.subarray(0, 3)]);
      },
      [png.toString('base64'), points]
    );
  };
  const undo = async (times) => {
    for (let i = 0; i < times; i++) await btn('Undo').click();
  };
  const tool = (name) => page.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name, exact: true });
  const before = await save();
  const spots = [[0.03, 0.03], [0.5, 0.95]];
  const plain = await pictured(spots);
  await btn('Add adjustment layer').click();
  await btn('Add Invert').click();
  const inverted = await pictured(spots);
  plain.forEach((rgb, i) => rgb.forEach((n, c) => assert.ok(Math.abs(255 - n - inverted[i][c]) <= 1, 'invert reaches every layer')));
  assert.equal((await save()).pages[0].layers.find((l) => l.kind === 'adjust').adjust.type, 'invert');
  await undo(1);
  assert.deepEqual(await pictured(spots), plain, 'undo removes the adjustment');

  await tab('Vector').click();
  await tool('Rectangle').click();
  await drag(0.1, 0.1, 0.2, 0.2);
  await tool('Rectangle').click();
  await drag(0.2, 0.1, 0.2, 0.2);
  const count = (await save()).pages[0].layers.length;
  await btn('Clip to layer below').click();
  const [inside, outside] = await pictured([[0.25, 0.2], [0.37, 0.2]]);
  assert.notDeepEqual(inside, outside, 'a clipped layer shows only inside its base');
  await btn('Release clip').click();
  await tool('Move').click();
  await page.locator('.ps-layer-name').nth(1).click({ modifiers: ['Shift'] });
  await btn('Subtract shapes').click();
  await page.waitForFunction((n) => document.querySelectorAll('.ps-layer').length === n - 1, count);
  const cut = (await save()).pages[0].layers.at(-1);
  assert.equal(cut.kind, 'path');
  assert.ok(cut.nodes.some((n) => n.close));
  await tab('Effects').click();
  await page.getByRole('checkbox', { name: 'Shadow' }).check();
  assert.ok((await save()).pages[0].layers.at(-1).effects.shadow);
  await undo(6);
  assert.deepEqual((await save()).pages, before.pages, 'undo returns to the exact artwork');
  await tab('Pixel').click();
}
