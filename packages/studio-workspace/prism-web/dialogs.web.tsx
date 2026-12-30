import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { page, project } from '../../prism/embedding/model';
import { preflight, type PreflightIssue } from '../../prism/embedding/layout.web';
import { Btn, Field, Glyph, Menu } from './controls.web';
import { gridBackground, sizes, standardGrid } from './transparency';
import { Thumbnail } from './publishing.web';
import type { Desk } from './desk.web';
import { fingers, holds, standard, taps } from './gestures.web';

export type Command = {
  label: string;
  group: string;
  run: () => void;
  shortcut?: string | undefined;
  disabled?: boolean | undefined;
};
type Props = { d: Desk };
type DialogProps = Props & { commands: Command[] };
const pageCount = (n: number) => (n === 1 ? '1 page' : n + ' pages');
const timestamp = (ms: number) =>
  new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'medium' });
const tooLarge = (w: number, h: number) => Math.max(w, h) > 16384 || Math.ceil(w) * Math.ceil(h) > 33554432;

function Form({
  d,
  children,
  action,
  apply,
  disabled = false,
}: Props & {
  children: ReactNode;
  action: string;
  apply: () => void;
  disabled?: boolean;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && !d.busy) apply();
      }}
    >
      <div className="ps-content">{children}</div>
      <div className="ps-actions">
        <Btn label="Cancel" onClick={() => d.show(null)}>
          Cancel
        </Btn>
        <button className="ps-btn ps-submit rounded-sm" type="submit" disabled={disabled}>
          {action}
        </button>
      </div>
    </form>
  );
}

function groupVersions(versions: Desk['versions']) {
  const projects = new Map<string, typeof versions>();
  for (const v of versions) {
    if (!projects.has(v.docKey)) projects.set(v.docKey, []);
    projects.get(v.docKey)!.push(v);
  }
  return projects;
}

