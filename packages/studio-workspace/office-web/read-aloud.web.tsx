/// <reference lib="dom" />
import { useEffect, useRef, useState } from 'react';
import { ChromeButton } from '../../quill/embedding/quill-chrome.web';
import { sentenceAt, sentences, type Span } from './sentences';
import { onLeave } from './unsaved.web';

/** A stretch of a document read without a break: a paragraph, a page or a slide. */
export interface ReadPart { id: string | number; text: string; lang?: string }
export interface ReadSource {
  /** What can be read, when there is a choice. The first is the default. */
  modes?: readonly string[];
  /** Everything to read, and where the caret, selection or current page is. */
  parts(mode?: string): Promise<{ parts: ReadPart[]; at: { part: number; offset: number }; end?: { part: number; offset: number } | undefined }>;
  /** Marks a sentence in the document and brings it into view. */
  show(part: ReadPart, span: Span): Promise<unknown>;
  hide?(): void;
  /** Runs when reading pauses, before anything can be typed over the marked sentence. */
  paused?(): void;
}

const store = 'nitro-office.voice';
interface Choice { voice?: string; rate: number; mode?: string }
function saved(): Choice {
  try { return { rate: 1, ...JSON.parse(localStorage.getItem(store) ?? '{}') as Partial<Choice> }; } catch { return { rate: 1 }; }
}
const rates = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5];
const synth = () => typeof speechSynthesis === 'undefined' ? undefined : speechSynthesis;

function useVoices() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    const speech = synth();
    if (!speech) return;
    // Some browsers fill the list a moment after the page loads.
    const read = () => setVoices(speech.getVoices());
    read();
    speech.addEventListener('voiceschanged', read);
    return () => speech.removeEventListener('voiceschanged', read);
  }, []);
  return voices;
}

