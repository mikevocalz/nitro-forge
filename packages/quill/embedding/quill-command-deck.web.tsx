/**
 * Quill's command deck: WordCraft's tab-by-tab command flow, rebuilt as two
 * floating Forge groups above the page.
 *
 * - The top group holds the document (documents browser, title, save state),
 *   WordCraft's tabs in their own order, a control that folds the deck to
 *   its tabs, and export.
 * - The group below holds the open tab's command groups, each named under its
 *   commands. A group's remaining commands, WordCraft's drop-down menus
 *   included, open from its More button.
 *
 * Tabs, groups, order and labels come from WordCraft's `commands({})` listing
 * (see `quill-commands.ts`). Every control runs that command and is disabled
 * while WordCraft reports it unavailable. Table Design and Table Layout join
 * the tabs while the selection is in a table, and the deck opens on Table
 * Layout when it arrives, as Word does.
 *
 * The deck sits in a band above WordCraft's canvas, so it never covers either
 * ruler or the page.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { forgeRadius } from '@nitro-forge/studio-workspace/theme';
import { useSelectionContext } from './wordcraft-bridge.web';
import { ChromeButton, groupSurface, Icon } from './quill-chrome.web';
import { useLiveRead, useQuillChrome } from './quill-live.web';
import { buildDeck, type DeckCommand, type DeckGroup, type ListedCommand } from './quill-commands';

const TAB_KEY = 'nitro-quill.deck-tab';
const FOLDED_KEY = 'nitro-quill.deck-folded';

function stored(key: string): string | null {
  try { return (globalThis as unknown as { localStorage?: { getItem(key: string): string | null } }).localStorage?.getItem(key) ?? null; } catch { return null; }
}
function store(key: string, value: string) {
  try { (globalThis as unknown as { localStorage?: { setItem(key: string, value: string): void } }).localStorage?.setItem(key, value); } catch { /* Private mode keeps the default. */ }
}

/** Closes a popover on Escape or a press outside it. */
function useDismiss(open: boolean, close: () => void, root: { current: unknown }) {
  useEffect(() => {
    if (!open) return;
    const doc = (globalThis as unknown as { document?: { addEventListener(type: string, fn: (event: unknown) => void, capture?: boolean): void; removeEventListener(type: string, fn: (event: unknown) => void, capture?: boolean): void } }).document;
    const onKey = (event: unknown) => { if ((event as { key?: string }).key === 'Escape') close(); };
    const onDown = (event: unknown) => {
      const node = root.current as { contains?(target: unknown): boolean } | null;
      if (node?.contains && !node.contains((event as { target?: unknown }).target)) close();
    };
    doc?.addEventListener('keydown', onKey, true);
    doc?.addEventListener('pointerdown', onDown, true);
    return () => { doc?.removeEventListener('keydown', onKey, true); doc?.removeEventListener('pointerdown', onDown, true); };
  }, [open]);
}

