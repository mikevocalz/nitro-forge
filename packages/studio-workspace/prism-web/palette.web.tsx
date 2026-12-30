import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { hsvToRgb, parseHexColor, rgbaToHex, rgbToHsv, type HsvColor } from '@nitro-forge/editor-controls/color';
import { readChannels, writeChannel } from '@nitro-forge/editor-controls/color/channel-fields';
import { SVColorField } from '@nitro-forge/editor-controls/color/SVColorField';
import { ColorWheel } from '@nitro-forge/editor-controls/color/ColorWheel';
import { adjustments, curveStops, setting, toneCurve, type AdjustType } from '../../prism/embedding/adjust';
import type { Layer } from '../../prism/embedding/model';
import { Btn, Field, Tabs } from './controls.web';
import type { Desk } from './desk.web';

const panels = ['Color', 'Swatches', 'Adjust', 'Effects'] as const;
const hex = (c: HsvColor) => rgbaToHex(hsvToRgb(c), false).toLowerCase();

// A drag previews through the canvas renderer. Only its release enters history.
function preview(d: Desk, props?: Partial<Layer>) {
  if (!props && !d.preview) return;
  d.preview = props && d.selected ? { id: d.selected.id, props } : undefined;
  d.refresh();
}

function HexField({ d, color }: { d: Desk; color: string }) {
  const display = color.slice(1).toUpperCase();
  // Only typed text is local. Undo and picker gestures update the field in the same render.
  const [draft, setDraft] = useState<string>();
  return (
    <label className="ps-field ps-hex rounded-sm">
      #
      <input
        aria-label="Hex color"
        title="Hex color"
        autoComplete="off"
        spellCheck={false}
        value={draft ?? display}
        onChange={(e) => setDraft(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            e.currentTarget.value = display;
            e.currentTarget.blur();
          }
        }}
        onBlur={(e) => {
          const value = e.currentTarget.value.trim();
          setDraft(undefined);
          if (!/^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) {
            d.tell('Use three or six hex digits, such as #FF6040.');
            return;
          }
          const next = rgbaToHex(parseHexColor(value), false).toLowerCase();
          if (next !== color) d.setFill(next);
        }}
      />
    </label>
  );
}

function Picker({ d }: { d: Desk }) {
  const fill = d.fill.toLowerCase();
  const [held, setHeld] = useState(() => rgbToHsv(parseHexColor(fill)));
  const [drag, setDrag] = useState<HsvColor>();
  // Save the exact picked hue, even on the gray edge of the SV field.
  const current = hex(held) === fill ? held : rgbToHsv(parseHexColor(fill), held.h);
  const value = drag ?? current;
  const color = hex(value);
  const channels = readChannels(value, 'rgb');
  const editable = d.paintFill && d.canEdit && !['image', 'adjust'].includes(d.selected?.kind ?? '');
  function commit(c: HsvColor) {
    setDrag(undefined);
    preview(d);
    setHeld(c);
    const next = hex(c);
    if (next !== fill || (editable && d.selected?.fill === 'none')) d.setFill(next);
  }
  function onPreview(next: HsvColor) {
    const reset = next.h === current.h && next.s === current.s && next.v === current.v;
    setDrag(reset ? undefined : next);
    if (editable) preview(d, reset ? undefined : { fill: hex(next) });
  }
  return (
    <div className="ps-color-picker">
      <div className="ps-wheel">
        <div className="ps-hue">
          <ColorWheel unstyled value={current} maxSize={152} onPreview={onPreview} onCommit={commit} />
        </div>
        <div className="ps-sv">
          <SVColorField
            unstyled
            value={{ ...current, h: value.h }}
            height={114}
            onPreview={onPreview}
            onCommit={commit}
          />
        </div>
      </div>
      <div className="ps-channels">
        <div className="ps-ink">
          <span style={{ backgroundColor: color }} title={color.toUpperCase()} />
          <Btn
            icon="dropper"
            label="Sample canvas color"
            title="Eyedropper (I)"
            active={d.tool === 'dropper'}
            onClick={() => d.setTool(d.tool === 'dropper' ? 'move' : 'dropper')}
          />
        </div>
        {([0, 1, 2] as const).map((i) => (
          <Field
            key={i}
            label={['R', 'G', 'B'][i]!}
            min={0}
            max={255}
            value={channels[i]}
            onChange={(n) => commit(writeChannel(value, 'rgb', i, Math.round(n)))}
          />
        ))}
        <HexField d={d} color={color} />
      </div>
    </div>
  );
}