/** Reads a document with the browser's own voices, a sentence at a time, from where the person is. */
export function useReadAloud(source: ReadSource, report: (message: string) => void) {
  const voices = useVoices();
  const [choice, setChoice] = useState(saved);
  const [state, setState] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [sentence, setSentence] = useState('');
  const run = useRef(0);
  const place = useRef({ part: 0, line: 0 });
  const book = useRef<{ parts: ReadPart[]; lines: Map<number, Span[]>; end?: { part: number; offset: number } | undefined } | undefined>(undefined);
  const latest = useRef({ source, choice, voices, report });
  latest.current = { source, choice, voices, report };

  const lines = (part: number) => {
    const { parts, lines: known } = book.current!;
    let list = known.get(part);
    if (!list) known.set(part, list = sentences(parts[part]!.text, parts[part]!.lang));
    return list;
  };
  function stop() {
    run.current++;
    synth()?.cancel();
    book.current = undefined;
    setState('idle');
    setSentence('');
    latest.current.source.hide?.();
  }
  /** Moves to the nearest sentence at or after a place, or before it when `step` is -1. */
  function settle(part: number, line: number, step: 1 | -1 = 1): boolean {
    const { parts, end } = book.current!;
    while (part >= 0 && part < parts.length) {
      const list = lines(part);
      if (line === -1 && step === -1) line = list.length - 1;
      const span = list[line];
      if (span) {
        if (end && (part > end.part || (part === end.part && span.start >= end.offset))) return false;
        place.current = { part, line };
        return true;
      }
      part += step;
      line = step === 1 ? 0 : -1;
    }
    return false;
  }
  async function speak() {
    const turn = ++run.current;
    const speech = synth();
    if (!speech) return;
    speech.cancel();
    setState('playing');
    for (;;) {
      const { part: at, line } = place.current;
      const part = book.current!.parts[at]!, span = lines(at)[line]!;
      const words = part.text.slice(span.start, span.end);
      setSentence(words);
      try { await latest.current.source.show(part, span); } catch { /* It can still be heard. */ }
      if (turn !== run.current) return;
      const { choice: { voice, rate }, voices: list } = latest.current;
      const failed = await new Promise<string>(done => {
        const says = new SpeechSynthesisUtterance(words);
        const lang = part.lang ?? navigator.language;
        const pick = list.find(v => v.voiceURI === voice) ?? list.find(v => v.default && v.lang.slice(0, 2) === lang.slice(0, 2))
          ?? list.find(v => v.lang.slice(0, 2) === lang.slice(0, 2));
        if (pick) says.voice = pick;
        says.lang = pick?.lang ?? lang;
        says.rate = rate;
        says.onend = () => done('');
        says.onerror = event => done(event.error);
        speech.speak(says);
      });
      // Pause, stop and skip cancel the sentence and start another turn.
      if (turn !== run.current) return;
      if (failed && failed !== 'interrupted' && failed !== 'canceled') {
        stop();
        latest.current.report('This voice stopped working. Choose another voice and try again.');
        return;
      }
      if (!settle(at, line + 1)) return stop();
    }
  }
  async function start() {
    try {
      const { parts, at, end } = await latest.current.source.parts(latest.current.choice.mode);
      book.current = { parts, lines: new Map(), end };
      const line = parts[at.part] ? sentenceAt(lines(at.part), at.offset) : -1;
      // Past the last word there is nothing left, so begin again from the top.
      if (!(line >= 0 ? settle(at.part, line) : settle(at.part + 1, 0)) && !settle(0, 0)) {
        book.current = undefined;
        latest.current.report('There is no text to read here.');
        return;
      }
      await speak();
    } catch (error) { stop(); latest.current.report(error instanceof Error ? error.message : String(error)); }
  }
  function pause() {
    run.current++;
    synth()?.cancel();
    setState('paused');
    latest.current.source.paused?.();
  }
  function skip(step: 1 | -1) {
    if (!book.current) return;
    const { part, line } = place.current;
    if (!(step === 1 ? settle(part, line + 1) : line > 0 ? settle(part, line - 1) : settle(part - 1, -1, -1))) return;
    if (state === 'playing') void speak();
    else {
      const { part: at, line: next } = place.current;
      const now = book.current.parts[at]!, span = lines(at)[next]!;
      setSentence(now.text.slice(span.start, span.end));
      void latest.current.source.show(now, span);
    }
  }
  function choose(change: Partial<Choice>) {
    const next = { ...choice, ...change };
    latest.current.choice = next;
    setChoice(next);
    try { localStorage.setItem(store, JSON.stringify(next)); } catch { /* This visit only. */ }
    if (change.mode) {
      run.current++;
      synth()?.cancel();
      void start();
    // Start the sentence again so the change is heard at once.
    } else if (state === 'playing') void speak();
  }
  const ending = useRef(stop);
  ending.current = stop;
  useEffect(() => () => { run.current++; synth()?.cancel(); }, []);
  return {
    state, sentence, voices, pause, choice, choose, skip, stop, modes: source.modes,
    available: voices.length > 0,
    toggle: () => { if (state === 'playing') pause(); else if (state === 'paused') void speak(); else void start(); },
    /** Goes silent when another studio takes the screen. A background tab keeps reading. */
    quietIn: (element: Element) => onLeave(element, () => { if (document.visibilityState === 'visible' && book.current) pause(); }),
  };
}
export type ReadAloud = ReturnType<typeof useReadAloud>;

const reason = 'This device has no reading voices. Add one in its language or accessibility settings.';

/** The one button that is always in the title bar. */
export function ReadAloudButton({ reader, disabled }: { reader: ReadAloud; disabled: boolean }) {
  const playing = reader.state === 'playing';
  return <ChromeButton label={playing ? 'Pause reading' : reader.state === 'paused' ? 'Continue reading' : 'Read aloud'}
    icon={playing ? 'pause' : reader.state === 'paused' ? 'play' : 'speak'} className="nf-read"
    title={reader.available ? undefined : reason} pressed={reader.state !== 'idle' || undefined} disabled={disabled || !reader.available} onPress={reader.toggle} />;
}

