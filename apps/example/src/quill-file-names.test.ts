import assert from 'node:assert/strict';
import test from 'node:test';
import { nextCopyName, quillImportType } from './quill-file-names.ts';

test('identifies Forge and Word content even when a provider hides the filename', () => {
  assert.equal(quillImportType(Uint8Array.of(78, 70, 68, 49)), 'nfd');
  assert.equal(quillImportType(Uint8Array.of(80, 75, 3, 4)), 'docx');
  assert.throws(() => quillImportType(new Uint8Array()), /Choose a Word/);
});

test('save copies preserve existing files and case variants', () => {
  assert.equal(nextCopyName('Notes', ['notes']), 'Notes (2)');
  assert.equal(nextCopyName('Q4 Notes.nfd', ['Q4 Notes.NFD', 'Q4 Notes (2).nfd']), 'Q4 Notes (3).nfd');
});
