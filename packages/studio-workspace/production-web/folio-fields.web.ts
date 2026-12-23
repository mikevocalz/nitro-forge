import { PDFCheckBox, PDFDocument, PDFName, PDFTextField } from 'pdf-lib';

export class UnsupportedForm extends Error {}

export function fillableFields(doc: PDFDocument) {
  // Calling getForm() on a hybrid PDF would silently remove its XFA packet.
  if (doc.catalog.getAcroForm()?.dict.has(PDFName.of('XFA'))) {
    throw new UnsupportedForm('This PDF uses XFA. Fill it in an XFA-compatible reader to preserve the form.');
  }
  return doc.getForm().getFields().filter((f): f is PDFTextField | PDFCheckBox =>
    !f.isReadOnly() && (f instanceof PDFCheckBox || (f instanceof PDFTextField && !f.isPassword() && !f.isFileSelector())));
}

export function fieldValue(field: PDFTextField | PDFCheckBox) {
  return field instanceof PDFCheckBox ? field.isChecked() : field.getText() ?? '';
}

export function fillFields(doc: PDFDocument, values: readonly (string | boolean)[]) {
  const fields = fillableFields(doc);
  if (fields.length !== values.length) throw new Error('Form changed during export');
  fields.forEach((field, i) => {
    const value = values[i];
    // Preserve the appearance and formatting of untouched controls.
    if (fieldValue(field) === value) return;
    if (field instanceof PDFCheckBox && typeof value === 'boolean') {
      if (value) field.check(); else field.uncheck();
    } else if (field instanceof PDFTextField && typeof value === 'string') {
      field.setText(value);
    } else throw new Error('Field type changed during export');
  });
}
