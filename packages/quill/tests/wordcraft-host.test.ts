import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { WORDCRAFT_CONFIG_KEY, WORDCRAFT_HOST_SETTINGS, seedWordCraftConfig, seedWordCraftStorage } from '../embedding/wordcraft-config';
import {
  classifySelection, objectRanges, type SelectionInputs, type WordCraftChange, type WordCraftParagraph, type WordCraftSelection,
} from '../embedding/wordcraft-selection';
import { chromeInsets, frameClip, nextHostDialog, readCanvasRect, readCaret, readWindowSize, shouldShowWholeFrame, toHostRect } from '../embedding/wordcraft-canvas-layout';
// Type-only: keeps the clipped frame component in this package's typecheck without loading React Native here.
import type { WordCraftCanvasFrameProps } from '../embedding/wordcraft-canvas.web';
import { createWordCraftBridge, type WordCraftFrameElement, type WordCraftPageApi } from '../embedding/wordcraft-bridge.web';

// Responses recorded from the pinned WordCraft 0.20.2 web build by
// tests/record-wordcraft-selection.mjs on 2026-12-09.
type Attempt<T> = { ok: T } | { error: string };
type Recorded = {
  uiInspect: { canvasRect: unknown; window: unknown; ui: { backstage: boolean }; dialogs: unknown[]; focused: boolean; caret: unknown };
  documentSelection: WordCraftSelection | { error: string };
  paragraph: Attempt<{ paragraph: WordCraftParagraph }> | null;
  reviewChanges: Attempt<WordCraftChange[]>;
  drawMode: Attempt<unknown>;
  commands: Attempt<{ id: string; enabled: boolean }[]>;
};
const recorded = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'fixtures/wordcraft-host.json'), 'utf8')) as {
  config: { freshProfile: string; partialSeed: { seed: string; written: string; ui: Record<string, boolean> } };
  selection: Record<string, Recorded>;
};
const ok = <T,>(value: Attempt<T> | null | undefined): T | null => value && 'ok' in value ? value.ok : null;

function inputs(name: string): SelectionInputs {
  const r = recorded.selection[name]!;
  const selection = 'error' in r.documentSelection ? null : r.documentSelection;
  return {
    editing: !!selection && !r.uiInspect.ui.backstage && r.uiInspect.dialogs.length === 0,
    selection,
    paragraph: ok(r.paragraph)?.paragraph ?? null,
    changes: ok(r.reviewChanges),
    drawMode: ok(r.drawMode),
    tableCommandsEnabled: ok(r.commands)?.find(c => c.id === 'table.insertRowBelow')?.enabled ?? null,
  };
}

