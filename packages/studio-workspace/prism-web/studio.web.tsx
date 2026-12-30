import { HoldHelp } from '../src/hold-help.web';
import { adjustments, type AdjustType } from '../../prism/embedding/adjust';
import { useStudioBrand } from '../src/brand-context';
import { useTablet } from '../src/tablet';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createCore } from '../../prism/embedding/core.web';
import { PRISM_STUDIO } from '../../prism/embedding/model';
import { example } from '../../prism/embedding/sample.web';
import { Desk, duplicate, hint, keys, report, tools, type Tool } from './desk.web';
import { Btn, Glyph, Tabs } from './controls.web';
import { BrushSliders, Rail, Toolbar, align, deleteNode } from './toolbar.web';
import { Canvas } from './canvas.web';
import { Drawer } from './drawers.web';
import * as select from './selecting.web';
import { Inspector } from './inspector.web';
import { Dialogs, type Command } from './dialogs.web';
import './prism.css';
import './tablet.css';

type Props = { base: string; onExit: () => void; exitLabel?: string; studioName?: string };

function setTool(d: Desk, t: Tool) {
  if (!tools[d.studio].includes(t)) d.setStudio(tools.pixel.includes(t) ? 'pixel' : 'vector');
  d.setTool(t);
}
function actions(d: Desk) {
  const commands: Command[] = [];
  function add(group: string, label: string, run: () => void, shortcut?: string, disabled?: boolean) {
    commands.push({ group, label, run, ...(shortcut ? { shortcut } : {}), ...(disabled ? { disabled } : {}) });
  }
  add('File', 'New project', () => d.show('New project'), 'Mod+Shift+N');
  add('File', 'Open file', () => d.pick(), 'Mod+O');
  add('File', 'Place artwork', () => d.pick(true), 'Mod+Shift+P');
  add('File', 'Save .prism copy', () => d.save(), 'Mod+S');
  add('File', 'Export', () => d.show('Export'), 'Mod+Shift+S');
  add('File', 'Rename project', () => d.rename('Project'));
  add('View', d.quiet ? 'Show controls' : 'Hide controls', () => d.tap('hide'), 'Mod+Shift+H');
  add('View', 'Touch and Pencil', () => d.show('Touch and Pencil'));
  add('File', 'Version history', () => d.show('Version history'));
  add('File', d.auto ? 'Turn off AutoSave' : 'Turn on AutoSave', () => d.toggleAuto());
  add('Edit', 'Undo ' + d.undoLabel, () => d.undo(), 'Mod+Z', !d.undoLabel);
  add('Edit', 'Redo ' + d.redoLabel, () => d.undo(true), 'Mod+Shift+Z', !d.redoLabel);
  add(
    'Edit',
    d.tool === 'selection' ? 'Select all pixels' : 'Select all layers',
    () => {
      if (d.tool === 'selection') return select.selectAll(d);
      d.selection = d.layers.filter((l) => !l.locked && l.visible).map((l) => l.id);
      d.refresh();
    },
    'Mod+A'
  );
  add('Edit', 'Duplicate layers', () => d.add(duplicate(d.chosen), 'Duplicate layers'), 'Mod+D', !d.selected);
  add(
    'Edit',
    'Copy layers',
    () => {
      d.clipboard = d.chosen;
      d.tell(`Layers copied in ${d.studioName}`);
    },
    'Mod+C',
    !d.selected
  );
  add(
    'Edit',
    'Cut layers',
    () => {
      d.clipboard = d.chosen.filter((l) => !l.locked);
      d.remove();
    },
    'Mod+X',
    !d.canEdit
  );
  add('Edit', 'Paste layers', () => d.add(duplicate(d.clipboard), 'Paste layers'), 'Mod+V', !d.clipboard.length);
  // With pixels selected, Delete clears them and keeps the layer.
  const pixels = d.studio === 'pixel' && select.canErase(d);
  add('Edit', 'Delete layers', () => d.remove(), pixels ? undefined : 'Delete', !d.chosen.some((l) => !l.locked));
  add('Select', 'Erase selection', () => select.erase(d), pixels ? 'Delete' : undefined, !select.canErase(d));
  add('Select', 'Deselect', () => select.deselect(d), 'Mod+Shift+A', !d.area);
  add('Select', 'Invert selection', () => select.invert(d), 'Mod+Shift+I', !d.area);
  add('Select', 'Fill selection', () => select.fill(d), 'Shift+F', !d.area);
  add('Select', 'Duplicate selection to new layer', () => select.copyToLayer(d), 'Mod+J', !select.canCopy(d));
  add('Select', 'Mask layer from selection', () => select.addMask(d), undefined, !d.area || !select.canMask(d));
  add('Select', 'Select from mask', () => select.selectMask(d), undefined, !d.selected?.mask);
  add('Select', 'Delete mask', () => select.removeMask(d), undefined, !d.selected?.mask || d.selected.locked);
  add('Select', 'Selection options', () => d.toggleDrawer('Selection'));
  for (const [kind, label, key] of [
    ['lasso', 'Lasso', 'L'],
    ['wand', 'Magic wand', 'W'],
    ['brush', 'Selection brush', 'K'],
  ] as const)
    add(
      'Tools',
      label,
      () => {
        d.selectKind = kind;
        setTool(d, 'selection');
      },
      key
    );
  for (const [kind, label, key] of [
    ['magic', 'Magic fill', 'J'],
    ['lasso', 'Lasso fill', 'U'],
    ['gradient', 'Gradient fill', undefined],
  ] as const)
    add(
      'Tools',
      label,
      () => {
        d.setStudio('pixel');
        d.fillKind = kind;
        d.setTool('bucket');
      },
      key
    );
  add('View', 'References', () => d.toggleDrawer('References'), 'Shift+E');
  add(
    'View',
    d.values ? 'Show color' : 'Check values',
    () => {
      d.values = !d.values;
      d.refresh();
    },
    'Shift+V'
  );
  add(
    'Tools',
    'Brush library',
    () => {
      if (d.tool !== 'eraser') setTool(d, 'brush');
      d.toggleDrawer('Brushes');
    },
    'Shift+B'
  );
  add('Adjust', 'Adjustment presets', () => d.toggleDrawer('Presets'));
  add('Edit', 'Edit text', () => d.show('Edit text'), 'Enter', !d.canEdit || d.selected?.kind !== 'text');
  add(
    'Layer',
    'Convert to curves',
    () => d.convert(),
    undefined,
    !d.canEdit || ['image', 'text', 'path', 'adjust'].includes(d.selected!.kind)
  );
  add(
    'Layer',
    'New pixel layer',
    () => {
      d.setStudio('pixel');
      d.blank();
    },
    'Mod+Shift+L'
  );
  add('Layer', 'Rasterize', () => d.rasterize(), undefined, !d.canEdit || d.selected?.kind === 'adjust');
  add('Layer', d.selected?.clip ? 'Release clip' : 'Clip to layer below', () => d.toggleClip(), 'Mod+Shift+G', !d.canClip);
  for (const type of Object.keys(adjustments) as AdjustType[])
    add('Adjust', 'Add ' + adjustments[type].label.toLowerCase(), () => d.adjust(type));
  for (const operation of ['Add', 'Subtract', 'Intersect', 'Exclude'] as const)
    add('Geometry', operation + ' shapes', () => d.combine(operation), undefined, !d.shapes);
  add('Layer', 'Rename layer', () => d.rename('Layer'), 'F2', !d.canEdit);
  for (const side of ['left', 'center', 'right'])
    add('Arrange', 'Align ' + side, () => align(d, side), undefined, !d.canEdit);
  add('Layout', 'Page setup', () => d.show('Page setup'));
  add('Layout', 'Preflight', () => d.show('Preflight'));
  add('Layout', 'Add page', () => d.insertPage('blank'));
  add('Layout', 'Duplicate page', () => d.insertPage('duplicate'));
  add('View', 'Fit to window', () => d.fitView(), 'Mod+0');
  add('View', 'Transparency grid', () => d.show('Transparency grid'));
  add('View', 'Toggle transparency grid', () => {
    d.setTransparency({ ...d.transparency, enabled: !d.transparency.enabled });
  }, 'Shift+G');
  add('View', 'Actual size', () => d.zoomBy(1 / d.scale), 'Mod+1');
  add(
    'View',
    'Focus mode',
    () => {
      d.focus = !d.focus;
      d.refresh();
    },
    'F'
  );
  add(
    'View',
    'Toggle inspector',
    () => {
      d.dock = !d.dock;
      d.refresh();
    },
    'Mod+I'
  );
  add(
    'View',
    'Toggle grid',
    () => {
      d.grid = !d.grid;
      d.refresh();
    },
    "Mod+'"
  );
  add(
    'View',
    'Toggle rulers',
    () => {
      d.rulers = !d.rulers;
      d.refresh();
    },
    'Shift+R'
  );
  for (const v of ['vector', 'pixel', 'layout'] as const)
    add('Studio', v[0]!.toUpperCase() + v.slice(1) + ' studio', () => d.setStudio(v));
  for (const t of Object.keys(hint) as Tool[]) add('Tools', hint[t], () => setTool(d, t), keys[t]);
  return commands;
}

