/// <reference lib="dom" />
/** An engine's own side panes, measured in its points. */
export interface Panes {
  /** Width of each pane. 0 while it is closed. */
  left: number;
  right: number;
  /** Where each pane's divider stands. */
  edge: { left: number; right: number };
  width: number;
  /** CSS pixels of the engine's page for one point. */
  unit: number;
}

/** Panel widths shared by every studio, in CSS pixels: [desktop, tablet]. */
const width = { left: [264, 280], right: [280, 300] } as const;
export const PANE_SHARE = 0.24;

const known = new WeakMap<Window, { left: number; right: number; width: number }>();
/** The engine reads its input once a frame. The timer covers a page that draws none. */
const frame = (win: Window) => new Promise<void>(done => {
  const timer = setTimeout(done, 120);
  win.requestAnimationFrame(() => win.requestAnimationFrame(() => { clearTimeout(timer); done(); }));
});

/** Drags across the engine's canvas the way a mouse does, one frame at a time. */
export async function dragCanvas(win: Window, from: readonly [number, number], to: readonly [number, number]) {
  const canvas = win.document.querySelector('canvas');
  if (!canvas) return;
  const Page = win as Window & typeof globalThis;
  const send = async (type: 'move' | 'down' | 'up', [clientX, clientY]: readonly [number, number], buttons: number) => {
    const at = { clientX, clientY, buttons, button: 0, bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true };
    canvas.dispatchEvent(new Page.PointerEvent('pointer' + type, at));
    canvas.dispatchEvent(new Page.MouseEvent('mouse' + type, at));
    // PdfCraft draws no frame on its own while idle, and repaints on this event.
    win.dispatchEvent(new Page.Event('hashchange'));
    await frame(win);
  };
  await send('move', [from[0] - 3, from[1]], 0);
  await send('move', from, 0);
  await send('down', from, 1);
  await send('move', [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], 1);
  await send('move', to, 1);
  await send('move', [to[0], to[1] + 1], 1);
  await send('up', [to[0], to[1] + 1], 0);
  // Leave the handle, or it stays lit.
  await send('move', [win.innerWidth / 2, win.innerHeight / 2], 0);
}

/** A plain click on the engine's canvas. */
export const clickCanvas = (win: Window, at: readonly [number, number]) => dragCanvas(win, at, at);

/**
 * The engines open their panes wide and have no command for the width, so this
 * drags the divider when a pane opens or the window changes size. A width
 * people choose afterwards stays. Returns the panes it moved.
 */
export async function fitPanes(win: Window, read: () => Promise<Panes>, tablet: boolean): Promise<('left' | 'right')[]> {
  let now = await read();
  const before = known.get(win);
  const moved: ('left' | 'right')[] = [];
  for (const side of ['left', 'right'] as const) {
    if (!now[side] || (before?.[side] && before.width === now.width)) continue;
    const limit = Math.floor(Math.min(width[side][tablet ? 1 : 0] / (tablet ? 1.25 : 1), now.width * PANE_SHARE)) - 2;
    // The part that can be grabbed is a point or two to either side of the edge.
    for (const nudge of [0, 1, -1, -2, 2]) {
      if (now[side] <= limit + 2) break;
      const x = now.edge[side] + nudge, y = win.innerHeight * .7;
      const by = side === 'left' ? limit - now[side] : now[side] - limit;
      await dragCanvas(win, [x * now.unit, y], [(x + by) * now.unit, y]);
      await frame(win);
      now = await read();
      if (!moved.includes(side)) moved.push(side);
    }
  }
  known.set(win, now);
  return moved;
}
