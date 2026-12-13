import { SegmentedControl } from '@nitro-forge/studio-workspace/ui';
import { useEffect, useRef, useState } from 'react';
import { layer, page, uid, type Layer, type Page, type Project } from '../../prism/embedding/model';
import { canLink, textFlow } from '../../prism/embedding/layout.web';
import { renderPage } from '../../prism/embedding/render.web';
import { Btn, Field, Menu } from './controls.web';
import type { Desk } from './desk.web';

export function Thumbnail({ doc, item }: { doc: Project; item: Page }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => setVisible(!!entries[0]?.isIntersecting));
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    const draw = window.setTimeout(() => {
      void renderPage(doc, item, false, 96 / Math.max(item.width, item.height))
        .then((image) => {
          const canvas = ref.current;
          if (cancelled || !canvas) return;
          canvas.width = image.width;
          canvas.height = image.height;
          canvas.getContext('2d')?.drawImage(image, 0, 0);
        })
        .catch(() => {
          if (!cancelled && ref.current) ref.current.getContext('2d')?.clearRect(0, 0, 96, 96);
        });
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(draw);
    };
  }, [doc, item, visible]);
  return (
    <span className="ps-thumb">
      <canvas ref={ref} aria-hidden />
    </span>
  );
}

function createMaster(d: Desk) {
  const { width, height, margin, bleed, background } = d.page;
  const master = page({ width, height, margin, bleed, background, name: 'Master ' + (d.doc.masters.length + 1) });
  if (d.commit('Add master', { ...d.doc, masters: [...d.doc.masters, master] })) d.go(master.id);
}

function addCounter(d: Desk) {
  const { width, height, margin } = d.page;
  const size = Math.min(Math.max(12, Math.round(width / 48)), 36, height / 2);
  const h = Math.ceil(size * 1.5);
  const inset = Math.min(margin, width / 6);
  d.add(
    [
      layer('text', {
        name: 'Page number',
        text: '{{page}} / {{pages}}',
        textAlign: 'right',
        fontSize: size,
        fill: d.color,
        fontWeight: 600,
        x: inset,
        width: width - inset * 2,
        y: Math.max(0, height - h - margin * 0.35),
        height: h,
      }),
    ],
    'Insert page number'
  );
}

function assign(d: Desk, id: string) {
  const next = { ...d.page };
  if (id) next.masterId = id;
  else delete next.masterId;
  d.update(id ? 'Apply master' : 'Remove master', next);
}

function showFrame(d: Desk, owner: Page, id: string) {
  if (owner.id !== d.page.id) d.go(owner.id);
  d.select(id);
}

/** Adding the page and connecting the two frames share one undo step. */
function continueStory(d: Desk, source: Layer) {
  const { width, height, background, margin, bleed, masterId } = d.page;
  const inset = Math.min(margin, width / 4, height / 4);
  const next: Layer = {
    ...source,
    id: uid(),
    name: 'Continuation',
    text: '',
    x: inset,
    y: inset,
    width: width - 2 * inset,
    height: height - 2 * inset,
    rotation: 0,
    visible: true,
    locked: false,
    flipX: false,
    flipY: false,
  };
  delete next.linkedFrameId;
  const target = page({
    name: 'Page ' + (d.doc.pages.length + 1),
    width,
    height,
    background,
    margin,
    bleed,
    ...(masterId && { masterId }),
    layers: [next],
  });
  const current = {
    ...d.page,
    layers: d.layers.map((l) => (l.id === source.id ? { ...l, linkedFrameId: next.id } : l)),
  };
  const pages = d.doc.pages.flatMap((p) => (p.id === current.id ? [current, target] : [p]));
  if (d.commit('Continue story on a new page', { ...d.doc, pages })) showFrame(d, target, next.id);
}

function changeLink(d: Desk, source: Layer, targetId: string) {
  const target = d.all.flatMap((p) => p.layers).find((l) => l.id === targetId);
  if (target && canLink(d.doc, source, target)) d.patch('Link text frames', { linkedFrameId: target.id });
  else if (!targetId)
    d.layersTo(
      'Unlink text frames',
      d.layers.map((l) => {
        if (l.id !== source.id) return l;
        const { linkedFrameId, ...rest } = l;
        return rest;
      })
    );
}

