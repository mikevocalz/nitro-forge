/// <reference lib="dom" />
import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { ChromeButton } from '../../quill/embedding/quill-chrome.web';
import type { OfficeTool, OfficeToolProps } from './contract';
import { bank, clockTime, elapsed, pace, startRun, total, verdict, type Rehearsal, type Run } from './rehearse';

const key = 'nitro-pitch.rehearsals';
const KEEP = 20;
function saved(): Rehearsal[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(list) ? list as Rehearsal[] : [];
  } catch { return []; }
}
interface State { run?: Run | undefined; deck: string; slides: { title: string; words: number }[]; history: Rehearsal[]; problem: string }
const store = createStore<State>(() => ({ deck: '', slides: [], history: saved(), problem: '' }));
const { getState: get, setState: set } = store;
function keep(history: Rehearsal[]) {
  set({ history, problem: '' });
  try { localStorage.setItem(key, JSON.stringify(history)); }
  catch { set({ problem: 'This browser could not save the result.' }); }
}

type Deck = Window & { deckcraft: {
  uiInspect(): Promise<{ showing: { slide: number; ended: boolean } | null }>;
  docInspect(): Promise<{ slides: { title?: string }[] }>;
  execute<T>(id: string, params?: object): Promise<T>;
} };

function Rehearse({ app, title, work, close }: OfficeToolProps) {
  const { history, problem } = useStore(store);
  const mine = history.filter(run => run.deck === title);
  const latest = mine[0];
  const [minutes, setMinutes] = useState(latest?.target ? String(latest.target / 60000) : '10');
  const [open, setOpen] = useState(latest?.at);
  const [error, setError] = useState('');
  const target = Number(minutes) * 60000;
  const valid = minutes.trim() === '' || (Number.isFinite(target) && target > 0 && target <= 600 * 60000);
  async function start() {
    try {
      await work(async win => {
        const api = (win as Deck).deckcraft;
        const { slides } = await api.docInspect();
        const list = [];
        for (let index = 0; index < slides.length; index++) {
          const { notes = '' } = await api.execute<{ notes?: string }>('slide.inspect', { index });
          list.push({ title: slides[index]?.title ?? '', words: notes.trim() ? notes.trim().split(/\s+/).length : 0 });
        }
        set({ run: startRun(minutes.trim() ? target : 0), deck: title, slides: list });
        await app.present!(win);
      });
      close();
    } catch (cause) { set({ run: undefined }); setError(cause instanceof Error ? cause.message : String(cause)); }
  }
  return <form className="nf-form nf-rehearse" onSubmit={event => { event.preventDefault(); void start(); }}>
    <label>Target time, in minutes<input className="rounded-sm" inputMode="decimal" value={minutes} placeholder="No target" aria-invalid={!valid} onChange={event => setMinutes(event.currentTarget.value)} /></label>
    <p>The show starts from the first slide with a timer under it. Press Esc or End to finish.</p>
    {(error || problem) && <p role="alert">{error || problem}</p>}
    <button type="submit" className="qf-btn nf-primary rounded-sm" disabled={!valid}>Start rehearsal</button>
    {mine.length > 0 && <>
      <h3>Results</h3>
      {mine.map(run => {
        const longest = Math.max(...run.laps.map(lap => lap.time));
        const rate = pace(run.laps);
        return <details key={run.at} open={open === run.at}>
          <summary onClick={event => { event.preventDefault(); setOpen(open === run.at ? undefined : run.at); }}>
            {new Date(run.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}<span>{clockTime(total(run.laps))}</span></summary>
          <p>{verdict(run)}{rate !== undefined && ` Read in full, your notes came to ${rate} words a minute.`}</p>
          <table><thead><tr><th scope="col">Slide</th><th scope="col">Time</th>{run.laps.some(lap => lap.words) && <th scope="col">Words in notes</th>}</tr></thead>
            <tbody>{run.laps.map(lap => <tr key={lap.slide}>
              <th scope="row">{lap.title === `Slide ${lap.slide + 1}` ? lap.title : `${lap.slide + 1}. ${lap.title}`}<i aria-hidden="true" style={{ width: lap.time / longest * 100 + '%' }} /></th><td>{clockTime(lap.time)}</td>
              {run.laps.some(other => other.words) && <td>{lap.words || ''}</td>}</tr>)}</tbody></table>
          <ChromeButton label="Delete this result" icon="trash" onPress={() => keep(history.filter(other => other !== run))}>Delete result</ChromeButton>
        </details>;
      })}
    </>}
  </form>;
}

export const rehearseTool: OfficeTool = { label: 'Rehearse', icon: 'timer', view: Rehearse };

/** Sits under the show, so it never covers a slide. It follows the slide that is up and files the result at the end. */
export function RehearseBar({ canvas, done }: { canvas(): Window | null | undefined; done(): void }) {
  const run = useStore(store, state => state.run);
  const running = !!run;
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!running) return;
    let live = true, reading = false, seen = false;
    const began = performance.now();
    const finish = () => {
      const { run: last, deck, slides, history } = get();
      const laps = last ? bank(last, performance.now(), slides).laps : [];
      set({ run: undefined });
      if (total(laps) < 1000) return;
      keep([{ at: Date.now(), deck, target: last!.target, laps }, ...history].slice(0, KEEP));
      done();
    };
    const timer = setInterval(async () => {
      setNow(performance.now());
      if (reading) return;
      reading = true;
      try {
        const { showing } = await (canvas() as Deck).deckcraft.uiInspect();
        const { run: current, slides } = get();
        if (!live || !current) return;
        if (!showing) {
          if (seen || performance.now() - began > 20_000) finish();
          return;
        }
        seen = true;
        const slide = showing.ended ? undefined : showing.slide;
        if (slide !== current.slide) set({ run: { ...bank(current, performance.now(), slides), slide } });
      } catch { /* The show is starting or ending. */ }
      finally { reading = false; }
    }, 150);
    return () => { live = false; clearInterval(timer); };
  }, [running]);
  if (!run) return null;
  const { slide, total: all } = elapsed(run, Math.max(now, run.from));
  const left = run.target - all;
  return <div className="nf-timer" role="group" aria-label="Rehearsal timer" data-over={!!run.target && left < 0}>
    <span>This slide<b>{clockTime(slide)}</b></span>
    <span>Total<b>{clockTime(all)}</b></span>
    {run.target > 0 && <span>{left < 0 ? 'Over by' : 'Left'}<b>{clockTime(Math.abs(left))}</b></span>}
    <ChromeButton label={run.paused ? 'Resume timer' : 'Pause timer'} icon={run.paused ? 'play' : 'pause'} onPress={() => {
      const state = get();
      if (state.run) set({ run: { ...bank(state.run, performance.now(), state.slides), paused: !state.run.paused } });
      (canvas()?.document.querySelector('canvas') as HTMLElement | null)?.focus();
    }} />
    <ChromeButton label="End rehearsal" onPress={() => { void (canvas() as Deck).deckcraft.execute('show.end').catch(() => {}); }}>End</ChromeButton>
  </div>;
}