describe('config seeding', () => {
  const fresh = recorded.config.freshProfile;

  it('starts from the recorded WordCraft defaults', () => {
    expect(fresh).toContain('ribbonCollapsed = false');
    expect(fresh).toContain('quickAccessToolbar = true');
    expect(fresh).toContain('showDiscord = true');
  });

  it('edits only the three host lines and keeps every other line', () => {
    const seeded = seedWordCraftConfig(fresh);
    const before = fresh.split('\n');
    const after = seeded.split('\n');
    expect(after).toHaveLength(before.length);
    const changed = before.map((line, i) => [line, after[i]] as const).filter(([a, b]) => a !== b);
    expect(changed).toEqual([
      ['ribbonCollapsed = false', 'ribbonCollapsed = true'],
      ['quickAccessToolbar = true', 'quickAccessToolbar = false'],
      ['showDiscord = true', 'showDiscord = false'],
    ]);
  });

  it('is idempotent', () => {
    const once = seedWordCraftConfig(fresh);
    expect(seedWordCraftConfig(once)).toBe(once);
  });

  it('writes the partial config WordCraft was seen to accept when the key is absent', () => {
    expect(seedWordCraftConfig(null)).toBe(recorded.config.partialSeed.seed);
    expect(seedWordCraftConfig('  \n')).toBe(recorded.config.partialSeed.seed);
    // WordCraft started from that seed with all three settings applied and kept them in the file it wrote back.
    expect(recorded.config.partialSeed.ui).toEqual({ ribbonCollapsed: true, quickAccessToolbar: false, showDiscord: false });
    expect(seedWordCraftConfig(recorded.config.partialSeed.written)).toBe(recorded.config.partialSeed.written);
  });

  it('only touches top-level keys, never same-named keys inside tables', () => {
    const text = 'schema_version = 1\ntheme = "dark"\n\n[ribbon]\nribbonCollapsed = false\n';
    expect(seedWordCraftConfig(text)).toBe(
      'schema_version = 1\ntheme = "dark"\nribbonCollapsed = true\nquickAccessToolbar = false\nshowDiscord = false\n\n[ribbon]\nribbonCollapsed = false\n');
  });

  it('keeps indentation, trailing comments and CRLF line endings', () => {
    const text = 'schema_version = 1\r\n  ribbonCollapsed=false # user choice\r\nquickAccessToolbar = true\r\nshowDiscord = true\r\n';
    expect(seedWordCraftConfig(text)).toBe(
      'schema_version = 1\r\n  ribbonCollapsed=true # user choice\r\nquickAccessToolbar = false\r\nshowDiscord = false\r\n');
  });

  it('does not read a "[" inside a multi-line array as a table header', () => {
    const text = 'schema_version = 1\ndictionary = [\n  "a",\n  "[b]",\n]\nshowDiscord = true\n[editing]\n';
    expect(seedWordCraftConfig(text, { showDiscord: false })).toBe(
      'schema_version = 1\ndictionary = [\n  "a",\n  "[b]",\n]\nshowDiscord = false\n[editing]\n');
  });

  it('rejects keys and values it cannot write safely', () => {
    expect(() => seedWordCraftConfig(null, { 'a b': true })).toThrow(/bare TOML key/);
    expect(() => seedWordCraftConfig(null, { a: 'yes' as unknown as boolean })).toThrow(/true or false/);
  });

  it('writes storage only when the text changes and survives storage that throws', () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
    expect(seedWordCraftStorage(storage)).toBe(true);
    expect(data.get(WORDCRAFT_CONFIG_KEY)).toBe(recorded.config.partialSeed.seed);
    expect(seedWordCraftStorage(storage)).toBe(false);
    expect(seedWordCraftStorage({ getItem: () => { throw new Error('blocked'); }, setItem: () => {} })).toBe(false);
    expect(seedWordCraftStorage(null)).toBe(false);
    expect(WORDCRAFT_HOST_SETTINGS).toEqual({ ribbonCollapsed: true, quickAccessToolbar: false, showDiscord: false });
  });
});

describe('selection classifier, on recorded responses', () => {
  it.each([
    ['startScreen', 'none'],
    ['backstage', 'none'],
    ['textCaret', 'text'],
    ['textRange', 'text'],
    ['textRangeOutsideComment', 'text'],
    ['commentRange', 'comment'],
    ['trackedInsertion', 'trackedChange'],
    ['tableCell', 'table'],
    ['penMode', 'ink'],
    ['inkObject', 'ink'],
  ] as const)('%s is %s', (name, context) => {
    expect(classifySelection(inputs(name))).toBe(context);
  });

  it('reads object offsets as UTF-8 bytes with U+FFFC three bytes long', () => {
    const paragraph = ok(recorded.selection.commentRange!.paragraph)!.paragraph;
    expect(objectRanges(paragraph).map(r => [r.start, r.end, r.object.type])).toEqual([[6, 9, 'commentStart'], [13, 16, 'commentEnd']]);
    expect(objectRanges({ text: 'é￼', objects: [{ type: 'x' }] })).toEqual([{ start: 2, end: 5, object: { type: 'x' } }]);
  });

  it('is none while a dialog is open, whatever the selection', () => {
    expect(classifySelection({ ...inputs('tableCell'), editing: false })).toBe('none');
  });

  it('falls back to the table path when command availability is unknown', () => {
    expect(classifySelection({ ...inputs('tableCell'), tableCommandsEnabled: null })).toBe('table');
    expect(classifySelection({ ...inputs('textCaret'), tableCommandsEnabled: null })).toBe('text');
  });

  it('counts a caret inside a tracked change', () => {
    const base = inputs('trackedInsertion');
    const at = { ...base.selection!.anchor, off: 18 };
    expect(classifySelection({ ...base, selection: { anchor: at, focus: at, text: '' } })).toBe('trackedChange');
  });
});