function keyboard(d: Desk, e: KeyboardEvent) {
  if (
    d.panel ||
    d.busy ||
    e.defaultPrevented ||
    (e.target as HTMLElement)?.closest?.(
      'input,select,textarea,[contenteditable=true],dialog,[role=slider],[role=radio],.ps-wheel'
    )
  )
    return;
  const k = e.key.toUpperCase(),
    mod = e.metaKey || e.ctrlKey;
  const shortcut = (mod ? 'Mod+' : '') + (e.shiftKey ? 'Shift+' : '') + (k === 'BACKSPACE' ? 'DELETE' : k);
  const code = shortcut === 'Mod+Y' ? 'Mod+Shift+Z' : shortcut;
  const step = e.shiftKey ? 10 : 1;
  const execute = () => {
    if ((e.altKey && k === 'Q') || (mod && k === 'K')) return d.show('Commands');
    if (e.altKey) return false;
    if (k === 'ESCAPE') {
      if (d.lasso.length) d.lasso = [];
      else if (d.focus) d.focus = false;
      else if (d.drawer) d.drawer = null;
      else if (d.tool === 'selection' && d.area) select.deselect(d);
      else if (d.dock && d.compact) d.dock = false;
      else if (d.points.length || d.tool !== 'move') d.setTool('move');
      else {
        select.deselect(d);
        d.select();
      }
      return d.refresh();
    }
    if (k === 'ENTER' && d.lasso.length) return d.finishLasso();
    if (k === 'ENTER' && d.tool === 'pen') return d.finishPath(false);
    if ((k === 'ENTER' || k.startsWith('ARROW')) && (e.target as HTMLElement)?.closest?.('button,[role=tab]'))
      return false;
    if ((k === 'BACKSPACE' || k === 'DELETE') && d.tool === 'node' && d.node >= 0) return deleteNode(d);
    if (k === '+' || k === '=') return d.zoomBy(1.25);
    if (k === '-') return d.zoomBy(0.8);
    if (k === 'ARROWLEFT') return d.nudge(-step, 0);
    if (k === 'ARROWRIGHT') return d.nudge(step, 0);
    if (k === 'ARROWUP') return d.nudge(0, -step);
    if (k === 'ARROWDOWN') return d.nudge(0, step);
    const hit = actions(d).find((c) => c.shortcut?.toUpperCase() === code.toUpperCase());
    if (!hit) return false;
    if (hit.disabled && k === 'V' && mod) return false;
    if (hit.disabled) return;
    if (hit.group === 'Tools' && !mod && !e.shiftKey) {
      if (e.repeat) return;
      d.hold(e.code);
    }
    hit.run();
  };
  if (execute() !== false) e.preventDefault();
}

