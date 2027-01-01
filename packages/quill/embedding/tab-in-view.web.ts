import { useEffect, type RefObject } from 'react';

/** Keeps the selected ribbon tab on screen when it changes, or when the row gets narrower (turning an iPad). */
export function useTabInView(row: RefObject<HTMLElement | null>, tab: string) {
  useEffect(() => {
    const node = row.current;
    if (!node) return;
    const show = () => node.querySelector('[role=tab][aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    const watch = new ResizeObserver(show);
    watch.observe(node);
    return () => watch.disconnect();
  }, [row, tab]);
}
