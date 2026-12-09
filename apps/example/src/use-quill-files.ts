import { useEffect, useRef, useState, type RefObject } from 'react';
import { Alert } from 'react-native';
import type { DocumentHandle } from '@nitro-forge/ignition';
import type { QuillTextEditorHandle } from '@nitro-forge/studio-workspace';
import { pickQuillDocument, writeQuillCopy } from './quill-native-files';

export function useQuillFiles(
  document: DocumentHandle | null,
  textEditor: RefObject<QuillTextEditorHandle | null>,
  initialTitle: string,
  reload: () => Promise<void>,
) {
  const [documentTitle, setDocumentTitle] = useState(initialTitle);
  const [fileStatus, setFileStatus] = useState('');
  const [fileError, setFileError] = useState('');
  const [fileBusy, setFileBusy] = useState(false);
  const fileLock = useRef(false);
  const revision = useRef(0);
  const savedRevision = useRef(0);
  useEffect(() => {
    if (!document) return;
    return document.on(event => {
      if (event.kind === 'document:changed' || event.kind === 'document:restored') revision.current++;
    });
  }, [document]);
  const transfer = async (operation: () => Promise<string | undefined>) => {
    if (fileLock.current) return false;
    fileLock.current = true;
    setFileBusy(true);
    setFileError('');
    setFileStatus('');
    try {
      const status = await operation();
      if (status) setFileStatus(status);
      return !!status;
    } catch (error) {
      setFileError(error instanceof Error ? error.message : String(error));
      throw error;
    } finally {
      fileLock.current = false;
      setFileBusy(false);
    }
  };
  const openFile = () => transfer(async () => {
    if (!document) throw new Error('The document is still opening.');
    const checkDraft = () => {
      if (!textEditor.current) throw new Error('The editor has closed.');
      if (textEditor.current.isDirty()) throw new Error('Save your text changes before opening another document.');
    };
    checkDraft();
    const name = await pickQuillDocument(document, async () => {
      checkDraft();
      await textEditor.current?.flush();
      checkDraft();
      if (revision.current === savedRevision.current) return true;
      const replace = await new Promise<boolean>(resolve => Alert.alert(
        'Replace the open document?', 'Your current document has unsaved changes.',
        [{ text: 'Keep editing', style: 'cancel', onPress: () => resolve(false) },
         { text: 'Replace', style: 'destructive', onPress: () => resolve(true) }],
        { cancelable: true, onDismiss: () => resolve(false) },
      ));
      checkDraft();
      return replace;
    });
    if (!name) return;
    savedRevision.current = revision.current;
    await reload();
    setDocumentTitle(name);
    return `Opened ${name}`;
  });
  const writeFile = (format: 'docx' | 'nfd') => transfer(async () => {
    if (!document) throw new Error('The document is still opening.');
    let snapshotRevision = revision.current;
    const name = await writeQuillCopy(document, documentTitle, format, async () => {
      if (!textEditor.current) throw new Error('The editor has closed.');
      await textEditor.current.flush();
      snapshotRevision = revision.current;
    });
    if (name && format === 'nfd') savedRevision.current = snapshotRevision;
    if (name) return `Saved ${name}`;
  });
  const hasUnsavedChanges = () => !!textEditor.current?.isDirty() || revision.current !== savedRevision.current;
  return { documentTitle, fileBusy, fileError, fileStatus, openFile, writeFile, hasUnsavedChanges };
}
