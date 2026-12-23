import { Directory } from 'expo-file-system';
import { nextCopyName } from './quill-file-names';

export async function pickOutputDirectory() {
  try { return await Directory.pickDirectoryAsync(); }
  catch (error) {
    if (error && typeof error === 'object' && 'code' in error &&
      (error.code === 'ERR_PICKER_CANCELLED' || error.code === 'ERR_FILE_PICKING_CANCELLED')) return;
    throw error;
  }
}

/** Persist exactly the supplied bytes to a new file. Never replace the picked source. */
export async function writeFileCopy(directory: Directory, name: string, mime: string, bytes: Uint8Array) {
  const filename = nextCopyName(name, directory.list().map(entry => entry.name));
  const file = directory.createFile(filename, mime);
  try { await file.write(bytes); }
  catch (error) {
    try { file.delete(); } catch { /* Preserve the provider's original write failure. */ }
    throw error;
  }
  return filename;
}
