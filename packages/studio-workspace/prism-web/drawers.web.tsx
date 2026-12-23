import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { applyAdjustment } from '../../prism/embedding/adjust';
import { type Brush, type Grain, type Tip } from '../../prism/embedding/brush';
import { brushLimits, grainNames, sets, tipNames } from '../../prism/embedding/brushes';
import { presetLayers, type Preset } from '../../prism/embedding/looks';
import { beginStroke } from '../../prism/embedding/pixel.web';
import { renderPage, surface } from '../../prism/embedding/render.web';
import type { Look } from '../../prism/embedding/selection';
import { Btn, Field, Glyph, Menu, Range } from './controls.web';
import type { Desk } from './desk.web';
import { Panel } from './panel.web';
import { References } from './references.web';
import * as select from './selecting.web';

function TextBox({ label, value, set, enter }: { label: string; value: string; set: (v: string) => void; enter?: () => void }) {
  return (
    <input
      type="text"
      className="ps-textbox rounded-sm"
      aria-label={label}
      placeholder={label}
      autoComplete="off"
      maxLength={60}
      value={value}
      onChange={(e) => set(e.currentTarget.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') enter?.();
      }}
    />
  );
}

/** A curve drawn by the brush engine itself, light at the ends and firm in the middle. */
export function BrushPreview({ brush, width, height, color = '#f1f1f4' }: { brush: Brush; width: number; height: number; color?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { id, name, set, ...look } = brush;
  const key = JSON.stringify(look);
  useLayoutEffect(() => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const canvas = ref.current!;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    const [w, h] = [canvas.width, canvas.height];
    const size = Math.min(h * 0.52, Math.max(2 * ratio, Math.sqrt(brush.size) * 2.6 * ratio));
    const at = (t: number) => ({ x: w * (0.09 + 0.82 * t), y: h * (0.5 - 0.2 * Math.sin(t * Math.PI * 2)) });
    const stroke = beginStroke(canvas, { tool: 'brush', brush, size, color, opacity: brush.opacity, seed: 7 }, at(0), 0.1);
    for (let i = 1; i <= 40; i++) stroke.move(at(i / 40), 0.1 + 0.9 * Math.sin((i / 40) * Math.PI));
    stroke.end();
  }, [key, width, height, color]);
  return <canvas ref={ref} className="ps-stroke" style={{ width, height }} aria-hidden />;
}

const shown = (b: Brush, key: keyof Brush) => {
  const { percent, unit } = brushLimits[key]!;
  const n = b[key] as number;
  if (key === 'jitterLength') return n ? n.toFixed(0) + '×' : 'Each tip';
  return percent ? Math.round(n * 100) + '%' : +n.toFixed(1) + (unit ? (unit === '°' ? '' : ' ') + unit : '');
};
function BrushEditor({ d, brush, close }: { d: Desk; brush: Brush; close: () => void }) {
  const edit = (props: Partial<Brush>) => {
    d.library.editBrush(brush.id, props);
    if (d.brush.id === brush.id) {
      const b = d.library.brush(brush.id);
      if (props.size) d.size = b.size;
      if (props.opacity) d.opacity = b.opacity;
      if (props.hardness !== undefined) d.hardness = b.hardness;
    }
    d.refresh();
  };
  return (
    <div className="ps-drawer-body ps-adjust ps-adjust-list">
      <Btn label="Back to all brushes" icon="chevronLeft" className="ps-back" onClick={close}>
        All brushes
      </Btn>
      <div className="ps-stroke-large">
        {/* White has no hue to vary, so a brush that varies color shows yours. */}
        <BrushPreview brush={brush} width={236} height={72} {...((brush.hueJitter || brush.saturationJitter || brush.lightnessJitter) && { color: d.color })} />
      </div>
      <TextBox label="Brush name" value={brush.name} set={(name) => name.trim() && edit({ name })} />
      <div className="ps-pair">
        <Menu label="Tip" value={brush.tip} options={Object.entries(tipNames).map(([k, v]) => [k, 'Tip: ' + v] as const)} onChange={(tip) => edit({ tip: tip as Tip })} />
        <Menu label="Grain" value={brush.grain} options={Object.entries(grainNames).map(([k, v]) => [k, 'Grain: ' + v] as const)} onChange={(grain) => edit({ grain: grain as Grain })} />
      </div>
      <label className="ps-toggle">
        <input type="checkbox" checked={brush.follow} onChange={() => edit({ follow: !brush.follow })} />
        Turn with the stroke
      </label>
      {(Object.keys(brushLimits) as (keyof Brush)[]).map((key) => {
        const { label, min, max } = brushLimits[key]!;
        return (
          <Range
            key={key}
            label={label}
            min={min}
            max={max}
            step={max >= 40 ? 1 : 0.01}
            value={brush[key] as number}
            reading={shown(brush, key)}
            disabled={
              ((key === 'grainDepth' || key === 'grainScale') && brush.grain === 'none') ||
              (key === 'jitterLength' && !brush.hueJitter && !brush.saturationJitter && !brush.lightnessJitter)
            }
            set={(n) => edit({ [key]: n })}
          />
        );
      })}
      <div className="ps-adjust-actions">
        <Btn
          label="Delete brush"
          icon="trash"
          onClick={() => {
            if (!confirm(`Delete ${brush.name}? This cannot be undone.`)) return;
            d.library.removeBrush(brush.id);
            close();
            d.refresh();
          }}
        >
          Delete
        </Btn>
      </div>
    </div>
  );
}

