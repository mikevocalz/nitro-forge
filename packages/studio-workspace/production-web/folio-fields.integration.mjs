import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { fillableFields, fieldValue, fillFields, UnsupportedForm } from './folio-fields.web.ts';

test('text, multiline and checkbox fields survive export while private and read-only fields stay untouched', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage();
  const form = doc.getForm();
  const name = form.createTextField('name'.repeat(90));
  name.enableMultiline();
  name.addToPage(page);
  form.createCheckBox('confirm').addToPage(page);
  const fixed = form.createTextField('fixed');
  fixed.setText('read only');
  fixed.enableReadOnly();
  form.createTextField('secret').enablePassword();
  form.createTextField('file').enableFileSelection();
  const values = ['First line\n' + 'Very long text '.repeat(12), true];
  assert.deepEqual(fillableFields(doc).map(fieldValue), ['', false]);
  fillFields(doc, values);
  const reopened = await PDFDocument.load(await doc.save());
  assert.deepEqual(fillableFields(reopened).map(fieldValue), values);
  assert.equal(reopened.getForm().getTextField('fixed').getText(), 'read only');
});

test('a hybrid XFA packet must survive even a refused fill request', async () => {
  const doc = await PDFDocument.create();
  doc.getForm().createTextField('ordinary');
  const xfa = PDFName.of('XFA');
  const packet = PDFString.of('sample packet');
  const dict = doc.catalog.getAcroForm().dict;
  dict.set(xfa, packet);
  assert.throws(() => fillableFields(doc), UnsupportedForm);
  assert.throws(() => fillFields(doc, ['abc']), UnsupportedForm);
  assert.equal(dict.get(xfa), packet);
});