describe('canvas geometry', () => {
  const live = recorded.selection.textCaret!.uiInspect;

  it('reads canvasRect, window and caret, and rejects junk', () => {
    expect(readCanvasRect(live.canvasRect)).toEqual({ x: 0, y: 158.03125, width: 1366, height: 797.96875 });
    expect(readWindowSize(live.window)).toEqual({ width: 1366, height: 980 });
    expect(readCaret(live.caret)).toMatchObject({ width: 0 });
    expect(readCanvasRect(recorded.selection.startScreen!.uiInspect.canvasRect)).toBeNull();
    expect(readCanvasRect([0, 0, 0, 10])).toBeNull();
    expect(readCanvasRect('x')).toBeNull();
    expect(readWindowSize([1366])).toBeNull();
    expect(readCaret({ x: 1 })).toBeNull();
  });

  it('clips the title bar, tab strip and status bar but keeps the full canvas with both rulers', () => {
    const canvas = { x: 0, y: 64, width: 1366, height: 892 };
    const window = { width: 1366, height: 980 };
    expect(chromeInsets(canvas, window)).toEqual({ top: 64, left: 0, right: 0, bottom: 24 });
    const clip = frameClip({ width: 1366, height: 892 }, canvas, window, false);
    expect(clip.clipped).toBe(true);
    expect(clip.frame).toEqual({ x: 0, y: -64, width: 1366, height: 980 });
    // The canvas origin, where the rulers start, lands on the container origin.
    expect(toHostRect(canvas, clip)).toEqual({ x: 0, y: 0, width: 1366, height: 892 });
  });

  it('cuts an open side pane away on the right', () => {
    const r = recorded.selection.commentRange!.uiInspect;
    const clip = frameClip({ width: 1076, height: 798 }, readCanvasRect(r.canvasRect), readWindowSize(r.window), false);
    expect(clip.insets.right).toBe(290);
    expect(clip.frame.width).toBe(1076 + 290);
  });

  it('shows the whole frame on the start screen, in File, with a dialog, or before measuring', () => {
    const canvas = { x: 0, y: 64, width: 834, height: 1062 };
    const whole = { x: 0, y: 0, width: 834, height: 1150 };
    expect(frameClip({ width: 834, height: 1150 }, canvas, { width: 834, height: 1150 }, true).frame).toEqual(whole);
    expect(frameClip({ width: 834, height: 1150 }, null, null, false).frame).toEqual(whole);
    expect(shouldShowWholeFrame({ backstage: true, dialogs: [], documentOpen: true })).toBe(true);
    expect(shouldShowWholeFrame({ backstage: false, dialogs: ['font'], documentOpen: true })).toBe(true);
    expect(shouldShowWholeFrame({ backstage: false, dialogs: [], documentOpen: false })).toBe(true);
    expect(shouldShowWholeFrame({ backstage: false, dialogs: [], documentOpen: true })).toBe(false);
  });

  it('forgets a host-opened dialog only after WordCraft lost and regained focus', () => {
    let step = nextHostDialog('font', { focused: true }, false);
    expect(step).toEqual({ dialog: 'font', sawUnfocused: false });
    step = nextHostDialog('font', { focused: false }, step.sawUnfocused);
    expect(step).toEqual({ dialog: 'font', sawUnfocused: true });
    step = nextHostDialog('font', { focused: true }, step.sawUnfocused);
    expect(step).toEqual({ dialog: null, sawUnfocused: false });
  });
});