function Header({ d, onExit, exitLabel = 'All apps' }: { d: Desk } & Omit<Props, 'base'>) {
  const { mark } = useStudioBrand('prism');
  return (
    <header className="ps-studio-bar">
      <Btn
        label={exitLabel}
        className="ps-brand"
        title={exitLabel}
        disabled={!!d.busy}
        onClick={async () => {
          await d.flush();
          if (d.pending && !confirm(`Leave ${d.studioName} with unsaved edits? Cancel to stay and download a .prism copy.`))
            return;
          // A full-page Expo navigation would otherwise prompt a second time.
          d.exiting = true;
          window.setTimeout(() => {
            d.exiting = false;
          }, 0);
          onExit();
        }}
      >
        <Glyph name="chevronLeft" />
        {mark ?? <svg aria-hidden viewBox="0 0 32 32">
          <path fill="#47f3da" d="M1 27 16 2l7 12-7-3-9 16z" />
          <path fill="#479aff" d="M16 2 31 27H18l5-6z" />
          <path fill="#c18cff" d="M7 27 16 11l4 7-2 3h9l4 6z" />
          <path fill="#f0edff" d="m7 27 11-6 9 0 4 6z" />
        </svg>}
        <b>{d.studioName}</b>
      </Btn>
      <Btn label="File" className="ps-file" onClick={() => d.show('File')}>
        File
        <Glyph name="chevron" />
      </Btn>
      <Tabs
        label="Studio"
        current={d.studio}
        items={['vector', 'pixel', 'layout'] as const}
        icons
        change={(v) => d.setStudio(v)}
      />
      <div className="ps-title">
        <Btn label="Rename project" onClick={() => d.rename('Project')}>
          <span>{d.doc.title}</span>
          <Glyph name="chevron" />
        </Btn>
        {d.status && (
          <button title="Version history" aria-label="Version history" onClick={() => d.show('Version history')}>
            {d.status}
          </button>
        )}
      </div>
      <Btn
        label="AutoSave"
        className="ps-auto"
        active={d.auto}
        title={d.auto ? 'AutoSave in this browser is on' : 'AutoSave is off'}
        onClick={() => d.toggleAuto()}
      >
        AutoSave
        <i className="rounded-md" />
      </Btn>
      <div className="ps-quick">
        <Btn
          label="Undo"
          title={'Undo ' + d.undoLabel}
          icon="undo"
          disabled={!d.undoLabel}
          onClick={() => d.undo()}
        />
        <Btn
          label="Redo"
          title={'Redo ' + d.redoLabel}
          icon="redo"
          disabled={!d.redoLabel}
          onClick={() => d.undo(true)}
        />
        <Btn
          label="Search commands"
          title="Search commands (Alt+Q)"
          icon="find"
          onClick={() => d.show('Commands')}
        />
        <Btn label="Save a copy" icon="save" onClick={() => d.save()} />
      </div>
      {d.tablet ? (
        <>
          {(['layers', 'color'] as const).map((sheet) => (
            <Btn
              key={sheet}
              label={sheet === 'layers' ? 'Layers' : 'Color and adjustments'}
              {...(sheet === 'layers' && { icon: 'layers' })}
              className={'ps-sheet-' + sheet}
              active={d.dock && d.sheet === sheet}
              onClick={() => {
                d.drawer = null;
                d.dock = !d.dock || d.sheet !== sheet;
                d.sheet = sheet;
                d.refresh();
              }}
            >
              {sheet === 'color' && <i className="rounded-md" style={{ background: d.fill }} />}
            </Btn>
          ))}
        </>
      ) : (
        <Btn
          label="Toggle inspector"
          icon="inspector"
          active={d.dock}
          onClick={() => {
            d.dock = !d.dock;
            d.refresh();
          }}
        />
      )}
      <Btn label="Export" icon="export" className="ps-export" onClick={() => d.show('Export')}>
        <span>Export</span>
      </Btn>
    </header>
  );
}
const tips: Partial<Record<Tool, string>> = {
  move: 'Drag to move   ·   Shift to select multiple   ·   Space to pan',
  rect: 'Drag to draw   ·   Shift for a square   ·   Alt-click to sample fill',
  ellipse: 'Drag to draw   ·   Shift for a circle   ·   Alt-click to sample fill',
  polygon: 'Drag to draw   ·   Alt-click to sample fill',
  star: 'Drag to draw   ·   Alt-click to sample fill',
  node: 'Select a shape to edit its nodes',
  pen: 'Click for a corner   ·   Drag for a curve   ·   Enter to finish',
  brush: 'Drag to paint   ·   Hold still at the end for a clean shape',
  clone: 'Tap a source, then paint   ·   Alt-click to change source',
  selection: 'Shift to add   ·   Alt to subtract   ·   Both to intersect',
  eraser: 'Drag to erase   ·   Hold still at the end for a clean shape',
  bucket: 'Fill like colors, a gradient, the areas you brush over, or a shape you draw',
  crop: 'Drag to crop the page',
  gradient: 'Select a shape and drag to set the angle',
  dropper: 'Click to sample a color',
  zoom: 'Click to zoom in   ·   Alt-click to zoom out',
  text: 'Drag to create a text frame',
  hand: 'Drag to pan',
};
function Footer({ d }: { d: Desk }) {
  const i = d.doc.pages.indexOf(d.page),
    pages = d.doc.pages;
  return (
    <footer className="ps-footer">
      <Btn label="Previous page" icon="chevronLeft" disabled={i <= 0} onClick={() => d.go(pages[i - 1]!.id)} />
      <Btn
        label="Page navigator"
        onClick={() => {
          d.dock = true;
          d.sheet = 'layers';
          d.inspector = 'Pages';
          d.refresh();
        }}
      >
        {d.master ? 'Master' : i + 1 + ' / ' + pages.length}
        <span>{d.page.name}</span>
      </Btn>
      <Btn
        label="Next page"
        icon="chevronRight"
        disabled={i === pages.length - 1}
        onClick={() => d.go(pages[i + 1]!.id)}
      />
      <span className="ps-dim">
        {d.page.width} × {d.page.height} px
      </span>
      <span className="ps-tip">{tips[d.tool] ?? 'Drag to draw   ·   Hold Shift for equal sides'}</span>
      <div className="ps-mobile-actions">
        <Btn label="Undo" icon="undo" disabled={!d.undoLabel} onClick={() => d.undo()} />
        <Btn label="Redo" icon="redo" disabled={!d.redoLabel} onClick={() => d.undo(true)} />
      </div>
      <Btn label="Zoom out" icon="minus" onClick={() => d.zoomBy(0.8)} />
      <Btn label="Actual size" onClick={() => d.zoomBy(1 / d.scale)}>
        {Math.round(d.scale * 100)}%
      </Btn>
      <Btn label="Zoom in" icon="plus" onClick={() => d.zoomBy(1.25)} />
      <Btn label="Fit to window" onClick={() => d.fitView()}>
        Fit
      </Btn>
    </footer>
  );
}

