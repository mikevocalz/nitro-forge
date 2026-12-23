import { useEffect, useSyncExternalStore } from 'react';
import { useTablet } from '../src/tablet';
import { ChromeButton } from '../../quill/embedding/quill-chrome.web';

type Lockable = ScreenOrientation & { lock?: (orientation: 'landscape') => Promise<void> };

// The device's own orientation, not the window's: a tall Split View on a
// sideways iPad is already as wide as it can be.
const upright = () => globalThis.screen?.orientation?.type.startsWith('portrait') ?? false;
const subscribe = (listener: () => void) => {
  const orientation = globalThis.screen?.orientation;
  orientation?.addEventListener?.('change', listener);
  return () => orientation?.removeEventListener?.('change', listener);
};

/**
 * Timelines need width, so Splice and Cadence run sideways on tablets. Installed
 * and full-screen apps rotate by themselves; Safari does not allow that, so an
 * upright iPad gets this notice. The editor stays mounted underneath.
 */
export function LandscapeGate({ name, onExit, exitLabel }: { name: string; onExit(): void; exitLabel: string }) {
  const portrait = useSyncExternalStore(subscribe, upright, () => false);
  const tablet = useTablet();
  useEffect(() => {
    if (!tablet) return;
    const orientation = globalThis.screen?.orientation as Lockable | undefined;
    let held = false;
    // Rejected outside full screen, where the notice does the job.
    void Promise.resolve().then(() => orientation?.lock?.('landscape')).then(() => { held = true; }).catch(() => {});
    return () => { if (held) orientation?.unlock?.(); };
  }, [tablet]);
  if (!tablet || !portrait) return null;
  return <div className="nf-turn" role="alertdialog" aria-modal="true" aria-label={'Turn your iPad sideways to use ' + name}>
    <svg viewBox="0 0 96 96" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
      <rect x="30" y="16" width="44" height="62" rx="5" opacity=".35" />
      <rect x="12" y="34" width="66" height="46" rx="5" />
      <path d="M80 14q8 6 7 17m-5-5 5 6 5-6" />
    </svg>
    <h2>Turn your iPad sideways</h2>
    <p>{name} needs the width for its timeline. Your work stays open.</p>
    <ChromeButton label={exitLabel} onPress={onExit}>{exitLabel}</ChromeButton>
  </div>;
}
