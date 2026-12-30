/**
 * Geometry for showing only WordCraft's document canvas inside a host frame.
 *
 * `uiInspect({}).canvasRect` is `[x, y, width, height]` in iframe pixels: the
 * document view with both rulers, below WordCraft's title bar and tab strip,
 * above its status bar and left of any open side pane. `window` is the
 * iframe's own size. Measured 2026-12-09 at 1366x980: `[0, 64, 1366, 892]`
 * with the tab strip collapsed, `[0, 158, 1366, 798]` with the full command
 * band, and the width drops by the comments pane (290 px) when it is open.
 * `canvasRect` is `null` on the start screen and before a document is open.
 */

/** A rectangle in host or iframe pixels. */
export interface FrameRect { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
/** A size in host pixels. */
export interface FrameSize { readonly width: number; readonly height: number }
/** How far WordCraft's own chrome reaches in from each iframe edge. */
export interface ChromeInsets { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number }

const NO_INSETS: ChromeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

/** Reads `uiInspect().canvasRect`; `null` unless it is four finite numbers with a positive size. */
export function readCanvasRect(value: unknown): FrameRect | null {
  if (!Array.isArray(value) || value.length !== 4 || !value.every(n => typeof n === 'number' && Number.isFinite(n))) return null;
  const [x, y, width, height] = value as [number, number, number, number];
  return width > 0 && height > 0 ? { x, y, width, height } : null;
}

/** Reads `uiInspect().window`; `null` unless it is two positive finite numbers. */
export function readWindowSize(value: unknown): FrameSize | null {
  if (!Array.isArray(value) || value.length !== 2 || !value.every(n => typeof n === 'number' && Number.isFinite(n) && n > 0)) return null;
  return { width: value[0] as number, height: value[1] as number };
}

/** Converts WordCraft's points to frame pixels at its current interface size. */
export function scaleRect(rect: FrameRect | null, scale: number): FrameRect | null {
  return rect && { x: rect.x * scale, y: rect.y * scale, width: rect.width * scale, height: rect.height * scale };
}

/** {@linkcode scaleRect} for a size. */
export function scaleSize(size: FrameSize | null, scale: number): FrameSize | null {
  return size && { width: size.width * scale, height: size.height * scale };
}

/** The space WordCraft's chrome takes on each side of the canvas, never negative. */
export function chromeInsets(canvas: FrameRect, window: FrameSize): ChromeInsets {
  return {
    top: Math.max(0, canvas.y),
    left: Math.max(0, canvas.x),
    right: Math.max(0, window.width - canvas.x - canvas.width),
    bottom: Math.max(0, window.height - canvas.y - canvas.height),
  };
}

/** Where to draw the iframe inside a clipping container (`overflow: hidden`). */
export interface FrameClip {
  /** True when WordCraft's chrome is cut away and only the canvas shows. */
  readonly clipped: boolean;
  readonly insets: ChromeInsets;
  /** Iframe box relative to the container. Negative offsets push WordCraft's chrome outside the container. */
  readonly frame: FrameRect;
}

/**
 * Lays the iframe out so the container shows only WordCraft's canvas: the
 * iframe grows by WordCraft's chrome on every side and is offset so that
 * chrome falls outside the container. WordCraft lays out again at the new
 * size; its chrome keeps the same size, so the next measurement gives the
 * same insets. `unclipped` (start screen, File, an open dialog) or a missing
 * measurement shows the whole iframe.
 */
export function frameClip(container: FrameSize, canvas: FrameRect | null, window: FrameSize | null, unclipped: boolean): FrameClip {
  if (unclipped || !canvas || !window) {
    return { clipped: false, insets: NO_INSETS, frame: { x: 0, y: 0, width: container.width, height: container.height } };
  }
  const insets = chromeInsets(canvas, window);
  return {
    clipped: true,
    insets,
    frame: {
      x: insets.left === 0 ? 0 : -insets.left,
      y: insets.top === 0 ? 0 : -insets.top,
      width: container.width + insets.left + insets.right,
      height: container.height + insets.top + insets.bottom,
    },
  };
}

/** Converts a rectangle in iframe pixels to the clipping container's coordinates. */
export function toHostRect(rect: FrameRect, clip: FrameClip): FrameRect {
  return { x: rect.x + clip.frame.x, y: rect.y + clip.frame.y, width: rect.width, height: rect.height };
}

/** `uiInspect().caret` (`{x, y, h}` in iframe pixels) as a zero-width rectangle, or `null`. */
export function readCaret(value: unknown): FrameRect | null {
  if (!value || typeof value !== 'object') return null;
  const { x, y, h } = value as { x?: unknown; y?: unknown; h?: unknown };
  if (![x, y, h].every(n => typeof n === 'number' && Number.isFinite(n))) return null;
  return { x: x as number, y: y as number, width: 0, height: h as number };
}

/**
 * Tracks a dialog the host opened with `ui.dialog`. WordCraft 0.20.2 leaves
 * `uiInspect().dialogs` empty for its Font, Paragraph, Insert table, Find,
 * Page setup and Word count dialogs (checked 2026-12-09) and only reports
 * `focused: false` while one is up. The host therefore remembers the dialog
 * it opened and forgets it once WordCraft reports the document focused again.
 */
export function nextHostDialog(current: string | null, inspect: { focused?: unknown } | null, sawUnfocused: boolean): { dialog: string | null; sawUnfocused: boolean } {
  if (current === null || !inspect) return { dialog: current, sawUnfocused };
  if (inspect.focused === false) return { dialog: current, sawUnfocused: true };
  if (inspect.focused === true && sawUnfocused) return { dialog: null, sawUnfocused: false };
  return { dialog: current, sawUnfocused };
}

/** Whether the frame should show WordCraft whole: start screen, File, an open dialog, or no document. */
export function shouldShowWholeFrame(state: { readonly backstage: boolean; readonly dialogs: readonly string[]; readonly documentOpen: boolean }): boolean {
  return state.backstage || state.dialogs.length > 0 || !state.documentOpen;
}
