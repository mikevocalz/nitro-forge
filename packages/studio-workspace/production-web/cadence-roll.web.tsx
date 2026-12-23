import { type ClipboardEvent, type ComponentProps, useId, useLayoutEffect, useRef, useState } from 'react';
import { ChromeButton as Button } from '../../quill/embedding/quill-chrome.web';
import type { Note } from './cadence-midi.web';
import { useAudition } from './cadence-audition.web';

const pitches = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
function pitch(n: number) {
  return pitches[n % 12]! + (Math.floor(n / 12) - 1);
}

const notePrefix = 'Cadence note v1 ';
type Clip = Pick<Note, 'pitch' | 'velocity'> & { length: number };

function readClip(text: string): Clip | undefined {
  if (!text.startsWith(notePrefix) || text.length > 160) return;
  try {
    const { pitch, velocity, length } = JSON.parse(text.slice(notePrefix.length));
    if (Number.isInteger(pitch) && pitch >= 0 && pitch <= 127 &&
        Number.isInteger(velocity) && velocity >= 1 && velocity <= 127 &&
        Number.isFinite(length) && length > 0 && length <= 1200) return { pitch, velocity, length };
  } catch { /* Ignore malformed or foreign clipboard contents. */ }
}

function editingText(target: EventTarget) {
  return target instanceof HTMLElement && (target.isContentEditable ||
    !!target.closest('input,textarea,select,[role=textbox]'));
}

