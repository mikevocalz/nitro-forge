import { useRef, useState } from 'react';
import { PDFCheckBox, PDFDocument, PDFTextField } from 'pdf-lib';
import { ChromeButton as Button } from '../../quill/embedding/quill-chrome.web';
import { downloadPdf, exportPdf, validatePdfCopy, type Edit, type Source } from './folio-document.web';

// Form values are isolated from draft storage. Only the downloaded copy receives them.
export function FillCopy({ base, source, edits }: { base: string; source: Source; edits: Edit[] }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [fields, setFields] = useState<(PDFTextField | PDFCheckBox)[]>([]);
  const [values, setValues] = useState<(string | boolean)[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function inspect() {
    modal.current?.showModal();
    setFields([]);
    setValues([]);
    setMessage('');
    setBusy(true);
    try {
      const doc = await PDFDocument.load(source.bytes);
      const form = doc.getForm();
      const inputs = form.getFields().filter((f): f is PDFTextField | PDFCheckBox =>
        !f.isReadOnly() && (f instanceof PDFCheckBox || (f instanceof PDFTextField && !f.isPassword() && !f.isFileSelector())));
      setFields(inputs);
      setValues(inputs.map(f => f instanceof PDFCheckBox ? f.isChecked() : f.getText() ?? ''));
      if (!inputs.length) setMessage('No fillable text fields or checkboxes found in this PDF.');
    } catch { setMessage('Could not read this form.'); }
    finally { setBusy(false); }
  }
  async function save() {
    const captured = [...values];
    setMessage('');
    setBusy(true);
    try {
      const doc = await PDFDocument.load(await exportPdf(source, edits));
      const form = doc.getForm();
      fields.forEach((field, i) => {
        const value = captured[i];
        if (typeof value === 'boolean') {
          const box = form.getCheckBox(field.getName());
          if (value) box.check(); else box.uncheck();
        } else if (typeof value === 'string') {
          form.getTextField(field.getName()).setText(value);
        }
      });
      const bytes = await validatePdfCopy(base, await doc.save());
      downloadPdf(bytes, source.name, 'filled');
      modal.current?.close();
    } catch { setMessage('Could not fill this PDF. Check the field lengths and use Western Latin text.'); }
    finally { setBusy(false); }
  }
  const change = (at: number, value: boolean | string) => setValues(prev => prev.map((v, i) => i === at ? value : v));
  return <>
    <Button label="Fill form" icon="review" className="qf-text" onPress={() => void inspect()}>Fill form</Button>
    <dialog ref={modal} aria-label="Fill PDF form" style={{ whiteSpace: 'normal' }}
      onCancel={event => { if (busy) event.preventDefault(); }}
      onClose={() => { setFields([]); setValues([]); }}>
      <section><strong>Fill a copy</strong><Button label="Close form" icon="close" disabled={busy} onPress={() => modal.current?.close()} /></section>
      <p>Text fields and checkboxes are included only in the downloaded copy. Closing this window discards your entries.</p>
      {busy && <p role="status">Preparing form…</p>}
      {message && <p role="alert">{message}</p>}
      <fieldset disabled={busy} style={{ border: 0, margin: 0, padding: 0 }}>
        {fields.map((field, i) => <label key={field.getName()} style={{ display: 'grid', gap: 5, marginBottom: 12, whiteSpace: 'normal' }}>
          {field.getName()}
          {field instanceof PDFCheckBox ?
            <input type="checkbox" checked={!!values[i]} onChange={e => change(i, e.target.checked)} /> :
            field.isMultiline() ?
              <textarea maxLength={field.getMaxLength()} value={String(values[i])} onChange={e => change(i, e.target.value)} /> :
              <input type="text" style={{ width: '100%' }} maxLength={field.getMaxLength()} value={String(values[i])} onChange={e => change(i, e.target.value)} />}
        </label>)}
        {fields.length > 0 && <Button label="Export filled PDF" className="qf-primary" disabled={busy} onPress={() => void save()}>Export filled PDF</Button>}
      </fieldset>
    </dialog>
  </>;
}
