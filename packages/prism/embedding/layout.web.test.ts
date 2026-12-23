import assert from 'node:assert/strict';
import { test } from 'vitest';
import { layer, page, project } from './model.ts';
import { asMaster, canLink, duplicatePage, pageLayers, preflight, textFlow } from './layout.web.ts';

// Deterministic fixed-width metrics so line breaks can be tested without installed fonts.
const metrics = {
  save() {},
  restore() {},
  measureText(text: string) {
    return { width: [...text].length * 5, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 };
  },
} as unknown as CanvasRenderingContext2D;
const text = (copy = '') => layer('text', { text: copy, fontSize: 10, lineHeight: 1, width: 25, height: 10 });

test('a story flows through columns then across pages regardless of stacking order', () => {
  const lead = { ...text('First part mid next end'), columns: 2, width: 60, gutter: 10 };
  const tail = { ...text(), height: 20, textAlign: 'right' as const };
  lead.linkedFrameId = tail.id;
  const a = page({ layers: [lead] }),
    b = page({ layers: [tail] });
  const doc = project('Example', [b, a]);
  const flow = textFlow(doc, b, metrics);
  assert.deepEqual(
    flow.get(lead.id)?.lines.map((l) => [l.text, l.x]),
    [
      ['First', 0],
      ['part', 35],
    ]
  );
  assert.deepEqual(
    flow.get(tail.id)?.lines.map((l) => [l.text, l.x]),
    [
      ['mid', 10],
      ['next', 5],
    ]
  );
  assert.equal(flow.get(lead.id)?.overflow, '');
  assert.equal(flow.get(tail.id)?.overflow, 'end');
  assert.deepEqual(
    preflight(doc, metrics).map((i) => i.pageId),
    [b.id]
  );
  tail.height = 30;
  assert.equal(preflight(doc, metrics).length, 0);
});

test('existing target text survives linking and unlinking', () => {
  const lead = text('a\nb'),
    tail = { ...text('c'), height: 20 };
  lead.linkedFrameId = tail.id;
  const p = page({ layers: [tail, lead] }),
    doc = project('Example', [p]);
  assert.deepEqual(
    textFlow(doc, p, metrics)
      .get(tail.id)
      ?.lines.map((l) => l.text),
    ['b', 'c']
  );
  delete lead.linkedFrameId;
  assert.equal(textFlow(doc, p, metrics).get(tail.id)?.lines[0]?.text, 'c');
  assert.equal(lead.text, 'a\nb');
});

test('long words split at complete graphemes and empty paragraphs preserve vertical space', () => {
  const a = { ...text('1234e\u0301\n\n1234567'), height: 50 };
  const p = page({ layers: [a] });
  const flow = textFlow(project('Example', [p]), p, metrics);
  assert.deepEqual(
    flow.get(a.id)?.lines.map((l) => l.text),
    ['1234', 'e\u0301', '', '12345', '67']
  );
});

test('links cannot introduce cycles, conflicting inputs or cross between master and page', () => {
  const first = text(),
    second = text(),
    third = text(),
    footer = text();
  const a = page({ layers: [first, second] }),
    b = page({ layers: [third] });
  const doc = project('Example', [a, b]);
  doc.masters.push(page({ layers: [footer] }));
  first.linkedFrameId = second.id;
  assert.equal(canLink(doc, second, third), true);
  assert.equal(canLink(doc, second, first), false);
  assert.equal(canLink(doc, third, second), false);
  assert.equal(canLink(doc, first, first), false);
  assert.equal(canLink(doc, footer, first), false);
  assert.equal(canLink(doc, first, footer), false);
});

test('copies keep internal links and independent geometry without diverting external stories', () => {
  const first = text('abc'),
    second = text();
  first.linkedFrameId = second.id;
  second.linkedFrameId = 'external';
  const source = page({ layers: [first, second], masterId: 'master' });
  const copy = duplicatePage(source);
  assert.notEqual(source.id, copy.id);
  assert.notEqual(first.id, copy.layers[0]!.id);
  assert.equal(copy.layers[0]!.linkedFrameId, copy.layers[1]!.id);
  assert.equal(copy.layers[1]!.linkedFrameId, undefined);
  assert.equal(copy.masterId, source.masterId);
  assert.equal(asMaster(source).masterId, undefined);
  assert.equal(second.linkedFrameId, 'external');
});

test('live master page numbers are resolved without mutating the template', () => {
  const footer = text('{{page}} / {{pages}}');
  const master = page({ layers: [footer] });
  const a = page({ masterId: master.id }),
    b = page({ masterId: master.id, layers: [layer('ellipse')] });
  const doc = { ...project('Example', [a, b]), masters: [master] };
  assert.equal(pageLayers(doc, b)[0]?.text, '2 / 2');
  assert.equal(pageLayers(doc, b)[1]?.kind, 'ellipse');
  doc.pages.reverse();
  assert.equal(textFlow(doc, b, metrics).get(footer.id)?.lines[0]?.text, '1 / 2');
  assert.equal(footer.text, '{{page}} / {{pages}}');
});

test('preflight catches missing assets and objects beyond bleed while permitting edge artwork', () => {
  const a = page({ layers: [layer('image'), layer('rect', { x: -100, width: 90 }), layer('rect', { y: -300 })] });
  assert.deepEqual(
    preflight(project('Example', [a]), metrics).map((i) => i.layerId),
    [a.layers[0]!.id, a.layers[2]!.id]
  );
});
