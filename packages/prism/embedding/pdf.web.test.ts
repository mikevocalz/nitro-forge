import assert from 'node:assert/strict';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream, type PDFPage } from 'pdf-lib';
import { test, vi } from 'vitest';
import { layer, page, project, type Page, type RenderPage } from './model.ts';
import { exportPdf } from './pdf.web.ts';

const unexpected: RenderPage = async () => {
  throw new Error('Unexpected canvas render');
};
const red = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGP8z8DAwMAAAAYIAQHLR3Z1AAAAAElFTkSuQmCC';
const canvas = {
  toBlob(finish: BlobCallback) {
    finish(new Blob([Uint8Array.from(atob(red), (c) => c.charCodeAt(0))], { type: 'image/png' }));
  },
} as HTMLCanvasElement;

function operators(out: PDFPage) {
  const streams = out.node.Contents();
  assert.ok(streams instanceof PDFArray);
  return new TextDecoder().decode(decodePDFRawStream(streams.lookup(0, PDFRawStream)).decode());
}

test('96 px per inch, separate page sizes, bleed and crop marks outside the artwork', async () => {
  const doc = project('Press', [
    page({ width: 816, height: 1056, bleed: 12 }),
    page({ width: 96, height: 48, bleed: 0 }),
  ]);
  const plain = await PDFDocument.load(await exportPdf(doc, unexpected));
  assert.equal(plain.getCreator(), 'Prism');
  assert.equal(plain.getTitle(), 'Press');
  assert.equal(plain.getPageCount(), 2);
  assert.deepEqual(plain.getPage(0).getMediaBox(), { x: 0, y: 0, width: 612, height: 792 });
  assert.deepEqual(plain.getPage(0).getBleedBox(), plain.getPage(0).getTrimBox());
  assert.deepEqual(plain.getPage(1).getSize(), { width: 72, height: 36 });
  const proof = await PDFDocument.load(await exportPdf(doc, unexpected, { bleed: true, marks: true, creator: 'Lumen' }));
  assert.equal(proof.getCreator(), 'Lumen');
  const first = proof.getPage(0);
  assert.deepEqual(first.getTrimBox(), { x: 27, y: 27, width: 612, height: 792 });
  assert.deepEqual(first.getBleedBox(), { x: 18, y: 18, width: 630, height: 810 });
  assert.deepEqual(first.getMediaBox(), { x: 0, y: 0, width: 666, height: 846 });
  assert.equal(operators(first).match(/^0\.25 w$/gm)?.length, 8);
  assert.deepEqual(proof.getPage(1).getTrimBox(), { x: 18, y: 18, width: 72, height: 36 });
  await assert.rejects(exportPdf(project('Empty', []), unexpected), /Add a page/);
});

test('master gradients, curves, blend and even-odd fill stay vector, hidden layers stay hidden', async () => {
  const master = page({
    layers: [layer('ellipse', { gradient: { end: '#ffcccc', angle: 90 }, blend: 'multiply' })],
  });
  const doc = project('Shapes', [
    page({
      masterId: master.id,
      layers: [layer('polygon', { fillRule: 'evenodd' }), layer('rect', { visible: false, blur: 2 })],
    }),
  ]);
  doc.masters.push(master);
  const out = (await PDFDocument.load(await exportPdf(doc, unexpected))).getPage(0);
  assert.match(operators(out), / c\n[\s\S]* sh\n[\s\S]*f\*\n/);
  const { Resources, XObject, ExtGState } = out.node.normalizedEntries();
  assert.equal(XObject.keys().length, 0);
  assert.equal(ExtGState.keys().length, 1);
  assert.equal(Resources.lookup(PDFName.of('Shading'), PDFDict).keys().length, 1);
});

test('unfiltered photos are embedded once across pages, canvas effects isolate affected layers', async () => {
  const photo = layer('image', { src: 'data:image/png;base64,' + red });
  const masked = layer('rect', { blend: 'destination-out' });
  const blurred = layer('ellipse', { blur: 4, opacity: 0.4 });
  const p = page({ layers: [photo] });
  const q = page({ layers: [layer('rect'), masked, layer('image', { src: photo.src! }), blurred] });
  const calls: Page[] = [];
  const render: RenderPage = async (_doc, input, bleed) => {
    assert.equal(bleed, true);
    calls.push(input);
    return canvas;
  };
  const pdf = await PDFDocument.load(await exportPdf(project('Photos', [p, q]), render, { bleed: true }));
  assert.deepEqual(
    calls.map((c) => c.layers.map((l) => l.id)),
    [q.layers.slice(0, 2).map((l) => l.id), [blurred.id]]
  );
  assert.equal(calls[1]?.background, 'none');
  assert.equal(calls[1]?.layers[0]?.opacity, 1);
  assert.equal(blurred.opacity, 0.4);
  const ref = pdf.getPage(0).node.normalizedEntries().XObject.values()[0]!;
  assert.ok(pdf.getPage(1).node.normalizedEntries().XObject.values().includes(ref));
});

test('page tokens are selectable PDF text and non-WinAnsi content uses the canvas renderer', async () => {
  const metrics = { save() {}, restore() {}, measureText: (text: string) => ({ width: text.length * 5 }) };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => metrics }) });
  try {
    const master = page({
      layers: [layer('text', { text: '{{page}}/{{pages}}', gradient: { end: '#ff00ff', angle: 0 } })],
    });
    const unicode = layer('text', { text: '東京' });
    const doc = project('Text', [page({ masterId: master.id }), page({ masterId: master.id, layers: [unicode] })]);
    doc.masters.push(master);
    const calls: Page[] = [];
    const pdf = await PDFDocument.load(
      await exportPdf(doc, async (_doc, p) => {
        calls.push(p);
        return canvas;
      })
    );
    assert.match(operators(pdf.getPage(0)), /<312F32> Tj/i);
    assert.match(operators(pdf.getPage(1)), /<322F32> Tj/i);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.layers[0]?.id, unicode.id);
    assert.equal(calls[0]?.masterId, undefined);
  } finally {
    vi.unstubAllGlobals();
  }
});