const defaults = [
  '#ffffff',
  '#e0e1eb',
  '#adb2c0',
  '#818698',
  '#626778',
  '#444855',
  '#2c3039',
  '#1a1c22',
  '#000000',
  '#ff435d',
  '#ff8639',
  '#ffd645',
  '#96df49',
  '#1acb93',
  '#16c7f5',
  '#397bff',
  '#8b56ff',
  '#ed51b6',
  '#951d39',
  '#ab4218',
  '#99731b',
  '#43862b',
  '#00806f',
  '#08769c',
  '#244db4',
  '#522eaa',
  '#8a2379',
];

function Swatches({ d }: { d: Desk }) {
  const colors = new Set<string>();
  const add = (color?: string) => {
    if (color && color !== 'none') colors.add(color.toLowerCase());
  };
  for (const page of d.all) {
    add(page.background);
    for (const l of page.layers) {
      for (const effect of Object.values(l.effects ?? {})) add(effect?.color);
      if (l.kind === 'image' || (l.kind === 'adjust' && l.adjust?.type !== 'gradientMap')) continue;
      add(l.fill);
      add(l.gradient?.end);
      if (l.strokeWidth) add(l.stroke);
    }
  }
  const fill = d.fill.toLowerCase();
  const row = (title: string, items: string[]) => (
    <section aria-label={title}>
      <strong>{title}</strong>
      <div className="ps-swatches">
        {items.map((c) => (
          <Btn
            key={c}
            label={'Use ' + c.toUpperCase()}
            active={fill === c}
            onClick={() => {
              if (fill !== c || d.selected?.fill === 'none') d.setFill(c);
            }}
          >
            <span style={{ backgroundColor: c }} />
          </Btn>
        ))}
      </div>
    </section>
  );
  return (
    <div className="ps-swatch-list">
      {!!colors.size && row('Document colors', [...colors])}
      {row('Essentials', defaults)}
    </div>
  );
}

const neutral = { brightness: 100, contrast: 100, saturation: 100, blur: 0, grayscale: false, invert: false };
const basics = ['brightness', 'contrast', 'saturation', 'blur'] as const;

/** Previews while it is dragged. Only the release enters history. */
function Slider({ d, label, min = 0, max, step = 1, value, unit = '', disabled, props }: {
  d: Desk;
  label: string;
  min?: number;
  max: number;
  step?: number;
  value: number;
  unit?: string;
  disabled?: boolean | undefined;
  props: (n: number) => Partial<Layer>;
}) {
  const sliding = useRef(false);
  const [held, setHeld] = useState<number>();
  const shown = held ?? value;
  const commit = (n: number) => {
    setHeld(undefined);
    preview(d);
    if (n !== value) d.patch(label, props(n));
  };
  const at = (n: number) => (100 * (n - min)) / (max - min);
  // Fill from zero, so a two-way setting reads as more or less.
  const zero = at(Math.min(max, Math.max(min, 0)));
  const [low, high] = [Math.min(zero, at(shown)), Math.max(zero, at(shown))];
  return (
    <label>
      {label}
      <input
        type="range"
        aria-label={label}
        disabled={disabled}
        min={min}
        max={max}
        step={step}
        value={shown}
        style={{
          backgroundImage: `linear-gradient(to right, var(--well) ${low}%, var(--accent) ${low}% ${high}%, var(--well) ${high}%)`,
        }}
        aria-valuetext={shown + unit}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          sliding.current = true;
        }}
        onChange={(e) => {
          const n = e.currentTarget.valueAsNumber;
          if (!sliding.current) return commit(n);
          setHeld(n);
          preview(d, props(n));
        }}
        onPointerUp={(e) => {
          if (sliding.current) commit(e.currentTarget.valueAsNumber);
          sliding.current = false;
        }}
        onLostPointerCapture={() => {
          sliding.current = false;
          setHeld(undefined);
          preview(d);
        }}
      />
      <output>
        {step < 1 ? Math.round(shown * 100) / 100 : Math.round(shown)}
        {unit}
      </output>
    </label>
  );
}
function Swatch({ label, value, set, disabled }: { label: string; value: string; set: (color: string) => void; disabled?: boolean }) {
  return (
    <label className="ps-ink-row">
      {label}
      <input type="color" aria-label={label} value={value} disabled={disabled} onChange={(e) => set(e.currentTarget.value)} />
    </label>
  );
}

