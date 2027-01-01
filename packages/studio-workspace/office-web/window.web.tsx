/// <reference lib="dom" />
import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { ChromeButton } from '../../quill/embedding/quill-chrome.web';
import { fitBox, stretch, type Box } from './window-box';

const store = 'nitro-studio.windows';
function places(): Record<string, Box> {
  try { return JSON.parse(localStorage.getItem(store) ?? '{}') as Record<string, Box>; } catch { return {}; }
}
function remember(id: string, box: Box | undefined) {
  const all = places();
  if (box) all[id] = box;
  else delete all[id];
  try { localStorage.setItem(store, JSON.stringify(all)); } catch { /* Kept until it closes. */ }
}
/** Phones have no room to move a window about. */
const ROOMY = '(min-width:700px) and (min-height:480px)';
const screen = () => ({ width: innerWidth, height: innerHeight });
const STEP = 16;

export interface ToolWindow {
  /** Undefined while the window sits in its usual place. */
  box: Box | undefined;
  roomy: boolean;
  reset(): void;
  drag(event: PointerEvent, resize?: boolean): void;
  keys(event: KeyboardEvent): void;
}

/**
 * Lets a dialog be moved and resized, and puts it back where it was next time.
 * Any studio can use it: give it the `<dialog>` and a name to remember it by,
 * then render `WindowBar` as its title and `WindowCorner` at the end.
 */
export function useToolWindow(id: string | undefined, dialog: RefObject<HTMLDialogElement | null>): ToolWindow {
  const [box, setBox] = useState<Box>();
  const [roomy, setRoomy] = useState(() => matchMedia(ROOMY).matches);
  const latest = useRef(box);
  latest.current = box;
  const place = useCallback((next: Box | undefined) => { latest.current = next; setBox(next); }, []);
  useLayoutEffect(() => {
    if (!id) return;
    const node = dialog.current;
    const settle = () => {
      setRoomy(matchMedia(ROOMY).matches);
      const wanted = latest.current ?? places()[id];
      if (!wanted || !node || !matchMedia(ROOMY).matches) return place(undefined);
      place(fitBox(wanted, node.getBoundingClientRect(), screen()));
    };
    latest.current = undefined;
    settle();
    addEventListener('resize', settle);
    // Its contents can grow after it opens, and must not push it off the screen.
    const sizes = new ResizeObserver(() => { if (latest.current) settle(); });
    if (node) sizes.observe(node);
    return () => { removeEventListener('resize', settle); sizes.disconnect(); };
  }, [id, dialog, place]);

  useLayoutEffect(() => {
    const node = dialog.current;
    if (!node) return;
    const { style } = node;
    node.toggleAttribute('data-placed', !!box);
    node.toggleAttribute('data-sized', box?.height !== undefined);
    style.left = box ? box.x + 'px' : '';
    style.top = box ? box.y + 'px' : '';
    style.width = box?.width ? box.width + 'px' : '';
    style.height = box?.height ? box.height + 'px' : '';
  }, [box, dialog, id]);

  const from = () => {
    const now = dialog.current!.getBoundingClientRect();
    return { now, box: latest.current ?? { x: now.x, y: now.y } };
  };
  return {
    box, roomy,
    reset() { if (id) remember(id, undefined); place(undefined); },
    drag(event, resize = false) {
      if (!roomy || event.button !== 0 || (!resize && (event.target as Element).closest('button:not(.nf-grip)'))) return;
      const target = event.currentTarget as HTMLElement;
      const { now, box: start } = from();
      const { clientX, clientY, pointerId } = event;
      target.setPointerCapture(pointerId);
      const move = (e: globalThis.PointerEvent) => {
        const dx = e.clientX - clientX, dy = e.clientY - clientY;
        if (!latest.current && Math.hypot(dx, dy) < 4) return;
        place(resize ? stretch(start, now, dx, dy, screen()) : fitBox({ ...start, x: start.x + dx, y: start.y + dy }, now, screen()));
      };
      const end = () => {
        target.removeEventListener('pointermove', move);
        target.removeEventListener('pointerup', end);
        target.removeEventListener('pointercancel', end);
        if (id && latest.current) remember(id, latest.current);
      };
      target.addEventListener('pointermove', move);
      target.addEventListener('pointerup', end);
      target.addEventListener('pointercancel', end);
    },
    keys(event) {
      const [dx, dy] = ({ ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] } as Record<string, [number, number]>)[event.key] ?? [0, 0];
      if (!dx && !dy) return;
      event.preventDefault();
      event.stopPropagation();
      const { now, box: start } = from();
      const next = event.shiftKey ? stretch(start, now, dx, dy, screen()) : fitBox({ ...start, x: start.x + dx, y: start.y + dy }, now, screen());
      place(next);
      if (id) remember(id, next);
    },
  };
}

