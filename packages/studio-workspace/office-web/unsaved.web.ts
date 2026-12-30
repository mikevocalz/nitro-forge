/// <reference lib="dom" />
import { listVersions, type DraftVersion } from '../../quill/embedding/quill-draft-store.web';

/**
 * Which drafts were still open and not downloaded when a page ended. The draft
 * store holds the bytes; these records only say that nobody chose to leave them.
 * They live in localStorage because a page that is closing can still write there.
 */
export type OfficeStudioId = 'quill' | 'tally' | 'pitch' | 'folio';
export type Recovered = Omit<DraftVersion, 'bytes'>;
interface Mark { session: string }

const session = Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-');
const lockName = (id: string) => 'nitro-office.session.' + id;
const prefix = (studio: OfficeStudioId) => 'nitro-' + studio + '.unsaved.';
let held = false;

/** The browser drops this lock when the page ends, however it ends. */
function holdSession() {
  if (held) return;
  held = true;
  void navigator.locks?.request(lockName(session), () => new Promise<void>(() => {})).catch(() => {});
}

export function markUnsaved(studio: OfficeStudioId, docKey: string) {
  holdSession();
  try { localStorage.setItem(prefix(studio) + docKey, JSON.stringify({ session } satisfies Mark)); }
  catch { /* The version is still in the history. */ }
}

export function clearUnsaved(studio: OfficeStudioId, docKey: string) {
  try { localStorage.removeItem(prefix(studio) + docKey); } catch { /* Nothing was stored. */ }
}

/** The newest version of every document whose page ended before it was saved. Other open tabs keep theirs. */
export async function abandoned(studio: OfficeStudioId): Promise<Recovered[]> {
  holdSession();
  const marks = new Map<string, string>();
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix(studio))) continue;
      const mark = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Mark>;
      if (mark.session !== session) marks.set(key.slice(prefix(studio).length), mark.session ?? '');
    }
  } catch { return []; }
  if (!marks.size) return [];
  const locks = await navigator.locks?.query().catch(() => undefined);
  const live = new Set(locks?.held?.map(lock => lock.name));
  const versions = await listVersions(studio);
  return [...marks].flatMap(([docKey, owner]) => {
    if (live.has(lockName(owner))) return [];
    const latest = versions.find(version => version.docKey === docKey);
    if (!latest) clearUnsaved(studio, docKey);
    return latest ? [latest] : [];
  }).sort((a, b) => b.timestamp - a.timestamp);
}

/** "7:42 AM" today, "Dec 22, 7:42 AM" on another day. */
export function clock(at: number, now = Date.now()) {
  const time = { hour: 'numeric', minute: '2-digit' } as const;
  const date = new Date(at);
  return date.toDateString() === new Date(now).toDateString() ? date.toLocaleTimeString([], time)
    : date.toLocaleString([], { month: 'short', day: 'numeric', ...time });
}

export const isFull = (error: unknown) => (error as { name?: string } | null)?.name === 'QuotaExceededError';

/** Ask once that the browser not clear drafts to free space. Safari and Chrome decide without a prompt. */
let asked = false;
export function keepStorage() {
  if (asked) return;
  asked = true;
  void navigator.storage?.persist?.().catch(() => {});
}

/**
 * A page in the background draws no frames, and the engines answer on a frame.
 * Runs `task` while stepping the frames `win` asked for, so a last save can finish.
 */
type Stepped = Window & { nitroFrames?: Map<number, FrameRequestCallback> };

/** Route the window's frame queue through a map `withFrames` can step while the
 * page is hidden. Arm it as soon as the session owns the window: a frame asked
 * for before the shim existed went to the native queue and is unreachable. */
export function armFrames(win: Window): Map<number, FrameRequestCallback> {
  const target = win as Stepped;
  let waiting = target.nitroFrames;
  if (!waiting) {
    const frames = waiting = target.nitroFrames = new Map<number, FrameRequestCallback>();
    const native = win.requestAnimationFrame.bind(win);
    let last = 0;
    win.requestAnimationFrame = callback => {
      const id = ++last;
      const once: FrameRequestCallback = at => { if (frames.delete(id)) callback(at); };
      frames.set(id, once);
      native(once);
      return id;
    };
    win.cancelAnimationFrame = id => { frames.delete(id); };
  }
  return waiting;
}

export async function withFrames<T>(win: Window, task: () => Promise<T>): Promise<T> {
  const frames = armFrames(win);
  // Timers slow to one a second in a hidden page. Messages do not.
  const { port1, port2 } = new MessageChannel();
  let last = 0;
  port1.onmessage = () => {
    const now = win.performance.now();
    if (now - last >= 12) {
      last = now;
      for (const step of [...frames.values()]) step(now);
    }
    port2.postMessage(0);
  };
  port2.postMessage(0);
  try { return await task(); } finally { port1.close(); port2.close(); }
}

/** Calls `leave` when the page goes to the background, closes, or its app is hidden behind another. */
export function onLeave(element: Element, leave: () => void) {
  const hidden = () => { if (document.visibilityState === 'hidden') leave(); };
  document.addEventListener('visibilitychange', hidden);
  window.addEventListener('pagehide', leave);
  let shown = true;
  const sizes = new ResizeObserver(() => {
    const visible = element.getClientRects().length > 0;
    if (shown && !visible) leave();
    shown = visible;
  });
  sizes.observe(element);
  return () => {
    document.removeEventListener('visibilitychange', hidden);
    window.removeEventListener('pagehide', leave);
    sizes.disconnect();
  };
}