/** What is being read, with the controls that matter while listening. */
export function ReadAloudBar({ reader }: { reader: ReadAloud }) {
  const bar = useRef<HTMLDivElement>(null);
  const { quietIn } = reader;
  const quiet = useRef(quietIn);
  quiet.current = quietIn;
  const shown = reader.state !== 'idle';
  useEffect(() => shown && bar.current ? quiet.current(bar.current) : undefined, [shown]);
  if (!shown) return null;
  const { voices, choice, choose } = reader;
  const near = navigator.language.slice(0, 2);
  const sorted = [...voices].sort((a, b) => Number(b.lang.startsWith(near)) - Number(a.lang.startsWith(near)) || a.name.localeCompare(b.name));
  return <div ref={bar} className="nf-reader" role="region" aria-label="Read aloud">
    <ChromeButton label="Previous sentence" icon="chevronLeft" onPress={() => reader.skip(-1)} />
    <ChromeButton label={reader.state === 'playing' ? 'Pause' : 'Play'} icon={reader.state === 'playing' ? 'pause' : 'play'} onPress={reader.toggle} />
    <ChromeButton label="Next sentence" icon="chevronRight" onPress={() => reader.skip(1)} />
    <ChromeButton label="Stop reading" icon="stop" onPress={reader.stop} />
    <p title={reader.sentence}>{reader.sentence}</p>
    {reader.modes && <select aria-label="Read" className="rounded-sm" value={choice.mode ?? reader.modes[0]} onChange={event => choose({ mode: event.currentTarget.value })}>
      {reader.modes.map(mode => <option key={mode}>{mode}</option>)}
    </select>}
    <select aria-label="Speed" className="rounded-sm" value={choice.rate} onChange={event => choose({ rate: Number(event.currentTarget.value) })}>
      {rates.map(rate => <option key={rate} value={rate}>{rate}×</option>)}
    </select>
    <select aria-label="Voice" className="rounded-sm nf-voice" value={voices.some(v => v.voiceURI === choice.voice) ? choice.voice : ''}
      onChange={event => choose({ voice: event.currentTarget.value })}>
      <option value="">Automatic voice</option>
      {sorted.map(voice => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} ({voice.lang})</option>)}
    </select>
  </div>;
}

export const readAloudCss = `
.nf-reader { flex:none; display:flex; align-items:center; gap:4px; min-height:44px; padding:0 8px; background:var(--qr-top); border-top:1px solid var(--qd-line); color:var(--qd-text); }
.nf-reader .qf-btn { min-width:34px; height:34px; color:var(--qd-text); }
.nf-reader .qf-btn svg { width:17px; height:17px; stroke-width:2; }
.nf-reader p { flex:1; min-width:0; margin:0 12px; font-size:13px; line-height:1.4; overflow:hidden; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; }
.nf-reader select { height:32px; max-width:170px; padding:0 8px; font:inherit; font-size:13px; color:inherit; background:var(--qr-tray); border:0; color-scheme:dark; }
.qd-theme[data-theme=light] .nf-reader select { color-scheme:light; }
.nf-said { position:absolute; pointer-events:none; mix-blend-mode:multiply; background:#ffd84d99; }
@media (max-width:640px) { .nf-reader .nf-voice { display:none; } .nf-reader p { margin:0 6px; font-size:12px; } }
@media (pointer:coarse) and (min-width:700px) and (min-height:560px) {
  .nf-reader { min-height:56px; }
  .nf-reader .qf-btn { min-width:44px; height:44px; }
  .nf-reader .qf-btn svg { width:21px; height:21px; }
  .nf-reader p { font-size:15px; }
  .nf-reader select { height:44px; font-size:15px; }
}
`;
