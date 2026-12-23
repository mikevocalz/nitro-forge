/// <reference lib="dom" />
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';

type Card = { label: string; about: string; keys: string; x: number; y: number; below: boolean };
const controls = 'button,[role=tab],[role=button],[role=radio],[role=slider],input[type=range],select,a[aria-label]';

/** Split "Search commands (Alt+Q)" into its words and its shortcut. */
export function describe(label: string, title: string) {
  const keys = /\s*\(([^()]*(?:Ctrl|Alt|Shift|Cmd|⌘|⌥|⇧|\+)[^()]*|[A-Z0-9])\)$/.exec(title)?.[1] ?? '';
  const about = title.replace(keys ? /\s*\([^()]*\)$/ : /$^/, '').trim();
  return { label: label || about, about: about === label ? '' : about, keys };
}

// Several studios can stay open at once. One of them listens for all.
let mounted: string[] = [];
const watchers = new Set<() => void>();
const subscribe = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };
function setMounted(next: string[]) { mounted = next; watchers.forEach((f) => f()); }

export function HoldHelp() {
  const id = useId(), first = useSyncExternalStore(subscribe, () => mounted[0], () => undefined);
  useEffect(() => {
    setMounted([...mounted, id]);
    return () => setMounted(mounted.filter((m) => m !== id));
  }, [id]);
  return first === id ? <Help /> : null;
}

/**
 * Names whatever the pointer rests on, in one place for every studio. A mouse
 * waits on a control; a finger holds it, and letting go then does nothing, so a
 * control can be asked about without setting it off.
 */
function Help() {
  const [card, show] = useState<Card>();
  const open = useRef(false);
  open.current = !!card;
  useEffect(() => {
    let timer = 0, target: HTMLElement | null = null, title: string | null = null, start = { x: 0, y: 0 }, asked = false;
    function close() {
      clearTimeout(timer);
      if (target && title !== null) target.title = title;
      target = title = null;
      if (open.current) show(undefined);
    }
    function wait(el: HTMLElement, ms: number) {
      close();
      const label = el.getAttribute('aria-label') ?? el.textContent?.trim() ?? '', text = describe(label, el.title);
      // A mouse already reads a button's own words; only add a card that says more.
      if (!text.label || (ms > 600 && !text.about && el.textContent?.trim())) return;
      target = el;
      if (el.title) { title = el.title; el.removeAttribute('title'); }
      timer = window.setTimeout(() => {
        if (!el.isConnected) return;
        asked = ms < 600;
        const r = el.getBoundingClientRect(), below = r.top < 120;
        show({ ...text, x: Math.min(innerWidth - 150, Math.max(150, r.left + r.width / 2)), y: below ? r.bottom + 8 : r.top - 8, below });
      }, ms);
    }
    const from = (e: Event) => (e.target as Element | null)?.closest?.<HTMLElement>(controls) ?? null;
    function over(e: PointerEvent) {
      const el = from(e);
      if (e.pointerType === 'mouse' && !e.buttons && el !== target) { if (el) wait(el, 700); else close(); }
    }
    function down(e: PointerEvent) {
      asked = false;
      close();
      const el = from(e);
      // Holding a slider is how it is dragged.
      if (e.pointerType !== 'mouse' && e.isPrimary && el && !el.matches('input,select,[role=slider]')) {
        start = { x: e.clientX, y: e.clientY };
        wait(el, 480);
      }
    }
    function move(e: PointerEvent) {
      if (e.pointerType !== 'mouse' && target && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) { asked = false; close(); }
    }
    function up(e: PointerEvent) { if (e.pointerType !== 'mouse') { clearTimeout(timer); if (!asked) close(); else timer = window.setTimeout(close, 1600); } }
    function click(e: MouseEvent) {
      if (!asked) { close(); return; }
      asked = false;
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    const menu = (e: Event) => { if (asked || (target && timer)) e.preventDefault(); };
    const key = () => close();
    const on = { capture: true } as const;
    document.addEventListener('pointerover', over, on);
    document.addEventListener('pointerdown', down, on);
    document.addEventListener('pointermove', move, on);
    document.addEventListener('pointerup', up, on);
    document.addEventListener('pointercancel', close, on);
    document.addEventListener('click', click, on);
    document.addEventListener('contextmenu', menu, on);
    document.addEventListener('scroll', close, on);
    window.addEventListener('keydown', key, on);
    window.addEventListener('blur', close);
    return () => {
      close();
      document.removeEventListener('pointerover', over, on);
      document.removeEventListener('pointerdown', down, on);
      document.removeEventListener('pointermove', move, on);
      document.removeEventListener('pointerup', up, on);
      document.removeEventListener('pointercancel', close, on);
      document.removeEventListener('click', click, on);
      document.removeEventListener('contextmenu', menu, on);
      document.removeEventListener('scroll', close, on);
      window.removeEventListener('keydown', key, on);
      window.removeEventListener('blur', close);
    };
  }, []);
  if (!card) return null;
  // The control already has its name, so a screen reader skips the card.
  return <div aria-hidden="true" className="nf-help rounded-md" data-below={card.below} style={{ left: card.x, top: card.y }}>
    <style>{css}</style>
    <b>{card.label}</b>
    {card.keys && <kbd>{card.keys}</kbd>}
    {card.about && <div>{card.about}</div>}
  </div>;
}

const css = `
.nf-help { position:fixed; z-index:9999; max-width:280px; transform:translate(-50%,-100%); padding:8px 12px; pointer-events:none;
  background:#111214; color:#f1f1f4; box-shadow:0 0 0 1px #ffffff29,0 10px 30px #000a; font:500 13px/1.4 system-ui; }
.nf-help[data-below=true] { transform:translate(-50%,0); }
.nf-help b { font-weight:650; }
.nf-help kbd { margin-left:10px; font:inherit; opacity:.7; }
.nf-help div { font-size:12px; opacity:.75; }
`;
