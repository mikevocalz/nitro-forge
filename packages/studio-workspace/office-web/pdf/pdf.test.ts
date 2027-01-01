import assert from 'node:assert/strict';
import { createHash, createVerify } from 'node:crypto';
import { test } from 'node:test';
import { unzipSync } from 'fflate';
import forge from 'node-forge';
import { PDFDocument, PDFName, PDFRawStream, StandardFonts, decodePDFRawStream, degrees } from 'pdf-lib';
import { applySteps, emptyRecipe, outputName, pack } from './batch.ts';
import { createId, openId, signPdf } from './sign-pdf.ts';

const made = await createId('Ada Example', 'ada@example.com', 'pass-1234');

async function sample(options: { compressed?: boolean; turn?: number; form?: boolean } = {}) {
  const doc = await PDFDocument.create();
  doc.setTitle('Hidden title');
  const page = doc.addPage([612, 792]);
  page.drawText('Agreement', { x: 72, y: 700, font: await doc.embedFont(StandardFonts.Helvetica) });
  if (options.turn) page.setRotation(degrees(options.turn));
  if (options.form) {
    const field = doc.getForm().createTextField('Approver');
    field.setText('Dana');
    field.addToPage(page, { x: 72, y: 500, width: 200, height: 24 });
  }
  return doc.save({ useObjectStreams: options.compressed ?? false });
}

/** Checks each signature against the bytes it covers, without Folio's own code. */
function signatures(bytes: Uint8Array) {
  const raw = Buffer.from(bytes);
  return [...raw.toString('latin1').matchAll(/\/ByteRange \[(\d+) (\d+) (\d+) (\d+)\s*\]/g)].map(match => {
    const [start, first, second, last] = match.slice(1).map(Number) as [number, number, number, number];
    assert.equal(start, 0);
    const covered = Buffer.concat([raw.subarray(0, first), raw.subarray(second, second + last)]);
    const hex = raw.subarray(first + 1, second - 1).toString('latin1');
    const p7 = forge.pkcs7.messageFromAsn1(forge.asn1.fromDer(forge.util.hexToBytes(hex), { parseAllBytes: false } as never)) as unknown as {
      certificates: forge.pki.Certificate[]; rawCapture: { signature: string; authenticatedAttributes: forge.asn1.Asn1[] };
    };
    const set = forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SET, true, p7.rawCapture.authenticatedAttributes);
    const signed = Buffer.from(forge.asn1.toDer(set).getBytes(), 'latin1');
    const digest = createHash('sha256').update(covered).digest();
    const pem = forge.pki.publicKeyToPem(p7.certificates[0]!.publicKey);
    return {
      name: p7.certificates[0]!.subject.getField('CN').value as string, whole: second + last === raw.length,
      valid: signed.includes(digest) && createVerify('sha256').update(signed).verify(pem, Buffer.from(p7.rawCapture.signature, 'latin1')),
    };
  });
}

test('an ID opens only with its password', () => {
  assert.equal(openId(made.file, 'pass-1234').name, 'Ada Example');
  assert.throws(() => openId(made.file, 'wrong'), /password does not open/);
  assert.throws(() => openId(new Uint8Array([1, 2, 3]), ''), /not a \.p12/);
});

for (const compressed of [false, true]) test(`two people can sign a ${compressed ? 'compressed' : 'plain'} PDF`, async () => {
  const source = await sample({ compressed, form: true });
  const second = (await createId('Bo Example', '', 'pass-1234')).id;
  const once = await signPdf(source, made.id, { reason: 'Approved (v1)', page: 0 });
  const twice = await signPdf(once, second, { page: 0 });
  assert.deepEqual(twice.subarray(0, source.length), source, 'the original bytes are untouched');
  assert.deepEqual(signatures(twice), [
    { name: 'Ada Example', valid: true, whole: false }, { name: 'Bo Example', valid: true, whole: true },
  ]);
  const doc = await PDFDocument.load(twice);
  assert.deepEqual(doc.getForm().getFields().map(f => f.getName()), ['Approver', 'Signature1', 'Signature2']);
  const [a, b] = doc.getPage(0).node.Annots()!.asArray().slice(-2).map(ref => String(doc.context.lookup(ref)).match(/\/Rect \[ ([^\]]+)/)![1]);
  assert.notEqual(a, b, 'visible signatures do not overlap');
  const tampered = twice.slice();
  tampered[tampered.indexOf(0x41, 200)] = 0x42;
  assert.ok(signatures(tampered).every(s => !s.valid));
});

test('a certified PDF that allows no changes is refused', async () => {
  const doc = await PDFDocument.load(await sample());
  const reference = doc.context.obj({ TransformMethod: 'DocMDP', TransformParams: { P: 1 } });
  doc.catalog.set(PDFName.of('Perms'), doc.context.obj({ DocMDP: { Reference: [reference] } }));
  await assert.rejects(signPdf(await doc.save(), made.id), /does not allow changes/);
});

const content = async (bytes: Uint8Array) => {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  return { doc, text: doc.context.enumerateIndirectObjects().map(([, o]) =>
    o instanceof PDFRawStream ? Buffer.from(decodePDFRawStream(o).decode()).toString('latin1') : String(o)).join('\n') };
};
const hex = (value: string) => Buffer.from(value).toString('hex').toUpperCase();

test('a batch marks, numbers, flattens and cleans', async () => {
  for (const turn of [0, 90, 180, 270]) {
    const { doc, text } = await content(await applySteps(await sample({ turn, form: true }),
      { ...emptyRecipe, watermark: 'DRAFT', numbers: true, flatten: true, clean: true }));
    assert.ok(text.includes(hex('DRAFT')) && text.includes(hex('1 / 1')));
    assert.equal(doc.getForm().getFields().length, 0);
    assert.equal(doc.getTitle(), undefined);
    assert.ok(!text.includes('Hidden title') && !text.includes(hex('Hidden title')));
  }
});

test('a batch refuses files it would damage', async () => {
  await assert.rejects(applySteps(await signPdf(await sample(), made.id), emptyRecipe), /digitally signed/);
  await assert.rejects(applySteps(new Uint8Array([1, 2]), emptyRecipe), /not a PDF/);
  await assert.rejects(applySteps(await sample(), { ...emptyRecipe, watermark: '下書き' }), /Western/);
  const doc = await PDFDocument.load(await sample({ form: true }));
  (doc.catalog.lookup(PDFName.of('AcroForm')) as unknown as { set(k: PDFName, v: unknown): void }).set(PDFName.of('XFA'), doc.context.obj([]));
  await assert.rejects(applySteps(await doc.save(), emptyRecipe), /XFA/);
});

test('results come back as one file, a zip, or a combined PDF', async () => {
  const file = { name: 'a.pdf', bytes: await sample() };
  assert.equal(await pack([file], emptyRecipe), file);
  assert.deepEqual(Object.keys(unzipSync((await pack([file, file], emptyRecipe)).bytes)), ['a.pdf', 'a (2).pdf']);
  const combined = await pack([file, file], { ...emptyRecipe, combine: true });
  assert.equal((await PDFDocument.load(combined.bytes)).getPageCount(), 2);
  assert.equal(outputName('Plan.PDF', ' v2/final'), 'Plan v2-final.pdf');
});
