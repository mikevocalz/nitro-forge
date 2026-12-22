import { useEffect, useState } from 'react';
import { ChromeButton, Icon, controlRadius } from './quill-chrome.web';
import { listVersions, type DraftVersion } from './quill-draft-store.web';
import { useQuillChrome } from './quill-live.web';

type Version = Omit<DraftVersion, 'bytes'>;
type DraftEvents = {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
};

const styles = `
.ql-drafts > ul > li { padding-block: 10px; }
.ql-drafts > ul > li + li { border-top: 1px solid var(--ql-rule); }
.ql-draft-row { display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center; }
.ql-draft-row > span { flex: 1 1 160px; min-width: 0; overflow-wrap: anywhere; font-size: 15px; }
.ql-draft-row time, .ql-drafts summary { display: block; font-size: 13px; color: var(--ql-secondary); }
.ql-draft-row time { margin-block: 4px; font-variant-numeric: tabular-nums; }
.ql-drafts summary { display: list-item; cursor: pointer; padding-block: 13px; }
.ql-drafts details .ql-draft-row { padding: 4px 0 4px 16px; }
.ql-drafts [role=group] { margin-top: 8px; }
.ql-drafts [role=group] span { font-size: 14px; }
.ql-drafts .ql-remove { color: var(--qf-error); }
.ql-drafts summary:focus-visible { outline: 2px solid var(--ql-brand); }
@container (max-width: 520px) {
  .ql-draft-row > span { flex-basis: 100%; }
  .ql-draft-row > svg { display: none; }
}
`;

/** Keep document bytes out of the library until a specific version is requested. */
export function DraftLibrary({ disabled, restore }: {
  disabled: boolean;
  restore: (version: Version) => void;
}) {
  const { report, autoSave } = useQuillChrome();
  const [versions, setVersions] = useState<Version[]>([]);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const refresh = () => setRevision(value => value + 1);
  useEffect(() => {
    let active = true;
    const events = globalThis as unknown as DraftEvents;
    events.addEventListener('quill:drafts', refresh);
    void listVersions().then(next => {
      if (active) { setVersions(next); setFailed(false); }
    }, () => { if (active) setFailed(true); });
    return () => { active = false; events.removeEventListener('quill:drafts', refresh); };
  }, [revision]);

  async function remove(docKey: string) {
    setDeleting(true);
    try {
      await autoSave.remove(docKey);
      setConfirming(null);
      refresh();
    } catch { report('Could not delete the draft. Try again.'); }
    finally { setDeleting(false); }
  }

  if (!versions.length && !failed) return null;
  const groups = new Map<string, Version[]>();
  for (const version of versions) {
    const group = groups.get(version.docKey);
    if (group) group.push(version);
    else groups.set(version.docKey, [version]);
  }

  function row(version: Version, latest: boolean) {
    const { title, docKey, timestamp } = version;
    const saved = new Date(timestamp);
    const when = saved.toLocaleString();
    return <div className="ql-draft-row">
      {latest && <Icon name="file" size={20} />}
      <span>{latest && <strong>{title}</strong>}<time dateTime={saved.toISOString()}>{when}</time></span>
      <ChromeButton label={`Restore ${title}${latest ? '' : ' from ' + when} as a copy`}
        className="ql-button ql-secondary" disabled={disabled || deleting} onPress={() => restore(version)}>
        Restore copy
      </ChromeButton>
      {latest && <ChromeButton label={`Delete draft ${title}`} className="ql-button"
        disabled={disabled || deleting} expanded={confirming === docKey}
        onPress={() => setConfirming(confirming === docKey ? null : docKey)}>Delete</ChromeButton>}
    </div>;
  }

  return <section className="ql-block ql-session ql-drafts" aria-labelledby="ql-drafts">
    <style>{styles}</style>
    <h2 id="ql-drafts">Saved drafts</h2>
    {failed ? <p role="alert">Could not load drafts from this browser. <ChromeButton label="Retry loading drafts"
      className="ql-button" onPress={refresh}>Retry</ChromeButton></p>
      : <p>Stored in this browser. Restore a copy to keep the original unchanged.</p>}
    <ul>{Array.from(groups, ([key, group]) => {
      const latest = group[0]!;
      return <li key={key}>
        {row(latest, true)}
        {confirming === key && <div role="group" aria-label={`Delete draft ${latest.title}?`} className="ql-draft-row"
          onKeyDown={event => { if (event.key === 'Escape' && !deleting) setConfirming(null); }}>
          <span>Delete all saved versions of “{latest.title}” from this browser? This cannot be undone.</span>
          <button type="button" autoFocus className="qf-btn ql-button ql-secondary" style={controlRadius}
            disabled={deleting} onClick={() => setConfirming(null)}>Cancel</button>
          <ChromeButton label="Delete all versions" className="ql-button ql-remove"
            disabled={disabled || deleting} onPress={() => void remove(key)}>Delete all versions</ChromeButton>
        </div>}
        {group.length > 1 && <details>
          <summary>Previous versions ({group.length - 1})</summary>
          <ul>{group.slice(1).map(version => <li key={version.id}>{row(version, false)}</li>)}</ul>
        </details>}
      </li>;
    })}</ul>
  </section>;
}
