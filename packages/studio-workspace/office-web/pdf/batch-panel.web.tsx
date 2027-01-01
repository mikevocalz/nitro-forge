import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { ChromeButton } from '../../../quill/embedding/quill-chrome.web';
import type { OfficeAdapter, OfficeTool, OfficeToolProps } from '../contract';
import { download } from '../download.web';
import { applySteps, emptyRecipe, outputName, pack, type PdfFile, type Recipe } from './batch';

type Job = { file: File; state: 'waiting' | 'working' | 'done' | 'failed'; note: string; result?: PdfFile };
interface BatchState { recipe: Recipe; recipes: Recipe[]; jobs: Job[]; running: boolean; stopping: boolean; message: string }

const key = 'nitro-folio.recipes';
function saved(): Recipe[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(list) ? list.map(r => ({ ...emptyRecipe, ...r as Partial<Recipe> })) : [];
  } catch { return []; }
}
const store = createStore<BatchState>(() => ({
  recipe: emptyRecipe, recipes: saved(), jobs: [], running: false, stopping: false, message: '',
}));
const { getState: get, setState: set } = store;
const edit = (change: Partial<Recipe>) => set({ recipe: { ...get().recipe, ...change }, message: '' });
const update = (job: Job, change: Partial<Job>) => set({ jobs: get().jobs.map(j => j.file === job.file ? { ...j, ...change } : j) });

function keep(recipes: Recipe[]) {
  set({ recipes });
  try { localStorage.setItem(key, JSON.stringify(recipes)); }
  catch { set({ message: 'This browser could not save the recipe.' }); }
}

/** One file at a time. A file that fails is reported and the rest carry on. */
async function process(app: OfficeAdapter, work: OfficeToolProps['work']) {
  const { recipe } = get();
  set({ running: true, stopping: false, message: '' });
  try {
    for (const job of get().jobs.filter(j => j.state !== 'done')) {
      if (get().stopping) break;
      update(job, { state: 'working', note: recipe.recognize ? 'Recognizing text…' : 'Working…' });
      try {
        let bytes: Uint8Array = new Uint8Array(await job.file.arrayBuffer());
        // Refuse a protected or signed file before the editor opens it.
        const plain = await applySteps(bytes, { ...emptyRecipe });
        if (!plain.length) throw new Error('It is empty.');
        if (recipe.recognize) bytes = await work(win => app.recognize!(win, job.file.name, bytes));
        update(job, { note: 'Working…' });
        const result = { name: outputName(job.file.name, recipe.suffix), bytes: await applySteps(bytes, recipe) };
        update(job, { state: 'done', note: 'Done', result });
      } catch (error) {
        update(job, { state: 'failed', note: error instanceof Error ? error.message : String(error) });
      }
    }
    const { jobs, stopping } = get();
    const results = jobs.flatMap(j => j.result ? [j.result] : []);
    const failed = jobs.filter(j => j.state === 'failed').length;
    if (stopping) set({ message: 'Stopped. Run again to continue where it left off.' });
    else if (!results.length) set({ message: 'Nothing was made. See the reason beside each file.' });
    else {
      const file = await pack(results, recipe);
      download(file.name, file.bytes.slice().buffer);
      set({ message: `${results.length} of ${jobs.length} done and downloaded.` + (failed ? ' Run again to retry the rest.' : '') });
    }
  } catch (error) { set({ message: error instanceof Error ? error.message : String(error) }); }
  finally { set({ running: false, stopping: false }); }
}

function BatchPanel({ app, work }: OfficeToolProps) {
  const { recipe, recipes, jobs, running, stopping, message } = useStore(store);
  const steps = recipe.recognize || recipe.watermark.trim() || recipe.numbers || recipe.flatten || recipe.clean || recipe.combine;
  // A changed recipe makes earlier results out of date.
  const change = (next: Partial<Recipe>) => {
    edit(next);
    set({ jobs: get().jobs.map(({ file }) => ({ file, state: 'waiting', note: 'Waiting' })) });
  };
  const check = (name: 'recognize' | 'numbers' | 'flatten' | 'clean' | 'combine', label: string) =>
    <label className="nf-check"><input type="checkbox" checked={recipe[name]} onChange={e => change({ [name]: e.currentTarget.checked })} />{label}</label>;
  const saveRecipe = () => {
    const name = recipe.name.trim();
    if (!name) return set({ message: 'Name the recipe first.' });
    keep([...recipes.filter(r => r.name !== name), { ...recipe, name }]);
    set({ message: 'Recipe saved in this browser.' });
  };
  return <form className="nf-form" onSubmit={event => { event.preventDefault(); void process(app, work); }}>
    <fieldset className="nf-choice nf-steps" disabled={running}>
      <label>PDFs<input type="file" multiple accept=".pdf,application/pdf" className="rounded-sm" onChange={event => {
        const files = [...event.currentTarget.files ?? []];
        set({ jobs: files.map(file => ({ file, state: 'waiting', note: 'Waiting' })), message: '' });
      }} /></label>
      {recipes.length > 0 && <div className="nf-chips">{recipes.map(r => <span key={r.name}>
        <ChromeButton label={'Use ' + r.name} disabled={running} onPress={() => change(r)}>{r.name}</ChromeButton>
        <ChromeButton label={'Delete ' + r.name} icon="close" disabled={running} onPress={() => keep(recipes.filter(x => x !== r))} />
      </span>)}</div>}
      {check('recognize', 'Recognize text in scans')}
      {check('numbers', 'Add page numbers')}
      {check('flatten', 'Flatten forms')}
      {check('clean', 'Remove title, author and other file details')}
      {check('combine', 'Combine into one PDF')}
      <label>Watermark<input className="rounded-sm" placeholder="None" maxLength={40} value={recipe.watermark} onChange={e => change({ watermark: e.currentTarget.value })} /></label>
      <label>Add to each file name<input className="rounded-sm" maxLength={40} value={recipe.suffix} onChange={e => change({ suffix: e.currentTarget.value })} /></label>
      <label>Recipe name<span className="nf-row"><input className="rounded-sm" placeholder="Save these steps" maxLength={40} value={recipe.name} onChange={e => edit({ name: e.currentTarget.value })} />
        <ChromeButton label="Save recipe" onPress={saveRecipe}>Save</ChromeButton></span></label>
    </fieldset>
    {jobs.length > 0 && <ul className="nf-jobs" aria-label="Files">{jobs.map((job, i) =>
      <li key={i} data-state={job.state}>{job.file.name}<span>{job.note}</span></li>)}</ul>}
    {message && <p role="status">{message}</p>}
    {running ? <button type="button" className="qf-btn nf-primary rounded-sm" disabled={stopping} onClick={() => set({ stopping: true })}>
      {stopping ? 'Stopping after this file…' : 'Stop'}</button> :
      <button type="submit" className="qf-btn nf-primary rounded-sm" disabled={!jobs.length || !steps}>
        {jobs.some(j => j.state === 'failed') ? 'Run again' : `Run on ${jobs.length || 'your'} ${jobs.length === 1 ? 'file' : 'files'}`}</button>}
  </form>;
}

export const batchTool: OfficeTool = { tab: 'Convert', label: 'Batch', icon: 'docs', view: BatchPanel };
