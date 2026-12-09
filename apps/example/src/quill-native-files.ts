import { File } from 'expo-file-system';
import type { DocumentHandle } from '@nitro-forge/ignition';
import { runExport, runImport } from '@nitro-forge/ignition/transfer';
import { QUILL_EXPORT_FORMATS, QUILL_IMPORT_FORMATS } from '@nitro-forge/quill/transfer';
import { quillImportType } from './quill-file-names';
import { pickOutputDirectory, writeFileCopy } from './native-file-copy';

export async function pickQuillDocument(doc: DocumentHandle, beforeReplace: () => Promise<boolean>) {
  const picked = await File.pickFileAsync({});
  if (picked.canceled) return;
  if (picked.result.size > 256 * 1024 * 1024) throw new Error('Documents must be 256 MiB or smaller.');
  const bytes = await picked.result.bytes();
  const format = quillImportType(bytes);
  if (!await beforeReplace()) return;
  await runImport(doc, QUILL_IMPORT_FORMATS, format, bytes);
  const name = picked.result.name;
  return name.toLowerCase().endsWith(`.${format}`) ? name : `Quill document.${format}`;
}

export async function writeQuillCopy(doc: DocumentHandle, title: string, format: 'docx' | 'nfd', flush: () => Promise<void>) {
  const directory = await pickOutputDirectory();
  if (!directory) return;
  await flush();
  const output = await runExport(doc, QUILL_EXPORT_FORMATS, {
    formatId: format,
    filename: title.replace(/\.(docx|nfd)$/i, ''),
  });
  return writeFileCopy(directory, output.filename, output.mime, output.bytes);
}
