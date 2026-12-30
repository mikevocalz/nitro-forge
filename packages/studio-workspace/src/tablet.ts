import { useSyncExternalStore } from 'react';

type Query = {
  readonly matches: boolean;
  addEventListener(type: 'change', listener: () => void): void;
  removeEventListener(type: 'change', listener: () => void): void;
};

/**
 * A tablet used by hand: iPadOS keeps `pointer: coarse` with a trackpad attached.
 * Phones and laptops do not match. The studios' stylesheets repeat this query,
 * and `tablet.test.ts` keeps the copies equal.
 */
export const TABLET_QUERY = '(pointer:coarse) and (min-width:700px) and (min-height:560px)';

const media = (query: string): Query | null => {
  const match = (globalThis as { matchMedia?: (query: string) => Query }).matchMedia;
  return match ? match.call(globalThis, query) : null;
};

/** One read, for initial state. False on the server and in native apps. */
export const isTablet = (): boolean => media(TABLET_QUERY)?.matches ?? false;

const subscribe = (listener: () => void) => {
  const query = media(TABLET_QUERY);
  query?.addEventListener('change', listener);
  return () => query?.removeEventListener('change', listener);
};

/** True while the studio should use its tablet layout. */
export const useTablet = (): boolean => useSyncExternalStore(subscribe, isTablet, () => false);

/** How much larger the office engines draw their ribbon and menus on a tablet, in percent. */
export const TABLET_SCALE = 125;
