import { useEffect, useRef, useState } from 'react';
import { type Layer } from '../../prism/embedding/model';
import { pathData, resizeLayer } from '../../prism/embedding/vector.web';
import { Desk, duplicate } from './desk.web';
import { Btn, Field, Glyph, Menu, Tabs } from './controls.web';
import { Pages, Typography } from './publishing.web';
import { Palette } from './palette.web';

const blends = [
  'source-over',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
  'hue',
  'saturation',
  'color',
  'luminosity',
].map(
  (value) =>
    [
      value,
      value === 'source-over' ? 'Normal' : value[0]!.toUpperCase() + value.slice(1).replace('-', ' '),
    ] as const
);

function Mini({ l }: { l: Layer }) {
  return (
    <span className="ps-mini rounded-sm" aria-hidden>
      {l.kind === 'adjust' ? (
        <Glyph name="adjust" />
      ) : l.kind === 'image' ? (
        l.src ? (
          <img alt="" loading="lazy" src={l.src} />
        ) : (
          <Glyph name="pixel" />
        )
      ) : l.kind === 'text' ? (
        <Glyph name="text" />
      ) : (
        <svg viewBox={'0 0 ' + (l.width || 1) + ' ' + (l.height || 1)}>
          <path
            d={pathData(l)}
            fill={l.fill}
            stroke={l.stroke}
            strokeWidth={l.strokeWidth ? Math.max(l.strokeWidth, Math.max(l.width, l.height) / 20) : 0}
          />
        </svg>
      )}
    </span>
  );
}

