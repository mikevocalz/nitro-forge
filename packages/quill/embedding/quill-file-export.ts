/** Explicit export paths select the encoder even when editing a different file format. */
export function quillExportTargets(title: string | null) {
  const leaf = title?.split(/[\\/]/).at(-1) ?? '';
  const stem = leaf.replace(/\.(?:docx?|docm|dotx?|dotm|odt|ott|rtf|txt|md|markdown|html?|tex|pdf)$/i, '')
    .replace(/[:*?"<>|]/g, '').trim().replace(/\.+$/, '') || 'Untitled';
  return {
    docx: { command: 'file.saveAs', path: stem + '.docx', params: { path: stem + '.docx', copy: true } },
    pdf: { command: 'file.exportPdf', path: stem + '.pdf', params: { path: stem + '.pdf' } },
  } as const;
}
