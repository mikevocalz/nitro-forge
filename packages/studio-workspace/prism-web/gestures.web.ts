// What touches, holds and the pen's side button do on the canvas. Kept per
// browser, not per project: they belong to the person, not to the picture.
export const taps = {
  undo: 'Undo', redo: 'Redo', dropper: 'Pick a color', eraser: 'Switch brush and eraser', fit: 'Fit the page', hide: 'Hide or show controls', none: 'Nothing',
} as const;
export type Tap = keyof typeof taps;
export const holds = { dropper: 'Pick a color', none: 'Nothing' } as const;
export const fingers = { draw: 'Draws', pan: 'Moves the page' } as const;
export type Gestures = {
  two: Tap; three: Tap; four: Tap; hold: keyof typeof holds; side: keyof typeof holds; finger: keyof typeof fingers; clear: boolean;
};
export const standard: Gestures = { two: 'undo', three: 'redo', four: 'hide', hold: 'none', side: 'dropper', finger: 'draw', clear: true };

const place = 'nitro-prism.gestures';
export function readGestures(from: unknown): Gestures {
  const v = (from && typeof from === 'object' ? from : {}) as Record<string, unknown>;
  const one = <K extends string>(key: keyof Gestures, list: Record<K, string>) => (typeof v[key] === 'string' && Object.hasOwn(list, v[key]) ? v[key] : standard[key]) as K;
  return {
    two: one('two', taps), three: one('three', taps), four: one('four', taps), hold: one('hold', holds), side: one('side', holds),
    finger: one('finger', fingers), clear: typeof v.clear === 'boolean' ? v.clear : standard.clear,
  };
}
export function loadGestures() {
  try { return readGestures(JSON.parse(localStorage.getItem(place) ?? '{}')); } catch { return standard; }
}
export function saveGestures(next: Gestures) {
  try { localStorage.setItem(place, JSON.stringify(next)); return true; } catch { return false; }
}
