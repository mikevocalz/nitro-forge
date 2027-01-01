import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { ChromeButton } from '../../../quill/embedding/quill-chrome.web';
import type { OfficeTool, OfficeToolProps } from '../contract';
import { download } from '../download.web';
import { createId, openId, signPdf, type DigitalId } from './sign-pdf';

interface SignState {
  source: 'file' | 'new';
  id: DigitalId | undefined;
  message: string;
  busy: boolean;
}
/** The key stays in this page's memory and goes when the page closes. */
const store = createStore<SignState>(() => ({ source: 'file', id: undefined, message: '', busy: false }));

async function attempt(action: () => Promise<void>) {
  store.setState({ busy: true, message: '' });
  try { await action(); }
  catch (error) { store.setState({ message: error instanceof Error ? error.message : String(error) }); }
  finally { store.setState({ busy: false }); }
}
const value = (form: FormData, name: string) => String(form.get(name) ?? '').trim();

function chooseId(form: FormData) {
  return attempt(async () => {
    const file = form.get('id');
    if (!(file instanceof File) || !file.size) throw new Error('Choose your ID file.');
    const id = openId(new Uint8Array(await file.arrayBuffer()), String(form.get('password') ?? ''));
    if (id.expires < new Date()) throw new Error('This ID expired on ' + id.expires.toLocaleDateString() + '.');
    store.setState({ id });
  });
}
function makeId(form: FormData) {
  return attempt(async () => {
    const name = value(form, 'name'), password = String(form.get('password') ?? '');
    if (!name) throw new Error('Enter the name to sign with.');
    if (password.length < 8) throw new Error('Use a password of at least 8 characters.');
    if (password !== form.get('again')) throw new Error('The two passwords are different.');
    const { id, file } = await createId(name, value(form, 'email'), password);
    download(name + ' ID.p12', file.slice().buffer);
    store.setState({ id });
  });
}

function SignPanel({ app, title, work, close }: OfficeToolProps) {
  const { source, id, message, busy } = useStore(store);
  const sign = (form: FormData) => attempt(async () => {
    const { bytes, page } = await work(async win => ({
      bytes: await app.snapshot(win), page: Number(/^Page (\d+)/.exec((await app.inspect(win)).detail ?? '')?.[1] ?? 1) - 1,
    }));
    const signed = await signPdf(bytes, id!, {
      reason: value(form, 'reason'), location: value(form, 'location'), ...form.get('visible') && { page },
    });
    const name = title + ' signed.pdf';
    download(name, signed.slice().buffer);
    await work(win => app.open(win, name, signed), true);
    close();
  });
  const alert = message && <div role="alert">{message}</div>;
  if (id) return <form className="nf-form" onSubmit={event => { event.preventDefault(); void sign(new FormData(event.currentTarget)); }}>
    <div className="nf-row"><p>Signing as <strong>{id.name}</strong>. This ID lasts until {id.expires.toLocaleDateString()}.</p>
      <ChromeButton label="Use another ID" disabled={busy} onPress={() => store.setState({ id: undefined, message: '' })}>Change</ChromeButton></div>
    <label>Reason<input name="reason" className="rounded-sm" placeholder="Optional" maxLength={120} /></label>
    <label>Location<input name="location" className="rounded-sm" placeholder="Optional" maxLength={120} /></label>
    <label className="nf-check"><input type="checkbox" name="visible" defaultChecked />Show the signature on the current page</label>
    <p>This proves who signed and that the file has not changed since. A drawn signature does not: use Sign for that. Whether either one is binding depends on the agreement and where you are.</p>
    {alert}
    <button type="submit" className="qf-btn nf-primary rounded-sm" disabled={busy}>{busy ? 'Signing…' : 'Sign and download'}</button>
  </form>;
  return <form key={source} className="nf-form" onSubmit={event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void (source === 'file' ? chooseId(form) : makeId(form));
  }}>
    <fieldset className="nf-choice" disabled={busy}><legend>Digital ID</legend>
      {([['file', 'Use my ID file'], ['new', 'Create an ID']] as const).map(([key, label]) =>
        <label key={key} className="nf-check"><input type="radio" name="source" checked={source === key}
          onChange={() => store.setState({ source: key, message: '' })} />{label}</label>)}
    </fieldset>
    {source === 'file' ? <>
      <label>ID file (.p12 or .pfx)<input type="file" name="id" accept=".p12,.pfx,application/x-pkcs12" className="rounded-sm" /></label>
      <label>Password<input type="password" name="password" autoComplete="off" className="rounded-sm" /></label>
    </> : <>
      <label>Name<input name="name" autoComplete="name" className="rounded-sm" maxLength={64} /></label>
      <label>Email<input name="email" type="email" autoComplete="email" placeholder="Optional" className="rounded-sm" /></label>
      <label>Password<input type="password" name="password" autoComplete="new-password" className="rounded-sm" /></label>
      <label>Password again<input type="password" name="again" autoComplete="new-password" className="rounded-sm" /></label>
      <p>Folio downloads the ID so you can use it again. Other people’s PDF apps will show it as untrusted until they choose to trust you. An ID from a certificate authority avoids that.</p>
    </>}
    <p>Your ID and password stay in this browser and are forgotten when you close the page.</p>
    {alert}
    <button type="submit" className="qf-btn nf-primary rounded-sm" disabled={busy}>
      {busy ? 'Working…' : source === 'file' ? 'Continue' : 'Create and download ID'}</button>
  </form>;
}

export const signTool: OfficeTool = { tab: 'Sign', label: 'Sign with certificate', icon: 'write', view: SignPanel };
