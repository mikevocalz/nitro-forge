/** Android document providers may expose an opaque content URI or an encoded path. */
export function quillImportType(bytes: Uint8Array): 'docx' | 'nfd' {
  if (bytes[0] === 0x4e && bytes[1] === 0x46 && bytes[2] === 0x44 && bytes[3] === 0x31) return 'nfd';
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) return 'docx';
  throw new Error('Choose a Word (.docx) or Forge (.nfd) document.');
}

/** A save creates a fresh copy, even when the selected directory contains the source document. */
export function nextCopyName(filename: string, occupied: readonly string[]) {
  const names = new Set(occupied.map(name => name.toLowerCase()));
  const lastDot = filename.lastIndexOf('.');
  const dot = lastDot > 0 ? lastDot : filename.length;
  let candidate = filename;
  for (let copy = 2; names.has(candidate.toLowerCase()); copy++) {
    candidate = `${filename.slice(0, dot)} (${copy})${filename.slice(dot)}`;
  }
  return candidate;
}
