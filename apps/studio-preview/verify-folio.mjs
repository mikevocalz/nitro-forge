import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { verifyCommands } from '../../tooling/upstream/commands.mjs';

const workspace = createRequire(new URL('../../packages/studio-workspace/package.json', import.meta.url));
const { PDFDocument, PDFRawStream, StandardFonts, decodePDFRawStream } = workspace('pdf-lib');
const { unzipSync } = workspace('fflate');

/** Everything a file holds, decompressed, with text shown as hex or plain. Finds text a viewer would not show. */
async function contents(bytes) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const parts = doc.context.enumerateIndirectObjects().map(([, object]) => {
    if (!(object instanceof PDFRawStream)) return String(object);
    try { return Buffer.from(decodePDFRawStream(object).decode()).toString('latin1'); } catch { return ''; }
  });
  return Buffer.from(bytes).toString('latin1') + parts.join('\n');
}
const holds = (text, value) => text.includes(value) || text.toLowerCase().includes(Buffer.from(value).toString('hex'));

async function contract() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  ['Service Agreement 2026', 'Account code SECRET-48213', 'Monthly fee is 1200 dollars'].forEach((line, i) =>
    page.drawText(line, { x: 72, y: 700 - i * 40, size: 16, font }));
  return Buffer.from(await doc.save({ useObjectStreams: false }));
}