/** The deck. `documentGroup` is the document card (documents, title, save state); `trailing` sits at the far right (export). */
export function CommandDeck({ documentGroup, trailing }: { documentGroup: ReactNode; trailing: ReactNode }) {
  const { palette } = useQuillChrome();
  const inTable = useSelectionContext() === 'table';
  const listing = useLiveRead(async editor => await editor.commands({} as { search: string }) as unknown as ListedCommand[]);
  const shape = listing ? `${listing.length}:${inTable}` : '';
  const tabs = useMemo(() => listing ? buildDeck(listing, { inTable }) : [], [shape]);
  const enabled = useMemo(() => new Map((listing ?? []).map(entry => [entry.id, entry.enabled])), [listing]);
  const [active, setActive] = useState(() => stored(TAB_KEY) ?? 'Home');
  const [folded, setFolded] = useState(() => stored(FOLDED_KEY) === '1');
  // Word opens Table Layout when the caret enters a table and returns to Home when it leaves.
  const previousInTable = useRef(inTable);
  useEffect(() => {
    if (inTable !== previousInTable.current) {
      previousInTable.current = inTable;
      if (inTable) setActive('Table Layout');
      else if (active === 'Table Layout' || active === 'Table Design') setActive('Home');
    }
  }, [inTable]);
  const choose = (id: string) => { setActive(id); store(TAB_KEY, id); if (folded) { setFolded(false); store(FOLDED_KEY, '0'); } };
  const tab = tabs.find(entry => entry.id === active) ?? tabs[0];

  return <div className="qf qf-deck" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px 8px', background: palette.desk, flex: 'none', minWidth: 0, position: 'relative', zIndex: 70 }}>
    <div className="qf-deck-row" style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
      <div style={{ flex: 'none' }}>{documentGroup}</div>
      <div role="tablist" aria-label="Command tabs" className="qf-deck-tabs" style={{ ...groupSurface(palette), borderStyle: 'solid', borderRadius: forgeRadius.md, padding: 4 }}>
        {tabs.map(entry => <button key={entry.id} type="button" role="tab" aria-selected={entry.id === tab?.id} aria-controls="qf-deck-panel"
          className={'qf-btn qf-tab' + (entry.contextual ? ' qf-tab-context' : '')} style={{ borderRadius: forgeRadius.sm }}
          onClick={() => choose(entry.id)}>{entry.label}</button>)}
        {!tabs.length && <span className="qf-note" style={{ padding: '0 10px' }}>Loading commands…</span>}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 'auto', flex: 'none' }}>
        <div style={{ ...groupSurface(palette), borderStyle: 'solid', borderRadius: forgeRadius.md, padding: 4, display: 'flex' }}>
          <ChromeButton label={folded ? 'Show commands' : 'Hide commands'} icon="chevron" pressed={!folded}
            onPress={() => { const next = !folded; setFolded(next); store(FOLDED_KEY, next ? '1' : '0'); }} />
        </div>
        {trailing}
      </div>
    </div>
    {!folded && tab && <div id="qf-deck-panel" role="tabpanel" aria-label={`${tab.label} commands`} className="qf-deck-panel qf-bar-rise" key={tab.id}
      style={{ ...groupSurface(palette), borderStyle: 'solid', borderRadius: forgeRadius.md }}>
      {tab.groups.map((group, index) => <GroupView key={group.label + index} group={group} enabled={enabled} last={index === tab.groups.length - 1} />)}
    </div>}
  </div>;
}

function GroupView({ group, enabled, last }: { group: DeckGroup; enabled: Map<string, boolean>; last: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), root);
  const moreCount = group.more.reduce((sum, section) => sum + section.commands.length, 0);
  return <div ref={root} role="group" aria-label={group.label} className="qf-deck-group" style={{ position: 'relative' }}>
    <div className="qf-deck-commands">
      {group.inline.map(command => <CommandButton key={command.id} command={command} enabled={enabled.get(command.id) === true} />)}
      {moreCount > 0 && <ChromeButton label={`More ${group.label.toLowerCase()} commands`} icon="chevron" expanded={open} className="qf-more"
        onPress={() => setOpen(value => !value)} />}
    </div>
    <span className="qf-deck-caption" aria-hidden="true">{group.label}</span>
    {!last && <span className="qf-deck-divider" aria-hidden="true" />}
    {open && <CommandMenu label={group.label} sections={group.more} enabled={enabled} onDone={() => setOpen(false)} />}
  </div>;
}

function CommandMenu({ label, sections, enabled, onDone }: {
  label: string; sections: DeckGroup['more']; enabled: Map<string, boolean>; onDone: () => void;
}) {
  const { palette, run } = useQuillChrome();
  return <div role="menu" aria-label={label} className="qf-deck-menu qf-bar-rise" style={{ ...groupSurface(palette, 'panel'), borderStyle: 'solid', borderRadius: forgeRadius.md }}>
    {sections.map(section => <div key={section.label || 'main'} role="group" aria-label={section.label || label}>
      {section.label && <div className="qf-deck-menu-heading">{section.label}</div>}
      {section.commands.map(command => <button key={command.id} type="button" role="menuitem" className="qf-btn qf-list-btn"
        style={{ borderRadius: forgeRadius.sm }} disabled={enabled.get(command.id) !== true}
        onClick={() => { onDone(); void run(command.id, command.options?.[0]?.params ?? {}); }}>
        {command.icon ? <Icon name={command.icon} /> : <span className="qf-deck-menu-dot" aria-hidden="true" />}
        <span>{command.label}</span>
        {command.shortcut && <kbd className="qf-kbd">{command.shortcut.replace('Mod+', '⌘')}</kbd>}
      </button>)}
    </div>)}
  </div>;
}