function Layers({ d }: { d: Desk }) {
  const item = d.selected;
  const selected = d.layers.findIndex((l) => l.id === item?.id);
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    row.current?.scrollIntoView({ block: 'nearest' });
  }, [item?.id]);
  return (
    <>
      <div className="ps-blends">
        <Menu
          label="Blend mode"
          value={item?.blend ?? 'source-over'}
          options={blends}
          disabled={!d.canEdit}
          onChange={(blend) => d.patch('Blend mode', { blend: blend as Layer['blend'] })}
        />
        <Field
          label="Opacity %"
          min={0}
          max={100}
          value={100 * (item?.opacity ?? 1)}
          disabled={!d.canEdit}
          onChange={(n) => d.patch('Opacity', { opacity: n / 100 })}
        />
      </div>
      <div className="ps-scroll" aria-label="Layer stack">
        {[...d.layers].reverse().map((l, i) => (
          <div
            key={l.id}
            ref={l === item ? row : null}
            className="ps-layer"
            data-active={d.selection.includes(l.id)}
            data-clip={!!l.clip}
            draggable={!l.locked}
            onDragStart={(e) => e.dataTransfer.setData('application/x-prism-layer', l.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              d.moveLayer(e.dataTransfer.getData('application/x-prism-layer'), d.layers.length - i - 1);
            }}
          >
            <Btn
              label={(l.visible ? 'Hide ' : 'Show ') + l.name}
              icon={l.visible ? 'view' : 'hide'}
              onClick={() => d.patch('Visibility', { visible: !l.visible }, l.id)}
            />
            <button
              type="button"
              className="ps-layer-name"
              aria-pressed={d.selection.includes(l.id)}
              title={l.name + ' · Double-click to rename'}
              onClick={(e) => d.select(l.id, e.shiftKey || e.metaKey || e.ctrlKey)}
              onDoubleClick={() => {
                if (!l.locked) d.rename('Layer');
              }}
            >
              <Mini l={l} />
              <span>{l.name}</span>
            </button>
            {l.mask && (
              <Btn
                label={'Mask on ' + l.name}
                icon="mask"
                onClick={() => {
                  d.select(l.id);
                  if (d.drawer !== 'Selection') d.toggleDrawer('Selection');
                }}
              />
            )}
            {Object.values(l.effects ?? {}).some(Boolean) && (
              <Btn
                label={'Effects on ' + l.name}
                icon="effects"
                onClick={() => {
                  d.select(l.id);
                  d.palette = 'Effects';
                  d.refresh();
                }}
              />
            )}
            <Btn
              label={(l.locked ? 'Unlock ' : 'Lock ') + l.name}
              icon={l.locked ? 'lock' : 'unlock'}
              className={l.locked ? '' : 'ps-unlocked'}
              onClick={() => d.patch('Lock layer', { locked: !l.locked }, l.id)}
            />
          </div>
        ))}
        {!d.layers.length && <p className="ps-empty">Draw on the page or place an image to create a layer.</p>}
      </div>
      <div className="ps-layer-actions">
        <Btn
          label="New pixel layer"
          icon="plus"
          onClick={() => {
            d.setStudio('pixel');
            d.blank();
          }}
        />
        <Btn
          label="Add adjustment layer"
          icon="adjust"
          active={d.palette === 'Adjust'}
          onClick={() => {
            if (item?.kind === 'adjust') d.select();
            d.palette = 'Adjust';
            d.refresh();
          }}
        />
        <Btn
          label={item?.clip ? 'Release clip' : 'Clip to layer below'}
          icon="clip"
          active={!!item?.clip}
          disabled={!d.canClip}
          onClick={() => d.toggleClip()}
        />
        <Btn
          label="Duplicate layers"
          icon="copy"
          disabled={!item}
          onClick={() => d.add(duplicate(d.chosen), 'Duplicate layers')}
        />
        <Btn
          label="Raise layer"
          icon="up"
          disabled={!d.canEdit || selected === d.layers.length - 1}
          onClick={() => d.moveLayer(item!.id, selected + 1)}
        />
        <Btn
          label="Lower layer"
          icon="down"
          disabled={!d.canEdit || !selected}
          onClick={() => d.moveLayer(item!.id, selected - 1)}
        />
        <Btn label="Rename layer" icon="edit" disabled={!d.canEdit} onClick={() => d.rename('Layer')} />
        <Btn
          label="Delete layers"
          icon="trash"
          disabled={!d.chosen.some((l) => !l.locked)}
          onClick={() => d.remove()}
        />
      </div>
    </>
  );
}
function Transform({ d }: { d: Desk }) {
  const l = d.selected;
  const [ratio, lock] = useState(false);
  return (
    <details className="ps-transform" open>
      <summary>
        Transform <span>{l ? (l.kind === 'image' ? 'Pixel' : l.kind === 'adjust' ? 'Adjustment' : l.kind) : 'No selection'}</span>
      </summary>
      <div className="ps-layer-actions">
        <Field label="X" disabled={!d.canEdit} value={l?.x ?? 0} onChange={(x) => d.patch('Position', { x })} />
        <Field label="Y" disabled={!d.canEdit} value={l?.y ?? 0} onChange={(y) => d.patch('Position', { y })} />
        <Btn
          label="Flip horizontally"
          icon="flipX"
          disabled={!d.canEdit}
          onClick={() => d.patch('Flip horizontally', { flipX: !l?.flipX })}
        />
      </div>
      <div className="ps-layer-actions">
        <Field
          label="W"
          min={1}
          disabled={!d.canEdit}
          value={l?.width ?? 0}
          onChange={(w) => l && d.patch('Resize', resizeLayer(l, w, ratio ? (w * l.height) / l.width : l.height))}
        />
        <Field
          label="H"
          min={1}
          disabled={!d.canEdit}
          value={l?.height ?? 0}
          onChange={(h) => l && d.patch('Resize', resizeLayer(l, ratio ? (h * l.width) / l.height : l.width, h))}
        />
        <Btn
          label="Constrain proportions"
          icon={ratio ? 'link' : 'unlink'}
          active={ratio}
          onClick={() => lock(!ratio)}
        />
      </div>
      <div className="ps-layer-actions">
        <Field
          label="Angle °"
          disabled={!d.canEdit}
          min={-360}
          max={360}
          value={l?.rotation ?? 0}
          onChange={(rotation) => d.patch('Rotate', { rotation })}
        />
        <Btn
          label="Reset rotation"
          disabled={!d.canEdit || !l?.rotation}
          onClick={() => d.patch('Reset rotation', { rotation: 0 })}
        >
          Reset
        </Btn>
        <Btn
          label="Flip vertically"
          icon="flipY"
          disabled={!d.canEdit}
          onClick={() => d.patch('Flip vertically', { flipY: !l?.flipY })}
        />
      </div>
    </details>
  );
}
function History({ d }: { d: Desk }) {
  return (
    <div className="ps-scroll ps-history">
      <Btn label="Undo last edit" icon="undo" disabled={!d.undoLabel} onClick={() => d.undo()}>
        Undo {d.undoLabel}
      </Btn>
      <Btn label="Redo last edit" icon="redo" disabled={!d.redoLabel} onClick={() => d.undo(true)}>
        Redo {d.redoLabel}
      </Btn>
      <Btn label="Version history" icon="recover" onClick={() => d.show('Version history')}>
        All saved versions
      </Btn>
      {d.versions.slice(0, 10).map((v) => (
        <Btn key={v.id} label={'Restore a copy of ' + v.title} onClick={() => d.restore(v.id)}>
          <strong>{v.title}</strong>
          <small>{new Date(v.timestamp).toLocaleString()}</small>
        </Btn>
      ))}
    </div>
  );
}
export function Inspector({ d }: { d: Desk }) {
  return (
    <aside className="ps-inspector" aria-label="Inspector">
      <Palette d={d} />
      <Tabs
        label="Inspector panels"
        items={['Layers', 'Pages', 'History'] as const}
        current={d.inspector}
        change={(v) => {
          d.inspector = v;
          if (v === 'History') void d.history();
          d.refresh();
        }}
      />
      {d.inspector === 'Layers' ? (
        <Layers d={d} />
      ) : d.inspector === 'History' ? (
        <History d={d} />
      ) : (
        <div className="ps-scroll">
          <Pages d={d} />
        </div>
      )}
      {d.selected?.kind === 'text' ? (
        <div className="ps-type">
          <Typography d={d} />
        </div>
      ) : (
        d.selected?.kind !== 'adjust' && (d.inspector === 'Layers' || !!d.selected) && <Transform d={d} />
      )}
    </aside>
  );
}