/** Five stops, each dragged up or down. The sliders beneath do the same by keyboard. */
function Curve({ d, item }: { d: Desk; item: Layer }) {
  const settings = adjustments.curves.settings;
  const values = (d.preview?.id === item.id && d.preview.props.adjust) || item.adjust!;
  const heights = settings.map((s) => setting(values, s));
  const [held, hold] = useState(-1);
  const tone = toneCurve(heights);
  const line = Array.from({ length: 65 }, (_, i) => `${i * 4},${255 - Math.min(255, Math.max(0, tone(Math.min(255, i * 4))))}`);
  const move = (e: ReactPointerEvent<SVGSVGElement>, i: number) => {
    const box = e.currentTarget.getBoundingClientRect();
    const height = Math.round(Math.min(255, Math.max(0, 255 * (1 - (e.clientY - box.top) / box.height))));
    return { adjust: { type: 'curves' as const, values: { ...values.values, ['p' + i]: height } } };
  };
  return (
    <svg
      className="ps-curve"
      viewBox="0 0 255 255"
      preserveAspectRatio="none"
      aria-hidden="true"
      onPointerDown={(e) => {
        if (item.locked || e.button !== 0) return;
        const box = e.currentTarget.getBoundingClientRect();
        const i = Math.round(((e.clientX - box.left) / box.width) * 4);
        e.currentTarget.setPointerCapture(e.pointerId);
        hold(i);
        preview(d, move(e, i));
      }}
      onPointerMove={(e) => {
        if (held >= 0) preview(d, move(e, held));
      }}
      onPointerUp={(e) => {
        if (held < 0) return;
        const next = move(e, held);
        hold(-1);
        preview(d);
        d.patch('Curves', next);
      }}
      onLostPointerCapture={() => {
        hold(-1);
        preview(d);
      }}
    >
      <path d="M0 63.75H255M0 127.5H255M0 191.25H255M63.75 0V255M127.5 0V255M191.25 0V255M0 255 255 0" />
      <polyline points={line.join(' ')} />
      {heights.map((h, i) => (
        <path key={i} className="ps-knob" data-held={i === held} d={`M${curveStops[i]} ${255 - h}h0`} />
      ))}
    </svg>
  );
}

function AdjustmentLayer({ d, item }: { d: Desk; item: Layer }) {
  const a = item.adjust!;
  const { settings } = adjustments[a.type];
  const changed = Object.keys(a.values).length > 0;
  return (
    <div className="ps-adjust ps-adjust-list">
      {a.type === 'curves' && <Curve d={d} item={item} />}
      {settings.map((s) => (
        <Slider
          key={item.id + s.key}
          d={d}
          label={s.label}
          min={s.min}
          max={s.max}
          step={s.step}
          value={setting(a, s)}
          disabled={item.locked}
          props={(n) => ({ adjust: { type: a.type, values: { ...a.values, [s.key]: n } } })}
        />
      ))}
      {a.type === 'gradientMap' && (
        <>
          <Swatch label="Dark areas" value={item.fill} disabled={item.locked} set={(fill) => d.patch('Gradient map color', { fill })} />
          <Swatch
            label="Light areas"
            value={item.gradient?.end ?? '#ffffff'}
            disabled={item.locked}
            set={(end) => d.patch('Gradient map color', { gradient: { end, angle: 0 } })}
          />
        </>
      )}
      <div className="ps-adjust-actions">
        <Btn
          label={item.clip ? 'Change everything below' : 'Change only the layer below'}
          active={!!item.clip}
          disabled={!d.canClip}
          onClick={() => d.toggleClip()}
        >
          Only layer below
        </Btn>
        <Btn
          label="Reset adjustment"
          disabled={item.locked || !changed}
          onClick={() => d.patch('Reset adjustment', { adjust: { type: a.type, values: {} } })}
        >
          Reset
        </Btn>
      </div>
    </div>
  );
}