export const rehearseCss = `
.nf-timer { flex:none; display:flex; align-items:center; gap:20px; min-height:44px; padding:0 8px 0 16px; background:#000; color:var(--qd-muted); font-size:13px; }
.nf-timer b { margin-left:8px; font-size:17px; font-weight:650; font-variant-numeric:tabular-nums; color:var(--qd-text); }
.nf-timer[data-over=true] span:nth-child(3) b { color:#ffb4b0; }
.nf-timer .qf-btn { height:34px; min-width:34px; color:var(--qd-text); }
.nf-timer .qf-btn svg { width:17px; height:17px; }
.nf-timer .qf-btn:first-of-type { margin-left:auto; }
.nf-timer .qf-btn:last-child { padding:0 14px; margin-left:-12px; font-size:13px; font-weight:600; }
.nf-rehearse details { border-top:1px solid var(--qd-line); padding:4px 0; }
.nf-rehearse summary { display:flex; justify-content:space-between; align-items:center; min-height:36px; font-size:13px; cursor:pointer; font-variant-numeric:tabular-nums; }
.nf-rehearse table { width:100%; margin:8px 0; border-collapse:collapse; font-size:13px; font-variant-numeric:tabular-nums; }
.nf-rehearse th { text-align:left; font-weight:400; padding:6px 8px 6px 0; }
.nf-rehearse thead th { font-size:12px; color:var(--qd-muted); }
.nf-rehearse :is(td,thead th:not(:first-child)) { text-align:right; white-space:nowrap; padding-left:12px; }
.nf-rehearse tbody i { display:block; height:3px; margin-top:5px; background:var(--qs-color); }
@media (pointer:coarse) and (min-width:700px) and (min-height:560px) {
  .nf-timer { min-height:56px; font-size:15px; }
  .nf-timer b { font-size:20px; }
  .nf-timer .qf-btn { height:44px; min-width:44px; }
  .nf-timer .qf-btn:last-child { font-size:15px; }
  .nf-rehearse summary { min-height:44px; font-size:15px; }
  .nf-rehearse table { font-size:15px; }
}
`;
