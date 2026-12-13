import { useEffect, useMemo, useRef, useState } from 'react';
import { forgeRadius } from '@nitro-forge/studio-workspace/theme';
import { useSelectionContext } from './wordcraft-bridge.web';
import { ChromeButton, groupSurface, Icon, inputValue } from './quill-chrome.web';
import { useLiveRead, useQuillChrome } from './quill-live.web';
import { buildDeck, type DeckCommand, type DeckGroup, type ListedCommand } from './quill-commands';

function displayShortcut(shortcut: string) {
  const platform = (globalThis as unknown as { navigator?: { platform?: string } }).navigator?.platform ?? '';
  return shortcut.replaceAll('Mod+', /Mac|iPhone|iPad/.test(platform) ? '⌘' : 'Ctrl+');
}

const TAB_KEY = 'nitro-quill.deck-tab';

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

/** A browsable command directory for the current document and selection. */
export function CommandDeck() {
  const { searchOnOpen } = useQuillChrome();
  const inTable = useSelectionContext() === 'table';
  const listing = useLiveRead(async editor => await editor.commands({} as { search: string }) as unknown as ListedCommand[]);
  const shape = listing ? `${listing.length}:${inTable}` : '';
  const tabs = useMemo(() => listing ? buildDeck(listing, { inTable }) : [], [shape]);
  const enabled = useMemo(() => new Map((listing ?? []).map(entry => [entry.id, entry.enabled])), [listing]);
  const [active, setActive] = useState(() => stored(TAB_KEY) ?? 'Home');
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const clear = () => {
    setQuery('');
    (search.current as unknown as { focus(): void } | null)?.focus();
  };
  const term = query.trim().toLowerCase();
  const results = useMemo(() => {
    if (!term) return [];
    const words = term.split(/\s+/);
    return tabs.flatMap(category => category.groups.flatMap(group => {
      const label = category.label + ' › ' + group.label;
      const sections = [{ label: '', commands: group.inline }, ...group.more];
      const commands = sections.flatMap(section => section.commands.filter(command => {
        const text = [label, section.label, command.label, command.id, command.shortcut].join(' ').toLowerCase();
        return words.every(word => text.includes(word));
      }));
      return commands.length ? [{ label, commands }] : [];
    }));
  }, [tabs, term]);
  // The detached-panel host handles Escape in document capture. Consume the
  // first Escape at the window only when the search field has text and focus.
  useEffect(() => {
    if (!query) return;
    type Key = { key: string; target: unknown; isComposing?: boolean; preventDefault(): void };
    const page = globalThis as unknown as {
      addEventListener(type: string, fn: (event: Key) => void, capture: boolean): void;
      removeEventListener(type: string, fn: (event: Key) => void, capture: boolean): void;
    };
    const onKey = (event: Key) => {
      if (event.target !== search.current || event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault();
      setQuery('');
    };
    page.addEventListener('keydown', onKey, true);
    return () => page.removeEventListener('keydown', onKey, true);
  }, [query]);
  // Word opens Table Layout when the caret enters a table and returns to Home when it leaves.
  const previousInTable = useRef(inTable);
  useEffect(() => {
    if (inTable !== previousInTable.current) {
      previousInTable.current = inTable;
      if (inTable) setActive('Table Layout');
      else if (active === 'Table Layout' || active === 'Table Design') setActive('Home');
    }
  }, [inTable]);
  const tab = tabs.find(entry => entry.id === active) ?? tabs[0];
  if (!tab) return <p className="qf-note" role="status">Loading commands…</p>;
  const count = results.reduce((sum, result) => sum + result.commands.length, 0);
  return <div className="qe-command-directory">
    <div className="qf-deck-search" style={{ borderRadius: forgeRadius.sm }}>
      <Icon name="find" />
      <input ref={search} autoFocus={searchOnOpen.current} type="search" aria-label="Search commands" placeholder="Search commands"
        value={query} onChange={event => setQuery(inputValue(event.currentTarget))} />
      {query && <ChromeButton label="Clear search" icon="close" onPress={clear} />}
    </div>
    {term ? <div className="qe-command-groups qf-deck-results">
      <div className="qf-note" role="status">{count ? count + (count === 1 ? ' command' : ' commands') : 'No matching commands'}</div>
      {results.map(group => <div role="group" key={group.label} aria-label={group.label} className="qf-deck-group">
        <span className="qf-deck-caption" aria-hidden="true">{group.label}</span>
        {group.commands.map(command => <CommandButton key={command.id} command={command} showLabel enabled={enabled.get(command.id) === true} />)}
      </div>)}
    </div> : <>
    <label className="qe-category">Category<select value={tab.id} style={{ borderRadius: forgeRadius.sm }} onChange={event => {
      const value = inputValue(event.currentTarget); setActive(value); store(TAB_KEY, value);
    }}>{tabs.map(entry => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select></label>
    <div className="qe-command-groups" key={tab.id}>
      {tab.groups.map((group, index) => <GroupView key={group.label + index} group={group} enabled={enabled} last={index === tab.groups.length - 1} />)}
    </div>
    </>}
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
      {moreCount > 0 && <ChromeButton label={`More ${group.label.toLowerCase()} commands`} expanded={open} className="qf-more"
        onPress={() => setOpen(value => !value)}>More<Icon name="chevron" /></ChromeButton>}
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
      {section.commands.map(command => {
        // Commands such as line spacing can appear inside More, not just in the main group.
        const choices = command.options ?? [{ label: '', params: {} }];
        return choices.map(choice => <button key={command.id + ':' + choice.label} type="button" role="menuitem" className="qf-btn qf-list-btn"
          style={{ borderRadius: forgeRadius.sm }} disabled={enabled.get(command.id) !== true}
          onClick={() => { onDone(); void run(command.id, choice.params); }}>
          {command.icon ? <Icon name={command.icon} /> : <span className="qf-deck-menu-dot" aria-hidden="true" />}
          <span>{command.label}{choice.label && ' ' + choice.label}</span>
          {command.shortcut && !choice.label && <kbd className="qf-kbd">{displayShortcut(command.shortcut)}</kbd>}
        </button>);
      })}
    </div>)}
  </div>;
}

function CommandButton({ command, enabled, showLabel = false }: { command: DeckCommand; enabled: boolean; showLabel?: boolean }) {
  const { palette, run } = useQuillChrome();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  useDismiss(open, () => setOpen(false), root);
  const title = command.shortcut ? `${command.label} (${displayShortcut(command.shortcut)})` : command.label;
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
  if (showLabel) return <ChromeButton label={command.label} title={title} icon={command.icon} className="qf-list-btn"
    disabled={!enabled} onPress={onPress}>
    <span>{command.label}</span>
    {command.shortcut && <kbd className="qf-kbd">{displayShortcut(command.shortcut).split(' / ')[0]}</kbd>}
  </ChromeButton>;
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
.qf-deck-search { display:flex; align-items:center; gap:8px; min-height:44px; padding-left:11px; margin-bottom:10px;
  background:var(--qf-well); color:var(--qf-muted); border:1px solid var(--qf-edge); }
.qf-deck-search:focus-within { outline:2px solid var(--qf-accent); outline-offset:-2px; }
.qf-deck-search > svg { width:17px; height:17px; flex:none; }
.qf-deck-search input { flex:1; width:0; min-width:0; height:42px; color:var(--qf-text); background:transparent; border:0; outline:none; font:inherit; font-size:14px; }
.qf-deck-search input::placeholder { color:var(--qf-muted); }
.qf-deck-search input::-webkit-search-cancel-button { display:none; }
.qf-deck-results .qf-list-btn { font-size:13px; overflow-wrap:anywhere; white-space:normal; }
.qf-deck-results .qf-deck-caption { white-space:normal; overflow-wrap:anywhere; }
.qf-deck-results .qf-deck-group > span:has([role=menu]) { flex-direction:column; }
@container (max-width:720px) { .qf-deck-search input { font-size:16px; } .qf-deck-results kbd { display:none; } }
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
.qf-more { min-width: 44px; padding-inline:8px; color: var(--qf-muted); }
.qf-more svg { width: 16px; height: 16px; }
.qf-glyph-s { text-decoration: line-through; text-decoration-thickness: 1.5px; font-weight: 500; }
.qf-deck-menu { position: absolute; top: calc(100% + 6px); left: 0; z-index: 90; min-width: 240px; max-height: 60vh; overflow-y: auto; padding: 4px; display: flex; flex-direction: column; }
.qf-deck-menu-heading { font-size: 11px; font-weight: 600; color: var(--qf-muted); padding: 10px 10px 4px; }
.qf-deck-menu-dot { width: 20px; flex: none; }
.qf-kbd { margin-left: auto; font: inherit; font-size: 11px; color: var(--qf-muted); padding-left: 16px; }
`;
