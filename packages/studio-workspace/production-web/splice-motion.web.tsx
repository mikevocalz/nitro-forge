import { useLayoutEffect, useRef, useState } from 'react';
import { EasingPresetGallery } from '@nitro-forge/editor-controls/motion/EasingPresetGallery';
import { ChromeButton as Button } from '../../quill/embedding/quill-chrome.web';
import {
  drawMotion,
  entrance,
  evaluate,
  layer,
  layers,
  keyAt,
  sameTime,
  type Layer,
  type Pose,
} from './splice-motion';
import type { Shot } from './splice-project';

type Frame = { item: Shot; local: number };

export function MotionOverlay({ item, local }: Frame) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = ref.current?.getContext('2d');
    if (!c) return;
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    drawMotion(c, item, local);
  }, [item, local]);
  return (
    <canvas
      width={1280}
      height={720}
      ref={ref}
      aria-label={item.title || 'Motion graphics'}
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
    />
  );
}

const style = `
.sp .sm-panel { display:grid; gap:10px; min-width:0; grid-template-columns:minmax(0,1fr) }
.sp .sm-panel label { margin:0 }
.sp .sm-panel select { width:100%; padding:8px 4px; background:var(--nf-well); border:1px solid var(--nf-line); border-radius:var(--radius-sm); }
.sp .sm-panel .nf-group { flex-wrap:wrap }
.sp .sm-panel .qf-btn { flex:1; padding:0 5px; font-size:12px; }
.sp .sm-panel .sm-add { display:grid; grid-template-columns:1fr 1fr; gap:3px }
.sp .sm-panel .sm-add button { background:var(--nf-well) }
.sp .sm-panel .sm-add button:hover { background:var(--qf-selected) }
.sp .sm-panel input[type=color] { padding:0; background:none; border:none; height:32px; margin:0; cursor:pointer }
.sp .sm-panel .sm-label { display:flex; align-items:center; justify-content:space-between; gap:10px }
.sp .sm-label input[type=color] { width:48px }
.sp .sm-panel summary { cursor:pointer; font-weight:600; padding-block:8px }
.sp .sm-panel details { border-top:1px solid var(--nf-line) }
.sp .sm-panel [role=radio] { flex-basis:40%!important; min-width:0!important; padding:6px!important; justify-content:center }
.sp .sm-panel [role=radio] > div { color:inherit; font-size:12px }
.sp .sm-panel [role=radio][aria-checked=true] { background:var(--qf-selected); color:var(--accent); box-shadow:inset 0 0 0 1px var(--accent) }
.sp .sm-panel .sm-rule { position:relative; background:var(--nf-well); margin-top:6px; height:10px }
.sp .sm-panel .sm-rule i { display:block; position:absolute; height:6px; width:6px; top:2px; background:var(--accent); transform:translateX(-50%) rotate(45deg) }
`;

type Props = Frame & {
  update: (patch: Partial<Shot>) => void;
  seek: (local: number) => void;
  disabled?: boolean;
};

const channels = [
  ['x', 'Position X', 0, 100, '%'],
  ['y', 'Position Y', 0, 100, '%'],
  ['scale', 'Scale', 0, 300, '%'],
  ['rotation', 'Rotation', -360, 360, '°'],
  ['opacity', 'Opacity', 0, 100, '%'],
  ['glow', 'Glow', 0, 60, ' px'],
  ['reveal', 'Reveal mask', 0, 100, '%'],
] as const;

