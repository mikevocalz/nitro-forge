import { useMemo } from 'react';

const saved = new Set(['Saved locally', 'Saved in browser', 'Saved']);
// These say only that nothing has happened yet, so the line stays empty.
const quiet = new Set(['Ready', 'Demo reel', 'AutoSave on']);
const words: Record<string, string> = {
  'Save failed': 'Not saved', 'AutoSave failed': 'Not saved', Unsaved: 'Not saved', 'Unsaved changes': 'Not saved yet',
  'Storage unavailable': 'Not saved: this browser blocks storage', 'Session only': 'Not saved: this browser blocks storage',
};

/** What a studio says about saving, in the same words everywhere. `at` is when it last saved. */
export function saveText(status: string, at = new Date()) {
  if (quiet.has(status)) return '';
  if (saved.has(status)) return 'Saved ' + at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return words[status] ?? status;
}

/** `saveText`, with the time taken when the status turns to saved. */
export const useSaveText = (status: string) => useMemo(() => saveText(status), [status]);
