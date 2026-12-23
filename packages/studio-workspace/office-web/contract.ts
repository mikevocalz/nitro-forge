/// <reference lib="dom" />
import type { ComponentType } from 'react';
import type { IconName } from '../../quill/embedding/quill-chrome.web';
import type { Panes } from './panes.web';
import type { ReadSource } from './read-aloud.web';

/** A window the host adds to an editor, for work the engine cannot do in a browser. */
export interface OfficeTool { /** Also shown at the start of this tab's tools. */ tab?: string; label: string; icon: IconName; view: ComponentType<OfficeToolProps>; /** Needs room for pictures. */ wide?: boolean }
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

export type EditAction = 'cut' | 'copy' | 'paste' | 'duplicate' | 'delete' | 'selectAll';
export interface Clip { text: string; html?: string; image?: { type: string; base64: string } }
/** What the edit bar would act on now, and which actions that allows. */
export interface EditTarget { label: string; can: Partial<Record<EditAction, boolean>> }
export interface OfficeEdit {
  target(win: Window): Promise<EditTarget>;
  /** `paste` without a clip pastes what the editor itself last copied, formatting included. */
  run(win: Window, action: EditAction, clip?: Clip): Promise<Clip | void>;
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
  /** CSS pixels to crop at the right. */
  crop?: number;
  /** What Folio's own tools need: the tool in use, commands that cannot run now, and the open side panel. */
  pdf?: { tool: string; organize: boolean; off: string[]; page: number; pages: number; zoom: number; side: string | null; width: number };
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
  edit: OfficeEdit;
  /** The engine's own side panes, so the host can keep them to the shared widths. */
  panes(win: Window): Promise<Panes>;
  /** Runs after the host moved a side pane. */
  arrange?(win: Window, moved: ('left' | 'right')[]): Promise<unknown>;
  /** Text for Read aloud. `marks` gives the boxes of the current sentence, in the engine page's CSS pixels. */
  reader?(win: Window): ReadSource & { marks?(): Promise<[x: number, y: number, width: number, height: number][]> };
  tools?: OfficeTool[];
  /** Makes a scanned file searchable and returns the new file. */
  recognize?(win: Window, name: string, bytes: Uint8Array): Promise<Uint8Array>;
}
