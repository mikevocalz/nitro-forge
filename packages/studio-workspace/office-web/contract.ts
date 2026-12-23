/// <reference lib="dom" />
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
  id: 'tally' | 'pitch';
  name: string;
  extension: 'xlsx' | 'pptx';
  src: string; // /engines/gridcraft/index.html?... or deckcraft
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
  commands(win: Window): Promise<OfficeCommand[]>;
  run(win: Window, id: string): Promise<unknown>;
  undo(win: Window): Promise<unknown>;
  redo(win: Window): Promise<unknown>;
  present?(win: Window): Promise<unknown>;
}
