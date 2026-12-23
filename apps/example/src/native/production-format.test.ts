import { test } from 'node:test';
import assert from 'node:assert/strict';
import { productionFormat } from './production-format.ts';

test('all production editors recognize Forge snapshots by magic bytes', () => {
  for (const id of ['folio', 'cadence', 'splice', 'motion'] as const) {
    assert.equal(productionFormat(id, Buffer.from('NFD1file')), 'nfd');
    assert.throws(() => productionFormat(id, Buffer.from('NFD')));
  }
});

test('PDF imports are exclusive to Folio and reject mislabeled data', () => {
  const bytes = Buffer.from('%PDF-1.7');
  assert.equal(productionFormat('folio', bytes), 'pdf');
  assert.throws(() => productionFormat('folio', Buffer.from('invalid.pdf')));
  assert.throws(() => productionFormat('cadence', bytes));
  assert.throws(() => productionFormat('splice', bytes));
  assert.throws(() => productionFormat('motion', bytes));
});