/** The title row: drag it, or focus the grip and use the arrow keys. */
export function WindowBar({ window: tool, title, closing, close, children }: { window: ToolWindow; title: string; closing?: boolean | undefined; close(): void; children?: ReactNode }) {
  return <div className="nf-row nf-bar" data-roomy={tool.roomy} onPointerDown={tool.drag}>
    {tool.roomy && <button type="button" className="qf-btn nf-grip rounded-sm" aria-label={'Move ' + title} title="Drag to move. Arrow keys move, Shift and arrow keys resize."
      aria-description="Arrow keys move the window. Shift and arrow keys resize it." onKeyDown={tool.keys}>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5h2v2H8zM14 5h2v2h-2zM8 11h2v2H8zM14 11h2v2h-2zM8 17h2v2H8zM14 17h2v2h-2z" /></svg></button>}
    <h2>{title}</h2>
    {children}
    {tool.box && <ChromeButton label="Reset size and position" icon="recover" onPress={tool.reset} />}
    <ChromeButton label="Close" icon="close" disabled={closing} onPress={close} />
  </div>;
}

export function WindowCorner({ window: tool }: { window: ToolWindow }) {
  if (!tool.roomy) return null;
  return <span className="nf-corner" aria-hidden="true" onPointerDown={event => tool.drag(event, true)}><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><path d="M10.500 4.500l-6 6M10.500 8.500l-2 2" /></svg></span>;
}

export const windowCss = `
.nf-office dialog[data-placed] { position:fixed; margin:0; max-width:none; }
.nf-bar h2 { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.nf-bar[data-roomy=true] { margin:-10px -16px 0; padding:10px 16px 0 8px; touch-action:none; cursor:grab; user-select:none; -webkit-user-select:none; }
.nf-bar[data-roomy=true]:active { cursor:grabbing; }
.nf-office dialog .nf-bar .nf-grip { min-width:28px; width:28px; padding:0; color:var(--qd-muted); cursor:inherit; }
.nf-corner { position:absolute; right:0; bottom:0; display:grid; place-items:end; width:22px; height:22px; padding:3px; color:var(--qd-muted); cursor:nwse-resize; touch-action:none; }
.nf-corner svg { width:12px; height:12px; }
.nf-office dialog[data-sized] section { height:100%; overflow:auto; }
.nf-office dialog[data-sized] .nf-list { max-height:none; flex:1; }
.nf-office dialog[data-sized] .nf-import { display:flex; flex-direction:column; flex:1; min-height:0; }
.nf-office dialog[data-sized] .nf-import .nf-sheets { flex:1 1 150px; min-height:150px; max-height:none; align-content:start; }
.nf-office dialog[data-sized] .nf-import > :is(button,fieldset) { flex:none; }
@media (pointer:coarse) and (min-width:700px) and (min-height:560px) {
  .nf-office dialog .nf-bar .nf-grip { width:44px; min-width:44px; margin-left:-6px; }
  .nf-corner { width:44px; height:44px; padding:5px; }
}
`;
