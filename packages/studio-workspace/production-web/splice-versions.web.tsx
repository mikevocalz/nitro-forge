import { useEffect, useRef, useState } from 'react';
import { ChromeButton as Button } from '../../quill/embedding/quill-chrome.web';
import { DraftConflict, storeDraft, versionLimit, versions, type Project, type ReelVersion } from './splice-project';

export function ReelVersions({ db, current, canRestore, pause, restore, conflict, active }: {
  db: IDBDatabase;
  current: Project;
  canRestore: boolean;
  pause: () => void;
  restore: (project: Project) => void;
  conflict: () => void;
  active: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [list, setList] = useState<ReelVersion[]>([]);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!active) dialog.current?.close();
  }, [active]);

  async function update(action?: Parameters<typeof versions>[1]) {
    setPending(true);
    setMessage('');
    try {
      setList(await versions(db, action));
      if (action && 'save' in action) setMessage('Version saved in this browser.');
    } catch {
      setMessage('Could not update versions. Check browser storage and try again.');
    } finally {
      setPending(false);
    }
  }

  async function apply(project: Project) {
    setPending(true);
    try {
      // The displaced cut, replacement and revision must commit together.
      await storeDraft(db, project, true);
      restore(project);
      dialog.current?.close();
    } catch (e) {
      if (e instanceof DraftConflict) {
        conflict();
        setMessage('Another tab changed this reel. Save a version here before reloading.');
      } else setMessage('Could not restore this version. Your reel is unchanged.');
    } finally {
      setPending(false);
    }
  }

  const full = list.filter(v => v.kind === 'Saved').length >= versionLimit;
  return <>
    <Button label="Reel versions" icon="save" onPress={() => {
      pause();
      dialog.current?.showModal();
      void update();
    }}><span className="sp-wide">Versions</span></Button>
    <dialog ref={dialog} aria-label="Reel versions" className="sp-versions"
      onKeyDown={e => e.stopPropagation()}
      onCancel={e => { if (pending) e.preventDefault(); }} onClose={() => setList([])}>
      <header>
        <strong>Reel versions</strong>
        <Button label="Close versions" icon="close" disabled={pending} onPress={() => dialog.current?.close()} />
      </header>
      <p>This browser keeps the last {versionLimit} automatic backups and up to {versionLimit} saved versions with media. Restoring backs up the current reel.</p>
      <Button label="Save version" icon="save" disabled={pending || full}
        onPress={() => void update({ save: current })}>Save version</Button>
      <p role="status">{pending ? 'Updating…' : message || (full ? 'Delete a saved version to make room.' : '')}</p>
      {list.map((version, i) => {
        const { kind, time, project } = version;
        const count = project.shots.length;
        return <section key={kind + time}>
          <div>
            {kind} · {new Date(time).toLocaleString()}
            <small>{count} {count === 1 ? 'shot' : 'shots'} · {project.shots[0]?.title || project.shots[0]?.name || 'Empty reel'}
              {project.soundtrack && ' · ' + project.soundtrack.source.name}</small>
          </div>
          <Button label={'Restore version ' + (i + 1)} disabled={pending || !canRestore}
            onPress={() => void apply(project)}>Restore</Button>
          <Button label={'Delete version ' + (i + 1)} icon="close" disabled={pending}
            onPress={() => { if (confirm('Delete this local version?')) void update({ remove: version }); }} />
        </section>;
      })}
    </dialog>
  </>;
}
