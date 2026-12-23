import { useId } from 'react';
import { APP_MARKS, MARK_GROUND, type AppMarkId } from '../src/app-manifest';

/** The studio's launcher icon at chrome size. Decorative: the name sits beside it. */
export function AppMark({ id, size = 28 }: { id: AppMarkId; size?: number }) {
  // Unique per instance: a gradient inside a hidden workspace does not paint.
  const ground = useId();
  return <svg className="nf-mark" aria-hidden viewBox="0 0 1024 1024" width={size} height={size}>
    <defs><linearGradient id={ground} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={MARK_GROUND.top} /><stop offset="1" stopColor={MARK_GROUND.bottom} />
    </linearGradient></defs>
    <rect width="1024" height="1024" rx="150" fill={`url(#${ground})`} />
    <g transform="translate(-256 -256) scale(1.5)" dangerouslySetInnerHTML={{ __html: APP_MARKS[id].glyph }} />
  </svg>;
}
