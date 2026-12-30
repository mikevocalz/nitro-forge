import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { SegmentedControl } from '@nitro-forge/studio-workspace/ui';
import { ChromeButton as Button } from '../../quill/embedding/quill-chrome.web';
import { findSpeech } from './splice-beats';
import {
  captionStyles, drawCaption, follow, put, readSubtitles, shortest, splitCue, splitScript, timeScript,
  writeSubtitles, type Captions, type CaptionStyle, type Placed, type Span,
} from './splice-captions';
import { download } from './splice-export.web';
import { graphicsUnit } from './splice-motion';
import { duration, length, visible, type Project } from './splice-project';

const frame = 1 / 30;
const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;

export function CaptionOverlay({ cues, time, style, width, height }: {
  cues: Placed[]; time: number; style: CaptionStyle; width: number; height: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = ref.current?.getContext('2d');
    if (!c) return;
    c.clearRect(0, 0, width, height);
    drawCaption(c, cues, time, style, graphicsUnit(width, height));
  }, [cues, time, style, width, height]);
  return <canvas ref={ref} width={width} height={height} data-captions
    aria-label={cues.find(c => time >= c.start && time < c.end)?.text ?? 'No caption'}
    style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} />;
}

type Edge = 'start' | 'end' | 'both';
export type CaptionTools = {
  cues: Placed[];
  selected: Placed | undefined;
  select: (id: string | undefined) => void;
  time: number;
  total: number;
  seek: (t: number) => void;
  edit: (...cues: Placed[]) => void;
  remove: (id: string) => void;
  split: () => void;
  merge: () => void;
};

/** Room for a cue between its neighbours. */
export function room(cues: Placed[], id: string, total: number): Span {
  const i = cues.findIndex(c => c.id === id);
  return { start: cues[i - 1]?.end ?? 0, end: cues[i + 1]?.start ?? total };
}

export function shift(cue: Placed, by: number, edge: Edge, { start, end }: Span): Placed {
  if (edge === 'start') return { ...cue, start: Math.min(cue.end - shortest, Math.max(start, cue.start + by)) };
  if (edge === 'end') return { ...cue, end: Math.max(cue.start + shortest, Math.min(end, cue.end + by)) };
  const move = Math.min(end - cue.end, Math.max(start - cue.start, by));
  return { ...cue, start: cue.start + move, end: cue.end + move };
}

export function CaptionLane({ tools, snap, gesture, open, disabled }: {
  tools: CaptionTools; snap: (t: number) => number; gesture: (pointer: number) => void; open: () => void; disabled: boolean;
}) {
  const { cues, selected, select, total, time, seek, edit } = tools;
  const lane = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; cue: Placed; edge: Edge; moved: boolean } | null>(null);

  function down(e: PointerEvent<HTMLElement>, cue: Placed, edge: Edge) {
    if (disabled || e.button) return;
    e.stopPropagation();
    select(cue.id);
    gesture(e.pointerId);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, cue, edge, moved: false };
  }
  function move(e: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !lane.current) return;
    const px = e.clientX - d.x;
    if (!d.moved && Math.abs(px) < 4) return;
    d.moved = true;
    const from = d.edge === 'end' ? d.cue.end : d.cue.start;
    const by = snap(from + px / lane.current.clientWidth * total) - from;
    edit(shift(d.cue, by, d.edge, room(cues, d.cue.id, total)));
  }
  function up(e: PointerEvent<HTMLElement>, cue: Placed) {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    drag.current = null;
    if (!d.moved && (time < cue.start || time >= cue.end)) seek(cue.start);
  }
  function key(e: KeyboardEvent, cue: Placed) {
    if (disabled || e.metaKey || e.ctrlKey) return;
    const by = (e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0) * frame * (e.shiftKey ? 10 : 1);
    if (by) edit(shift(cue, by, e.altKey ? 'end' : 'both', room(cues, cue.id, total)));
    else if (e.key === '[' && time < cue.end) edit(shift(cue, time - cue.start, 'start', room(cues, cue.id, total)));
    else if (e.key === ']' && time > cue.start) edit(shift(cue, time - cue.end, 'end', room(cues, cue.id, total)));
    else if (e.key === 'Delete' || e.key === 'Backspace') tools.remove(cue.id);
    else if (e.key === 'Enter') open();
    else if (e.key.toLowerCase() === 'm') tools.merge();
    else if (e.key.toLowerCase() === 's') tools.split();
    else return;
    e.preventDefault();
  }
  return (
    <div className="sp-cues" ref={lane} role="group" aria-label="Captions track">
      {cues.map((cue, i) => {
        const on = cue.id === selected?.id;
        return <div key={cue.id} className="sp-cue" data-on={on || undefined}
          style={{ left: cue.start / total * 100 + '%', width: (cue.end - cue.start) / total * 100 + '%' }}>
          <button type="button" aria-pressed={on} disabled={disabled}
            aria-label={`Caption ${i + 1}: ${cue.text}`} title={cue.text}
            aria-keyshortcuts="ArrowLeft ArrowRight Alt+ArrowRight [ ] S M Delete Enter"
            onPointerDown={e => down(e, cue, 'both')} onPointerMove={move} onPointerUp={e => up(e, cue)}
            onClick={e => { if (!e.detail) { select(cue.id); seek(cue.start); } }}
            onDoubleClick={open} onKeyDown={e => key(e, cue)}>{cue.text}</button>
          {on && !disabled && (['start', 'end'] as const).map(edge => <i key={edge} data-edge={edge}
            onPointerDown={e => down(e, cue, edge)} onPointerMove={move} onPointerUp={() => { drag.current = null; }} />)}
        </div>;
      })}
    </div>
  );
}

