import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { expect } from 'playwright/test';

const workspace = createRequire(new URL('../../packages/studio-workspace/package.json', import.meta.url));

export async function verifyFolioSignatures(page, click, download, savedFolioRevision) {
  const upload = async (name, buffer) => {
    await page.locator('input[type=file]').setInputFiles({ name, mimeType: 'application/pdf', buffer });
    await page.getByText(name, { exact: true }).first().waitFor();
  };
  const paper = page.locator('.nf-stage .folio-paper svg');
  const name = 'Ada Example';
  await page.getByRole('radio', { name: 'Signature', exact: true }).click();
  const input = page.getByLabel('Signature name');
  await input.fill(name);
  await paper.click({ button: 'right' });
  await expect(input).toHaveValue(name);
  await expect(paper.locator('text')).toHaveCount(0);
  await paper.click({ position: { x: 2, y: 2 } });
  await expect(paper.locator('text')).toHaveText(name);
  await click('Undo');
  await expect(paper.locator('text')).toHaveCount(0);
  await click('Redo');
  await savedFolioRevision(page, 'reviewed.pdf', 1, 1);
  await page.reload();
  await click('Local drafts');
  await click('Restore reviewed.pdf');
  await expect(paper.locator('text')).toHaveText(name);
  const copy = await download('Export PDF', '%PDF-');
  await upload('marked.pdf', copy);
  await click('Find in PDF');
  await page.getByLabel('Find text', { exact: true }).fill(name);
  await expect(page.getByLabel('Page number')).toHaveValue('2');

  // Simulate an existing signature dictionary in an object stream. This is
  // metadata detection only, never a cryptographic validity assertion.
  const { PDFDocument, PDFName, PDFString } = workspace('pdf-lib');
  const doc = await PDFDocument.load(copy);
  const value = doc.context.obj({ Type: 'Sig', Name: PDFString.of('Fixture signer'), ByteRange: [0, 50, 100, 25] });
  const field = doc.context.obj({ FT: 'Sig', T: PDFString.of('Approval'), V: value });
  doc.catalog.set(PDFName.of('AcroForm'), doc.context.obj({ Fields: [doc.context.register(field)] }));
  const signed = Buffer.from(await doc.save());
  await upload('protected.pdf', signed);
  await expect(page.getByText('Fixture signer', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fill form' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Move page later' })).toBeDisabled();
  await expect(page.getByRole('radio', { name: 'Signature' })).toHaveCount(0);
  await expect(page.getByRole('radio', { name: 'Stamp' })).toHaveCount(0);
  await click('Next page');
  await expect(page.getByLabel('Page number')).toHaveValue('2');
  assert.deepEqual(await download('Export PDF', '%PDF-'), signed);
  field.delete(PDFName.of('V'));
  doc.setTitle('Proof sheet');
  doc.setCreationDate(new Date('2022-04-05T10:30:00Z'));
  doc.setModificationDate(new Date('2024-12-09T16:40:00Z'));
  const unsigned = Buffer.from(await doc.save());
  await upload('unsigned.pdf', unsigned);
  await page.getByText('PDF properties', { exact: true }).click();
  for (const value of ['Proof sheet', '2022-04-05T10:30:00.000Z', '2024-12-09T16:40:00.000Z'])
    await expect(page.getByText(value, { exact: true })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Signature' })).toBeVisible();
  await page.getByRole('radio', { name: 'Ink', exact: true }).click();
  await paper.hover();
  const box = await paper.boundingBox();
  const move = dx => page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2);
  await page.mouse.down({ button: 'right' });
  await move(10);
  const stroke = paper.locator('polyline');
  await expect(stroke).toHaveCount(0);
  await page.mouse.down({ button: 'left' });
  await move(20);
  await expect(stroke).toHaveAttribute('points', /\S+ \S+/);
  const finished = await stroke.getAttribute('points');
  await page.mouse.up({ button: 'left' });
  await expect(stroke).toHaveCount(1);
  await move(40);
  await page.mouse.up({ button: 'right' });
  await expect(stroke).toHaveAttribute('points', finished);
  await page.getByRole('radio', { name: 'Eraser', exact: true }).click();
  await paper.hover();
  const at = await paper.boundingBox();
  await page.mouse.click(at.x + at.width / 2 + 15, at.y + at.height / 2);
  await expect(stroke).toHaveCount(0);
  await click('Undo');
  await expect(stroke).toHaveAttribute('points', finished);
  await click('Redo');
  await savedFolioRevision(page, 'unsigned.pdf', 1, 2, 0, 1);
  assert.deepEqual(await download('Export PDF', '%PDF-'), unsigned);
  await page.reload();
  await click('Local drafts');
  await click('Restore unsigned.pdf');
  await expect(paper).toBeVisible();
  await expect(stroke).toHaveCount(0);
  await click('Undo');
  await expect(stroke).toHaveCount(1);
  await click('Redo');
  await expect(stroke).toHaveCount(0);

  // Redo can race the auto-save after restoring the erased draft. Wait
  // for its checkpoint so opening a new file cannot prompt for discard.
  await savedFolioRevision(page, 'unsigned.pdf', 1, 2, 0, 1);

  const formDoc = await PDFDocument.create();
  const formPage = formDoc.addPage();
  const form = formDoc.getForm();
  const customer = form.createTextField('Customer');
  customer.addToPage(formPage, { x: 40, y: 650, width: 220, height: 30 });
  await upload('fillable.pdf', Buffer.from(await formDoc.save()));
  await click('Fill form');
  await page.getByRole('textbox', { name: 'Customer' }).fill('Ada Example');
  const filled = await download('Export filled PDF', '%PDF-');
  const reopened = await PDFDocument.load(filled);
  assert.equal(reopened.getForm().getTextField('Customer').getText(), 'Ada Example');

  // Search folded text while showing the actual characters in the PDF.
  const numbers = await PDFDocument.create();
  for (const text of ['12 – 34', '12–34', '12-34']) numbers.addPage().drawText(text);
  await upload('numbers.pdf', Buffer.from(await numbers.save()));
  await click('Find in PDF');
  await page.getByLabel('Find text', { exact: true }).fill('１２-３４');
  await expect(page.getByLabel('Page number')).toHaveValue('2');
  await expect(page.getByText('1 / 2 pages', { exact: true })).toBeVisible();
  await click('Next matching page');
  await expect(page.getByLabel('Page number')).toHaveValue('3');
  await verifyStamps(page, click, upload, download);
  const pdf = await PDFDocument.create();
  for (let i = 0; i < 12; i++) pdf.addPage([300, 420]);
  await upload('thumbnails.pdf', Buffer.from(await pdf.save()));
  const before = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 650 });
  try {
    const pageNumber = page.getByLabel('Page number');
    await pageNumber.fill('12');
    await pageNumber.press('Enter');
    await expect(pageNumber).toHaveValue('12');
    for (let reopen = 0; reopen < 2; reopen++) {
      await click('Pages');
      const panel = page.getByRole('complementary', { name: 'Page thumbnails' });
      const selected = panel.getByRole('button', { name: 'Page 12', exact: true });
      await expect(selected).toHaveAttribute('aria-pressed', 'true');
      await expect(selected).toBeInViewport();
      assert.ok(await panel.evaluate(el => el.scrollTop > 0));
      await click('Pages');
    }
  } finally {
    if (before) await page.setViewportSize(before);
  }
  await verifyFolioOcr(page, click, upload, PDFDocument);
}

