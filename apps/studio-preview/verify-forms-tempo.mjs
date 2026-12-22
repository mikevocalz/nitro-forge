import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
const workspace = createRequire(new URL('../../packages/studio-workspace/package.json', import.meta.url));

export async function verifySmallForm(page) {
  const { PDFDocument } = workspace('pdf-lib');
  const doc = await PDFDocument.create();
  const sheet = doc.addPage();
  const name = 'Project'.repeat(32);
  const note = doc.getForm().createTextField(name);
  note.enableMultiline();
  note.addToPage(sheet, { width: 360, height: 72 });
  const buffer = Buffer.from(await doc.save());
  await page.locator('input[type=file]').setInputFiles({ name: 'layout.pdf', mimeType: 'application/pdf', buffer });
  await page.getByText('layout.pdf', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Fill form', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Fill PDF form' });
  const value = 'First line\n' + 'A long form value '.repeat(8);
  await dialog.getByRole('textbox').fill(value);
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'long field name fits phone dialog');
  const [saved] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'Export filled PDF' }).click(),
  ]);
  const reopened = await PDFDocument.load(await readFile(await saved.path()));
  assert.equal(reopened.getForm().getTextField(name).getText(), value);
}

export async function verifyTempo(tempo) {
  const original = await tempo.inputValue();
  await tempo.fill('147');
  await tempo.press('Escape');
  assert.equal(await tempo.inputValue(), original);
  await tempo.fill('+132');
  await tempo.press('Enter');
  assert.equal(await tempo.inputValue(), '132');
}