function Adjust({ d }: { d: Desk }) {
  const item = d.selected;
  if (item?.kind === 'adjust') return <AdjustmentLayer d={d} item={item} />;
  const changed =
    item && Object.entries(neutral).some(([key, value]) => (item[key as keyof typeof neutral] ?? value) !== value);
  return (
    <div className="ps-adjust ps-adjust-list">
      <Btn label="Browse adjustment presets" icon="effects" onClick={() => d.drawer !== 'Presets' && d.toggleDrawer('Presets')}>
        Browse presets
      </Btn>
      <strong>{d.area ? 'Adjust the selected area' : 'Add an adjustment layer'}</strong>
      <div className="ps-adjust-kinds">
        {(Object.keys(adjustments) as AdjustType[]).map((type) => (
          <Btn key={type} label={'Add ' + adjustments[type].label} onClick={() => d.adjust(type)}>
            {adjustments[type].label}
          </Btn>
        ))}
      </div>
      {item && (
        <>
          <strong>This layer only</strong>
          {basics.map((name) => (
            <Slider
              key={item.id + name}
              d={d}
              label={name[0]!.toUpperCase() + name.slice(1)}
              max={Math.max(name === 'blur' ? 50 : 200, item[name] ?? 0)}
              step={name === 'blur' ? 0.5 : 1}
              unit={name === 'blur' ? 'px' : '%'}
              value={item[name] ?? neutral[name]}
              disabled={item.locked}
              props={(n) => ({ [name]: n })}
            />
          ))}
          <div className="ps-adjust-actions">
            <Btn active={!!item.grayscale} label="Grayscale" disabled={item.locked} onClick={() => d.patch('Grayscale', { grayscale: !item.grayscale })}>
              Grayscale
            </Btn>
            <Btn active={!!item.invert} label="Invert" disabled={item.locked} onClick={() => d.patch('Invert', { invert: !item.invert })}>
              Invert
            </Btn>
            <Btn label="Reset adjustments" disabled={item.locked || !changed} onClick={() => d.patch('Reset adjustments', neutral)}>
              Reset
            </Btn>
          </div>
        </>
      )}
    </div>
  );
}

const starting = {
  shadow: { color: '#000000', opacity: 0.45, x: 0, y: 12, blur: 18 },
  glow: { color: '#ffd645', opacity: 0.8, blur: 24 },
  outline: { color: '#ffffff', opacity: 1, width: 6 },
};
const effectSettings = {
  shadow: [['x', 'Across', -200, 200], ['y', 'Down', -200, 200], ['blur', 'Blur', 0, 200]],
  glow: [['blur', 'Size', 0, 200]],
  outline: [['width', 'Width', 0, 100]],
} as const;
const effectNames = { shadow: 'Shadow', glow: 'Outer glow', outline: 'Outline' } as const;

function LayerEffects({ d }: { d: Desk }) {
  const item = d.selected;
  if (!item || item.kind === 'adjust') return <div className="ps-no-layer">Select a layer to give it a shadow, glow or outline.</div>;
  const held = item.effects ?? {};
  return (
    <div className="ps-adjust ps-adjust-list">
      {(Object.keys(starting) as (keyof typeof starting)[]).map((kind) => {
        const on = held[kind] as Record<string, number | string> | undefined;
        const name = effectNames[kind];
        const next = (value: object | undefined): Partial<Layer> => {
          const { [kind]: _, ...rest } = held;
          return { effects: value ? { ...rest, [kind]: value } : rest };
        };
        return (
          <section key={kind} aria-label={name}>
            <label className="ps-toggle">
              <input
                type="checkbox"
                checked={!!on}
                disabled={item.locked}
                onChange={() => d.patch((on ? 'Remove ' : 'Add ') + name.toLowerCase(), next(on ? undefined : starting[kind]))}
              />
              {name}
            </label>
            {on && (
              <>
                <Swatch label={name + ' color'} value={String(on.color)} disabled={item.locked} set={(color) => d.patch(name + ' color', next({ ...on, color }))} />
                {effectSettings[kind].map(([key, label, min, max]) => (
                  <Slider
                    key={item.id + key}
                    d={d}
                    label={label}
                    min={min}
                    max={max}
                    unit="px"
                    value={Number(on[key])}
                    disabled={item.locked}
                    props={(n) => next({ ...on, [key]: n })}
                  />
                ))}
                <Slider
                  d={d}
                  label="Opacity"
                  max={100}
                  unit="%"
                  value={Math.round(Number(on.opacity) * 100)}
                  disabled={item.locked}
                  props={(n) => next({ ...on, opacity: n / 100 })}
                />
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function Palette({ d }: { d: Desk }) {
  const session = [d.palette, d.studio, d.pageId, d.selected?.id].join('/');
  useEffect(() => () => preview(d), [d, session]);
  return (
    <section className="ps-palette">
      <Tabs
        label="Color and adjustments"
        items={panels}
        current={d.palette}
        change={(panel) => {
          d.palette = panel;
          d.refresh();
        }}
      />
      <div className="ps-color-body" data-tall={d.palette === 'Adjust' || d.palette === 'Effects'} key={session}>
        {d.palette === 'Color' ? (
          <Picker d={d} />
        ) : d.palette === 'Swatches' ? (
          <Swatches d={d} />
        ) : d.palette === 'Effects' ? (
          <LayerEffects d={d} />
        ) : (
          <Adjust d={d} />
        )}
      </div>
    </section>
  );
}
