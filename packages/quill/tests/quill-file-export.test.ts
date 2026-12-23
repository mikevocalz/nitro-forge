import { describe, expect, it } from 'vitest';
import { quillExportTargets } from '../embedding/quill-file-export';

describe('Quill copy destinations', () => {
  it('keeps the source path separate even when WordCraft hides its extension', () => {
    const targets = quillExportTargets('Proposal', 'Documents/Proposal.DOCX');
    expect(targets.docx.params).toEqual({ path: 'Proposal copy.docx', copy: true });
    expect(targets.pdf.params).toEqual({ path: 'Proposal.pdf' });
  });

  it('preserves the base name when converting from another format', () => {
    expect(quillExportTargets('Meeting notes', 'Meeting notes.md').docx.path).toBe('Meeting notes.docx');
    expect(quillExportTargets('Report.docx').docx.path).toBe('Report copy.docx');
    expect(quillExportTargets(null).docx.path).toBe('Untitled.docx');
  });
});
