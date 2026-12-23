import { nextCopyName } from './quill-file-names.ts';

export interface CopyFile {
  write(bytes: Uint8Array): void | Promise<void>;
  delete(): void;
}

export interface CopyDirectory {
  readonly uri: string;
  list(): readonly { readonly name: string }[];
  createFile(name: string, mime: string): CopyFile;
}

const directoryTails = new Map<string, Promise<void>>();

/**
 * Run one save at a time per picked directory URI within this JS runtime. Expo's native createFile
 * implementations are allowed to replace an existing path, so the name must
 * be chosen again after every earlier write has completed.
 */
function inDirectory<T>(uri: string, write: () => Promise<T>): Promise<T> {
  const previous = directoryTails.get(uri) ?? Promise.resolve();
  const result = previous.catch(() => undefined).then(write);
  const tail = result.then(() => undefined, () => undefined);
  directoryTails.set(uri, tail);
  void tail.then(() => {
    if (directoryTails.get(uri) === tail) directoryTails.delete(uri);
  });
  return result;
}

/** Choose a new name among copies visible to this runtime. This is not an
 * exclusive native create: another process or provider alias may race it. */
export function writeFileCopySerialized(directory: CopyDirectory, name: string, mime: string, bytes: Uint8Array) {
  return inDirectory(directory.uri, async () => {
    const filename = nextCopyName(name, directory.list().map(entry => entry.name));
    const file = directory.createFile(filename, mime);
    try { await file.write(bytes); }
    catch (error) {
      try { file.delete(); } catch { /* Preserve the provider's original write failure. */ }
      throw error;
    }
    return filename;
  });
}
