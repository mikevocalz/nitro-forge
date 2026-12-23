/** Exact keyboard chords for the production Folio, Cadence and Splice editors. */
export type ProductionShortcutEvent = {
  readonly key: string;
  readonly code?: string;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly altKey?: boolean;
  readonly shiftKey?: boolean;
  readonly repeat?: boolean;
  readonly isComposing?: boolean;
  readonly defaultPrevented?: boolean;
};

function modifiers(event: ProductionShortcutEvent): 'plain' | 'command' | 'command-shift' | null {
  if (event.defaultPrevented || event.isComposing || event.altKey || (event.ctrlKey && event.metaKey)) return null;
  if (event.ctrlKey || event.metaKey) return event.shiftKey ? 'command-shift' : 'command';
  return event.shiftKey ? null : 'plain';
}

export function folioShortcut(event: ProductionShortcutEvent): 'find' | 'undo' | 'redo' | 'save' | 'previous' | 'next' | 'escape' | null {
  const chord = modifiers(event);
  const key = event.key.toLowerCase();
  if (chord === 'command') {
    if (!event.repeat && key === 'f') return 'find';
    if (!event.repeat && key === 's') return 'save';
    if (key === 'z') return 'undo';
  }
  if (chord === 'command-shift' && key === 'z') return 'redo';
  if (chord === 'plain') {
    if (event.key === 'ArrowLeft') return 'previous';
    if (event.key === 'ArrowRight') return 'next';
    if (event.key === 'Escape') return 'escape';
  }
  return null;
}

export function cadenceShortcut(event: ProductionShortcutEvent): 'undo' | 'redo' | 'toggle' | null {
  const chord = modifiers(event);
  const key = event.key.toLowerCase();
  if (chord === 'command' && key === 'z') return 'undo';
  if ((chord === 'command-shift' && key === 'z') || (chord === 'command' && key === 'y')) return 'redo';
  if (chord === 'plain' && event.code === 'Space' && !event.repeat) return 'toggle';
  return null;
}

export function spliceShortcut(event: ProductionShortcutEvent): 'undo' | 'redo' | 'toggle' | 'previous-frame' | 'next-frame' | 'split' | null {
  const chord = modifiers(event);
  const key = event.key.toLowerCase();
  if (chord === 'command' && key === 'z') return 'undo';
  if (chord === 'command-shift' && key === 'z') return 'redo';
  if (chord !== 'plain') return null;
  if (!event.repeat && event.code === 'Space') return 'toggle';
  if (event.key === 'ArrowLeft') return 'previous-frame';
  if (event.key === 'ArrowRight') return 'next-frame';
  if (!event.repeat && event.key.toLowerCase() === 's') return 'split';
  return null;
}
