import { useEffect, useRef } from 'react';
import { normalizePath } from '../../prism/embedding/vector.web';
import { Btn, Field, Glyph, Menu } from './controls.web';
import { Desk, hint, keys, tools } from './desk.web';
import { BrushTools, SelectionTools, StrokeTools } from './drawers.web';

const painting = (d: Desk) => ['brush', 'clone', 'eraser'].includes(d.tool);

/** Tablet only: brush size and opacity under the free hand, with undo and redo beneath. */
export function BrushSliders({ d }: { d: Desk }) {
  if (!painting(d)) return null;
  const slider = (label: string, reading: string, value: number, set: (v: number) => void) => (
    <label>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={reading}
        min={0}
        max={100}
        step={0.5}
        value={value}
        onChange={(e) => {
          set(e.currentTarget.valueAsNumber);
          d.refresh();
        }}
      />
      <output>{reading}</output>
    </label>
  );
  // The square gives small brushes most of the travel.
  return (
    <div className="ps-sliders" role="group" aria-label="Brush">
      {slider('Brush size', Math.round(d.size) + ' px', Math.sqrt((d.size - 1) / 511) * 100, (v) => {
        d.size = 1 + (v / 100) ** 2 * 511;
      })}
      {slider('Brush opacity', Math.round(d.opacity * 100) + '%', d.opacity * 100, (v) => {
        d.opacity = Math.max(1, v) / 100;
      })}
    </div>
  );
}

