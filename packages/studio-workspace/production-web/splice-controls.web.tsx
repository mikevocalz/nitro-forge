import { SegmentedControl } from '@nitro-forge/studio-workspace/ui';
import { ChromeButton as Button } from '../../quill/embedding/quill-chrome.web';
import { Switch } from './splice-captions.web';
import { clipGain, type Shot, type Soundtrack } from './splice-project';

type Patch = (values: Partial<Shot>) => void;

export function Framing({ item, patch }: { item: Shot; patch: Patch }) {
  return <>
    <h3>Framing</h3>
    <div className="nf-group nf-modes sp-modes">
      <SegmentedControl aria-label="Framing" options={[{ value: 'fit', label: 'Fit' }, { value: 'fill', label: 'Fill' }]}
        value={item.fill ? 'fill' : 'fit'} onChange={v => patch({ fill: v === 'fill' })} />
    </div>
    {item.fill && ([['cropX', 'Crop left to right'], ['cropY', 'Crop top to bottom']] as const).map(([key, name]) =>
      <label key={key}>{name}<output>{Math.round((item[key] ?? 0.5) * 100)}%</output>
        <input type="range" aria-label={name} min={0} max={1} step={0.01} value={item[key] ?? 0.5}
          onChange={e => patch({ [key]: e.currentTarget.valueAsNumber })} />
      </label>)}
  </>;
}

const same = (a: number, b: number) => Math.abs(a - b) < 1 / 60;

export function ClipSound({ item, local, patch, seek }: { item: Shot; local: number; patch: Patch; seek: (at: number) => void }) {
  const keys = item.volume ?? [];
  const shown = keys.filter(k => k.at >= item.start && k.at < item.end);
  const here = keys.find(k => same(k.at, local));
  // The level before fades, which is what a key stores.
  const level = clipGain({ ...item, fadeIn: 0, fadeOut: 0 }, local);
  const write = (gain: number) => [...keys.filter(k => k !== here), { at: here?.at ?? local, gain }].sort((a, b) => a.at - b.at);
  const previous = shown.filter(k => k.at < local && k !== here).at(-1), next = shown.find(k => k.at > local && k !== here);
  const longest = item.end - item.start;
  return <>
    <h3>{item.name}</h3>
    <label>Clip volume<output>{Math.round(level * 100)}%</output>
      <input type="range" min={0} max={1} step=".01" value={level} aria-label="Clip volume"
        onChange={e => patch(keys.length ? { volume: write(e.currentTarget.valueAsNumber) } : { gain: e.currentTarget.valueAsNumber })} />
    </label>
    {([['fadeIn', 'Clip fade in'], ['fadeOut', 'Clip fade out']] as const).map(([key, name]) =>
      <label key={key}>{name}<output>{Math.min(item[key] ?? 0, longest).toFixed(2)} s</output>
        <input type="range" aria-label={name} min={0} max={longest} step=".01" value={Math.min(item[key] ?? 0, longest)}
          onChange={e => patch({ [key]: e.currentTarget.valueAsNumber })} />
      </label>)}
    <div className="nf-group">
      <Button label="Previous volume key" icon="chevronLeft" disabled={!previous} onPress={() => previous && seek(previous.at)} />
      <Button label={here ? 'Remove volume key' : 'Add volume key'} pressed={!!here} onPress={() => {
        const rest = keys.filter(k => k !== here);
        patch(!here ? { volume: write(level) } : rest.length ? { volume: rest } : { volume: [], gain: level });
      }}>{here ? 'Remove key' : 'Add volume key'}</Button>
      <Button label="Next volume key" icon="chevronRight" disabled={!next} onPress={() => next && seek(next.at)} />
    </div>
    {shown.length > 0 && <p>Clip volume sets a key at the playhead.</p>}
  </>;
}

export function BeatPanel({ track, edit, find, snap, setSnap, trim }: {
  track: Soundtrack; edit: (next: Soundtrack) => void; find: (() => void) | undefined;
  snap: boolean; setSnap: (on: boolean) => void; trim: (() => void) | undefined;
}) {
  const { beat } = track;
  if (!beat) return <>
    <h3>Beats</h3>
    <Button label="Find beats" disabled={!find} onPress={find}>Find beats</Button>
  </>;
  const gap = 60 / beat.bpm;
  const tempo = (bpm: number) => edit({ ...track, beat: { ...beat, bpm, phase: beat.phase % (60 / bpm) } });
  return <>
    <h3>Beats <small>{beat.bpm} BPM {beat.from === 'Cadence' ? 'from Cadence' : 'estimated'}</small></h3>
    <div className="nf-group">
      <Button label="Half tempo" disabled={beat.bpm < 60} onPress={() => tempo(beat.bpm / 2)}>Half</Button>
      <Button label="Double tempo" disabled={beat.bpm > 150} onPress={() => tempo(beat.bpm * 2)}>Double</Button>
      <Button label="Find beats again" disabled={!find} onPress={find}>Find again</Button>
    </div>
    <label>First beat<output>{(beat.phase % gap).toFixed(2)} s</output>
      <input type="range" aria-label="First beat" min={0} max={gap} step=".01" value={beat.phase % gap}
        onChange={e => edit({ ...track, beat: { ...beat, phase: e.currentTarget.valueAsNumber } })} />
    </label>
    <Switch label="Snap to beats" checked={snap} onChange={setSnap} />
    <Button label="Trim shots to beat" className="sp-add" disabled={!trim} onPress={trim}>Trim shots to beat</Button>
    <p>Moves every cut to its nearest beat by changing where shots end.</p>
  </>;
}
