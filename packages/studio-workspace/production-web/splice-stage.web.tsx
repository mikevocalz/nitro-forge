import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { REEL_FPS } from './splice-project';

/** Outlines over the monitor. They are drawn in the page, never in the picture. */
export const guides = {
  off: 'Off',
  title: 'Title and action safe',
  '9:16': 'Vertical 9:16',
  '1:1': 'Square 1:1',
  '4:5': 'Portrait 4:5',
} as const;
export type Guide = keyof typeof guides;

// Kept clear for the buttons and text that video apps lay over a vertical post.
// A rounded-up allowance, not any one app's published margins.
const social = { top: 0.12, right: 0.14, bottom: 0.2, left: 0.05 };

export function Guides({ guide, width, height }: { guide: Guide; width: number; height: number }) {
  if (guide === 'off') return null;
  const [a, b] = guide === 'title' ? [width, height] : guide.split(':').map(Number) as [number, number];
  const unit = Math.min(width / a, height / b);
  const w = a * unit, h = b * unit, x = (width - w) / 2, y = (height - h) / 2;
  const inset = (share: number) => ({ x: x + w * share, y: y + h * share, width: w * (1 - 2 * share), height: h * (1 - 2 * share) });
  const safe = guide === '9:16'
    ? { x: x + w * social.left, y: y + h * social.top, width: w * (1 - social.left - social.right), height: h * (1 - social.top - social.bottom) }
    : inset(0.05);
  return (
    <svg className="sp-guides" data-guide={guide} viewBox={`0 0 ${width} ${height}`} aria-hidden>
      {guide !== 'title' && <>
        <path className="sp-outside" fillRule="evenodd" d={`M0 0H${width}V${height}H0ZM${x} ${y}H${x + w}V${y + h}H${x}Z`} />
        <rect x={x} y={y} width={w} height={h} />
      </>}
      {guide === 'title' && <rect {...inset(0.035)} />}
      <rect {...safe} strokeDasharray="10 7" />
    </svg>
  );
}

const hold = 260;

/**
 * Press and hold the monitor, then drag to move by whole frames. Slow movement or
 * Shift divides the distance, so one frame is easy to land on with a finger.
 */
export function useHoldScrub({ time, total, seek, disabled }: {
  time: number; total: number; seek: (t: number) => void; disabled: boolean;
}) {
  const [scrub, show] = useState<{ fine: boolean } | null>(null);
  const press = useRef<{ id: number; x: number; y: number; at: number; speed: number; frame: number; moved: number; live: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const now = useRef({ time, total, seek });
  now.current = { time, total, seek };
  const end = () => {
    clearTimeout(timer.current);
    press.current = null;
    show(null);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { if (disabled) end(); }, [disabled]);
  return {
    scrub,
    handlers: {
      onPointerDown(e: PointerEvent<HTMLDivElement>) {
        if (disabled || e.button || press.current) return;
        const node = e.currentTarget, id = e.pointerId;
        press.current = { id, x: e.clientX, y: e.clientY, at: e.timeStamp, speed: 0, frame: 0, moved: 0, live: false };
        timer.current = setTimeout(() => {
          const p = press.current;
          if (!p) return;
          try { node.setPointerCapture(id); } catch { return end(); }
          p.live = true;
          p.frame = Math.round(now.current.time * REEL_FPS);
          now.current.seek(p.frame / REEL_FPS);
          show({ fine: false });
        }, hold);
      },
      onPointerMove(e: PointerEvent<HTMLDivElement>) {
        const p = press.current;
        if (!p || p.id !== e.pointerId) return;
        const dx = e.clientX - p.x;
        if (!p.live) {
          if (Math.hypot(dx, e.clientY - p.y) > 8) end();
          return;
        }
        const speed = Math.abs(dx) / Math.max(1, e.timeStamp - p.at);
        p.speed = p.speed * 0.6 + speed * 0.4;
        p.x = e.clientX;
        p.at = e.timeStamp;
        const fine = e.shiftKey || p.speed < 0.12;
        const frames = Math.floor(now.current.total * REEL_FPS + 1e-6);
        // A drag across the picture covers a long reel, or three pixels a frame of a short one.
        const rate = fine ? 1 / 12 : Math.min(4, Math.max(1 / 3, frames / e.currentTarget.clientWidth));
        p.moved = Math.min(frames - p.frame, Math.max(-p.frame, p.moved + dx * rate));
        const target = (p.frame + Math.trunc(p.moved)) / REEL_FPS;
        if (Math.abs(target - now.current.time) > 1e-6) now.current.seek(target);
        show(s => s?.fine === fine ? s : { fine });
      },
      onPointerUp: end,
      onPointerCancel: end,
      onContextMenu(e: { preventDefault(): void }) { if (press.current) e.preventDefault(); },
    },
  };
}