function Pick<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: Record<T, string>; onChange: (v: T) => void;
}) {
  return <label className="sp-pick">{label}
    <select aria-label={label} value={value} onChange={e => onChange(e.currentTarget.value as T)}>
      {(Object.keys(options) as T[]).map(k => <option key={k} value={k}>{options[k]}</option>)}
    </select>
  </label>;
}

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return <label className="sp-switch">{label}
    <input type="checkbox" role="switch" checked={checked} onChange={e => onChange(e.currentTarget.checked)} />
  </label>;
}

/** Decoded small and dropped after use: a long clip's audio at full rate would stay in memory. */
async function hear(file: File) {
  return new OfflineAudioContext(1, 1, 16000).decodeAudioData(await file.arrayBuffer());
}
const longest = 20 * 60;

async function listen({ shots, soundtrack }: Project, source: 'sound' | 'shots'): Promise<Span[]> {
  const total = duration(shots);
  if (source === 'sound' && soundtrack) {
    if (soundtrack.duration > longest) throw new Error('This audio is longer than 20 minutes.');
    const shiftBy = soundtrack.offset - soundtrack.start;
    return findSpeech(await hear(soundtrack.source), soundtrack.start, soundtrack.end)
      .map(s => ({ start: s.start + shiftBy, end: Math.min(total, s.end + shiftBy) })).filter(s => s.end > s.start);
  }
  const clips = new Map<File, AudioBuffer | null>();
  const spans: Span[] = [];
  let offset = 0, seconds = 0;
  for (const s of visible(shots)) {
    if (typeof s.source !== 'number') {
      if (!clips.has(s.source)) {
        if ((seconds += s.duration) > longest) throw new Error('These clips are longer than 20 minutes together.');
        clips.set(s.source, await hear(s.source).catch(() => null));
      }
      const audio = clips.get(s.source);
      const shiftBy = offset - s.start;
      if (audio) spans.push(...findSpeech(audio, s.start, s.end).map(p => ({ start: p.start + shiftBy, end: p.end + shiftBy })));
    }
    offset += length(s);
  }
  return spans;
}