function Brushes({ d }: { d: Desk }) {
  const { library } = d;
  const [find, setFind] = useState('');
  const [set, setSet] = useState('all');
  const [editing, setEditing] = useState<string>();
  const file = useRef<HTMLInputElement>(null);
  const current = d.brush.id;
  const own = library.brushes.filter((b) => library.owns(b.id));
  const words = find.trim().toLowerCase();
  const match = (b: Brush) => !words || (b.name + ' ' + b.set).toLowerCase().includes(words);
  const stars = library.brushes.filter((b) => library.starred('brushStars', b.id));
  const groups: [string, Brush[]][] = words
    ? [['Results', library.brushes.filter(match)]]
    : ([
        ['Recent', library.recent],
        ['Favorites', stars],
        ['My brushes', own],
        ...sets.map((name) => [name, library.brushes.filter((b) => b.set === name)] as [string, Brush[]]),
      ] as [string, Brush[]][]).filter(([name, items]) => (set === 'all' ? items.length : set === name));
  const copy = (b: Brush) => {
    const added = library.addBrush(b.id === current ? { ...b, size: d.size, opacity: d.opacity, hardness: d.hardness } : b, b.name + ' copy');
    d.pickBrush(added.id);
    setEditing(added.id);
  };
  const edited = editing && own.find((b) => b.id === editing);
  return (
    <Panel
      d={d}
      title="Brushes"
      actions={
        <>
          <Btn label="Duplicate this brush" icon="plus" onClick={() => copy(d.brush)} />
          <Btn label="Import brushes" icon="import" onClick={() => file.current!.click()} />
          <Btn
            label="Export my brushes"
            icon="export"
            disabled={!own.length}
            onClick={() => d.download('json', new Blob([library.exportBrushes()], { type: 'application/json' }), 'Prism brushes')}
          />
          <input
            ref={file}
            hidden
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const from = e.currentTarget.files?.[0];
              e.currentTarget.value = '';
              if (!from) return;
              void d.task('Importing brushes', async () => {
                if (from.size > 4 * 1024 * 1024) throw new Error('This brush file is too large.');
                const added = library.importBrushes(await from.text());
                d.tell(added.length === 1 ? '1 brush added' : added.length + ' brushes added');
              });
            }}
          />
        </>
      }
    >
      {edited ? (
        <BrushEditor d={d} brush={edited} close={() => setEditing(undefined)} />
      ) : (
        <>
          <div className="ps-drawer-find">
            <TextBox label="Search brushes" value={find} set={setFind} />
            <Menu
              label="Brush set"
              value={set}
              options={[['all', 'All sets'], ...['Recent', 'Favorites', 'My brushes', ...sets].map((s) => [s, s] as const)]}
              onChange={setSet}
            />
          </div>
          <div className="ps-drawer-body">
            {groups.map(([name, items]) => (
              <section key={name} aria-label={name}>
                <h3>{name}</h3>
                {!items.length && (
                  <p className="ps-empty">
                    {name === 'Results'
                      ? 'No brush has that name.'
                      : name === 'Favorites'
                        ? 'Use the star beside a brush to keep it here.'
                        : name === 'Recent'
                          ? 'Brushes you paint with appear here.'
                          : 'Duplicate any brush to make your own.'}
                  </p>
                )}
                {items.map((b) => {
                  const starred = library.starred('brushStars', b.id);
                  return (
                    <div className="ps-brush" key={b.id} data-active={b.id === current}>
                      <button type="button" aria-label={b.name} aria-pressed={b.id === current} onClick={() => d.pickBrush(b.id)}>
                        <BrushPreview brush={b} width={132} height={40} />
                        <span>{b.name}</span>
                      </button>
                      <Btn
                        label={(library.owns(b.id) ? 'Edit ' : 'Duplicate ') + b.name}
                        icon={library.owns(b.id) ? 'edit' : 'copy'}
                        onClick={() => (library.owns(b.id) ? setEditing(b.id) : copy(b))}
                      />
                      <Btn
                        label={(starred ? 'Remove from favorites: ' : 'Add to favorites: ') + b.name}
                        icon={starred ? 'starred' : 'star'}
                        className={starred ? 'ps-starred' : 'ps-unstarred'}
                        onClick={() => {
                          library.star('brushStars', b.id);
                          d.refresh();
                        }}
                      />
                    </div>
                  );
                })}
              </section>
            ))}
          </div>
        </>
      )}
    </Panel>
  );
}