export function MotionPanel({ item, local, seek, update, disabled = false }: Props) {
  const stack = layers(item);
  const [selected, select] = useState(0);
  const index = Math.min(selected, stack.length - 1);
  const current = stack[index]!;
  const last = Math.max(item.start, item.end - 0.001);
  const at = Math.min(last, Math.max(item.start, local));
  const pose = evaluate(current, at);
  const visible = current.keys.filter((k) => k.at >= item.start && k.at < item.end);
  const here = current.keys.find((k) => sameTime(k.at, at));
  const prev = visible.filter((k) => k.at < at && k !== here).at(-1);
  const next = visible.find((k) => k.at > at && k !== here);

  function patch(change: Partial<Layer>) {
    update({ motion: stack.map((l, i) => (i === index ? { ...l, ...change } : l)) });
  }
  function transform(change: Partial<Pose>) {
    const edited = { ...pose, ...change };
    patch(current.keys.length ? { keys: keyAt(current, at, edited) } : { base: edited });
  }
  function move(delta: number) {
    const motion = stack.slice();
    motion.splice(index, 1);
    motion.splice(index + delta, 0, current);
    select(index + delta);
    update({ motion });
  }
  function toggleKey() {
    const keys = here ? current.keys.filter((k) => k !== here) : keyAt(current, at, pose);
    patch(keys.length ? { keys } : { keys, base: pose });
  }

  return (
    <div className="sm-panel">
      <style>{style}</style>
      <select aria-label="Motion layer" value={index} onChange={(e) => select(Number(e.currentTarget.value))}>
        {stack
          .map((l, i) => (
            <option key={i} value={i}>
              {i + 1} · {l.kind}
              {l.hidden ? ' (hidden)' : ''}
            </option>
          ))
          .reverse()}
      </select>
      <div className="nf-group">
        <Button label="Move layer back" disabled={!index} onPress={() => move(-1)}>
          Back
        </Button>
        <Button label="Move layer forward" disabled={index === stack.length - 1} onPress={() => move(1)}>
          Front
        </Button>
        <Button
          label={current.hidden ? 'Show layer' : 'Hide layer'}
          onPress={() => patch({ hidden: !current.hidden })}
        >
          {current.hidden ? 'Show' : 'Hide'}
        </Button>
        <Button
          label="Remove layer"
          disabled={current.kind === 'Title'}
          onPress={() => {
            select(Math.max(0, index - 1));
            update({ motion: stack.filter((l) => l !== current) });
          }}
        >
          Delete
        </Button>
      </div>
      {(current.kind === 'Title' || current.kind === 'Text') && (
        <label>
          {current.kind}
          <input
            type="text"
            maxLength={current.kind === 'Title' ? 19 : 80}
            value={current.kind === 'Title' ? item.title : current.text}
            onChange={(e) =>
              current.kind === 'Title'
                ? update({ title: e.currentTarget.value })
                : patch({ text: e.currentTarget.value })
            }
          />
        </label>
      )}
      <label className="sm-label">
        Layer color
        <input type="color" value={current.color} onChange={(e) => patch({ color: e.currentTarget.value })} />
      </label>
      <div className="sm-add">
        {(['Text', 'Bar', 'Disc', 'Particles'] as const).map((kind) => (
          <Button
            key={kind}
            label={'Add ' + kind.toLowerCase() + ' layer'}
            disabled={stack.length >= 12}
            onPress={() => {
              select(stack.length);
              update({ motion: [...stack, layer(kind)] });
            }}
          >
            + {kind}
          </Button>
        ))}
      </div>
      {!current.keys.length && (
        <details>
          <summary>Entrance animation</summary>
          <div className="sm-add">
            {(['Rise', 'Dissolve', 'Spin', 'Pop'] as const).map((kind) => (
              <Button
                key={kind}
                label={kind + ' entrance'}
                onPress={() => {
                  patch({ keys: entrance(kind, pose, item.start, item.end) });
                  seek(item.start + Math.min(0.5, (item.end - item.start) / 2));
                }}
              >
                {kind}
              </Button>
            ))}
          </div>
        </details>
      )}
      <label>
        Keyframes · {visible.length}
        <output>{(at - item.start).toFixed(3)} s</output>
        <input
          aria-label="Motion playhead"
          type="range"
          min={item.start}
          max={last}
          step="any"
          value={at}
          onChange={(e) => seek(Number(e.currentTarget.value))}
        />
      </label>
      <div className="sm-rule" aria-hidden="true">
        {visible.map((k) => (
          <i key={k.at} style={{ left: ((k.at - item.start) / (item.end - item.start)) * 100 + '%' }} />
        ))}
      </div>
      <div className="nf-group">
        <Button
          label="Previous keyframe"
          icon="chevronLeft"
          disabled={!prev}
          onPress={() => prev && seek(prev.at)}
        />
        <Button label={here ? 'Remove keyframe' : 'Add keyframe'} pressed={!!here} onPress={toggleKey}>
          {here ? '◆ Remove' : '◇ Add key'}
        </Button>
        <Button
          label="Next keyframe"
          icon="chevronRight"
          disabled={!next}
          onPress={() => next && seek(next.at)}
        />
      </div>
      {here && (
        <label>
          Key time<output>{(here.at - item.start).toFixed(3)} s</output>
          <input
            aria-label="Key time"
            type="range"
            min={prev ? prev.at + 0.000001 : item.start}
            max={next ? next.at - 0.000001 : last}
            step="any"
            value={here.at}
            onChange={(e) => {
              const target = Number(e.currentTarget.value);
              patch({ keys: current.keys.map((key) => (key === here ? { ...key, at: target } : key)) });
              seek(target);
            }}
          />
        </label>
      )}
      <small>
        {current.keys.length ? 'Transform edits set a key at the playhead.' : 'Add a key to start animating.'}
      </small>
      {channels.map(([key, name, min, max, unit]) => (
        <label key={key}>
          {name}
          <output>
            {Math.round(pose[key])}
            {unit}
          </output>
          <input
            type="range"
            aria-label={name}
            min={min}
            max={max}
            value={pose[key]}
            onChange={(e) => transform({ [key]: Number(e.currentTarget.value) })}
          />
        </label>
      ))}
      <details>
        <summary>Timing · {current.easing.label}</summary>
        <EasingPresetGallery
          scope={'splice-layer-' + index}
          supported={['linear', 'hold', 'bezier', 'spring']}
          selectedId={current.easing.id}
          disabled={disabled}
          onSelect={(easing) => patch({ easing })}
        />
      </details>
      <Button
        label="Clear animation"
        disabled={!current.keys.length}
        onPress={() => patch({ keys: [], base: pose })}
      >
        Keep current pose
      </Button>
    </div>
  );
}