export function PianoRoll({ notes, selected, select, save, close, bpm, getAudio, active }: {
  getAudio: () => AudioContext;
  active: boolean;
  bpm: number;
  notes: Note[];
  selected: number;
  select: (index: number) => void;
  save: (notes: Note[], next: number, remember?: boolean) => void;
  close: () => void;
}) {
  const current = notes[selected];
  const copied = useRef<Clip | undefined>(undefined);
  const [bar, jump] = useState(() => Math.floor((current?.start ?? 0) / 4));
  const [octave, move] = useState(() => Math.floor((current?.pitch ?? 60) / 12));
  // Follow the restored selection without snapping back on manual navigation.
  useLayoutEffect(() => {
    if (!current) return;
    move(Math.floor(current.pitch / 12));
    jump(at => current.start < (at + 1) * 4 && current.end > at * 4 ? at : Math.floor(current.start / 4));
  }, [current]);
  const from = bar * 4;
  const low = octave * 12;
  const roll = useRef<HTMLElement>(null);
  const keyHelp = useId();
  const audition = useAudition(getAudio, active, low, roll);
  const visible = notes
    .map((n, i) => ({ ...n, i }))
    .filter((n) => n.pitch >= low && n.pitch < low + 12 && n.start < from + 4 && n.end > from);
  const selectedHere = current && visible.some(n => n.i === selected);
  function erase() {
    save(notes.filter((_, i) => i !== selected), Math.max(0, Math.min(selected, notes.length - 2)));
  }
  // One command per native event. Browsers can dispatch both a key press
  // and a clipboard event for one gesture, including Shift+Insert.
  function clipboard(event: ClipboardEvent<HTMLElement>) {
    if (event.defaultPrevented || editingText(event.target) || window.getSelection()?.isCollapsed === false) return;
    if (event.type === 'paste') {
      const text = event.clipboardData.getData('text/plain');
      const clip = text ? readClip(text) : copied.current;
      if (!clip) return;
      event.preventDefault();
      const step = event.target instanceof HTMLElement ? event.target.dataset.step : undefined;
      const beat = step === undefined ? undefined : from + Number(step) / 4;
      const start = beat !== undefined && (!selectedHere || beat !== current.start)
        ? beat : selectedHere ? current.end : from;
      // A pasted note must survive rounding to the synth's sample grid.
      const frame = (beat: number) => Math.round(beat * 60 / bpm * 44100);
      if (frame(start + clip.length) - frame(start) < 2) return;
      if (notes.some(n => n.pitch === clip.pitch && n.start === start)) return;
      const note = { start, end: start + clip.length, pitch: clip.pitch, velocity: clip.velocity };
      save([...notes, note], notes.length);
      event.currentTarget.focus({ preventScroll: true });
    } else if (selectedHere) {
      const clip = { pitch: current.pitch, velocity: current.velocity, length: current.end - current.start };
      event.clipboardData.setData('text/plain', notePrefix + JSON.stringify(clip));
      event.preventDefault();
      copied.current = clip;
      if (event.type === 'cut') {
        event.currentTarget.focus({ preventScroll: true });
        erase();
      }
    }
  }
  function update(patch: Partial<Note>, remember = true) {
    save(notes.map((n, i) => (i === selected ? { ...n, ...patch } : n)), selected, remember);
  }
  return (
    <section className="cd-roll" aria-label="Piano roll" tabIndex={-1} ref={roll}
      title="Copy or cut the selected note. Paste after it or at a focused step."
      onCopy={clipboard} onCut={clipboard} onPaste={clipboard}
      onKeyDown={event => {
        if (event.repeat && (event.ctrlKey || event.metaKey) && !event.altKey &&
          !editingText(event.target) && ['c', 'x', 'v'].includes(event.key.toLowerCase())) event.preventDefault();
      }}>
      <div className="nf-tools">
        <Button icon="chevronLeft" label="Previous bar" disabled={bar === 0} onPress={() => jump(bar - 1)} />
        Bar {bar + 1}
        <Button icon="chevronRight" label="Next bar" disabled={bar >= 299} onPress={() => jump(bar + 1)} />
        <Button icon="minus" label="Lower octave" disabled={!octave} onPress={() => move(octave - 1)} />
        {pitch(low)}
        <Button icon="plus" label="Higher octave" disabled={octave === 10} onPress={() => move(octave + 1)} />
        <Button label="Audition keyboard" pressed={audition.keyboard} describedBy={audition.keyboard ? keyHelp : undefined}
          title="Play the visible octave with your typing keyboard, without adding notes" onPress={audition.toggleKeyboard}>
          Keys
        </Button>
        {audition.midiSupported && (
          <Button label={audition.midi === 'off' ? 'Enable MIDI audition' : audition.midi === 'connecting' ? 'Cancel MIDI connection' : 'Disable MIDI audition'}
            pressed={audition.midi === 'on'} onPress={() => void audition.toggleMidi()}>MIDI</Button>
        )}
        {audition.keyboard && <small id={keyHelp}>A W S E D F T G Y H U J</small>}
        {audition.midi === 'on' && <small role="status">{audition.inputs ? `${audition.inputs} MIDI input${audition.inputs === 1 ? '' : 's'}` : 'Connect a MIDI input'}</small>}
        {audition.message && <small role="alert">{audition.message}</small>}
        <output aria-label="Held notes" aria-live="off">{audition.held.map(pitch).join(', ')}</output>
        {selectedHere && (
          <>
            <b>
              {pitch(current.pitch)} · {(current.start + 1).toFixed(2)}
            </b>
            <label>
              Length{' '}
              <input
                type="number"
                aria-label="Note length in beats"
                min={0.25}
                step={0.25}
                max={32}
                value={+(current.end - current.start).toFixed(3)}
                onChange={(e) => {
                  const length = e.currentTarget.valueAsNumber;
                  if (length >= 0.25 && length <= 32) update({ end: current.start + length });
                }}
              />
            </label>
            <label>
              Velocity{' '}
              <MixRange
                min={1}
                max={127}
                value={current.velocity}
                change={(velocity, remember) => update({ velocity }, remember)}
              />
            </label>
            <Button
              label="Delete note"
              onPress={erase}
            >
              Delete
            </Button>
          </>
        )}
        <Button icon="close" label="Close piano roll" onPress={close} />
      </div>
      <div className="cd-piano">
        {Array.from({ length: Math.min(12, 128 - low) }, (_, i) => low + i)
          .reverse()
          .map((p) => (
            <div key={p} className="cd-key" data-black={pitch(p).includes('♯')} data-held={audition.held.includes(p)}>
              <span>{pitch(p)}</span>
              <div>
                {Array.from({ length: 16 }, (_, j) => (
                  <button
                    key={j}
                    data-step={j}
                    aria-label={'Add ' + pitch(p) + ' step ' + (j + 1)}
                    onClick={event => {
                      event.currentTarget.focus({ preventScroll: true });
                      const start = from + j / 4;
                      const existing = notes.findIndex(note => note.pitch === p && note.start === start);
                      if (existing >= 0) {
                        select(existing);
                        return;
                      }
                      save([...notes, { start, end: start + 0.25, pitch: p, velocity: 96 }], notes.length);
                    }}
                  />
                ))}
                {visible
                  .filter((n) => n.pitch === p)
                  .map((n) => (
                    <button
                      className="cd-note"
                      key={n.i}
                      aria-pressed={n.i === selected}
                      aria-label={'Select ' + pitch(p) + ' beat ' + (1 + n.start)}
                      onClick={event => {
                        event.currentTarget.focus({ preventScroll: true });
                        select(n.i);
                      }}
                      style={{
                        left: Math.max(0, n.start - from) * 25 + '%',
                        width: (Math.min(n.end, from + 4) - Math.max(n.start, from)) * 25 + '%',
                      }}
                    />
                  ))}
              </div>
            </div>
          ))}
      </div>
    </section>
  );
}

// One Undo entry per drag, including velocity edits that regenerate a buffer.
// Keyboard and assistive input should work without a preceding pointer event.
export function MixRange({ change, ...props }: Omit<ComponentProps<'input'>, 'type' | 'onChange'> & {
  change: (value: number, remember: boolean) => void;
}) {
  const drag = useRef<'idle' | 'pressed' | 'edited'>('idle');
  const end = () => { drag.current = 'idle'; };
  return (
    <input
      {...props}
      type="range"
      onPointerDown={() => { drag.current = 'pressed'; }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onBlur={end}
      onKeyDown={end}
      onChange={(event) => {
        change(event.currentTarget.valueAsNumber, drag.current !== 'edited');
        if (drag.current !== 'idle') drag.current = 'edited';
      }}
    />
  );
}