export function CaptionPanel({ project, captions, tools, change, coalesce, focus, focused, add }: {
  project: Project;
  captions: Captions;
  tools: CaptionTools;
  change: (next: Captions) => void;
  /** Typing is one undo step from focus to blur. */
  coalesce: (on: boolean) => void;
  /** Above zero when the text field should take the keyboard. */
  focus: number;
  focused: () => void;
  add: (() => void) | undefined;
}) {
  const { cues, selected, select, total, seek, edit, time } = tools;
  const text = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState('');
  const [fileNote, setFileNote] = useState('');
  const [script, setScript] = useState('');
  const [listening, setListening] = useState(false);
  const hasClips = project.shots.some(s => !s.hidden && typeof s.source !== 'number');
  const [wanted, setSource] = useState<'sound' | 'shots'>('shots');
  const source = !project.soundtrack ? 'shots' : !hasClips ? 'sound' : wanted;
  // Reading a file takes time, and the reel can change meanwhile. Write to what is there afterwards.
  const latest = useRef<{ project: Project; captions: Captions; change: (next: Captions) => void } | null>(null);
  latest.current = { project, captions, change };
  useEffect(() => () => { latest.current = null; }, []);
  function replace(list: Placed[], mode?: Captions['follow']) {
    const now = latest.current;
    if (!now) return;
    now.change(put({ ...now.captions, cues: [], ...(mode && { follow: mode }) }, now.project, ...list));
    select(undefined);
  }
  useEffect(() => {
    if (!focus) return;
    text.current?.focus();
    text.current?.select();
    focused();
  }, [focus]);
  const index = cues.findIndex(c => c.id === selected?.id);
  const next = cues[index + 1];
  const { style } = captions;
  const restyle = (patch: Partial<CaptionStyle>) => change({ ...captions, style: { ...style, ...patch } });

  async function load(file: File) {
    if (file.size > 5 * 1024 * 1024) return setFileNote('This file is too large for subtitles. Choose an SRT or VTT file.');
    const read = readSubtitles(await file.text());
    const fits = read.filter(c => c.start < total - frame);
    if (!fits.length) return setFileNote(read.length ? 'Every caption in this file starts after the end of the reel.' : 'No captions found. Choose an SRT or VTT file.');
    replace(fits);
    const late = read.length - fits.length;
    setFileNote(`${fits.length} ${fits.length === 1 ? 'caption' : 'captions'} imported.` + (late ? ` ${late} started after the end of the reel and were left out.` : ''));
  }
  async function timeIt() {
    setListening(true);
    setNote('');
    try {
      const speech = await listen(project, source);
      if (!speech.length) return setNote(source === 'sound' ? 'The soundtrack is silent here.' : 'These shots have no sound to time against.');
      const portrait = project.aspect === '9:16' || project.aspect === '4:5';
      const lines = splitScript(script, portrait ? 36 : 64);
      const timed = timeScript(lines, speech);
      replace(timed, source);
      setNote(`${timed.length} captions placed over ${speech.length} ${speech.length === 1 ? 'stretch' : 'stretches'} of sound. Check each one.`);
    } catch (e) {
      setNote(e instanceof Error && /minutes/.test(e.message) ? e.message : 'Could not read this audio.');
    } finally { setListening(false); }
  }
  const save = (kind: 'srt' | 'vtt') => download(
    new Blob([writeSubtitles(cues, kind)], { type: kind === 'srt' ? 'application/x-subrip' : 'text/vtt' }), 'Splice.' + kind);
  const preset = Object.keys(captionStyles).find(k => JSON.stringify(captionStyles[k]) === JSON.stringify(style));

  return <div className="sp-caps">
    <div className="nf-group">
      <Button label="Add caption at playhead" title="Add caption at playhead (C)" icon="plus" disabled={!add} onPress={add}>Add</Button>
      <Button label="Split caption at playhead" disabled={!selected || !splitCue(selected, time)} onPress={tools.split}>Split</Button>
      <Button label="Merge with next caption" disabled={!selected || !next} onPress={tools.merge}>Merge</Button>
      <Button label="Delete caption" disabled={!selected} onPress={() => selected && tools.remove(selected.id)}>Delete</Button>
    </div>
    {selected ? <>
      <label>Caption text
        <textarea ref={text} aria-label="Caption text" rows={3} maxLength={500} value={selected.text} onFocus={() => coalesce(true)} onBlur={() => coalesce(false)}
          onChange={e => edit({ ...selected, text: e.currentTarget.value })} />
      </label>
      {(['start', 'end'] as const).map(edge => {
        const space = room(cues, selected.id, total);
        const name = edge === 'start' ? 'Starts' : 'Ends';
        return <label key={edge}>{name}<output>{clock(selected[edge])}</output>
          <input type="range" aria-label={'Caption ' + name.toLowerCase()} step=".01"
            min={edge === 'start' ? space.start : selected.start + shortest} max={edge === 'start' ? selected.end - shortest : space.end}
            value={selected[edge]} onChange={e => edit({ ...selected, [edge]: e.currentTarget.valueAsNumber })} />
        </label>;
      })}
    </> : !cues.length && <p>Move the playhead and press Add, import a subtitle file, or time a script to the audio.</p>}
    {cues.length > 0 && <ol className="sp-cue-list" aria-label="All captions">
      {cues.map((c, i) => <li key={c.id}>
        <Button label={`Select caption ${i + 1}`} pressed={c.id === selected?.id} onPress={() => { select(c.id); seek(c.start); }}>
          <small>{clock(c.start)}</small><span>{c.text}</span>
        </Button>
      </li>)}
    </ol>}
    <Switch label="Burn in" checked={captions.burn} onChange={burn => change({ ...captions, burn })} />
    <p>{captions.burn ? 'Captions are part of exported movies and stills.' : 'Exports leave captions out. Export a subtitle file to send alongside.'}</p>

    <h3>Style</h3>
    <div className="sp-looks">{Object.entries(captionStyles).map(([name, value]) =>
      <Button key={name} label={name + ' caption style'} pressed={preset === name} onPress={() => change({ ...captions, style: value })}>
        <b aria-hidden className="sp-swatch" style={{
          color: value.color, fontWeight: value.weight, background: value.background === 'plate' ? value.plate : undefined,
        }}>A<em style={value.highlight === 'color' ? { color: value.accent } : value.highlight === 'plate' ? { background: value.accent } : undefined}>b</em></b>
        {name}
      </Button>)}</div>
    {([['size', 'Size', 20, 110, ''], ['y', 'Position', 5, 95, '%']] as const).map(([key, name, min, max, unit]) =>
      <label key={key}>{name}<output>{style[key]}{unit}</output>
        <input type="range" aria-label={'Caption ' + name.toLowerCase()} min={min} max={max} value={style[key]}
          onChange={e => restyle({ [key]: e.currentTarget.valueAsNumber })} />
      </label>)}
    <Pick label="Weight" value={String(style.weight) as '400' | '600' | '800'} options={{ 400: 'Regular', 600: 'Semibold', 800: 'Heavy' }}
      onChange={v => restyle({ weight: Number(v) as CaptionStyle['weight'] })} />
    <Pick label="Background" value={style.background} options={{ none: 'None', outline: 'Outline', plate: 'Plate' }}
      onChange={background => restyle({ background })} />
    <Pick label="Spoken word" value={style.highlight} options={{ off: 'Not marked', color: 'Colour', plate: 'Plate' }}
      onChange={highlight => restyle({ highlight })} />
    <div className="sp-colors">
      <label>Text<input type="color" aria-label="Caption text colour" value={style.color} onChange={e => restyle({ color: e.currentTarget.value })} /></label>
      {style.background !== 'none' && <label>Background<input type="color" aria-label="Caption background colour" value={style.plate} onChange={e => restyle({ plate: e.currentTarget.value })} /></label>}
      {style.highlight !== 'off' && <label>Spoken word<input type="color" aria-label="Spoken word colour" value={style.accent} onChange={e => restyle({ accent: e.currentTarget.value })} /></label>}
    </div>
    {style.highlight !== 'off' && <p>Word timing is estimated from word length.</p>}

    {project.soundtrack && <>
      <h3>Captions move with</h3>
      <div className="nf-group nf-modes sp-modes">
        <SegmentedControl aria-label="Captions move with" options={[{ value: 'shots', label: 'Shots' }, { value: 'sound', label: 'Soundtrack' }]}
          value={captions.follow} onChange={v => change(follow(captions, project, project, v === 'sound' ? 'sound' : 'shots'))} />
      </div>
    </>}

    <h3>Subtitle files</h3>
    <input ref={picker} type="file" hidden accept=".srt,.vtt,text/vtt,application/x-subrip" onChange={e => {
      const file = e.currentTarget.files?.[0];
      e.currentTarget.value = '';
      if (file) void load(file);
    }} />
    <div className="nf-group">
      <Button label="Import subtitles" disabled={!total} onPress={() => picker.current?.click()}>{cues.length ? 'Replace' : 'Import'}</Button>
      <Button label="Export SRT" disabled={!cues.length} onPress={() => save('srt')}>Export SRT</Button>
      <Button label="Export VTT" disabled={!cues.length} onPress={() => save('vtt')}>Export VTT</Button>
    </div>
    <p role="status">{fileNote}</p>

    <h3>Time a script to the audio</h3>
    <p>Paste what is said. Splice splits it into captions and spreads them over the parts that are louder than the background. It cannot hear the words, so check the result.</p>
    <label>Script
      <textarea aria-label="Script" rows={4} maxLength={50000} value={script} onChange={e => setScript(e.currentTarget.value)} />
    </label>
    {project.soundtrack && hasClips && <Pick label="Listen to" value={source} options={{ shots: 'Shots', sound: 'Soundtrack' }} onChange={setSource} />}
    <Button label="Time script" disabled={!script.trim() || listening || (!hasClips && !project.soundtrack)} onPress={() => void timeIt()}>
      {listening ? 'Listening…' : cues.length ? 'Replace captions with script' : 'Time script'}
    </Button>
    {!hasClips && !project.soundtrack && <p>Import a video with sound or a soundtrack first.</p>}
    <p role="status">{note}</p>
  </div>;
}