// This fixture contains only pixels on its second page. PDF.js text extraction
// cannot satisfy the query. Run the bundled WASM recognizer without a mock.
export async function verifyFolioOcr(page, click, upload, PDFDocument) {
  const scanned = await PDFDocument.create();
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 900, 400);
    ctx.fillStyle = 'black';
    ctx.font = 'bold 88px sans-serif';
    ctx.fillText('NITRO FORGE', 50, 220);
    return canvas.toDataURL().split(',')[1];
  });
  scanned.addPage([900, 400]);
  scanned.addPage([900, 400]).drawImage(await scanned.embedPng(Buffer.from(png, 'base64')));
  await upload('scanned.pdf', Buffer.from(await scanned.save()));
  await click('Find in PDF');
  const query = page.getByLabel('Find text', { exact: true });
  await query.fill('nitro');
  const empty = page.getByText('No matching pages', { exact: true });
  await expect(empty).toBeVisible();
  await click('Recognize text');
  await click('Cancel OCR');
  await expect(page.getByText('OCR cancelled')).toBeVisible();
  await click('Recognize text');
  await click('Rotate page clockwise');
  await expect(page.getByRole('button', { name: 'Cancel OCR' })).toHaveCount(0);
  await click('Undo');
  await click('Recognize text');
  await expect(page.getByText('NITRO FORGE', { exact: true })).toBeVisible({ timeout: 30000 });
  await expect(page.getByLabel('Page number')).toHaveValue('2');
  await query.fill('forge');
  await expect(page.getByText('1 / 1 pages', { exact: true })).toBeVisible();
  await click('Close search');
  await click('Find in PDF');
  await query.fill('forge');
  await expect(empty).toBeVisible();
}

// The rotated crop box is shorter than the long edge label at its default size.
export async function verifyStamps(page, click, upload, download) {
  const { PDFDocument, PDFName } = workspace('pdf-lib');
  const original = await PDFDocument.create();
  const sheet = original.addPage([300, 460]);
  sheet.setCropBox(10, 20, 256, 408);
  sheet.node.set(PDFName.of('UserUnit'), original.context.obj(2));
  await upload('stamp.pdf', Buffer.from(await original.save()));
  await click('Rotate page clockwise');
  const tool = name => page.getByRole('radio', { name, exact: true });
  await tool('Stamp').click();
  const confidential = tool('Confidential');
  await confidential.focus();
  await page.keyboard.press('Enter');
  await expect(confidential).toHaveAttribute('aria-checked', 'true');
  const paper = page.locator('.nf-stage .folio-paper svg');
  const text = paper.locator('text');
  await expect(text).toHaveCount(0);
  await paper.press('Enter');
  await expect(text).toHaveText('CONFIDENTIAL');
  await expect(paper.locator('rect')).toHaveCount(1);
  await click('Undo');
  await expect(text).toHaveCount(0);
  await click('Redo');
  await expect(text).toHaveCount(1);

  await tool('Text').click();
  const label = 'LONG NOTE '.repeat(10).trim();
  await page.getByLabel('Annotation text').fill(label);
  const { width } = await paper.boundingBox();
  await paper.click({ position: { x: width - 2, y: 2 } });
  await expect(text.last()).toHaveText(label);
  const inside = await paper.evaluate(svg => {
    const bounds = svg.getBoundingClientRect();
    return [...svg.querySelectorAll('rect, text')].every(el => {
      const box = el.getBoundingClientRect();
      return box.left >= bounds.left - 1 && box.right <= bounds.right + 1 &&
        box.top >= bounds.top - 1 && box.bottom <= bounds.bottom + 1;
    });
  });
  assert.ok(inside, 'rotated labels and frame fit inside the visible crop');
  const copy = await download('Export PDF', '%PDF-');
  await upload('proof.pdf', copy);
  await click('Find in PDF');
  await page.getByLabel('Find text', { exact: true }).fill('CONFIDENTIAL');
  await expect(page.getByText('1 / 1 pages', { exact: true })).toBeVisible();
  await click('Close search');
}