/** Browser acceptance for Folio: each check reads the PDF that comes out, not the screen. */
export async function verifyFolio(page, base) {
  const button = name => page.getByRole('button', { name, exact: true });
  const tab = name => page.getByRole('tab', { name, exact: true });
  const downloads = [];
  page.on('download', file => downloads.push(file.suggestedFilename()));
  const editor = () => page.frames().find(frame => frame.url().includes('pdfcraft'));
  const call = (method, params = null) => editor().evaluate(async ([method, params]) => {
    const wake = setInterval(() => dispatchEvent(new Event('hashchange')), 40);
    try { return await document.getElementById('pdfcraft').request(method, params); } finally { clearInterval(wake); }
  }, [method, params]);
  const run = id => call('ui.command', { id });
  const until = async (test, message) => {
    for (const deadline = Date.now() + 90_000; !await test();) {
      assert.ok(Date.now() < deadline, message);
      await page.waitForTimeout(200);
    }
  };
  const idle = () => page.waitForFunction(() => !document.querySelector('button[aria-label="Save"]').disabled);
  const file = async action => {
    await idle();
    const [saved] = await Promise.all([page.waitForEvent('download'), action()]);
    return { name: saved.suggestedFilename(), bytes: await readFile(await saved.path()) };
  };
  const exported = () => file(() => button('Export').click());
  const open = async (name, buffer) => {
    await idle();
    await page.locator('input[type=file]').first().setInputFiles({ name, mimeType: 'application/pdf', buffer });
    await page.locator('.qr-name strong').filter({ hasText: name }).waitFor({ state: 'attached' });
    await idle();
  };
  const tool = async name => {
    await idle();
    await button('Folio files').click();
    await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
  };

  await page.goto(new URL('#/apps/folio', base).href);
  await tab('Edit').waitFor({ timeout: 90_000 });
  await verifyCommands(editor(), 'folio');
  for (const name of ['Edit', 'Comment', 'Organize', 'Sign', 'Forms', 'Scan & OCR', 'Protect', 'Redact', 'Convert', 'View']) {
    await idle();
    await tab(name).click();
    await page.getByRole('tab', { name, exact: true, selected: true }).waitFor();
  }
  console.log('folio tabs passed');

  // Folio's own tools stand beside the page, never on it, and PdfCraft's stay hidden.
  const box = selector => page.locator(selector).first().boundingBox();
  const [side, stage] = [await box('.fo-rail'), await box('.nf-stage')];
  assert.ok(side.x >= 0 && side.x + side.width <= stage.x + 1, 'the tool rail does not cover the page');
  assert.equal(await page.locator('.fo-rail').evaluate(rail => [...rail.querySelectorAll('button')].filter(b => {
    const r = rail.getBoundingClientRect(), k = b.getBoundingClientRect();
    return k.left < r.left || k.right > r.right || k.bottom > r.bottom;
  }).length), 0, 'every tool on the rail is whole');
  const comments = async () => (await call('ui.commands')).commands.find(c => c.id === 'comment.flatten').enabled;
  await tab('Comment').click();
  await idle();
  await button('Rectangle').first().click();
  await idle();
  for (let i = 0; i < 2; i++) { await button('Color and line').click(); await idle(); await page.waitForTimeout(300); if (!i) assert.equal((await call('ui.state')).side_panels.tools_open, false, 'the engine keeps its tool list closed'); }
  assert.equal(await comments(), false, 'opening the colors draws nothing');
  await tab('View').click();
  for (const name of ['Thumbnails', 'Comments', 'Bookmarks', 'Attachments']) {
    await idle();
    await button(name).first().click();
    const panel = page.locator('.fo-side').filter({ hasText: name });
    await panel.waitFor();
    // The first look counts: a panel that opens wide and shrinks is a fault.
    const width = (await panel.boundingBox()).width;
    assert.ok(width <= 302, `${name} opens ${width}px wide`);
  }
  await idle();
  await page.locator('.fo-side button').click();
  await page.locator('.fo-side').waitFor({ state: 'detached' });
  console.log('folio rail and side panels passed');

  await run('page.rotate');
  await page.getByText(/^Saved \d/).waitFor();
  assert.deepEqual(downloads, [], 'AutoSave does not download files');
  const turned = await PDFDocument.load((await exported()).bytes);
  assert.equal(turned.getPage(0).getRotation().angle, 90);
  await button('Undo').click();
  await idle();
  assert.equal((await PDFDocument.load((await exported()).bytes)).getPage(0).getRotation().angle, 0);
  assert.equal(downloads.length, 2, 'each export makes one file');
  console.log('folio AutoSave, undo and export passed');

  await open('contract.pdf', await contract());
  await tab('Edit').click();
  await idle();
  const [sheet] = (await call('ui.state')).active.pages_on_screen;
  const unit = (sheet.rect[2] - sheet.rect[0]) / 612;
  const frame = await page.locator('iframe').boundingBox();
  const press = async (x, y) => {
    const spot = [frame.x + sheet.rect[0] + x * unit, frame.y + sheet.rect[1] + (792 - y) * unit];
    await page.mouse.move(spot[0] - 4, spot[1]);
    await page.mouse.move(...spot);
    await page.waitForTimeout(150);
    await page.mouse.click(...spot);
    await page.waitForTimeout(500);
  };
  await page.waitForTimeout(800);
  await press(150, 624);
  await page.keyboard.press('ControlOrMeta+a');
  await page.waitForTimeout(200);
  await page.keyboard.type('Monthly fee is 1450 dollars', { delay: 20 });
  await press(400, 400);
  await until(async () => (await call('ui.state')).documents.find(d => d.active).dirty, 'the text edit was applied');

  await run('redact.search');
  await page.waitForTimeout(600);
  await editor().locator('canvas').first().focus();
  await page.keyboard.type('SECRET-48213', { delay: 20 });
  await call('ui.key', { key: 'Enter' });
  const ready = async id => (await call('ui.commands')).commands.find(c => c.id === id).enabled;
  await until(() => ready('redact.apply'), 'the text was marked');
  await call('ui.key', { key: 'Escape' });
  await page.waitForTimeout(400);
  await run('redact.apply');
  await page.waitForTimeout(600);
  await call('ui.key', { key: 'Enter' });
  await until(async () => !await ready('redact.apply'), 'the redaction was applied');
  const redacted = await contents((await exported()).bytes);
  assert.ok(holds(redacted, '1450 dollars') || holds(redacted, '1450'), 'the new text is in the PDF');
  for (const gone of ['SECRET', '48213', '1200']) assert.ok(!holds(redacted, gone), gone + ' is not left anywhere in the file');
  console.log('folio text editing and permanent redaction passed');

  await tool('Sign with certificate');
  await page.getByLabel('Create an ID').check();
  await page.getByLabel('Name', { exact: true }).fill('Forge Check');
  for (const label of ['Password', 'Password again']) await page.getByLabel(label, { exact: true }).fill('forge-check');
  const [id] = await Promise.all([page.waitForEvent('download'), button('Create and download ID').click()]);
  assert.equal(id.suggestedFilename(), 'Forge Check ID.p12');
  const [first] = await Promise.all([page.waitForEvent('download'), button('Sign and download').click()]);
  const signed = await readFile(await first.path());
  await page.locator('.qr-name strong').filter({ hasText: 'contract signed.pdf' }).waitFor({ state: 'attached' });
  assert.deepEqual((await exported()).bytes, signed, 'exporting a signed PDF leaves it exactly as it was');
  console.log('folio certificate signing passed');

  // A page that is only a picture of text, so finding words proves recognition ran.
  const picture = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [1700, 2200];
    const ink = canvas.getContext('2d');
    ink.fillStyle = '#fff';
    ink.fillRect(0, 0, 1700, 2200);
    ink.fillStyle = '#000';
    ink.font = '46px Arial, Helvetica, sans-serif';
    ink.fillText('Scanned invoice number', 200, 300);
    return canvas.toDataURL('image/png');
  });
  const scan = await PDFDocument.create();
  scan.addPage([612, 792]).drawImage(await scan.embedPng(picture), { x: 0, y: 0, width: 612, height: 792 });
  await tool('Batch');
  await page.getByLabel('PDFs').setInputFiles([
    { name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await scan.save()) },
    { name: 'plain.pdf', mimeType: 'application/pdf', buffer: await contract() },
    { name: 'signed.pdf', mimeType: 'application/pdf', buffer: signed },
  ]);
  await page.getByLabel('Recognize text in scans').check();
  await page.getByLabel('Add page numbers').check();
  const [zip] = await Promise.all([page.waitForEvent('download', { timeout: 240_000 }), button('Run on 3 files').click().catch(() =>
    page.getByRole('button', { name: 'Run on 3 files' }).click())]);
  const results = unzipSync(await readFile(await zip.path()));
  assert.deepEqual(Object.keys(results).sort(), ['plain edited.pdf', 'scan edited.pdf']);
  await page.getByText('It is digitally signed. Changing it would break the signature.').waitFor();
  await button('Close').click();
  await open('scan edited.pdf', Buffer.from(results['scan edited.pdf']));
  await call('ui.set', { key: 'find', value: 'invoice' });
  assert.ok(holds(await contents(results['plain edited.pdf']), '1 / 1'));
  assert.match(await contents(results['scan edited.pdf']), /\/ToUnicode|Identity-H|WinAnsi/, 'the scan gained a text layer');
  console.log('folio batch with text recognition passed');

  await page.reload();
  await tab('Edit').waitFor({ timeout: 90_000 });
  await button('Version history').click();
  await page.getByRole('button', { name: /^Restore contract/ }).first().click();
  await page.locator('.qr-name strong').filter({ hasText: 'contract' }).waitFor({ state: 'attached' });
  assert.equal(await page.getByRole('alert').count(), 0);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.locator('.qr-title').evaluate(node => node.scrollWidth <= node.clientWidth + 1));
  console.log('folio recovery and phone layout passed');
}