export function Pages({ d }: { d: Desk }) {
  const { pages, masters } = d.doc;
  const current = d.page;
  const index = pages.indexOf(current);
  const applied = masters.find((m) => m.id === current.masterId);
  const render = (p: Page, i: number, master: boolean) => {
    const source = masters.find((m) => m.id === p.masterId);
    const uses = master ? pages.filter((item) => item.masterId === p.id).length : 0;
    return (
      <Btn
        className="ps-sheet"
        key={p.id}
        label={(master ? 'Edit master ' : 'Open page ') + p.name}
        active={p.id === current.id}
        onClick={() => d.go(p.id)}
      >
        <span className="ps-sheet-index">{master ? 'M' : i + 1}</span>
        <Thumbnail item={p} doc={d.doc} />
        <span className="ps-sheet-caption">
          <strong>{p.name}</strong>
          <small>
            {master
              ? uses === 1
                ? '1 page'
                : uses + ' pages'
              : source?.name || p.width + ' × ' + p.height + ' px'}
          </small>
        </span>
      </Btn>
    );
  };
  return (
    <div className="ps-publication">
      <div className="ps-pub-actions">
        <Btn icon="plus" label="Add page" onClick={() => d.insertPage('blank')} />
        <Btn
          icon="copy"
          label={d.master ? 'Make page from master' : 'Duplicate page'}
          onClick={() => d.insertPage('duplicate')}
        />
        <Btn icon="up" label="Move page up" disabled={index <= 0} onClick={() => d.reorder(-1)} />
        <Btn
          icon="down"
          label="Move page down"
          disabled={index < 0 || index >= pages.length - 1}
          onClick={() => d.reorder(1)}
        />
        <Btn icon="edit" label="Rename page" onClick={() => d.rename('Page')} />
        <Btn
          icon="trash"
          label={d.master ? 'Delete master' : 'Delete page'}
          disabled={!d.master && pages.length === 1}
          onClick={() => d.removePage()}
        />
      </div>
      <div className="ps-pub-line">
        <span>{d.master ? 'Master page' : 'Page ' + (index + 1) + ' of ' + pages.length}</span>
        <Btn label="Page setup" onClick={() => d.show('Page setup')}>
          Page setup
        </Btn>
      </div>
      <div className="ps-pub-line ps-pub-divider">
        <strong>Pages</strong>
        <span>{pages.length}</span>
      </div>
      {pages.map((p, i) => render(p, i, false))}
      <div className="ps-pub-pair">
        <Field
          label="Margin"
          value={current.margin}
          min={0}
          max={Math.floor((Math.min(current.width, current.height) - 1) / 2)}
          onChange={(margin) => d.update('Page margins', { ...current, margin })}
        />
        <Field
          label="Bleed"
          value={current.bleed}
          min={0}
          max={4096}
          onChange={(bleed) => d.update('Page bleed', { ...current, bleed })}
        />
      </div>
      <div className="ps-pub-line">
        {d.master ? (
          <Btn
            label="Apply master to all pages"
            icon="master"
            onClick={() =>
              d.commit('Apply master to all pages', {
                ...d.doc,
                pages: pages.map((p) => ({ ...p, masterId: current.id })),
              })
            }
          >
            Apply to all pages
          </Btn>
        ) : (
          <>
            <span>Master</span>
            <Menu
              label="Apply master"
              value={current.masterId ?? ''}
              options={[['', 'None'], ...masters.map((m) => [m.id, m.name] as const)]}
              onChange={(id) => assign(d, id)}
            />
            {applied && <Btn label="Edit applied master" icon="edit" onClick={() => d.go(applied.id)} />}
          </>
        )}
      </div>
      <Btn label="Insert page number" className="ps-pub-wide" icon="pages" onClick={() => addCounter(d)}>
        Insert page number
      </Btn>
      <div className="ps-pub-line ps-pub-divider">
        <strong>Masters</strong>
        <Btn label="Create master from page" disabled={d.master} onClick={() => d.insertPage('master')}>
          From page
        </Btn>
        <Btn icon="plus" label="New blank master" onClick={() => createMaster(d)} />
      </div>
      {masters.map((p, i) => render(p, i, true))}
    </div>
  );
}

const families = [
  'Arial',
  'Arial Black',
  'Baskerville',
  'Courier New',
  'Georgia',
  'Helvetica',
  'Impact',
  'Palatino',
  'Times New Roman',
  'Trebuchet MS',
  'Verdana',
  'system-ui',
  'sans-serif',
  'serif',
  'monospace',
];

