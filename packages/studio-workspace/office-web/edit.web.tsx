/// <reference lib="dom" />
import { useEffect, useRef, useState } from 'react';
import { ChromeButton, type IconName } from '../../quill/embedding/quill-chrome.web';
import type { Clip, EditAction, EditTarget } from './contract';

const actions: { id: EditAction; label: string; icon: IconName }[] = [
  { id: 'cut', label: 'Cut', icon: 'cut' }, { id: 'copy', label: 'Copy', icon: 'copy' }, { id: 'paste', label: 'Paste', icon: 'paste' },
  { id: 'duplicate', label: 'Duplicate', icon: 'duplicate' }, { id: 'delete', label: 'Delete', icon: 'trash' },
  { id: 'selectAll', label: 'Select all', icon: 'selectAll' },
];

const escape = (text: string) => text.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
const plain = (text: string) => text.replace(/\r\n?/g, '\n').trim();

/** Safari only allows a clipboard write that starts inside the tap, so the text follows as a promise. */
function writeClipboard(clip: Promise<Clip | void>) {
  const blob = (type: string, of: (clip: Clip) => string) => clip.then(c => new Blob([c ? of(c) : ''], { type }));
  return navigator.clipboard.write([new ClipboardItem({
    'text/plain': blob('text/plain', c => c.text),
    'text/html': blob('text/html', c => c.html ?? `<p>${escape(c.text)}</p>`),
  })]);
}

async function readClipboard(): Promise<Clip | undefined> {
  try {
    const clip: Clip = { text: '' };
    for (const item of await navigator.clipboard.read()) {
      const read = async (type: string) => item.types.includes(type) ? (await item.getType(type)).text() : undefined;
      clip.text ||= await read('text/plain') ?? '';
      clip.html ??= await read('text/html') as string;
      const type = item.types.find(name => /^image\/(png|jpeg)$/.test(name));
      if (type && !clip.text) {
        const url = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          void item.getType(type).then(file => reader.readAsDataURL(file), reject);
        });
        clip.image = { type, base64: url.slice(url.indexOf(',') + 1) };
      }
    }
    return clip.text || clip.image ? clip : undefined;
  } catch { return undefined; } // Refused or unsupported: the editor's own clipboard still works.
}

/**
 * Cut, copy, paste, duplicate, delete and select all, always in reach of a thumb.
 * `act` runs one of them in the editor and reports its own errors.
 */
export function EditBar({ target, act, disabled }: {
  target(): Promise<EditTarget | undefined>;
  act(action: EditAction, clip?: Promise<Clip | undefined>): Promise<Clip | void>;
  disabled: boolean;
}) {
  const [now, setNow] = useState<EditTarget>();
  const read = useRef(target);
  read.current = target;
  const own = useRef<string | undefined>(undefined);
  useEffect(() => {
    let live = true, reading = false;
    const refresh = async () => {
      if (reading || document.hidden) return;
      reading = true;
      try {
        const next = await read.current();
        if (live && next) setNow(old => JSON.stringify(old) === JSON.stringify(next) ? old : next);
      } catch { /* A dialog holds the editor. Keep the last answer. */ }
      finally { reading = false; }
    };
    void refresh();
    const timer = setInterval(() => { void refresh(); }, 500);
    return () => { live = false; clearInterval(timer); };
  }, []);

  async function press(action: EditAction) {
    if (action === 'cut' || action === 'copy') {
      const result = act(action);
      own.current = undefined;
      // Without clipboard access the editor still pastes its own copy.
      void writeClipboard(result).catch(() => {});
      const clip = await result;
      own.current = clip ? plain(clip.text) : '';
    } else if (action === 'paste') {
      // Text this editor copied last keeps its formulas and styles only through the editor itself.
      await act('paste', readClipboard().then(clip => clip && !clip.image && own.current !== undefined && plain(clip.text) === own.current ? undefined : clip));
    } else {
      if (action === 'duplicate') own.current = undefined;
      await act(action);
    }
  }
  return <div className="nf-edit" role="toolbar" aria-label="Edit selection">
    {actions.map(({ id, label, icon }) => <ChromeButton key={id} label={label} icon={icon} disabled={disabled || !now?.can[id]}
      onPress={() => void press(id)}>{label}</ChromeButton>)}
    <output aria-label="Selection">{now?.label}</output>
  </div>;
}

export const editCss = `
.nf-edit { flex:none; display:flex; align-items:center; gap:2px; height:52px; padding:0 8px; overflow-x:auto; scrollbar-width:none; touch-action:pan-x;
  background:var(--qr-top); border-top:1px solid var(--qd-line); color:var(--qd-text); user-select:none; -webkit-user-select:none; }
.nf-edit .qf-btn { height:44px; padding:0 13px; font-size:15px; gap:8px; color:var(--qd-text); }
.nf-edit .qf-btn svg { width:21px; height:21px; stroke-width:2; }
.nf-edit .qf-btn:nth-child(4),.nf-edit .qf-btn:nth-child(6) { margin-left:14px; }
.nf-edit output { margin-left:auto; padding:0 8px; font-size:14px; white-space:nowrap; color:var(--qd-muted); }
@media (max-width:860px) { .nf-edit output { display:none; } .nf-edit .qf-btn { flex:1; padding:0 6px; } .nf-edit .qf-btn:nth-child(n) { margin-left:0; } }
`;