function CommandButton({ command, enabled }: { command: DeckCommand; enabled: boolean }) {
  const { palette, run } = useQuillChrome();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  useDismiss(open, () => setOpen(false), root);
  const title = command.shortcut ? `${command.label} (${command.shortcut.replace('Mod+', '⌘')})` : command.label;
  if (command.options) {
    return <span ref={root} style={{ position: 'relative', display: 'inline-flex' }}>
      <ChromeButton label={command.label} title={title} className="qf-text qf-deck-text" disabled={!enabled} expanded={open} onPress={() => setOpen(value => !value)}>
        <span>{command.label}</span><Icon name="chevron" size={14} />
      </ChromeButton>
      {open && <div role="menu" aria-label={command.label} className="qf-deck-menu qf-bar-rise" style={{ ...groupSurface(palette, 'panel'), borderStyle: 'solid', borderRadius: forgeRadius.md, minWidth: 140 }}>
        {command.options.map(option => <button key={option.label} type="button" role="menuitem" className="qf-btn qf-list-btn" style={{ borderRadius: forgeRadius.sm }}
          onClick={() => { setOpen(false); void run(command.id, option.params); }}><span>{option.label}</span></button>)}
      </div>}
    </span>;
  }
  const onPress = () => { void run(command.id, {}); };
  if (command.glyph) {
    const style = command.glyph === 'I' ? 'qf-glyph qf-glyph-i' : command.glyph === 'U' ? 'qf-glyph qf-glyph-u' : command.glyph === 'S' ? 'qf-glyph qf-glyph-s' : 'qf-glyph';
    return <ChromeButton label={command.label} title={title} disabled={!enabled} onPress={onPress}><span className={style} aria-hidden="true">{command.glyph}</span></ChromeButton>;
  }
  if (command.icon) return <ChromeButton label={command.label} title={title} icon={command.icon} disabled={!enabled} onPress={onPress} />;
  const preview = stylePreview[command.id];
  return <ChromeButton label={command.label} title={title} className={'qf-text qf-deck-text' + (preview ? ' qf-style-chip' : '')} disabled={!enabled} onPress={onPress}>
    <span style={preview}>{command.label}</span>
  </ChromeButton>;
}

/** Style buttons show a hint of the style they apply, as Word's gallery does. */
const stylePreview: Record<string, { fontSize?: number; fontWeight?: number; letterSpacing?: string }> = {
  'para.normal': { fontWeight: 450 },
  'para.heading1': { fontSize: 16, fontWeight: 650, letterSpacing: '-0.01em' },
  'para.heading2': { fontSize: 14.5, fontWeight: 650 },
  'para.heading3': { fontSize: 13, fontWeight: 650 },
};

/** Deck styles, appended to the chrome stylesheet. */
export const deckCss = `
.qf-deck-tabs { display: flex; align-items: center; gap: 2px; min-width: 0; overflow-x: auto; scrollbar-width: none; }
.qf-deck-tabs::-webkit-scrollbar { display: none; }
.qf-tab { padding: 0 10px; font-size: 13px; font-weight: 500; color: var(--qf-muted); white-space: nowrap; }
.qf-tab[aria-selected="true"] { color: var(--qf-text); background: var(--qf-selected); box-shadow: inset 0 -2px 0 var(--qf-accent); }
.qf-tab-context { color: var(--qf-accent); }
/* Groups wrap on narrow screens rather than scroll: a scrolling row would clip the More menus. */
.qf-deck-panel { display: flex; flex-wrap: wrap; align-items: stretch; row-gap: 2px; padding: 4px 4px 2px; min-width: 0; }
.qf-deck-group { display: flex; flex-direction: column; align-items: center; padding: 0 6px; flex: none; }
.qf-deck-commands { display: flex; align-items: center; gap: 2px; }
.qf-deck-caption { font-size: 11px; line-height: 14px; color: var(--qf-muted); padding: 1px 0 3px; white-space: nowrap; }
.qf-deck-divider { position: absolute; right: 0; top: 8px; bottom: 8px; width: 1px; background: var(--qf-divider); }
.qf-deck-text { padding: 0 10px; font-weight: 500; white-space: nowrap; }
.qf-deck-text svg { width: 14px; height: 14px; color: var(--qf-muted); }
.qf-style-chip { background: var(--qf-well); margin: 0 1px; }
.qf-more { min-width: 32px; color: var(--qf-muted); }
.qf-more svg { width: 16px; height: 16px; }
.qf-glyph-s { text-decoration: line-through; text-decoration-thickness: 1.5px; font-weight: 500; }
.qf-deck-menu { position: absolute; top: calc(100% + 6px); left: 0; z-index: 90; min-width: 240px; max-height: 60vh; overflow-y: auto; padding: 4px; display: flex; flex-direction: column; }
.qf-deck-menu-heading { font-size: 11px; font-weight: 600; color: var(--qf-muted); padding: 10px 10px 4px; }
.qf-deck-menu-dot { width: 20px; flex: none; }
.qf-kbd { margin-left: auto; font: inherit; font-size: 11px; color: var(--qf-muted); padding-left: 16px; }
`;
