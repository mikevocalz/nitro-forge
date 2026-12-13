import { useEffect, useRef, useState } from 'react';
import { hsvToRgb, parseHexColor, rgbaToHex, rgbToHsv, type HsvColor } from '@nitro-forge/editor-controls/color';
import { readChannels, writeChannel } from '@nitro-forge/editor-controls/color/channel-fields';
import { SVColorField } from '@nitro-forge/editor-controls/color/SVColorField';
import { ColorWheel } from '@nitro-forge/editor-controls/color/ColorWheel';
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
  const editable = d.paintFill && d.canEdit && d.selected?.kind !== 'image';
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
