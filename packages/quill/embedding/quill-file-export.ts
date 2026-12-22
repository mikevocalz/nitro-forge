/** Explicit export paths select the encoder even when editing a different file format. */
export function quillExportTargets(title: string | null, sourcePath?: string | null) {
  const leaf = title?.split(/[\\/]/).at(-1) ?? '';
  const stem = leaf.replace(/\.(?:docx?|docm|dotx?|dotm|odt|ott|rtf|txt|md|markdown|html?|tex|pdf)$/i, '')
    .replace(/[:*?"<>|]/g, '').trim().replace(/\.+$/, '') || 'Untitled';
  // WordCraft strips the extension from the display title. Compare the actual file name.
  const original = (sourcePath || leaf).split(/[\\/]/).at(-1);
  const wordPath = original?.toLowerCase() === (stem + '.docx').toLowerCase()
    ? stem + ' copy.docx' : stem + '.docx';
  return {
    docx: { command: 'file.saveAs', path: wordPath, params: { path: wordPath, copy: true } },
    pdf: { command: 'file.exportPdf', path: stem + '.pdf', params: { path: stem + '.pdf' } },
  } as const;
}