function Workspace({ d, ...props }: { d: Desk } & Props) {
  const root = useRef<HTMLDivElement>(null);
  const tablet = useTablet();
  useSyncExternalStore(d.subscribe, d.snapshot, d.snapshot);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const w = entry?.contentRect.width;
      if (!w || tablet || d.compact === w < 880) return;
      d.compact = w < 880;
      d.dock = !d.compact;
      d.refresh();
    });
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, [d, tablet]);
  useLayoutEffect(() => {
    if (d.tablet === tablet) return;
    d.tablet = tablet;
    d.compact = false;
    d.dock = !tablet;
    d.rulers = !tablet;
    d.refresh();
  }, [d, tablet]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (root.current?.getClientRects().length) keyboard(d, e);
    };
    const up = (e: KeyboardEvent) => d.release(e.code);
    const flush = () => {
      void d.flush();
    };
    const unload = (e: BeforeUnloadEvent) => {
      if (d.pending && !d.exiting) {
        flush();
        e.preventDefault();
        e.returnValue = true;
      }
    };
    const paste = (e: ClipboardEvent) => {
      if (!root.current?.getClientRects().length || d.panel || d.busy) return;
      const file = e.clipboardData?.files[0];
      if (file?.type.startsWith('image/')) {
        e.preventDefault();
        d.open(file, true);
      }
    };
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', up);
    window.addEventListener('beforeunload', unload);
    window.addEventListener('paste', paste);
    window.addEventListener('pagehide', flush);
    window.addEventListener('hashchange', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', up);
      window.removeEventListener('beforeunload', unload);
      window.removeEventListener('paste', paste);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('hashchange', flush);
      document.removeEventListener('visibilitychange', flush);
      flush();
    };
  }, [d]);
  return (
    <div
      ref={root}
      className="ps-app prism-app"
      data-studio={d.studio}
      data-sheet={tablet ? d.sheet : undefined}
      data-quiet={d.quiet || undefined}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file && !d.panel) d.open(file, !/\.(prism|psd)$/i.test(file.name));
      }}
    >
      <HoldHelp />
      {d.quiet && (
        <Btn label="Show controls" icon="view" className="ps-show" onClick={() => d.tap('hide')}>
          Show controls
        </Btn>
      )}
      <input
        hidden
        type="file"
        ref={(el) => {
          d.fileInput = el;
        }}
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (f) d.open(f, d.place);
        }}
      />
      {!d.focus && (
        <>
          <Header d={d} {...props} />
          <Toolbar d={d} />
        </>
      )}
      <div className="ps-body">
        {!d.focus && <Rail d={d} />}
        {!d.focus && tablet && <BrushSliders d={d} />}
        <Canvas d={d} />
        {!d.focus && d.drawer && (
          <>
            {/* References stay open to work beside. */}
            {tablet && d.drawer !== 'References' && <button className="ps-cover" aria-label="Close panel" onClick={() => d.toggleDrawer(null)} />}
            <Drawer d={d} />
          </>
        )}
        {!d.focus && d.dock && (
          <>
            {(d.compact || tablet) && (
              <button
                className="ps-cover"
                aria-label="Close inspector"
                onClick={() => {
                  d.dock = false;
                  d.refresh();
                }}
              />
            )}
            <Inspector d={d} />
          </>
        )}
      </div>
      {d.focus ? (
        <Btn
          label="Exit focus"
          className="ps-exit"
          icon="focus"
          onClick={() => {
            d.focus = false;
            d.refresh();
          }}
        >
          Exit focus
        </Btn>
      ) : (
        <Footer d={d} />
      )}
      {!d.panel && (d.busy || d.error || d.notice) && (
        <div className="ps-toast rounded-md" role={d.error ? 'alert' : 'status'}>
          {d.error || d.busy || d.notice}
          {!d.busy && (
            <Btn
              label="Close message"
              icon="close"
              onClick={() => {
                d.notice = d.error = '';
                d.refresh();
              }}
            />
          )}
        </div>
      )}
      {d.panel && <Dialogs d={d} commands={actions(d)} />}
    </div>
  );
}
export function PrismStudio(props: Props) {
  const [desk, setDesk] = useState<Desk>();
  const [failure, setFailure] = useState('');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    setFailure('');
    void createCore(props.base.replace(/\/$/, '') + '/engines/prism/core.wasm', example())
      .then((core) => {
        if (active) setDesk(new Desk(core, props.studioName));
      })
      .catch((e) => {
        if (active) setFailure(report(e));
      });
    return () => {
      active = false;
    };
  }, [props.base, props.studioName, attempt]);
  return desk ? (
    <Workspace d={desk} {...props} />
  ) : (
    <div className="ps-app" role="status">
      <div style={{ margin: 'auto' }}>
        {failure || `Opening ${props.studioName ?? PRISM_STUDIO.title}…`}
        {failure && (
          <>
            <Btn label="Retry" onClick={() => retry(attempt + 1)}>
              Retry
            </Btn>
            <Btn label="Back" onClick={props.onExit}>
              Back
            </Btn>
          </>
        )}
      </div>
    </div>
  );
}
