/**
 * Seeds WordCraft's persisted UI settings before the editor starts.
 *
 * WordCraft keeps its UI state in same-origin `localStorage` under
 * `wordcraft/config.toml` (TOML, `schema_version = 1`) and reads it once at
 * startup. The page API has no command to collapse its tab strip, so the host
 * writes the setting first. Only the named top-level keys change; every other
 * line, comment, table and the line endings stay as WordCraft wrote them.
 *
 * Verified against the pinned WordCraft 0.20.2 web build on 2026-12-09: a
 * profile without the key starts from a four-line partial config
 * (`schema_version = 1` plus the three keys) with all three settings applied,
 * and WordCraft fills in the rest of the file itself
 * (`tests/fixtures/wordcraft-host.json`, `config.partialSeed`).
 */

/** The `localStorage` key WordCraft reads its settings from. */
export const WORDCRAFT_CONFIG_KEY = 'wordcraft/config.toml';

/** Top-level settings the host writes, keyed by WordCraft's own names. */
export type WordCraftHostSettings = Readonly<Record<string, boolean | number>>;

/**
 * What Quill needs from WordCraft's own chrome: the tab strip collapsed, no
 * quick-access toolbar and no Discord link. The full command band and the
 * title-bar extras give way to Forge's floating chrome.
 */
export const WORDCRAFT_HOST_SETTINGS = {
  ribbonCollapsed: true,
  quickAccessToolbar: false,
  showDiscord: false,
} as const satisfies WordCraftHostSettings;

const BARE_KEY = /^[A-Za-z0-9_-]+$/;
const TABLE_HEADER = /^\s*\[/;

function assertSettings(settings: WordCraftHostSettings): void {
  for (const [key, value] of Object.entries(settings)) {
    if (!BARE_KEY.test(key)) throw new Error(`"${key}" is not a bare TOML key.`);
    if (typeof value !== 'boolean' && !Number.isFinite(value)) throw new Error(`"${key}" must be true or false, or a number.`);
  }
}

/** Index of the first line after the top-level key/value section, or `lines.length`. */
function topLevelEnd(lines: readonly string[]): number {
  let multiline: '"""' | "'''" | null = null;
  let depth = 0;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    if (multiline) {
      if (line.includes(multiline)) multiline = null;
      continue;
    }
    if (depth === 0 && TABLE_HEADER.test(line)) return index;
    // Track multi-line strings and arrays so a "[" inside a value is never read as a table header.
    for (const quote of ['"""', "'''"] as const) {
      const count = line.split(quote).length - 1;
      if (count % 2 === 1) multiline = quote;
    }
    const code = line.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '').replace(/#.*/, '');
    for (const char of code) {
      if (char === '[') depth++;
      else if (char === ']') depth = Math.max(0, depth - 1);
    }
  }
  return lines.length;
}

/**
 * Returns `current` with each setting written as a top-level `key = value`
 * line. An existing line keeps its indentation and trailing comment; a
 * missing key is added at the end of the top-level section, before the first
 * table. `null` or blank input gives a minimal config WordCraft completes on
 * startup. Running it twice gives the same text.
 */
export function seedWordCraftConfig(
  current: string | null,
  settings: WordCraftHostSettings = WORDCRAFT_HOST_SETTINGS,
): string {
  assertSettings(settings);
  const entries = Object.entries(settings);
  if (current === null || current.trim() === '') {
    return ['schema_version = 1', ...entries.map(([key, value]) => `${key} = ${value}`)].join('\n') + '\n';
  }
  const newline = current.includes('\r\n') ? '\r\n' : '\n';
  const lines = current.split(/\r?\n/);
  const end = topLevelEnd(lines);
  const missing: string[] = [];
  for (const [key, value] of entries) {
    const pattern = new RegExp(`^(\\s*)${key}(\\s*=\\s*)(true|false|[^#]*?)(\\s*#.*)?$`);
    const at = lines.slice(0, end).findIndex(line => pattern.test(line));
    if (at === -1) { missing.push(`${key} = ${value}`); continue; }
    lines[at] = lines[at]!.replace(pattern, (_all, indent: string, equals: string, _old: string, comment: string | undefined) =>
      `${indent}${key}${equals}${value}${comment ?? ''}`);
  }
  if (missing.length) {
    // Keep new keys with the other top-level keys, not after the blank line before a table.
    let insertAt = end;
    while (insertAt > 0 && lines[insertAt - 1]!.trim() === '') insertAt--;
    lines.splice(insertAt, 0, ...missing);
  }
  return lines.join(newline);
}

/** The part of `Storage` the seeding needs. */
export interface ConfigStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * Writes the host settings into WordCraft's stored config. Call it before the
 * editor frame loads: WordCraft reads the file once at startup. Returns
 * whether the stored text changed. Storage that throws (private browsing,
 * blocked site data) leaves WordCraft on its defaults and returns false.
 */
export function seedWordCraftStorage(
  storage: ConfigStorage | null | undefined,
  settings: WordCraftHostSettings = WORDCRAFT_HOST_SETTINGS,
): boolean {
  if (!storage) return false;
  try {
    const current = storage.getItem(WORDCRAFT_CONFIG_KEY);
    const next = seedWordCraftConfig(current, settings);
    if (next === current) return false;
    storage.setItem(WORDCRAFT_CONFIG_KEY, next);
    return true;
  } catch {
    return false;
  }
}

const CHROME_MIGRATION_KEY = 'nitro-quill.wordcraft-chrome-v1';
const FLOATING_SHELL_SETTINGS = { ...WORDCRAFT_HOST_SETTINGS, miniToolbar: false } as const;
const WORDCRAFT_CHROME_DEFAULTS = {
  ribbonCollapsed: false, quickAccessToolbar: true, showDiscord: true, miniToolbar: true,
} as const;

/**
 * The former floating host persisted all four settings together without a
 * version marker. Repair that combination once, before WordCraft reads its
 * config. Other profiles and subsequent user changes keep their own settings.
 */
export function restoreWordCraftChrome(storage: ConfigStorage | null | undefined): void {
  if (!storage) return;
  try {
    if (storage.getItem(CHROME_MIGRATION_KEY) === '1') return;
    const current = storage.getItem(WORDCRAFT_CONFIG_KEY);
    if (!current?.trim()) {
      // A new Quill profile retains AutoSave, search and the entire ribbon.
      storage.setItem(WORDCRAFT_CONFIG_KEY, seedWordCraftConfig(null, { ribbonCollapsed: false, quickAccessToolbar: true, showDiscord: false }));
    } else if (seedWordCraftConfig(current, FLOATING_SHELL_SETTINGS) === current) {
      storage.setItem(WORDCRAFT_CONFIG_KEY, seedWordCraftConfig(current, WORDCRAFT_CHROME_DEFAULTS));
    }
    storage.setItem(CHROME_MIGRATION_KEY, '1');
  } catch {
    // WordCraft can still launch with storage disabled.
  }
}

/**
 * Draws WordCraft's ribbon and menus at touch size on a tablet. `uiScale` is
 * `"auto"` until someone chooses a size in WordCraft, and a chosen size wins.
 */
export function enlargeWordCraft(storage: ConfigStorage | null | undefined, percent: number): void {
  if (!storage) return;
  try {
    const current = storage.getItem(WORDCRAFT_CONFIG_KEY);
    if (/^\s*uiScale\s*=\s*(?!"auto")/m.test(current ?? '')) return;
    storage.setItem(WORDCRAFT_CONFIG_KEY, seedWordCraftConfig(current, { uiScale: percent }));
  } catch {
    // WordCraft keeps its own size with storage disabled.
  }
}
