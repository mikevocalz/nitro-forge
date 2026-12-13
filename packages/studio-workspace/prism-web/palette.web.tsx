import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { hsvToRgb, parseHexColor, rgbaToHex, rgbToHsv, type HsvColor } from '@nitro-forge/editor-controls/color';
import { readChannels, writeChannel } from '@nitro-forge/editor-controls/color/channel-fields';
import { pointToHsv } from '@nitro-forge/editor-controls/color/fieldGeometry';
import { toPolar, fromPolar } from '@nitro-forge/editor-controls/color/wheel-geometry';
import type { Layer } from '../../prism/embedding/model';
import { Btn, Field, Tabs } from './controls.web';
import type { Desk } from './desk.web';

const panels = ['Color', 'Swatches', 'Adjust'] as const;
const hex = (c: HsvColor) => rgbaToHex(hsvToRgb(c), false).toLowerCase();

// A drag previews through the canvas renderer. Only its release enters history.
function preview(d: Desk, props?: Partial<Layer>) {
  if (!props && !d.preview) return;
  d.preview = props && d.selected ? { id: d.selected.id, props } : undefined;
  d.refresh();
}

function HexField({ d, color }: { d: Desk; color: string }) {
  const display = color.slice(1).toUpperCase();
  const [draft, setDraft] = useState(display);
  useEffect(() => setDraft(display), [display]);
  return (
    <label className="ps-field ps-hex rounded-sm">
      #
      <input
        aria-label="Hex color"
        title="Hex color"
        autoComplete="off"
        spellCheck={false}
        value={draft}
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
          setDraft(display);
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
  const pointer = useRef<number | undefined>(undefined);
  // Save the exact picked hue, even on the gray edge of the SV field.
  const value = drag ?? (hex(held) === fill ? held : rgbToHsv(parseHexColor(fill), held.h));
  const color = hex(value);
  const channels = readChannels(value, 'rgb');
  const marker = fromPolar(value.h, 45, { width: 100, height: 100 });
  const editable = d.paintFill && d.canEdit && d.selected?.kind !== 'image';
  function commit(c: HsvColor) {
    setHeld(c);
    const next = hex(c);
    if (next !== fill || (editable && d.selected?.fill === 'none')) d.setFill(next);
  }
  function cancel() {
    pointer.current = undefined;
    setDrag(undefined);
    preview(d);
  }
  function pick(e: PointerEvent<HTMLDivElement>) {
    const start = e.type === 'pointerdown';
    if (start && pointer.current === undefined && e.button === 0) {
      pointer.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (pointer.current !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const p = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const next = e.currentTarget.dataset.sv ? pointToHsv(p, rect, value) : { ...value, h: toPolar(p, rect).angle };
    if (e.type === 'pointerup') {
      cancel();
      commit(next);
    } else {
      setDrag(next);
      if (editable) preview(d, { fill: hex(next) });
    }
  }
  const gesture = {
    onPointerDown: pick,
    onPointerMove: pick,
    onPointerUp: pick,
    onPointerCancel: (e: PointerEvent) => {
      if (pointer.current === e.pointerId) cancel();
    },
    onLostPointerCapture: (e: PointerEvent) => {
      if (pointer.current === e.pointerId) cancel();
    },
  };
  return (
    <div className="ps-color-picker">
      <div className="ps-wheel">
        <div {...gesture} className="ps-hue" title="Hue">
          <input
            aria-label="Hue"
            type="range"
            min={0}
            max={359}
            value={Math.round(value.h) % 360}
            onChange={(e) => commit({ ...value, h: e.currentTarget.valueAsNumber })}
          />
          <i style={{ left: marker.x + '%', top: marker.y + '%' }} />
        </div>
        <div
          {...gesture}
          className="ps-sv"
          data-sv="true"
          title="Saturation and brightness"
          style={{ backgroundColor: hex({ ...value, s: 1, v: 1 }) }}
        >
          <input
            aria-label="Color saturation"
            type="range"
            value={Math.round(value.s * 100)}
            onChange={(e) => commit({ ...value, s: e.currentTarget.valueAsNumber / 100 })}
          />
          <input
            aria-label="Color brightness"
            type="range"
            value={Math.round(value.v * 100)}
            onChange={(e) => commit({ ...value, v: e.currentTarget.valueAsNumber / 100 })}
          />
          <i style={{ left: value.s * 100 + '%', top: (1 - value.v) * 100 + '%' }} />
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
      if (l.kind === 'image') continue;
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
const adjustments = ['brightness', 'contrast', 'saturation', 'blur'] as const;

function Adjust({ d }: { d: Desk }) {
  const item = d.selected;
  const sliding = useRef(false);
  if (!item) return <div className="ps-no-layer">Select a layer to adjust its appearance.</div>;
  const disabled = item.locked;
  const changed = Object.entries(neutral).some(
    ([key, value]) => (item[key as keyof typeof neutral] ?? value) !== value
  );
  const active = d.preview?.id === item.id ? d.preview.props : {};
  return (
    <div className="ps-adjust">
      {adjustments.map((name) => {
        const label = name[0]!.toUpperCase() + name.slice(1);
        const current = item[name] ?? neutral[name];
        const value = active[name] ?? current;
        const unit = name === 'blur' ? 'px' : '%';
        const max = Math.max(name === 'blur' ? 50 : 200, current);
        const commit = (n: number) => {
          preview(d);
          if (current !== n) d.patch(label, { [name]: n });
        };
        return (
          <label key={name}>
            {label}
            <input
              type="range"
              aria-label={label}
              disabled={disabled}
              min={0}
              max={max}
              style={{
                backgroundImage:
                  'linear-gradient(to right, var(--accent) ' + (100 * value) / max + '%, var(--well) 0)',
              }}
              step={name === 'blur' ? 0.5 : 1}
              value={value}
              aria-valuetext={value + unit}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                sliding.current = true;
              }}
              onChange={(e) => {
                const n = e.currentTarget.valueAsNumber;
                if (sliding.current) preview(d, { [name]: n });
                else commit(n);
              }}
              onPointerUp={(e) => {
                if (sliding.current) commit(e.currentTarget.valueAsNumber);
                sliding.current = false;
              }}
              onLostPointerCapture={() => {
                sliding.current = false;
                preview(d);
              }}
            />
            <output>
              {Math.round(value * 10) / 10}
              {unit}
            </output>
          </label>
        );
      })}
      <div className="ps-adjust-actions">
        <Btn
          active={!!item.grayscale}
          label="Grayscale"
          disabled={disabled}
          onClick={() => d.patch('Grayscale', { grayscale: !item.grayscale })}
        >
          Grayscale
        </Btn>
        <Btn
          active={!!item.invert}
          label="Invert"
          disabled={disabled}
          onClick={() => d.patch('Invert', { invert: !item.invert })}
        >
          Invert
        </Btn>
        <Btn
          label="Reset adjustments"
          disabled={disabled || !changed}
          onClick={() => d.patch('Reset adjustments', neutral)}
        >
          Reset
        </Btn>
      </div>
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
      <div className="ps-color-body" key={session}>
        {d.palette === 'Color' ? (
          <Picker d={d} />
        ) : d.palette === 'Swatches' ? (
          <Swatches d={d} />
        ) : (
          <Adjust d={d} />
        )}
      </div>
    </section>
  );
}
