/// <reference lib="dom" />
import { useEffect, useState } from 'react';
import { ChromeButton } from '../../quill/embedding/quill-chrome.web';
import { abandoned, clearUnsaved, clock, type OfficeStudioId, type Recovered } from './unsaved.web';

export function useRecovery(studio: OfficeStudioId) {
  const [items, setItems] = useState<Recovered[]>([]);
  useEffect(() => {
    let live = true;
    abandoned(studio).then(found => { if (live) setItems(found); }, () => {});
    return () => { live = false; };
  }, [studio]);
  const take = (item: Recovered) => setItems(list => list.filter(other => other.docKey !== item.docKey));
  return {
    items,
    /** Stops offering it once it is open. */
    take,
    discard(item: Recovered) { clearUnsaved(studio, item.docKey); take(item); },
  };
}

/** Work that was open when the page last ended. Discarding only stops the offer: the versions stay in the history. */
export function RecoveryOffer({ items, disabled, open, discard, className }: {
  items: Recovered[]; disabled: boolean; open(item: Recovered): void; discard(item: Recovered): void; className?: string;
}) {
  if (!items.length) return null;
  return <section className={'nf-recovery' + (className ? ' ' + className : '')} aria-label="Recovered work">
    <ul>{items.map(item => <li key={item.docKey}>
      <span><strong>{item.title}</strong> Recovered from {clock(item.timestamp)}</span>
      <ChromeButton label={'Open recovered ' + item.title} className="nf-open" disabled={disabled} onPress={() => open(item)}>Open</ChromeButton>
      <ChromeButton label={'Discard recovered ' + item.title} title="Stop offering this. It stays in version history." onPress={() => discard(item)}>Discard</ChromeButton>
    </li>)}</ul>
  </section>;
}

/** Stays until a save succeeds. A status word in the title bar is too easy to miss for this. */
export function SaveFailed({ failure, disabled, download, free }: {
  failure: { full: boolean; savedAt?: number | undefined }; disabled: boolean; download(): void; free(): void;
}) {
  return <div role="alert" className="nf-failure">
    <span>{failure.full ? 'This browser has no space left, so AutoSave stopped.' : 'AutoSave could not store your changes. Trying again.'}
      {failure.savedAt ? ` Changes since ${clock(failure.savedAt)} are only on screen.` : ' Your changes are only on screen.'}</span>
    <ChromeButton label="Download a copy" disabled={disabled} onPress={download}>Download a copy</ChromeButton>
    {failure.full && <ChromeButton label="Delete old versions" onPress={free}>Delete old versions</ChromeButton>}
  </div>;
}

export const recoveryCss = `
.nf-failure { flex:none; display:flex; align-items:center; gap:4px; min-height:44px; padding:0 10px 0 16px; font-size:13px; line-height:1.35; background:#482629; color:#ffdddc; }
.nf-failure span { flex:1; }
.nf-failure .qf-btn { height:36px; padding:0 12px; font-weight:600; color:inherit; }
.nf-recovery { flex:none; background:var(--qd-active,var(--qf-selected)); color:var(--qd-text,var(--qf-text)); font-size:13px; }
.nf-recovery ul { list-style:none; margin:0; padding:0 10px 0 16px; max-height:138px; overflow:auto; }
.nf-recovery li { display:flex; align-items:center; gap:4px; min-height:44px; }
.nf-recovery li > span { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--qd-muted,var(--qf-muted)); }
.nf-recovery strong { color:var(--qd-text,var(--qf-text)); font-weight:600; margin-right:6px; }
.nf-recovery .qf-btn { padding:0 12px; height:36px; font-weight:600; }
.nf-recovery .nf-open { background:var(--qs-color,var(--qf-accent)); color:#16171a; }
@media (pointer:coarse) and (min-width:700px) and (min-height:560px) { :is(.nf-recovery,.nf-failure) .qf-btn { height:44px; font-size:15px; } .nf-recovery { font-size:15px; } .nf-recovery li,.nf-failure { min-height:52px; } }
`;
