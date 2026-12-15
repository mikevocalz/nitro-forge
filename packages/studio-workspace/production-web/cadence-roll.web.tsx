import { type ComponentProps, useLayoutEffect, useRef, useState } from 'react';
import { ChromeButton as Button } from '../../quill/embedding/quill-chrome.web';
import type { Note } from './cadence-midi.web';

const pitches = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
function pitch(n: number) {
  return pitches[n % 12]! + (Math.floor(n / 12) - 1);
}

export function PianoRoll({ notes, selected, select, save, close }: {
  notes: Note[];
  selected: number;
  select: (index: number) => void;
  save: (notes: Note[], next: number, remember?: boolean) => void;
  close: () => void;
}) {
  const current = notes[selected];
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
  const visible = notes
    .map((n, i) => ({ ...n, i }))
    .filter((n) => n.pitch >= low && n.pitch < low + 12 && n.start < from + 4 && n.end > from);
  function update(patch: Partial<Note>, remember = true) {
    save(notes.map((n, i) => (i === selected ? { ...n, ...patch } : n)), selected, remember);
  }
  return (
    <section className="cd-roll" aria-label="Piano roll">
      <div className="nf-tools">
        <Button icon="chevronLeft" label="Previous bar" disabled={bar === 0} onPress={() => jump(bar - 1)} />
        Bar {bar + 1}
        <Button icon="chevronRight" label="Next bar" disabled={bar >= 299} onPress={() => jump(bar + 1)} />
        <Button icon="minus" label="Lower octave" disabled={!octave} onPress={() => move(octave - 1)} />
        {pitch(low)}
        <Button icon="plus" label="Higher octave" disabled={octave === 10} onPress={() => move(octave + 1)} />
        {current && visible.some(n => n.i === selected) && (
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
              onPress={() => {
                save(notes.filter((_, i) => i !== selected), Math.max(0, Math.min(selected, notes.length - 2)));
              }}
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
            <div key={p} className="cd-key" data-black={pitch(p).includes('♯')}>
              <span>{pitch(p)}</span>
              <div>
                {Array.from({ length: 16 }, (_, j) => (
                  <button
                    key={j}
                    aria-label={'Add ' + pitch(p) + ' step ' + (j + 1)}
                    onClick={() => {
                      const start = from + j / 4;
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
                      onClick={() => select(n.i)}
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
