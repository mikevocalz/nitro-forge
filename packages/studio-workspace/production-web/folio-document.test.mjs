import assert from 'node:assert/strict';
import test from 'node:test';
import { PDFDocument } from 'pdf-lib';
import { validatePdfCopy } from './folio-document.web.ts';

test('an exported PDF must reopen before Folio treats it as saved', async () => {
  const doc = await PDFDocument.create();
  doc.addPage();
  const bytes = await doc.save();
  assert.equal(await validatePdfCopy(bytes), bytes);
  await assert.rejects(validatePdfCopy(Uint8Array.from([37, 80, 68, 70, 45])));
});