describe('bridge, against a replayed page API', () => {
  it('names the frame props the shell passes', () => {
    const props: WordCraftCanvasFrameProps = { src: '/engines/wordcraft/index.html', title: 'Document', theme: 'light' };
    expect(props.theme).toBe('light');
  });

  function fakeFrame(name: string, extra: Partial<WordCraftPageApi> = {}) {
    const r = recorded.selection[name]!;
    const calls: string[] = [];
    const reply = <T,>(attempt: Attempt<T> | null | undefined) =>
      attempt && 'ok' in attempt ? Promise.resolve(attempt.ok) : Promise.reject(new Error(attempt && 'error' in attempt ? attempt.error : 'not recorded'));
    const api: WordCraftPageApi = {
      uiInspect: async () => r.uiInspect,
      docInspect: async () => ({ canUndo: true, canRedo: false }),
      commands: async ({ search }) => [
        ...(ok(r.commands) ?? []),
        { id: 'format.bold', enabled: true },
        { id: search + '.lookalike', enabled: false },
      ],
      execute: async (id, params) => {
        calls.push(id);
        if (id === 'document.selection') return 'error' in r.documentSelection ? Promise.reject(new Error(r.documentSelection.error)) : r.documentSelection;
        if (id === 'document.paragraph') return reply(r.paragraph);
        if (id === 'review.changes') return reply(r.reviewChanges);
        if (id === 'view.state') return ok(r.drawMode) === null ? Promise.reject(new Error('closed')) : { draw: { mode: ok(r.drawMode) } };
        if (id === 'ui.dialog') return { dialog: (params as { name: string }).name };
        return {};
      },
      ...extra,
    };
    const listeners = { addEventListener: () => {}, removeEventListener: () => {} };
    const frame: WordCraftFrameElement = { contentWindow: { ...listeners, wordcraft: api }, contentDocument: listeners };
    return { frame, calls };
  }
  async function settle(bridge: ReturnType<typeof createWordCraftBridge>) {
    const stop = bridge.start();
    await new Promise(resolve => setTimeout(resolve, 30));
    stop();
  }

  it('publishes canvas state, context and exact-id command availability', async () => {
    const { frame } = fakeFrame('tableCell');
    const bridge = createWordCraftBridge(() => frame, { debounceMs: 0, pollMs: 60_000 });
    const unwatch = bridge.watchCommand('format.bold');
    bridge.watchCommand('edit.undo');
    await settle(bridge);
    const state = bridge.store.get();
    expect(state.canvas).toMatchObject({ ready: true, documentOpen: true, backstage: false, dialogs: [], focused: true });
    expect(state.canvas.canvasRect).toEqual({ x: 0, y: 158.03125, width: 1076, height: 797.96875 });
    expect(state.selectionContext).toBe('table');
    expect(state.commands).toEqual({ 'format.bold': true, 'table.insertRowBelow': true });
    expect(state.history).toEqual({ canUndo: true, canRedo: false });
    unwatch();
  });

  it('keeps the open document available when entering its File view', async () => {
    const { frame } = fakeFrame('textCaret', { uiInspect: async () => recorded.selection.startScreen!.uiInspect });
    const bridge = createWordCraftBridge(() => frame, { debounceMs: 0, pollMs: 60_000 });
    await settle(bridge);
    expect(bridge.store.get().canvas).toMatchObject({ documentOpen: true, backstage: true });
    expect(bridge.store.get().selectionContext).toBe('none');
  });

  it('reports none and no document on the start screen', async () => {
    const { frame } = fakeFrame('startScreen');
    const bridge = createWordCraftBridge(() => frame, { debounceMs: 0, pollMs: 60_000 });
    await settle(bridge);
    expect(bridge.store.get().canvas).toMatchObject({ ready: true, documentOpen: false, backstage: true, canvasRect: null });
    expect(bridge.store.get().selectionContext).toBe('none');
  });

  it('tracks a dialog the host opened and refuses commands reported disabled', async () => {
    const { frame } = fakeFrame('textCaret');
    const bridge = createWordCraftBridge(() => frame, { debounceMs: 0, pollMs: 60_000 });
    await settle(bridge);
    await bridge.run('ui.dialog', { name: 'font' });
    await settle(bridge);
    expect(bridge.store.get().canvas.dialogs).toEqual(['font']);
    expect(bridge.store.get().selectionContext).toBe('none');
    await expect(bridge.run('table.insertRowBelow')).rejects.toThrow(/unavailable/);
  });

  it('waits for the page API instead of failing while the editor loads', async () => {
    const bridge = createWordCraftBridge(() => ({ contentWindow: null, contentDocument: null }), { debounceMs: 0, pollMs: 60_000 });
    await settle(bridge);
    expect(bridge.store.get().canvas.ready).toBe(false);
    await expect(bridge.run('format.bold')).rejects.toThrow(/still opening/);
  });
});
