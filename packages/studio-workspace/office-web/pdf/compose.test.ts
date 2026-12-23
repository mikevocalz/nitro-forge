import assert from 'node:assert/strict';
import test from 'node:test';
import { PDFDocument, degrees } from 'pdf-lib';
import { cells, composePages, formatPages, parsePages } from './compose.ts';

test('page lists read ranges in both directions and refuse what is not there', () => {
  assert.deepEqual(parsePages('1-3, 8, 5-4', 8), [0, 1, 2, 7, 4, 3]);
  assert.deepEqual(parsePages('', 8), []);
  for (const wrong of ['0', '9', '1-', 'two', '3;4']) assert.equal(parsePages(wrong, 8), undefined, wrong);
  for (const pages of [[0, 1, 2, 7, 4, 3], [0, 1], [3, 2, 1, 0], [5], [2, 2]]) assert.deepEqual(parsePages(formatPages(pages), 9), pages);
  assert.equal(formatPages([0, 1, 2, 7]), '1-3, 8');
});

test('chosen pages keep their order, size and turns', async () => {
  const source = await PDFDocument.create();
  for (let i = 0; i < 5; i++) source.addPage([300 + i, 400]).drawText('page');
  source.getPage(2).setRotation(degrees(90));
  const bytes = await source.save();
  const one = await PDFDocument.load(await composePages(bytes, [{ page: 4, turn: 0 }, { page: 2, turn: 90 }, { page: 0, turn: 270 }], 1));
  assert.deepEqual(one.getPages().map(page => [page.getWidth(), page.getRotation().angle]), [[304, 0], [302, 180], [300, 270]]);
  const picks = [0, 1, 3, 4, 0].map(page => ({ page, turn: 0 }));
  const two = await PDFDocument.load(await composePages(bytes, picks, 2));
  assert.deepEqual([two.getPageCount(), two.getPage(0).getWidth(), two.getPage(0).getHeight()], [3, 400, 300]);
  assert.equal((await PDFDocument.load(await composePages(bytes, picks, 4))).getPageCount(), 2);
});

test('cancelling stops the work', async () => {
  const source = await PDFDocument.create();
  for (let i = 0; i < 20; i++) source.addPage().drawText('page');
  const stop = new AbortController();
  await assert.rejects(composePages(await source.save(), source.getPages().map((_, page) => ({ page, turn: 0 })), 2, done => { if (done > 4) stop.abort(); }, stop.signal), { name: 'AbortError' });
});

test('four to a sheet read left to right, then down', () => {
  const [a, b, c] = cells(4, 612, 792);
  assert.ok(a!.x < b!.x && a!.y === b!.y && c!.y < a!.y && c!.x === a!.x);
});
