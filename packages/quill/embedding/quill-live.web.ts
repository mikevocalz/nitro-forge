/**
 * Shared plumbing for Quill's chrome: one way to run a WordCraft command (it
 * reports failures and tells every live read to refresh), and live reads of
 * editor state that refresh when the bridge sees a change or a command ran.
 */
import { createContext, use, useEffect, useRef, useState } from 'react';
import { useWordCraftBridge, useWordCraftFrameRef, type WordCraftPageApi } from './wordcraft-bridge.web';
import type { PanelStack } from '@nitro-forge/editor-controls/chrome/chrome-model';
import type { ChromePalette, ChromeTheme } from './quill-chrome.web';

/** What every chrome component reads from the shell. */
export interface QuillChromeContext {
  palette: ChromePalette;
  theme: ChromeTheme;
  stack: PanelStack;
  /** Runs a WordCraft command. Failures are shown to the user and resolve to `undefined`. */
  run(id: string, params?: object): Promise<unknown>;
  /** Shows a message in the chrome's alert line. */
  report(message: string): void;
  /** Changes whenever a command ran; live reads use it to refresh. */
  revision: number;
  searchOnOpen: { current: boolean };
  autoSave: import('./quill-autosave.web').AutoSave;
  /** Unsubmitted link and comment text, scoped to this frame and open document. */
  drafts: Map<number, Map<string, string>>;
  /** Puts keyboard focus back on the document. */
  focusCanvas(): void;
}

export const QuillChrome = createContext<QuillChromeContext | null>(null);

export function useQuillChrome(): QuillChromeContext {
  const value = use(QuillChrome);
  if (!value) throw new Error('Quill chrome needs <QuillChrome> from the shell.');
  return value;
}

/** The page API of the WordCraft frame, or `undefined` while it loads. */
export function useEditorApi(): () => (WordCraftPageApi & { screenshot?(params: object): Promise<unknown> }) | undefined {
  const frame = useWordCraftFrameRef();
  return () => (frame.current as unknown as { contentWindow?: { wordcraft?: WordCraftPageApi & { screenshot?(params: object): Promise<unknown> } } | null } | null)?.contentWindow?.wordcraft;
}

/**
 * Reads `read(editor)` now and again after every bridge update or command,
 * debounced. Returns the last value; `null` until the first read succeeds or
 * when `enabled` is false. A failed read keeps the previous value.
 */
export function useLiveRead<T>(read: (editor: WordCraftPageApi) => Promise<T>, enabled = true, key = ''): T | null {
  const bridge = useWordCraftBridge();
  const editor = useEditorApi();
  const { revision } = useQuillChrome();
  const [value, setValue] = useState<T | null>(null);
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => {
    if (!enabled) { setValue(null); return; }
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let sequence = 0;
    const load = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const id = ++sequence;
        const api = editor();
        if (!api) return;
        try {
          const next = await latest.current(api);
          if (active && id === sequence) setValue(next);
        } catch { /* No document yet, or a dialog holds the editor: keep the last value. */ }
      }, 60);
    };
    load();
    const stop = bridge.store.subscribe(load);
    return () => { active = false; clearTimeout(timer); stop(); };
    // `revision` re-runs the read after a command; `key` lets callers force a re-read.
  }, [bridge, enabled, revision, key]);
  return value;
}