export function Rail({ d }: { d: Desk }) {
  return (
    <div className="ps-rail" role="toolbar" aria-label="Tools" aria-orientation="vertical">
      {tools[d.studio].map((t) => (
        <Btn
          key={t}
          icon={t}
          label={hint[t]}
          title={hint[t] + (keys[t] ? '  (' + keys[t] + ')' : '')}
          className={['pen', 'rect', 'text', 'hand', 'brush'].includes(t) ? 'ps-split' : ''}
          active={d.tool === t}
          onClick={() => d.setTool(t)}
        />
      ))}
      <Btn label="Place image or vector" icon="image" onClick={() => d.pick(true)} />
      <Btn
        label="Color panel"
        className="ps-colors"
        onClick={() => {
          d.dock = !d.tablet || !d.dock || d.sheet !== 'color';
          d.sheet = 'color';
          d.palette = 'Color';
          d.refresh();
        }}
      >
        <i className="rounded-sm" style={{ background: d.stroke }} />
        <i className="rounded-sm" style={{ background: d.fill }} />
      </Btn>
    </div>
  );
}
export function align(d: Desk, side: string) {
  const items = d.chosen.filter((l) => !l.locked);
  const a = items.length > 1 ? Math.min(...items.map((l) => l.x)) : 0;
  const b = items.length > 1 ? Math.max(...items.map((l) => l.x + l.width)) : d.page.width;
  d.layersTo(
    'Align ' + side,
    d.layers.map((l) =>
      !items.includes(l)
        ? l
        : { ...l, x: side === 'left' ? a : side === 'right' ? b - l.width : (a + b - l.width) / 2 }
    )
  );
}
export function deleteNode(d: Desk) {
  const l = d.selected;
  if (!l?.nodes || !d.canEdit || d.node < 0 || l.nodes.length <= 2) return;
  const nodes = l.nodes.filter((_, i) => i !== d.node);
  if (l.nodes[d.node]?.close) nodes[nodes.length - 1] = { ...nodes.at(-1)!, close: true };
  d.node = -1;
  d.patch('Remove node', normalizePath({ ...l, nodes }));
}
const hintGeometry = {
  Add: 'Add: join the shapes',
  Subtract: 'Subtract: cut the front shapes out of the back one',
  Intersect: 'Intersect: keep where they all overlap',
  Exclude: 'Exclude: keep where they do not overlap',
};
export function Toolbar({ d }: { d: Desk }) {
  const l = d.selected,
    t = d.tool,
    paint = ['brush', 'clone', 'eraser', 'bucket'].includes(t),
    selecting = t === 'selection',
    brushing = t === 'brush' || t === 'eraser';
  const canVector = d.paintFill && l && l.kind !== 'image' && l.kind !== 'adjust' && d.canEdit;
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    el.current!.scrollLeft = 0;
  }, [d.studio, t, l?.kind]);
  const color = (title: string, value: string, set: (v: string) => void) => (
    <label className="ps-pick">
      {title}
      <input type="color" aria-label={title} value={value} onChange={(e) => set(e.currentTarget.value)} />
    </label>
  );
  return (
    <div className="ps-toolbar" ref={el} role="toolbar" aria-label="Tool options">
      <strong>
        <Glyph name={t} />
        {hint[t]}
      </strong>
      <i />
      {d.studio === 'layout' && (
        <>
          <Btn label="Add blank page" icon="plus" onClick={() => d.insertPage('blank')}>
            Page
          </Btn>
          <Btn label="Page setup" icon="page" onClick={() => d.show('Page setup')}>
            Page setup
          </Btn>
          <Btn label="Preflight" icon="check" onClick={() => d.show('Preflight')}>
            Preflight
          </Btn>
          <i />
        </>
      )}
      {t === 'pen' && (
        <>
          <Btn label="Finish curve" icon="path" onClick={() => d.finishPath(false)} disabled={d.points.length < 2}>
            Finish
          </Btn>
          <Btn label="Close curve" onClick={() => d.finishPath(true)} disabled={d.points.length < 3}>
            Close curve
          </Btn>
          <i />
        </>
      )}
      {t === 'node' && (
        <>
          <Btn
            label="Convert to curves"
            icon="path"
            onClick={() => d.convert()}
            disabled={!canVector || l.kind === 'text' || l.kind === 'path'}
          >
            Convert to curves
          </Btn>
          <Btn
            label="Delete node"
            icon="trash"
            onClick={() => deleteNode(d)}
            disabled={!d.canEdit || d.node < 0 || (l?.nodes?.length ?? 0) <= 2}
          >
            Delete node
          </Btn>
          <i />
        </>
      )}
      {selecting && <SelectionTools d={d} />}
      {brushing && <BrushTools d={d} />}
      {d.studio === 'pixel' && !selecting && !(d.tablet && brushing) && (
        <>
          <Btn label="Add pixel layer" icon="plus" onClick={() => d.blank()}>
            Pixel layer
          </Btn>
          {!paint && (
            <Btn label="Rasterize" onClick={() => d.rasterize()} disabled={!d.canEdit}>
              Rasterize
            </Btn>
          )}
          {!paint && (
            <Btn label="Adjustment presets" icon="effects" active={d.drawer === 'Presets'} onClick={() => d.toggleDrawer('Presets')}>
              Presets
            </Btn>
          )}
          {d.area && (
            <Btn label="Selection options" icon="selection" active={d.drawer === 'Selection'} onClick={() => d.toggleDrawer('Selection')}>
              Selection
            </Btn>
          )}
          {t === 'clone' && (
            <Btn
              label="Set new source"
              onClick={() => {
                d.clone = undefined;
                d.tell('Tap a new source point.');
              }}
            >
              Set source
            </Btn>
          )}
          <i />
        </>
      )}
      {t === 'pencil' && (
        <Field
          label="Size"
          value={d.size / 8}
          min={1}
          max={256}
          onChange={(v) => {
            d.size = v * 8;
            d.refresh();
          }}
        />
      )}
      {t !== 'eraser' && !selecting && !(d.tablet && brushing) && color(d.studio === 'pixel' ? 'Color' : 'Fill', d.fill, (v) => d.setFill(v))}
      {paint ? (
        t === 'bucket' ? (
          <>
            {d.bucketFill === 'Gradient' &&
              color('End', d.stroke, (v) => {
                d.stroke = v;
                d.refresh();
              })}
            <Menu
              label="Fill type"
              value={d.bucketFill}
              options={[
                ['Color', 'Color'],
                ['Gradient', 'Gradient'],
              ]}
              onChange={(v) => {
                d.bucketFill = v as Desk['bucketFill'];
                d.refresh();
              }}
            />
            {d.bucketFill === 'Color' && (
              <Field
                label="Tolerance"
                value={d.tolerance}
                min={0}
                max={255}
                onChange={(v) => {
                  d.tolerance = v;
                  d.refresh();
                }}
              />
            )}
          </>
        ) : (
          <>
            {!d.tablet && (
              <>
            <Field
              label="Size"
              value={d.size}
              min={1}
              max={2048}
              onChange={(v) => {
                d.size = v;
                d.refresh();
              }}
            />
            <Field
              label="Opacity %"
              value={100 * d.opacity}
              min={1}
              max={100}
              onChange={(v) => {
                d.opacity = v / 100;
                d.refresh();
              }}
            />
              </>
            )}
            <Field
              label="Hardness %"
              value={100 * d.hardness}
              min={0}
              max={100}
              onChange={(v) => {
                d.hardness = v / 100;
                d.refresh();
              }}
            />
            {t !== 'clone' && <StrokeTools d={d} />}
          </>
        )
      ) : (
        d.studio !== 'pixel' && (
          <>
            {!['pencil', 'line', 'pen'].includes(t) &&
              color('Stroke', canVector && l.stroke !== 'none' ? l.stroke : d.stroke, (v) => {
                d.stroke = v;
                if (canVector) d.patch('Stroke', { stroke: v, strokeWidth: l.strokeWidth || 2 });
                d.refresh();
              })}
            {t !== 'pencil' && (
              <Field
                label="Width"
                min={0}
                max={1000}
                value={canVector ? l.strokeWidth : t === 'line' || t === 'pen' ? d.lineWidth || 3 : d.lineWidth}
                onChange={(v) => {
                  d.lineWidth = v;
                  if (canVector)
                    d.patch('Stroke width', { stroke: l.stroke === 'none' ? d.stroke : l.stroke, strokeWidth: v });
                  d.refresh();
                }}
              />
            )}
            {canVector && (
              <Btn label="No fill" onClick={() => d.patch('Remove fill', { fill: 'none' })}>
                No fill
              </Btn>
            )}
            {canVector && (l.gradient || t === 'gradient') && (
              <>
                {color('End', l.gradient?.end ?? d.stroke, (end) =>
                  d.patch('Gradient end', { gradient: { end, angle: l.gradient?.angle ?? 0 } })
                )}
                <Btn
                  label="Solid fill"
                  onClick={() => {
                    const { gradient, ...rest } = l;
                    d.layersTo(
                      'Solid fill',
                      d.layers.map((v) => (v === l ? rest : v))
                    );
                  }}
                >
                  Solid
                </Btn>
              </>
            )}
            {canVector && l.kind === 'rect' && (
              <Field
                label="Radius"
                min={0}
                value={l.radius ?? 0}
                onChange={(radius) => d.patch('Corner radius', { radius })}
              />
            )}
            {canVector && (l.kind === 'star' || l.kind === 'polygon') && (
              <Field
                label="Sides"
                min={3}
                max={100}
                value={l.sides ?? (l.kind === 'star' ? 5 : 6)}
                onChange={(n) => d.patch('Sides', { sides: Math.round(n) })}
              />
            )}
          </>
        )
      )}
      {l?.kind === 'text' && !paint && (
        <Btn label="Edit text" icon="text" disabled={!d.canEdit} onClick={() => d.show('Edit text')}>
          Edit text
        </Btn>
      )}
      {d.shapes && !paint && !selecting && (
        <>
          <i />
          {(['Add', 'Subtract', 'Intersect', 'Exclude'] as const).map((k) => (
            <Btn key={k} label={k + ' shapes'} title={hintGeometry[k]} icon={k.toLowerCase()} onClick={() => d.combine(k)} />
          ))}
        </>
      )}
      {!paint && !selecting && (
        <>
          <i />
          {['left', 'center', 'right'].map((k) => (
            <Btn key={k} label={'Align ' + k} icon={k} disabled={!d.canEdit} onClick={() => align(d, k)} />
          ))}
        </>
      )}
      <span className="ps-spacer" />
      <i />
      {(['snap', 'grid', 'guides', 'rulers', 'focus'] as const).map((k, i) => (paint || selecting) && (k === 'snap' || k === 'guides') ? null : (
        <Btn
          key={k}
          label={['Snapping', 'Show grid', 'Margin and bleed guides', 'Rulers', 'Focus mode'][i]!}
          active={d[k]}
          icon={['snap', 'grid', 'layout', 'ruler', 'focus'][i]!}
          onClick={() => {
            d[k] = !d[k];
            d.refresh();
          }}
        />
      ))}
    </div>
  );
}