export function Typography({ d }: { d: Desk }) {
  const item = d.selected;
  if (!item || item.kind !== 'text') return null;
  const editable = !item.locked;
  const family = item.fontFamily || 'Arial';
  const bold = (item.fontWeight ?? 400) >= 600;
  const owners = d.master ? [d.page] : d.doc.pages;
  const frames = owners.flatMap((p) => p.layers.filter((l) => l.kind === 'text').map((target) => ({ p, target })));
  const previous = frames.find(({ target }) => target.linkedFrameId === item.id);
  const next = frames.find(({ target }) => target.id === item.linkedFrameId);
  const linked = new Map(
    frames.filter((f) => f.target.linkedFrameId).map((f) => [f.target.linkedFrameId, f.target])
  );
  // Exclude occupied inputs and upstream frames without scanning the project for each entry.
  const ancestors = new Set<string>();
  let parent: Layer | undefined = item;
  while (parent && !ancestors.has(parent.id)) {
    ancestors.add(parent.id);
    parent = linked.get(parent.id);
  }
  const candidates = frames.filter(
    ({ target: t }) => !ancestors.has(t.id) && (!linked.has(t.id) || linked.get(t.id) === item)
  );
  const overflow = textFlow(d.doc, d.page).get(item.id)?.overflow;
  return (
    <div className="ps-publication">
      <div className="ps-pub-line">
        <strong>Typography</strong>
        <Btn label="Edit text" icon="edit" disabled={!editable} onClick={() => d.show('Edit text')}>
          Edit text
        </Btn>
      </div>
      <div className="ps-pub-line">
        <Menu
          label="Font family"
          value={family}
          disabled={!editable}
          options={[...new Set([family, ...families])].map((f) => [f, f])}
          onChange={(fontFamily) => d.patch('Typeface', { fontFamily })}
        />
        <Field
          label="Size"
          value={item.fontSize ?? 24}
          min={1}
          max={10000}
          disabled={!editable}
          onChange={(fontSize) => d.patch('Text size', { fontSize })}
        />
      </div>
      <div className="ps-pub-actions">
        <Btn
          label="Bold"
          active={bold}
          icon="bold"
          disabled={!editable}
          onClick={() => d.patch('Text weight', { fontWeight: bold ? 400 : 700 })}
        />
        <Btn
          label="Italic"
          active={!!item.italic}
          icon="italic"
          disabled={!editable}
          onClick={() => d.patch('Italic', { italic: !item.italic })}
        />
        <Btn
          label="Underline"
          active={!!item.underline}
          icon="underline"
          disabled={!editable}
          onClick={() => d.patch('Underline', { underline: !item.underline })}
        />
      </div>
      <div className="ps-alignment" inert={!editable}>
        <SegmentedControl
          aria-label="Text alignment"
          value={item.textAlign ?? 'left'}
          options={[
            { value: 'left', label: 'Left' },
            { value: 'center', label: 'Center' },
            { value: 'right', label: 'Right' },
          ]}
          onChange={(value) => {
            if (editable && (value === 'left' || value === 'center' || value === 'right'))
              d.patch('Text alignment', { textAlign: value });
          }}
        />
      </div>
      <div className="ps-pub-pair">
        <Field
          label="Tracking"
          value={item.letterSpacing ?? 0}
          min={-1000}
          max={1000}
          step={0.1}
          disabled={!editable}
          onChange={(letterSpacing) => d.patch('Tracking', { letterSpacing })}
        />
        <Field
          label="Leading"
          value={item.lineHeight ?? 1.2}
          min={0.1}
          max={20}
          step={0.05}
          disabled={!editable}
          onChange={(lineHeight) => d.patch('Leading', { lineHeight })}
        />
        <Field
          label="Columns"
          value={item.columns ?? 1}
          min={1}
          max={64}
          disabled={!editable}
          onChange={(columns) => d.patch('Text columns', { columns: Math.round(columns) })}
        />
        <Field
          label="Gutter"
          value={item.gutter ?? 16}
          min={0}
          disabled={!editable || !(item.columns && item.columns > 1)}
          onChange={(gutter) => d.patch('Column gutter', { gutter })}
        />
      </div>
      <div className="ps-pub-line">
        <span>Flow to</span>
        <Menu
          label="Link text frame"
          value={item.linkedFrameId ?? ''}
          disabled={!editable || !candidates.length}
          options={[
            ['', 'None'],
            ...candidates.map(({ p, target }) => [target.id, p.name + ' · ' + target.name] as const),
          ]}
          onChange={(target) => changeLink(d, item, target)}
        />
        <Btn
          label="Unlink text frames"
          icon="unlink"
          disabled={!editable || !next}
          onClick={() => changeLink(d, item, '')}
        />
      </div>
      {(previous || next) && (
        <div className="ps-pub-line">
          {previous && (
            <Btn
              label="Previous text frame"
              icon="up"
              onClick={() => showFrame(d, previous.p, previous.target.id)}
            >
              Previous
            </Btn>
          )}
          {next && (
            <Btn label="Next text frame" icon="down" onClick={() => showFrame(d, next.p, next.target.id)}>
              Next frame
            </Btn>
          )}
        </div>
      )}
      {!!overflow && (
        <span role="status" className="ps-overset">
          Overset text · {Array.from(overflow).length} characters
        </span>
      )}
      {!next && !d.master && (
        <Btn
          label="Continue on new page"
          className="ps-pub-wide"
          icon="link"
          disabled={!editable}
          onClick={() => continueStory(d, item)}
        >
          Continue on new page
        </Btn>
      )}
    </div>
  );
}
