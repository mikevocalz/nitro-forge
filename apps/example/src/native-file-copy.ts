import { Directory } from 'expo-file-system';
import { writeFileCopySerialized } from './native-file-copy-core';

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
  return writeFileCopySerialized(directory, name, mime, bytes);
}
