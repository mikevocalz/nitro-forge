/// <reference lib="dom" />
import type { ComponentType } from 'react';
import type { IconName } from '../../quill/embedding/quill-chrome.web';

/** A window the host adds to an editor, for work the engine cannot do in a browser. */
export interface OfficeTool { label: string; icon: IconName; view: ComponentType<OfficeToolProps> }
export interface OfficeToolProps {
  app: OfficeAdapter;
  /** The open file, without its extension. */
  title: string;
  /** Runs with AutoSave paused. `switching` first saves the open file. Rejects with the action's error. */
  work<T>(action: (win: Window) => Promise<T>, switching?: boolean): Promise<T>;
  close(): void;
}

export interface OfficeCommand {
  id: string;
  label: string;
  group?: string;
  shortcut?: string;
  enabled?: boolean;
}

export interface OfficeState {
  title: string;
  dirty: boolean;
  editing?: boolean;
  /** Saving now would interrupt an open dialog or a half-written formula. */
  fragile?: boolean;
  canUndo?: boolean;
  canRedo?: boolean;
  docId?: string | number;
  documents?: { index: number; title: string; active: boolean }[];
  tab: string;
  tabs: string[]; // visible labels, excluding File
  top: number; // CSS pixels to crop
  modal?: boolean; // e.g. slideshow, menu overlay
  revision?: string | number; // stable if possible; changes on content edits
  detail?: string;
  slide?: { index: number; count: number; inset: number; toolbar: number };
}

export interface OfficeAdapter {
  id: 'tally' | 'pitch' | 'folio';
  name: string;
  extension: 'xlsx' | 'pptx' | 'pdf';
  src: string; // /engines/gridcraft/index.html?..., deckcraft or pdfcraft
  ready(win: Window): boolean;
  /** `scale` is the size of the engine's own ribbon and menus, in percent. */
  initialize?(win: Window, scale: number): Promise<unknown>;
  /** Set when the engine has no scale command: the host magnifies its frame instead. */
  magnify?: boolean;
  inspect(win: Window): Promise<OfficeState>;
  choose(win: Window, tab: string): Promise<unknown>;
  create(win: Window): Promise<unknown>;
  activate?(win: Window, index: number): Promise<unknown>;
  sample(win: Window): Promise<unknown>;
  open(win: Window, name: string, bytes: Uint8Array): Promise<unknown>;
  snapshot(win: Window): Promise<Uint8Array>;
  formats?: string[];
  exportFile?(win: Window, format: string): Promise<Uint8Array>;
  localSnapshot?(win: Window): Promise<Uint8Array>;
  localExtension?: string;
  /** True while the host itself is collecting a file, so its bytes are not also downloaded. */
  capturing?(win: Window): boolean;
  commands(win: Window): Promise<OfficeCommand[]>;
  run(win: Window, id: string): Promise<unknown>;
  undo(win: Window): Promise<unknown>;
  redo(win: Window): Promise<unknown>;
  present?(win: Window): Promise<unknown>;
  tools?: OfficeTool[];
  /** Makes a scanned file searchable and returns the new file. */
  recognize?(win: Window, name: string, bytes: Uint8Array): Promise<Uint8Array>;
}