function TouchPanel({ d }: Props) {
  const g = d.gestures;
  const row = <K extends 'two' | 'three' | 'four' | 'hold' | 'side' | 'finger'>(key: K, label: string, list: Record<Desk['gestures'][K], string>) => (
    <label className="ps-choice">
      <span>{label}</span>
      <select value={g[key]} onChange={(e) => d.setGestures({ [key]: e.currentTarget.value })}>
        {Object.entries<string>(list).map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="ps-content">
      {row('two', 'Two-finger tap', taps)}
      {row('three', 'Three-finger tap', taps)}
      {row('four', 'Four-finger tap', taps)}
      {row('hold', 'Touch and hold with a brush', holds)}
      {row('side', 'Pen side button', holds)}
      {row('finger', 'One finger with a brush', fingers)}
      <label className="ps-choice">
        <span>Hide controls while drawing</span>
        <input type="checkbox" checked={g.clear} onChange={(e) => d.setGestures({ clear: e.currentTarget.checked })} />
      </label>
      <p className="ps-note">Safari does not tell web pages about Apple Pencil double tap or squeeze, so they are not listed.</p>
      <div className="ps-actions">
        <Btn label="Reset" onClick={() => d.setGestures(standard)}>
          Reset
        </Btn>
      </div>
    </div>
  );
}

function FileMenu({ d }: Props) {
  const latest = Array.from(groupVersions(d.versions).values())
    .slice(0, 3)
    .map((versions) => versions[0]!);
  return (
    <div className="ps-content">
      <div className="ps-line">
        <Thumbnail doc={d.doc} item={d.page} />
        <div className="ps-description">
          <strong>{d.doc.title}</strong>
          <small>
            {pageCount(d.doc.pages.length)} · {d.status}
          </small>
        </div>
        <Btn label="Rename project" icon="edit" onClick={() => d.rename('Project')} />
      </div>
      <div className="ps-pairs ps-files">
        <Btn label="New project" icon="plus" onClick={() => d.show('New project')}>
          New project
        </Btn>
        <Btn label="Open file" icon="folder" onClick={() => d.pick()}>
          Open file…
        </Btn>
        <Btn label="Place artwork" icon="image" onClick={() => d.pick(true)}>
          Place artwork…
        </Btn>
        <Btn label="Open example" icon="vector" onClick={() => d.newProject()}>
          Open example
        </Btn>
        <Btn label="Save .prism copy" icon="save" onClick={() => d.save()}>
          Save .prism copy
        </Btn>
        <Btn label="Export" icon="export" onClick={() => d.show('Export')}>
          Export…
        </Btn>
      </div>
      <small>
        Open .prism, PSD, SVG, PNG, JPEG or WebP files. Save a .prism copy to keep every layer and page editable.
      </small>
      <div className="ps-line ps-divider">
        <label className="ps-check">
          <input type="checkbox" checked={d.auto} onChange={() => d.toggleAuto()} />
          AutoSave in this browser
        </label>
        <Btn label="Touch and Pencil" icon="ink" onClick={() => d.show('Touch and Pencil')}>
          Touch and Pencil
        </Btn>
        <Btn label="Version history" icon="recover" onClick={() => d.show('Version history')}>
          Version history
        </Btn>
      </div>
      <Btn label="Transparency grid" icon="grid" onClick={() => d.show('Transparency grid')}>
        Transparency grid…
      </Btn>
      {latest.length > 0 && (
        <div className="ps-list">
          <small>Recent projects</small>
          {latest.map((v) => (
            <Btn key={v.id} label={'Open a copy of ' + v.title} icon="file" onClick={() => d.restore(v.id)}>
              <span className="ps-description">{v.title}</span>
              <small>{timestamp(v.timestamp)}</small>
            </Btn>
          ))}
        </div>
      )}
    </div>
  );
}

function History({ d }: Props) {
  const projects = groupVersions(d.versions);
  return (
    <div className="ps-content">
      <small>
        AutoSave keeps the five most recent versions of each project in this browser. Opening a version creates a
        copy.
      </small>
      {!projects.size && <p>No saved versions yet.</p>}
      {Array.from(projects, ([key, versions]) => {
        const title = versions[0]!.title;
        return (
          <div key={key} className="ps-list ps-divider">
            <div className="ps-line">
              <strong className="ps-description">{title}</strong>
              <Btn
                label={'Delete all versions of ' + title}
                icon="trash"
                onClick={() => void d.task('Deleting versions', () => d.forget(key))}
              />
            </div>
            {versions.map((v) => (
              <Btn
                key={v.id}
                icon="recover"
                label={'Open a copy of ' + v.title + ' from ' + timestamp(v.timestamp)}
                onClick={() => d.restore(v.id)}
              >
                <span className="ps-description">
                  {timestamp(v.timestamp)}
                  {v.title !== title && <small>{v.title}</small>}
                </span>
                <small>Open copy</small>
              </Btn>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function Rename({ d }: Props) {
  const target = d.titleTarget;
  const current = target === 'Project' ? d.doc.title : target === 'Page' ? d.page.name : (d.selected?.name ?? '');
  const [value, setValue] = useState(current);
  const name = value.trim();
  const apply = () => {
    if (name === current) return d.show(null);
    const saved =
      target === 'Project'
        ? d.commit('Rename project', { ...d.doc, title: name })
        : target === 'Page'
          ? d.update('Rename page', { ...d.page, name })
          : d.update('Rename layer', {
              ...d.page,
              layers: d.layers.map((l) => (l.id === d.selection.at(-1) ? { ...l, name } : l)),
            });
    if (saved) d.show(null);
  };
  return (
    <Form d={d} action="Rename" apply={apply} disabled={!name || (target === 'Layer' && !d.canEdit)}>
      <label className="ps-label">
        {target} name
        <input
          type="text"
          required
          data-initial
          className="rounded-sm"
          maxLength={512}
          value={value}
          onChange={(e) => setValue(e.currentTarget.value)}
        />
      </label>
    </Form>
  );
}

function EditText({ d }: Props) {
  const item = d.selected;
  const [text, setText] = useState(item?.text ?? '');
  if (!item || item.kind !== 'text') return <div className="ps-content">Select a text frame first.</div>;
  const apply = () => {
    if (
      text === (item.text ?? '') ||
      d.update('Edit text', { ...d.page, layers: d.layers.map((l) => (l.id === item.id ? { ...l, text } : l)) })
    )
      d.show(null);
  };
  const incoming = d.all.some((p) => p.layers.some((l) => l.linkedFrameId === item.id));
  return (
    <Form d={d} action="Apply" apply={apply} disabled={item.locked}>
      <label className="ps-label">
        {item.name}
        <textarea
          className="rounded-sm"
          data-initial
          rows={8}
          aria-label="Frame text"
          value={text}
          readOnly={item.locked}
          onChange={(e) => setText(e.currentTarget.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        />
      </label>
      {incoming && <small>Text from the preceding frame flows in before this text.</small>}
      <small>
        Use <code>{'{{page}}'}</code> for the page number and <code>{'{{pages}}'}</code> for the total.
      </small>
    </Form>
  );
}

const presets = {
  A4: { width: 793.7, height: 1122.52, margin: 48, bleed: 11.34 },
  Letter: { width: 816, height: 1056, margin: 48, bleed: 12 },
  Social: { width: 1080, height: 1350, margin: 64, bleed: 0 },
  Square: { width: 1080, height: 1080, margin: 64, bleed: 0 },
  Presentation: { width: 1920, height: 1080, margin: 64, bleed: 0 },
};
const presetOptions = [
  ['A4', 'A4 · 210 × 297 mm'],
  ['Letter', 'Letter · 8.5 × 11 in'],
  ['Social', 'Social · 1080 × 1350 px'],
  ['Square', 'Square · 1080 × 1080 px'],
  ['Presentation', 'Presentation · 1920 × 1080 px'],
  ['Custom', 'Custom'],
] as const;

function GridSettings({ d }: Props) {
  const [grid, setGrid] = useState(d.transparency);
  return (
    <Form d={d} action="Apply" apply={() => {
      d.setTransparency(grid);
      d.show(null);
    }}>
      <div className="ps-proof rounded-sm" aria-label="Transparency preview"
        role="img" style={{ background: grid.enabled ? gridBackground(grid) : '#191a1d' }} />
      <div className="ps-line">
        <label className="ps-check">
          <input data-initial type="checkbox" checked={grid.enabled}
            onChange={(e) => setGrid({ ...grid, enabled: e.currentTarget.checked })} />
          Show grid
        </label>
        <Menu label="Checker size" value={String(grid.size)} options={sizes} disabled={!grid.enabled}
          onChange={(size) => setGrid({ ...grid, size: Number(size) })} />
      </div>
      <div className="ps-line">
        {(['light', 'dark'] as const).map((key, i) => (
          <label className="ps-check" key={key}>
            <input type="color" disabled={!grid.enabled} value={grid[key]}
              onChange={(e) => setGrid({ ...grid, [key]: e.currentTarget.value })} />
            Color {i + 1}
          </label>
        ))}
        <Btn label="Restore defaults" onClick={() => setGrid(standardGrid)}>Reset</Btn>
      </div>
      <small>Applies to transparent areas across projects in this browser. Exports keep their transparency.</small>
    </Form>
  );
}

function PageSetup({ d }: Props) {
  const creating = d.panel === 'New project';
  const first = d.studio === 'layout' ? 'A4' : 'Social';
  const [preset, setPreset] = useState(creating ? first : 'Custom');
  const [size, setSize] = useState(() => {
    const { width, height, margin, bleed } = creating ? presets[first] : d.page;
    return { width, height, margin, bleed };
  });
  const { width, height, margin, bleed } = size;
  const [name, setName] = useState(creating ? 'Untitled' : d.page.name);
  const bg = creating ? '#ffffff' : d.page.background;
  const [clear, setClear] = useState(bg === 'none');
  const [color, setColor] = useState(bg === 'none' ? '#ffffff' : bg);
  const background = clear ? 'none' : color;
  const change = (values: Partial<typeof size>) => {
    const next = { ...size, ...values };
    if (values.width || values.height) {
      setPreset('Custom');
      next.margin = Math.min(margin, Math.floor((Math.min(next.width, next.height) - 1) / 2));
    }
    setSize(next);
  };
  const problem = tooLarge(width + 2 * bleed, height + 2 * bleed)
    ? 'Including bleed, use up to 32 megapixels and 16,384 px per side.'
    : margin * 2 >= Math.min(width, height)
      ? 'Reduce the margin to leave room for artwork.'
      : '';
  const apply = () => {
    if (creating) d.newProject(project(name.trim(), [page({ ...size, background })]));
    else if (d.update('Page setup', { ...d.page, ...size, background, name: name.trim() })) {
      d.fitView();
      d.show(null);
    }
  };
  const preview = 82 / Math.max(width + 2 * bleed, height + 2 * bleed);
  return (
    <Form d={d} action={creating ? 'Create' : 'Apply'} apply={apply} disabled={!name.trim() || !!problem}>
      <label className="ps-label">
        {creating ? 'Project name' : 'Page name'}
        <input
          required
          type="text"
          data-initial
          className="rounded-sm"
          value={name}
          maxLength={512}
          onChange={(e) => setName(e.currentTarget.value)}
        />
      </label>
      <div className="ps-line">
        <Menu
          label="Preset"
          value={preset}
          options={presetOptions}
          onChange={(key) => {
            setPreset(key);
            if (key !== 'Custom') setSize(presets[key as keyof typeof presets]);
          }}
        />
        <Btn label="Swap width and height" icon="swap" onClick={() => change({ width: height, height: width })} />
      </div>
      <div className="ps-size">
        <div className="ps-proof rounded-sm" aria-hidden>
          <div
            style={{
              width: width * preview,
              height: height * preview,
              background: clear ? gridBackground(d.transparency) : color,
              outline: bleed ? '1px solid #fd876e' : '1px solid #95959e',
              outlineOffset: bleed * preview,
            }}
          >
            <span style={{ inset: margin * preview }} />
          </div>
        </div>
        <div className="ps-pairs">
          <Field
            label="Width"
            step={0.01}
            min={1}
            max={16384}
            value={width}
            onChange={(width) => change({ width })}
          />
          <Field
            label="Height"
            step={0.01}
            min={1}
            max={16384}
            value={height}
            onChange={(height) => change({ height })}
          />
          <Field
            label="Margin"
            step={0.01}
            min={0}
            max={16384}
            value={margin}
            onChange={(margin) => change({ margin })}
          />
          <Field
            label="Bleed"
            step={0.01}
            min={0}
            max={4096}
            value={bleed}
            onChange={(bleed) => change({ bleed })}
          />
        </div>
      </div>
      <div className="ps-line">
        <label className="ps-check">
          Background{' '}
          <input
            aria-label="Background color"
            type="color"
            value={color}
            disabled={clear}
            onChange={(e) => setColor(e.currentTarget.value)}
          />
        </label>
        <label className="ps-check">
          <input type="checkbox" checked={clear} onChange={(e) => setClear(e.currentTarget.checked)} />
          Transparent
        </label>
      </div>
      <small>
        Dimensions in pixels at 96 ppi.{!creating && ' Resizing the page keeps artwork at its current size.'}
      </small>
      {problem && <small role="alert">{problem}</small>}
    </Form>
  );
}

function Checks({ d, inline = false }: Props & { inline?: boolean }) {
  const issues = useMemo(() => preflight(d.doc), [d.doc]);
  const visit = ({ pageId, layerId }: PreflightIssue) => {
    const owner = layerId && d.all.find((p) => p.layers.some((l) => l.id === layerId));
    d.show(null);
    d.go(owner ? owner.id : pageId);
    d.setTool('move');
    if (layerId) d.select(layerId);
  };
  const names = new Map(d.doc.pages.map((p) => [p.id, p.name]));
  const message = !issues.length
    ? 'No layout issues found'
    : issues.length === 1
      ? '1 issue to review'
      : issues.length + ' issues to review';
  const title = (
    <span className={'ps-check' + (issues.length ? ' ps-warn' : '')}>
      <Glyph name={issues.length ? 'alert' : 'check'} />
      {inline && 'Preflight · '}
      {message}
    </span>
  );
  const list = (
    <div className="ps-list">
      {issues.map((issue, i) => {
        const name = names.get(issue.pageId);
        return (
          <Btn key={i} label={name + ' · ' + issue.message} onClick={() => visit(issue)}>
            <span className="ps-description">
              <strong>{name}</strong>
              <small>{issue.message}</small>
            </span>
            <Glyph name="chevronRight" />
          </Btn>
        );
      })}
    </div>
  );
  if (inline)
    return issues.length ? (
      <details className="ps-divider">
        <summary>{title}</summary>
        {list}
      </details>
    ) : (
      title
    );
  return (
    <div className="ps-content">
      {title}
      <small>
        Checked {pageCount(names.size)} for overset text, missing images, layout issues and broken links.
      </small>
      {list}
    </div>
  );
}

const formats = [
  ['png', 'PNG'],
  ['jpeg', 'JPEG'],
  ['webp', 'WebP'],
  ['svg', 'SVG'],
  ['pdf', 'PDF'],
  ['psd', 'PSD'],
] as const;
type Format = (typeof formats)[number][0];
const notes: Record<Format, string> = {
  png: 'A lossless image with transparency. All visible layers are merged.',
  jpeg: 'A compressed image. Transparent areas become white.',
  webp: 'A compressed image with transparency. Requires browser support for WebP export.',
  svg: 'Editable paths and text with embedded images. Fonts and effects can vary across viewers.',
  pdf: 'RGB at 96 ppi. Uses standard PDF fonts. Unsupported characters and complex effects are rendered as images.',
  psd: 'Separate pixel layers at page size. Text, paths and adjustments are rendered into the layers.',
};

function Export({ d }: Props) {
  const [format, setFormat] = useState<Format>(d.studio === 'layout' ? 'pdf' : 'png');
  const [scale, setScale] = useState(1);
  const [bleed, setBleed] = useState(false);
  const [marks, setMarks] = useState(false);
  const raster = format === 'png' || format === 'jpeg' || format === 'webp';
  const pdf = format === 'pdf';
  const current = pdf ? d.doc.pages[0]! : d.page;
  const hasBleed = pdf ? d.doc.pages.some((p) => p.bleed > 0) : current.bleed > 0;
  const extra = raster && bleed ? current.bleed * 2 : 0;
  const width = Math.ceil((current.width + extra) * (raster ? scale : 1));
  const height = Math.ceil((current.height + extra) * (raster ? scale : 1));
  const problem = raster && tooLarge(width, height);
  return (
    <Form
      d={d}
      action="Export"
      apply={() => d.export(format, raster ? scale : 1, bleed && (raster || pdf), marks && pdf)}
      disabled={problem}
    >
      <div className="ps-line">
        <Thumbnail doc={d.doc} item={current} />
        <span className="ps-description">
          <strong>
            {d.doc.title}.{format}
          </strong>
          <small>
            {pdf
              ? pageCount(d.doc.pages.length) + ' · Entire project'
              : current.name + ' · ' + width + ' × ' + height + ' px'}
          </small>
        </span>
      </div>
      <div className="ps-line">
        <label className="ps-label">
          Format
          <Menu label="Format" value={format} options={formats} onChange={(v) => setFormat(v as Format)} />
        </label>
        {raster && (
          <label className="ps-label">
            Scale
            <Menu
              label="Scale"
              value={String(scale)}
              options={[
                ['0.5', '0.5×'],
                ['1', '1×'],
                ['2', '2×'],
                ['3', '3×'],
                ['4', '4×'],
              ]}
              onChange={(v) => setScale(Number(v))}
            />
          </label>
        )}
      </div>
      <small>{notes[format]}</small>
      {(raster || pdf) && (
        <div className="ps-line">
          <label className="ps-check">
            <input
              type="checkbox"
              disabled={!hasBleed}
              checked={hasBleed && bleed}
              onChange={(e) => setBleed(e.currentTarget.checked)}
            />
            Include bleed
          </label>
          {pdf && (
            <label className="ps-check">
              <input type="checkbox" checked={marks} onChange={(e) => setMarks(e.currentTarget.checked)} />
              Trim marks
            </label>
          )}
          {!hasBleed && (
            <Btn label="Page setup" onClick={() => d.show('Page setup')}>
              Page setup
            </Btn>
          )}
        </div>
      )}
      {problem && (
        <small role="alert">
          Choose a smaller scale. Outputs can be up to 32 megapixels and 16,384 px per side.
        </small>
      )}
      {pdf && <Checks d={d} inline />}
    </Form>
  );
}

function Search({ d, commands }: DialogProps) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(-1);
  const mod = /Mac|iPad|iPhone/.test(navigator.platform) ? '⌘' : 'Ctrl';
  const shortcut = (c: Command) => c.shortcut?.replace('Mod', mod) ?? '';
  const words = query.toLowerCase().trim().split(/\s+/);
  const matches = commands.filter((c) => {
    const terms = (c.group + ' ' + c.label + ' ' + shortcut(c)).toLowerCase();
    return words.every((w) => terms.includes(w));
  });
  const selected = matches[index] && !matches[index]?.disabled ? index : matches.findIndex((c) => !c.disabled);
  const activeId = selected < 0 ? undefined : id + '-' + selected;
  useLayoutEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId, query]);
  const run = (command?: Command) => {
    if (!command || command.disabled || d.busy) return;
    d.show(null);
    command.run();
  };
  return (
    <div className="ps-content">
      <input
        data-initial
        type="search"
        className="rounded-sm"
        value={query}
        placeholder="Search commands…"
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        aria-label="Search commands"
        aria-controls={id}
        aria-expanded="true"
        aria-autocomplete="list"
        aria-activedescendant={activeId}
        onChange={(e) => {
          setQuery(e.currentTarget.value);
          setIndex(-1);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || selected < 0) return;
          if (e.key === 'Enter') {
            e.preventDefault();
            run(matches[selected]);
          }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const delta = e.key === 'ArrowUp' ? -1 : 1;
            let next = selected;
            do {
              next = (next + matches.length + delta) % matches.length;
            } while (matches[next]?.disabled);
            setIndex(next);
          }
        }}
      />
      <div className="ps-list ps-results" role="listbox" aria-label="Commands" id={id}>
        {matches.map((c, i) => (
          <button
            key={i}
            type="button"
            role="option"
            id={id + '-' + i}
            className="ps-btn rounded-sm"
            tabIndex={-1}
            aria-selected={selected === i}
            disabled={c.disabled}
            aria-disabled={c.disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => run(c)}
          >
            <span className="ps-description">{c.label}</span>
            <small>{c.group}</small>
            {c.shortcut && <kbd>{shortcut(c)}</kbd>}
          </button>
        ))}
      </div>
      {!matches.length && <small role="status">No commands match your search.</small>}
    </div>
  );
}

function Modal({ d, children }: Props & { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const backdrop = useRef(false);
  const id = useId();
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const field = el.querySelector<HTMLInputElement | HTMLTextAreaElement>('[data-initial]');
    field?.focus();
    field?.select();
    return () => el.close();
  }, []);
  const close = () => {
    if (!d.busy) d.show(null);
  };
  const outside = (x: number, y: number) => {
    const r = dialog.current!.getBoundingClientRect();
    return x < r.left || x > r.right || y < r.top || y > r.bottom;
  };
  return (
    <dialog
      ref={dialog}
      className="ps-dialog rounded-md"
      aria-labelledby={id}
      data-panel={d.panel}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => {
        backdrop.current = e.target === e.currentTarget && outside(e.clientX, e.clientY);
      }}
      onClick={(e) => {
        if (backdrop.current && e.target === e.currentTarget && outside(e.clientX, e.clientY)) close();
      }}
    >
      <div className="ps-caption">
        <h2 id={id}>{d.panel}</h2>
        <Btn label="Close" icon="close" disabled={!!d.busy} onClick={close} />
      </div>
      <fieldset disabled={!!d.busy}>{children}</fieldset>
      {(d.busy || d.error) && (
        <div className="ps-report" role={d.error ? 'alert' : 'status'}>
          {d.error || d.busy}
        </div>
      )}
    </dialog>
  );
}

export function Dialogs({ d, commands }: DialogProps) {
  let content: ReactNode;
  switch (d.panel) {
    case 'File':
      content = <FileMenu d={d} />;
      break;
    case 'Touch and Pencil':
      content = <TouchPanel d={d} />;
      break;
    case 'Version history':
      content = <History d={d} />;
      break;
    case 'Rename':
      content = <Rename d={d} />;
      break;
    case 'Edit text':
      content = <EditText d={d} />;
      break;
    case 'New project':
    case 'Page setup':
      content = <PageSetup d={d} />;
      break;
    case 'Transparency grid':
      content = <GridSettings d={d} />;
      break;
    case 'Preflight':
      content = <Checks d={d} />;
      break;
    case 'Export':
      content = <Export d={d} />;
      break;
    case 'Commands':
      content = <Search d={d} commands={commands} />;
      break;
    default:
      return null;
  }
  return (
    <Modal key={d.panel} d={d}>
      {content}
    </Modal>
  );
}