const thumbWidth = 122;
/** The page as it is, through the same adjustment code that draws the canvas and every export. */
function Thumb({ base, preset, scale, shape }: { base: HTMLCanvasElement | undefined; preset: Preset; scale: number; shape: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify(preset.steps);
  useEffect(() => {
    const canvas = ref.current!;
    if (!base) return;
    canvas.width = base.width;
    canvas.height = base.height;
    canvas.getContext('2d', { willReadFrequently: true })!.drawImage(base, 0, 0);
    for (const step of presetLayers(preset, {})) applyAdjustment(canvas, step, scale, () => surface(base.width, base.height));
  }, [base, key, scale]);
  return <canvas ref={ref} className="rounded-sm" style={{ aspectRatio: shape }} aria-hidden />;
}
function Presets({ d }: { d: Desk }) {
  const { library } = d;
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; name: string }>();
  const [base, setBase] = useState<HTMLCanvasElement>();
  const { page, doc } = d;
  const scale = (thumbWidth * Math.min(window.devicePixelRatio || 1, 2)) / Math.max(page.width, page.height * 0.8);
  // What the thumbnails stand on leaves out the preset that a click would replace.
  const layers = d.presetBase();
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      renderPage(doc, { ...page, layers }, false, scale)
        .then((canvas) => {
          if (active) setBase(canvas);
        })
        .catch(d.warn);
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [doc, page, scale]);
  const { steps } = d;
  const save = () => {
    if (!steps.length || !name.trim()) return;
    library.addPreset(name.trim(), steps);
    setName('');
    d.tell('Preset saved');
  };
  const groups: [string, Preset[]][] = [
    ['Favorites', library.presets.filter((p) => library.starred('presetStars', p.id))],
    ['Your presets', library.presets.filter((p) => library.owns(p.id))],
    ['Built in', library.presets.filter((p) => !library.owns(p.id))],
  ];
  return (
    <Panel d={d} title="Adjustment presets">
      <div className="ps-drawer-find">
        <TextBox label="Name for current adjustments" value={name} set={setName} enter={save} />
        <Btn label="Save current adjustments as a preset" disabled={!steps.length || !name.trim()} onClick={save}>
          Save
        </Btn>
      </div>
      <div className="ps-drawer-body">
        {d.area && <p className="ps-empty">A preset changes only what is selected.</p>}
        {groups.map(
          ([title, items]) =>
            items.length > 0 && (
              <section key={title} aria-label={title}>
                <h3>{title}</h3>
                <div className="ps-presets">
                  {items.map((p) => {
                    const starred = library.starred('presetStars', p.id);
                    return (
                      <div className="ps-preset" key={p.id}>
                        <button type="button" aria-label={'Apply ' + p.name} onClick={() => d.applyPreset(p)}>
                          <Thumb base={base} preset={p} scale={scale} shape={Math.max(0.8, page.width / page.height)} />
                          {renaming?.id !== p.id && <span>{p.name}</span>}
                        </button>
                        {renaming?.id === p.id && (
                          <input
                            autoFocus
                            className="ps-textbox rounded-sm"
                            aria-label="Preset name"
                            maxLength={60}
                            value={renaming.name}
                            onChange={(e) => setRenaming({ id: p.id, name: e.currentTarget.value })}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') e.currentTarget.blur();
                              if (e.key === 'Escape') setRenaming(undefined);
                            }}
                            onBlur={() => {
                              if (renaming.name.trim()) library.renamePreset(p.id, renaming.name.trim());
                              setRenaming(undefined);
                            }}
                          />
                        )}
                        <Btn
                            label={(starred ? 'Remove from favorites: ' : 'Add to favorites: ') + p.name}
                            icon={starred ? 'starred' : 'star'}
                            className={starred ? 'ps-starred' : 'ps-unstarred'}
                            onClick={() => {
                              library.star('presetStars', p.id);
                              d.refresh();
                            }}
                          />
                        {library.owns(p.id) && (
                            <div>
                              <Btn label={'Rename ' + p.name} icon="edit" onClick={() => setRenaming({ id: p.id, name: p.name })} />
                              <Btn
                                label={'Delete ' + p.name}
                                icon="trash"
                                onClick={() => {
                                  if (!confirm(`Delete ${p.name}? This cannot be undone.`)) return;
                                  library.removePreset(p.id);
                                  d.refresh();
                                }}
                              />
                            </div>
                          )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )
        )}
      </div>
    </Panel>
  );
}

const views: [Look, string, string][] = [
  ['outline', 'Outline', 'Outline'],
  ['red', 'Red overlay', 'Red'],
  ['mask', 'Black and white', 'Black/white'],
];
function SelectionPanel({ d }: { d: Desk }) {
  const [by, setBy] = useState(8);
  const none = !d.area;
  const item = d.selected;
  const row = (label: string, icon: string, run: () => void, disabled: boolean) => (
    <Btn label={label} icon={icon} disabled={disabled} onClick={run}>
      {label}
    </Btn>
  );
  return (
    <Panel d={d} title="Selection">
      <div className="ps-drawer-body ps-selecting">
        <p className="ps-empty" role="status">
          {d.area ? `${d.area.box.width} × ${d.area.box.height} px selected` : 'Nothing is selected, so tools work on the whole layer.'}
        </p>
        <section aria-label="Show selection as">
          <h3>Show as</h3>
          <div className="ps-row" role="group" aria-label="Show selection as">
            {views.map(([look, label, short]) => (
              <Btn
                key={look}
                label={label}
                active={d.selectLook === look}
                onClick={() => {
                  d.selectLook = look;
                  d.refresh();
                }}
              >
                {short}
              </Btn>
            ))}
          </div>
        </section>
        <section aria-label="Edge" className="ps-adjust-list">
          <h3>Edge</h3>
          <div className="ps-adjust">
            <Range label="Amount" min={1} max={100} value={by} reading={by + ' px'} set={setBy} />
          </div>
          <div className="ps-row">
            <Btn label="Grow selection" disabled={none} onClick={() => select.grow(d, by)}>
              Grow
            </Btn>
            <Btn label="Shrink selection" disabled={none} onClick={() => select.grow(d, -by)}>
              Shrink
            </Btn>
            <Btn label="Feather selection" disabled={none} onClick={() => select.feather(d, by)}>
              Feather
            </Btn>
          </div>
        </section>
        <section aria-label="Use the selection">
          <h3>Use it</h3>
          <div className="ps-fill">
            {row('Fill with color', 'bucket', () => select.fill(d), none)}
            <input
              type="color"
              aria-label="Selection fill color"
              value={d.color}
              onChange={(e) => {
                d.color = e.currentTarget.value;
                d.refresh();
              }}
            />
          </div>
          {row('Erase', 'eraser', () => select.erase(d), !select.canErase(d))}
          {row('Duplicate to new layer', 'copy', () => select.copyToLayer(d), !select.canCopy(d))}
          {row(
            'Add an adjustment',
            'adjust',
            () => {
              d.drawer = null;
              d.palette = 'Adjust';
              d.sheet = 'color';
              d.dock = true;
              if (item?.kind === 'adjust') d.select();
              d.refresh();
            },
            none
          )}
          {row('Apply a preset', 'effects', () => d.toggleDrawer('Presets'), none)}
        </section>
        <section aria-label="Layer mask">
          <h3>Layer mask</h3>
          {row('Mask layer from selection', 'mask', () => select.addMask(d), none || !select.canMask(d))}
          {row('Select from mask', 'selection', () => select.selectMask(d), !item?.mask)}
          {row('Delete mask', 'trash', () => select.removeMask(d), !item?.mask || item.locked)}
        </section>
      </div>
    </Panel>
  );
}

export function Drawer({ d }: { d: Desk }) {
  if (d.drawer === 'Brushes') return <Brushes d={d} />;
  if (d.drawer === 'Presets') return <Presets d={d} />;
  if (d.drawer === 'References') return <References d={d} />;
  return d.drawer === 'Selection' ? <SelectionPanel d={d} /> : null;
}

const kinds = [
  ['rect', 'Rectangle selection', 'selection'],
  ['ellipse', 'Ellipse selection', 'selectEllipse'],
  ['lasso', 'Lasso', 'lasso'],
  ['wand', 'Magic wand', 'wand'],
  ['brush', 'Selection brush', 'selectBrush'],
] as const;
const modes = [
  ['new', 'New selection', 'selectNew'],
  ['add', 'Add to selection (Shift)', 'add'],
  ['subtract', 'Subtract from selection (Alt)', 'subtract'],
  ['intersect', 'Intersect with selection (Shift and Alt)', 'intersect'],
] as const;
export function SelectionTools({ d }: { d: Desk }) {
  const set = (change: () => void) => () => {
    change();
    d.refresh();
  };
  const kind = d.selectKind;
  return (
    <>
      <div className="ps-group" role="group" aria-label="Selection tool">
        {kinds.map(([k, label, icon]) => (
          <Btn
            key={k}
            label={label}
            icon={icon}
            active={kind === k}
            onClick={set(() => {
              d.selectKind = k;
              d.lasso = [];
            })}
          />
        ))}
      </div>
      <i />
      <div className="ps-group" role="group" aria-label="Selection mode">
        {modes.map(([k, title, icon]) => (
          <Btn key={k} label={title.replace(/ \(.*/, '')} title={title} icon={icon} active={d.selectMode === k} onClick={set(() => (d.selectMode = k))} />
        ))}
      </div>
      <i />
      {kind === 'wand' && (
        <>
          <Field label="Tolerance" min={0} max={255} value={d.tolerance} onChange={(v) => set(() => (d.tolerance = v))()} />
          <Btn label="Contiguous" title="Only pixels that touch" active={d.contiguous} onClick={set(() => (d.contiguous = !d.contiguous))}>
            Contiguous
          </Btn>
          <Btn label="All layers" title="Read every layer, not only the selected one" active={d.sampleAll} onClick={set(() => (d.sampleAll = !d.sampleAll))}>
            All layers
          </Btn>
          <i />
        </>
      )}
      {kind === 'brush' && (
        <>
          <Field label="Size" min={1} max={2048} value={d.size} onChange={(v) => set(() => (d.size = v))()} />
          <Field label="Hardness %" min={0} max={100} value={100 * d.hardness} onChange={(v) => set(() => (d.hardness = v / 100))()} />
          <i />
        </>
      )}
      {kind === 'lasso' && d.lasso.length > 0 && (
        <>
          <Btn label="Close lasso" icon="check" disabled={d.lasso.length < 3} onClick={() => d.finishLasso()}>
            Close
          </Btn>
          <Btn label="Cancel lasso" onClick={set(() => (d.lasso = []))}>
            Cancel
          </Btn>
          <i />
        </>
      )}
      <Btn label="Select all" onClick={() => select.selectAll(d)}>
        All
      </Btn>
      <Btn label="Invert selection" disabled={!d.area} onClick={() => select.invert(d)}>
        Invert
      </Btn>
      <Btn label="Deselect" disabled={!d.area} onClick={() => select.deselect(d)}>
        Deselect
      </Btn>
      <Btn label="Selection options" icon="adjust" active={d.drawer === 'Selection'} onClick={() => d.toggleDrawer('Selection')}>
        Options
      </Btn>
    </>
  );
}

const symmetries = [
  ['off', 'No symmetry'],
  ['vertical', 'Left and right'],
  ['horizontal', 'Top and bottom'],
  ['both', 'Four ways'],
  ['radial', 'Radial'],
] as const;
export function BrushTools({ d }: { d: Desk }) {
  const brush = d.brush;
  return (
    <>
      <Btn label={'Brush: ' + brush.name} title="Brush library" className="ps-pick-brush" active={d.drawer === 'Brushes'} onClick={() => d.toggleDrawer('Brushes')}>
        <BrushPreview brush={brush} width={64} height={24} />
        {brush.name}
        <Glyph name="chevron" />
      </Btn>
      <i />
    </>
  );
}
export function StrokeTools({ d }: { d: Desk }) {
  const { symmetry } = d;
  const change = (props: Partial<Desk['symmetry']>) => {
    d.symmetry = { ...symmetry, ...props };
    d.refresh();
  };
  return (
    <>
      <i />
      <label className="ps-smooth">
        Smoothing
        <input
          type="range"
          aria-label="Smoothing"
          aria-valuetext={Math.round(d.smoothing * 100) + '%'}
          min={0}
          max={100}
          value={d.smoothing * 100}
          onChange={(e) => {
            d.smoothing = e.currentTarget.valueAsNumber / 100;
            d.refresh();
          }}
        />
        <output>{Math.round(d.smoothing * 100)}</output>
      </label>
      <Btn
        label="Correct shapes"
        title="Hold still at the end of a stroke to turn it into a clean line, ellipse, rectangle or triangle"
        icon="shape"
        active={d.correct}
        onClick={() => {
          d.correct = !d.correct;
          d.refresh();
        }}
      />
      <Menu label="Symmetry" value={symmetry.mode} options={symmetries} onChange={(mode) => change({ mode: mode as Desk['symmetry']['mode'] })} />
      {symmetry.mode === 'radial' && <Field label="Copies" min={2} max={32} value={symmetry.count} onChange={(n) => change({ count: Math.round(n) })} />}
      {symmetry.mode !== 'off' && (
        <>
          {symmetry.mode !== 'horizontal' && <Field label="X" min={0} max={d.page.width} value={symmetry.x} onChange={(x) => change({ x })} />}
          {symmetry.mode !== 'vertical' && <Field label="Y" min={0} max={d.page.height} value={symmetry.y} onChange={(y) => change({ y })} />}
        </>
      )}
    </>
  );
}

const fills = [
  ['area', 'Flood fill', 'bucket'],
  ['gradient', 'Gradient fill', 'gradient'],
  ['magic', 'Magic fill', 'magicFill'],
  ['lasso', 'Lasso fill', 'lassoFill'],
] as const;
export function FillTools({ d }: { d: Desk }) {
  const set = (change: () => void) => {
    change();
    d.refresh();
  };
  const kind = d.fillKind;
  const sources = d.layers.filter((l) => l.visible && l.kind !== 'adjust').reverse();
  const from = sources.some((l) => l.id === d.magicFrom) ? d.magicFrom : 'all';
  const brushed = kind === 'lasso' && (d.shapeFill === 'outline' || d.shapeFill === 'texture');
  return (
    <>
      <div className="ps-group" role="group" aria-label="Fill tool">
        {fills.map(([k, label, icon]) => (
          <Btn key={k} label={label} icon={icon} active={kind === k} onClick={() => set(() => { d.fillKind = k; d.lasso = []; })} />
        ))}
      </div>
      <i />
      {kind === 'magic' && (
        <>
          <Menu
            label="Read lines from"
            value={from}
            options={[['all', 'All layers'], ...sources.map((l) => [l.id, l.name] as const)]}
            onChange={(v) => set(() => (d.magicFrom = v))}
          />
          <Field label="Gap" min={0} max={60} value={d.gap} onChange={(v) => set(() => (d.gap = v))} />
        </>
      )}
      {kind === 'lasso' && (
        <Menu
          label="Fill with"
          value={d.shapeFill}
          options={[
            ['solid', 'Solid'],
            ['wash', 'Soft wash'],
            ['outline', 'Outline'],
            ['texture', 'Brush texture'],
          ]}
          onChange={(v) => set(() => (d.shapeFill = v as Desk['shapeFill']))}
        />
      )}
      {brushed && <BrushTools d={d} />}
      {!d.tablet && (kind === 'magic' || brushed) && <Field label="Size" min={1} max={2048} value={d.size} onChange={(v) => set(() => (d.size = v))} />}
      {!d.tablet && kind !== 'area' && <Field label="Opacity %" min={1} max={100} value={100 * d.opacity} onChange={(v) => set(() => (d.opacity = v / 100))} />}
      {kind === 'lasso' && d.lasso.length > 0 && (
        <>
          <Btn label="Close lasso" icon="check" disabled={d.lasso.length < 3} onClick={() => d.finishLasso()}>
            Close
          </Btn>
          <Btn label="Cancel lasso" onClick={() => set(() => (d.lasso = []))}>
            Cancel
          </Btn>
        </>
      )}
      <i />
    </>
  );
}
