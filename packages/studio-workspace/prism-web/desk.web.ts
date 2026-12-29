import { loadGestures, saveGestures, type Gestures, type Tap } from './gestures.web';
import {
  PRISM_STUDIO,
  layer,
  page,
  project,
  uid,
  type Node,
  type Layer,
  type Page,
  type Point,
  type Project,
  type Studio,
} from '../../prism/embedding/model';
import type { Core } from '../../prism/embedding/core.web';
import type { Symmetry } from '../../prism/embedding/brush';
import { defaultBrush } from '../../prism/embedding/brushes';
import { currentSteps, presetLayers, type Preset } from '../../prism/embedding/looks';
import { combine, pack, unpack, type Look, type SelectMode, type Selection } from '../../prism/embedding/selection';
import { adjustMask, traced } from '../../prism/embedding/select.web';
import { Library } from './library.web';
import { fillLasso } from './selecting.web';
import { duplicatePage, asMaster } from '../../prism/embedding/layout.web';
import { adjustments, type AdjustType } from '../../prism/embedding/adjust';
import {
  canCombine,
  combineShapes,
  exportSvg,
  importSvg,
  pathLayer,
  pathNodes,
  resizeLayer,
  type Geometry,
} from '../../prism/embedding/vector.web';
import { decodeImage, exportPSD, importPSD, type ShapeFill } from '../../prism/embedding/pixel.web';
import { flattenComposed, needsFlattening, verifyImages, renderLayer, renderPage } from '../../prism/embedding/render.web';
import {
  saveVersion,
  readVersion,
  listVersions,
  deleteDraft,
  type DraftVersion,
} from '../../quill/embedding/quill-draft-store.web';
import { appearanceKey, readGrid, type TransparencyGrid } from './transparency';
import { example } from '../../prism/embedding/sample.web';

export type Tool =
  | 'move'
  | 'node'
  | 'pen'
  | 'pencil'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'polygon'
  | 'star'
  | 'text'
  | 'brush'
  | 'eraser'
  | 'bucket'
  | 'clone'
  | 'selection'
  | 'dropper'
  | 'gradient'
  | 'hand'
  | 'zoom'
  | 'crop';
export type Panel =
  | 'File'
  | 'Touch and Pencil'
  | 'New project'
  | 'Export'
  | 'Commands'
  | 'Edit text'
  | 'Transparency grid'
  | 'Page setup'
  | 'Preflight'
  | 'Rename'
  | 'Import'
  | 'Version history';
export type SelectKind = 'rect' | 'ellipse' | 'lasso' | 'wand' | 'brush';
export type Drawer = 'Brushes' | 'Presets' | 'Selection' | 'References';
export type FillKind = 'area' | 'gradient' | 'magic' | 'lasso';
/** What a held tool key goes back to. */
type Held = Pick<Desk, 'studio' | 'tool' | 'selectKind' | 'fillKind' | 'palette' | 'drawer' | 'selection'> & { key: string; at: number; used: number };
type View = { page: string; selection: string[]; area: ReturnType<typeof pack> | undefined };
/** A selection is a step of its own: the document does not change, but undo still takes it back. */
type Step = View & { label?: string };
type Version = Omit<DraftVersion, 'bytes'>;
export const hint: Record<Tool, string> = {
  move: 'Move',
  node: 'Node',
  pen: 'Pen',
  pencil: 'Pencil',
  rect: 'Rectangle',
  ellipse: 'Ellipse',
  line: 'Line',
  polygon: 'Polygon',
  star: 'Star',
  text: 'Text frame',
  brush: 'Paintbrush',
  eraser: 'Eraser',
  bucket: 'Fill',
  clone: 'Clone stamp',
  selection: 'Selection',
  dropper: 'Eyedropper',
  gradient: 'Gradient',
  hand: 'Hand',
  zoom: 'Zoom',
  crop: 'Crop page',
};
export const keys: Partial<Record<Tool, string>> = {
  move: 'V',
  node: 'A',
  pen: 'P',
  pencil: 'N',
  rect: 'M',
  ellipse: 'O',
  text: 'T',
  brush: 'B',
  eraser: 'E',
  bucket: 'G',
  clone: 'S',
  selection: 'R',
  dropper: 'I',
  hand: 'H',
  zoom: 'Z',
  crop: 'C',
};
export const tools: Record<Studio, Tool[]> = {
  vector: [
    'move',
    'node',
    'pen',
    'pencil',
    'rect',
    'ellipse',
    'polygon',
    'star',
    'line',
    'text',
    'gradient',
    'dropper',
    'hand',
    'zoom',
  ],
  pixel: [
    'move',
    'selection',
    'crop',
    'brush',
    'eraser',
    'bucket',
    'clone',
    'dropper',
    'text',
    'rect',
    'ellipse',
    'hand',
    'zoom',
  ],
  layout: ['move', 'node', 'text', 'pen', 'rect', 'ellipse', 'line', 'gradient', 'dropper', 'hand', 'zoom'],
};
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const clock = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export function report(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
function encoded(doc: Project) {
  return new TextEncoder().encode(JSON.stringify(doc)).buffer;
}
function withoutLinks(doc: Project): Project {
  const ids = new Set([...doc.pages, ...doc.masters].flatMap((p) => p.layers.map((l) => l.id)));
  const clean = (p: Page) => {
    const next = {
      ...p,
      layers: p.layers.map((l) => {
        if (!l.linkedFrameId || ids.has(l.linkedFrameId)) return l;
        const { linkedFrameId, ...rest } = l;
        return rest;
      }),
    };
    if (next.masterId && !doc.masters.some((m) => m.id === next.masterId)) delete next.masterId;
    return next;
  };
  return { ...doc, pages: doc.pages.map(clean), masters: doc.masters.map(clean) };
}
const plain = ({ mask, ...rest }: Layer) => JSON.stringify(rest);
export function duplicate(items: Layer[], offset = 16) {
  const ids = new Map(items.map((l) => [l.id, uid()]));
  return items.map((l) => {
    const { linkedFrameId, ...rest } = l;
    return {
      ...rest,
      id: ids.get(l.id)!,
      name: l.name + ' copy',
      x: l.x + offset,
      y: l.y + offset,
      ...(linkedFrameId && ids.has(linkedFrameId) && { linkedFrameId: ids.get(linkedFrameId)! }),
    };
  });
}
export class Desk {
  private revision = 0;
  // Keep the selected page and layers in step with the bounded project history.
  private past: Step[] = [];
  private future: Step[] = [];
  private packed = new WeakMap<Selection, ReturnType<typeof pack>>();
  private location(): View {
    const { area } = this;
    if (area && !this.packed.has(area)) this.packed.set(area, pack(area));
    return { page: this.page.id, selection: this.selection.slice(), area: area && this.packed.get(area) };
  }
  get undoLabel() {
    return this.past.at(-1)?.label ?? this.core.undoLabel;
  }
  get redoLabel() {
    return this.future.at(-1)?.label ?? this.core.redoLabel;
  }
  private listeners = new Set<() => void>();
  snapshot = () => this.revision;
  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => {
      this.listeners.delete(f);
    };
  };
  refresh = () => {
    this.revision++;
    this.listeners.forEach((f) => f());
  };
  studio: Studio = 'vector';
  tool: Tool = 'move';
  selection: string[] = [];
  points: Node[] = [];
  preview: { id: string; props: Partial<Layer> } | undefined;
  node = -1;
  area: Selection | undefined;
  selectKind: SelectKind = 'rect';
  selectMode: SelectMode = 'new';
  selectLook: Look = 'outline';
  contiguous = true;
  sampleAll = false;
  lasso: Point[] = [];
  lassoMode: SelectMode = 'new';
  clone: Point | undefined;
  pageId = '';
  color = '#ff6040';
  stroke = '#161724';
  lineWidth = 0;
  size = 42;
  opacity = 1;
  hardness = 0.82;
  brushIds = { brush: defaultBrush.id, eraser: defaultBrush.id };
  smoothing = 0;
  correct = true;
  symmetry: Symmetry = { mode: 'off', count: 6, x: 0, y: 0 };
  fillKind: FillKind = 'area';
  /** Magic fill reads its lines from every layer, or from one by id. */
  magicFrom = 'all';
  gap = 4;
  shapeFill: ShapeFill = 'solid';
  /** Grayscale on screen only, to judge light and dark. */
  values = false;
  drawer: Drawer | null = null;
  readonly library = new Library(() => this.tell('Browser storage is full or blocked. Changes last until you close this tab.'));
  tolerance = 24;
  panel: Panel | null = null;
  inspector: 'Layers' | 'Pages' | 'History' = 'Layers';
  palette: 'Color' | 'Swatches' | 'Adjust' | 'Effects' = 'Color';
  dock = true;
  compact = false;
  /** Tablet layout: panels are popovers, and `sheet` is the one that is open. */
  tablet = false;
  sheet: 'color' | 'layers' = 'layers';
  focus = false;
  grid = false;
  transparency = readGrid();
  guides = false;
  snap = true;
  rulers = true;
  zoom = 1;
  fit = 1;
  pan: Point = { x: 0, y: 0 };
  clipboard: Layer[] = [];
  error = '';
  notice = '';
  busy = '';
  titleTarget: 'Project' | 'Page' | 'Layer' = 'Project';
  fileInput: HTMLInputElement | null = null;
  place = false;
  auto = true;
  exiting = false;
  status = '';
  versions: Version[] = [];
  private docKey = uid();
  private counter = 0;
  private stored = 0;
  private deletedThrough = 0;
  private downloaded = 0;
  private timer = 0;
  private notification = 0;
  private saving: Promise<void> | undefined;
  constructor(readonly core: Core, readonly studioName: string = PRISM_STUDIO.title) {
    this.pageId = this.doc.pages[0]!.id;
    this.centreSymmetry();
    try {
      this.auto = localStorage.getItem('nitro-prism.autosave') !== 'off';
    } catch {
      /* Blocked storage is reported on write. */
    }
  }
  get doc() {
    return this.core.state;
  }
  get master() {
    return this.doc.masters.some((p) => p.id === this.pageId);
  }
  get page() {
    return this.all.find((p) => p.id === this.pageId) ?? this.doc.pages[0]!;
  }
  get all() {
    return [...this.doc.pages, ...this.doc.masters];
  }
  get layers() {
    return this.page.layers;
  }
  get selected() {
    return this.layers.find((l) => l.id === this.selection.at(-1));
  }
  get chosen() {
    return this.layers.filter((l) => this.selection.includes(l.id));
  }
  get canEdit() {
    return !!this.selected && !this.selected.locked;
  }
  get pending() {
    return this.counter > Math.max(this.stored, this.downloaded);
  }
  get scale() {
    return this.zoom * this.fit;
  }
  get paintFill() {
    return (
      (this.studio !== 'pixel' || this.tool === 'move') &&
      ['move', 'node', 'gradient', 'dropper'].includes(this.tool)
    );
  }
  get fill() {
    const l = this.selected;
    return this.paintFill && l && !l.locked && !['image', 'adjust'].includes(l.kind) && this.tool !== 'brush' && l.fill !== 'none'
      ? l.fill
      : this.color;
  }
  /** The clone stamp keeps a plain round tip, so copied detail stays clean. */
  get brush() {
    const { tool } = this;
    const held = tool === 'clone' ? defaultBrush : this.library.brush(this.brushIds[tool === 'eraser' ? 'eraser' : 'brush']);
    return held.hardness === this.hardness ? held : { ...held, hardness: this.hardness };
  }
  pickBrush(id: string) {
    const b = this.library.brush(id);
    this.brushIds[this.tool === 'eraser' ? 'eraser' : 'brush'] = b.id;
    this.size = b.size;
    this.opacity = b.opacity;
    this.hardness = b.hardness;
    if (!['eraser', 'brush', 'bucket'].includes(this.tool)) this.setTool('brush');
    this.refresh();
  }
  held: Held | undefined;
  /** Counts presses on the canvas, so a held key knows whether it was used. */
  presses = 0;
  pressing = false;
  /** Remembers the current tool before a key brings up another. */
  hold(key: string) {
    if (this.held) return;
    const { studio, tool, selectKind, fillKind, palette, drawer, selection } = this;
    this.held = { studio, tool, selectKind, fillKind, palette, drawer, selection, key, at: performance.now(), used: this.presses };
  }
  /** A tap keeps the new tool. A key that was held, or drawn with, gives the old one back when it is let go. */
  release(key?: string) {
    const from = this.held;
    if (!from || (key && key !== from.key)) return;
    if (this.pressing) {
      from.key = '';
      return;
    }
    this.held = undefined;
    if (performance.now() - from.at < 350 && this.presses === from.used) return;
    const kept = from.selection.length ? from.selection.filter((id) => this.layers.some((l) => l.id === id)) : this.selection;
    this.setTool(from.tool);
    const { studio, selectKind, fillKind, palette, drawer } = from;
    Object.assign(this, { studio, selectKind, fillKind, palette, drawer });
    if (from.studio !== 'pixel') this.selection = kept;
    this.refresh();
  }
  centreSymmetry() {
    this.symmetry = { ...this.symmetry, x: this.page.width / 2, y: this.page.height / 2 };
  }
  toggleDrawer(drawer: Drawer | null) {
    this.drawer = this.drawer === drawer ? null : drawer;
    if (this.drawer && (this.tablet || this.compact)) this.dock = false;
    this.refresh();
  }
  /** Closes the lasso and joins it to the selection in the way it was started. */
  finishLasso(mode = this.lassoMode) {
    const points = this.lasso;
    this.lasso = [];
    if (points.length < 3) return this.refresh();
    if (this.tool === 'bucket') return fillLasso(this, points);
    const shape = traced(this.page, (ctx) => points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))));
    this.setArea(combine(this.area, shape, mode), 'Lasso');
    this.refresh();
  }
  setArea(next: Selection | undefined, label = 'Select') {
    if (!next && !this.area) return;
    this.past.push({ ...this.location(), label });
    if (this.past.length > 80) this.past.shift();
    while (this.future.at(-1)?.label) this.future.pop();
    this.area = next;
    this.refresh();
  }
  warn = (e: unknown) => {
    this.error = report(e);
    this.refresh();
  };
  tell(s: string) {
    this.notice = s;
    window.clearTimeout(this.notification);
    this.notification = window.setTimeout(() => {
      this.notice = '';
      this.refresh();
    }, 3500);
    this.refresh();
  }
  async task(label: string, work: () => Promise<void>) {
    if (this.busy) return;
    this.busy = label;
    this.error = '';
    this.refresh();
    try {
      await work();
    } catch (e) {
      this.warn(e);
    } finally {
      this.busy = '';
      this.refresh();
    }
  }
  show(panel: Panel | null) {
    this.panel = panel;
    this.error = '';
    if (panel === 'Version history' || panel === 'File') void this.history();
    this.refresh();
  }
  rename(target: Desk['titleTarget']) {
    this.titleTarget = target;
    this.show('Rename');
  }
  setStudio(studio: Studio) {
    this.studio = studio;
    this.setTool('move');
    this.inspector = studio === 'layout' ? 'Pages' : 'Layers';
    this.palette = studio === 'pixel' ? 'Adjust' : 'Color';
    if (studio === 'pixel' && this.selected?.kind !== 'image') {
      const photo = [...this.layers].reverse().find((l) => l.kind === 'image' && !l.locked && l.visible);
      if (photo) this.selection = [photo.id];
    }
    this.guides = studio === 'layout';
    this.refresh();
  }
  gestures = loadGestures();
  /** Every control but the bar is out of sight. */
  quiet = false;
  setGestures(next: Partial<Gestures>) {
    this.gestures = { ...this.gestures, ...next };
    if (!saveGestures(this.gestures)) this.tell('This browser blocks storage, so these choices last until you leave.');
    this.refresh();
  }
  tap(action: Tap) {
    if (action === 'undo' || action === 'redo') this.undo(action === 'redo');
    else if (action === 'dropper') this.setTool('dropper');
    else if (action === 'eraser') this.setTool(this.tool === 'eraser' ? 'brush' : 'eraser');
    else if (action === 'fit') this.fitView();
    else if (action === 'hide') this.quiet = !this.quiet;
    this.refresh();
  }
  setTool(tool: Tool) {
    this.points = [];
    this.lasso = [];
    this.node = -1;
    this.tool = tool;
    if (this.drawer === 'Brushes' && tool !== 'brush' && tool !== 'eraser' && tool !== 'bucket') this.drawer = null;
    if (tool === 'clone') this.clone = undefined;
    if (this.compact || this.tablet) this.dock = false;
    if (this.studio === 'pixel' && ['brush', 'eraser', 'clone', 'bucket'].includes(tool)) this.palette = 'Color';
    this.refresh();
  }
  select(id?: string, add = false) {
    this.node = -1;
    this.clone = undefined;
    this.selection = !id
      ? []
      : !add
        ? [id]
        : this.selection.includes(id)
          ? this.selection.filter((i) => i !== id)
          : [...this.selection, id];
    this.refresh();
  }
  go(id: string) {
    this.points = [];
    this.lasso = [];
    this.node = -1;
    this.pageId = id;
    this.centreSymmetry();
    this.area = undefined;
    this.clone = undefined;
    this.selection = [];
    this.fitView();
  }
  fitView() {
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.refresh();
  }
  zoomBy(multiplier: number, offset: Point = { x: 0, y: 0 }) {
    const next = clamp(this.zoom * multiplier, 0.08, Math.max(12, 8 / this.fit));
    const factor = next / this.zoom;
    this.pan = { x: offset.x + (this.pan.x - offset.x) * factor, y: offset.y + (this.pan.y - offset.y) * factor };
    this.zoom = next;
    this.refresh();
  }
  private changed() {
    if (!this.all.some((p) => p.id === this.pageId)) this.go(this.doc.pages[0]!.id);
    this.selection = this.selection.filter((id) => this.layers.some((l) => l.id === id));
    const { area, page: p, symmetry } = this;
    if (area && (area.width !== Math.ceil(p.width) || area.height !== Math.ceil(p.height))) this.area = undefined;
    if (symmetry.x > p.width || symmetry.y > p.height) this.centreSymmetry();
    this.counter++;
    this.status = this.auto ? 'Not saved' : 'Not saved. AutoSave is off';
    clearTimeout(this.timer);
    if (this.auto)
      this.timer = window.setTimeout(() => {
        void this.flush();
      }, 750);
    this.refresh();
  }
  commit(label: string, doc: Project) {
    try {
      const view = this.location();
      const { state, undoLabel } = this.core;
      this.core.commit(label, doc);
      // The core keeps no step for an edit that changed nothing, so neither may this list.
      if (this.core.undoLabel === undoLabel && JSON.stringify(state) === JSON.stringify(this.core.state)) return true;
      this.future = [];
      this.past.push(view);
      if (this.past.length > 80) this.past.shift();
      this.changed();
      return true;
    } catch (e) {
      this.warn(e);
      return false;
    }
  }
  undo(redo = false) {
    if (!(redo ? this.redoLabel : this.undoLabel)) return;
    const [from, to] = redo ? [this.future, this.past] : [this.past, this.future];
    const next = from.at(-1);
    try {
      const view = this.location();
      if (!next?.label) redo ? this.core.redo() : this.core.undo();
      from.pop();
      to.push({ ...view, ...(next?.label && { label: next.label }) });
      if (next) {
        if (this.pageId !== next.page) this.go(next.page);
        this.selection = next.selection;
      }
      this.area = next?.area && unpack(next.area);
      this.node = -1;
      this.points = [];
      this.lasso = [];
      this.clone = undefined;
      if (next?.label) this.refresh();
      else this.changed();
    } catch (e) {
      this.warn(e);
    }
  }
  update(label: string, next: Page) {
    const replace = (p: Page) => (p.id === next.id ? next : p);
    return this.commit(label, {
      ...this.doc,
      pages: this.doc.pages.map(replace),
      masters: this.doc.masters.map(replace),
    });
  }
  layersTo(label: string, layers: Layer[], selected?: string[]) {
    if (this.update(label, { ...this.page, layers }) && selected) {
      this.selection = selected;
      this.refresh();
    }
  }
  patch(label: string, props: Partial<Layer>, id = this.selected?.id) {
    if (!id) return;
    this.layersTo(
      label,
      this.layers.map((l) =>
        l.id === id && (!l.locked || 'locked' in props || 'visible' in props) ? { ...l, ...props } : l
      )
    );
  }
  setFill(color: string) {
    this.color = color;
    if (this.canEdit && !['image', 'adjust'].includes(this.selected!.kind) && this.paintFill)
      this.patch('Fill color', { fill: color });
    this.refresh();
  }
  add(items: Layer[], label = 'Add layer') {
    this.layersTo(
      label,
      [...this.layers, ...items],
      items.map((l) => l.id)
    );
  }
  blank() {
    const { width, height } = this.page;
    this.add([layer('image', { width, height, name: 'Pixel layer', fill: 'none' })], 'New pixel layer');
    this.setTool('brush');
  }
  /** Where an adjustment goes: over the page, or only over what is selected on it. */
  private get reach() {
    const { width, height } = this.page;
    return this.area ? adjustMask(this.area, this.page) : { width, height };
  }
  private applied: string[] = [];
  /** Trying one preset after another swaps them. A preset that was changed since is left in place. */
  presetBase() {
    const top = this.layers.slice(-this.applied.length);
    const same = this.applied.length > 0 && top.length === this.applied.length && top.every((l, i) => plain(l) === this.applied[i]);
    return same ? this.layers.slice(0, -this.applied.length) : this.layers;
  }
  applyPreset(preset: Preset) {
    const next = presetLayers(preset, this.reach);
    this.layersTo('Apply ' + preset.name, [...this.presetBase(), ...next], [next.at(-1)!.id]);
    this.applied = this.layers.slice(-next.length).map(plain);
  }
  get steps() {
    return currentSteps(this.layers);
  }
  /** Goes just above the selected layer, and changes everything beneath it. */
  adjust(type: AdjustType) {
    const { label } = adjustments[type];
    const next = layer('adjust', {
      name: label,
      ...this.reach,
      adjust: { type, values: {} },
      ...(type === 'gradientMap' && { fill: '#241a4d', gradient: { end: '#ffd9a0', angle: 0 } }),
    });
    const at = this.selected ? this.layers.indexOf(this.selected) + 1 : this.layers.length;
    this.layersTo('Add ' + label.toLowerCase(), [...this.layers.slice(0, at), next, ...this.layers.slice(at)], [next.id]);
    this.setTool('move');
    this.palette = 'Adjust';
    this.dock = true;
    this.refresh();
  }
  get canClip() {
    return this.canEdit && this.layers.indexOf(this.selected!) > 0;
  }
  toggleClip() {
    if (!this.canClip) return;
    const clip = !this.selected!.clip;
    this.patch(clip ? 'Clip to layer below' : 'Release clip', { clip });
  }
  get shapes() {
    return this.chosen.length > 1 && this.chosen.every(canCombine);
  }
  combine(operation: Geometry) {
    void this.task('Combining shapes', async () => {
      const items = this.chosen;
      const next = await combineShapes(items, operation);
      const top = items.at(-1)!;
      this.layersTo(
        operation + ' shapes',
        this.layers.flatMap((l) => (l === top ? [next] : items.includes(l) ? [] : [l])),
        [next.id]
      );
    });
  }
  remove() {
    const keep = this.layers.filter((l) => l.locked || !this.selection.includes(l.id));
    if (keep.length === this.layers.length) return;
    const clean = (p: Page) => (p.id === this.page.id ? { ...p, layers: keep } : p);
    this.commit(
      'Delete layers',
      withoutLinks({ ...this.doc, pages: this.doc.pages.map(clean), masters: this.doc.masters.map(clean) })
    );
  }
  moveLayer(id: string, index: number) {
    const moved = [...this.layers];
    const at = moved.findIndex((l) => l.id === id);
    if (at < 0 || at === index || moved[at]!.locked) return;
    moved.splice(index, 0, moved.splice(at, 1)[0]!);
    this.layersTo('Reorder layers', moved, [id]);
  }
  nudge(dx: number, dy: number) {
    if (!this.chosen.some((l) => !l.locked)) return;
    this.layersTo(
      'Nudge',
      this.layers.map((l) => (!l.locked && this.selection.includes(l.id) ? { ...l, x: l.x + dx, y: l.y + dy } : l))
    );
  }
  rasterize() {
    const item = this.selected;
    if (!item || item.locked || item.kind === 'adjust') return;
    if (item.linkedFrameId || this.all.some((p) => p.layers.some((l) => l.linkedFrameId === item.id)))
      return this.tell('Unlink this text frame before rasterizing.');
    void this.task('Rasterizing', async () => {
      const canvas = await renderLayer(this.doc, this.page, item);
      const next = layer('image', {
        id: item.id,
        name: item.name,
        width: canvas.width,
        height: canvas.height,
        opacity: item.opacity,
        visible: item.visible,
        blend: item.blend,
        clip: !!item.clip,
        src: canvas.toDataURL(),
      });
      this.layersTo(
        'Rasterize',
        this.layers.map((l) => (l.id === item.id ? next : l))
      );
    });
  }
  finishPath(closed: boolean) {
    if (this.points.length < 2) return;
    const nodes = this.points.slice();
    if (closed) nodes[nodes.length - 1] = { ...nodes.at(-1)!, close: true };
    this.add(
      [
        pathLayer(nodes, {
          name: 'Curve',
          stroke: this.color,
          strokeWidth: this.lineWidth || 3,
          fill: closed ? this.color : 'none',
        }),
      ],
      'Draw curve'
    );
    this.setTool('node');
  }
  convert() {
    const item = this.selected;
    if (!item || item.locked || ['image', 'text', 'adjust'].includes(item.kind)) return;
    this.patch('Convert to curves', { nodes: pathNodes(item), kind: 'path' });
    this.setTool('node');
  }
  insertPage(mode: 'blank' | 'duplicate' | 'master') {
    const p = this.page;
    const pages = [...this.doc.pages];
    const next =
      mode === 'master'
        ? asMaster(p)
        : mode === 'duplicate'
          ? duplicatePage(p)
          : page({
              name: 'Page ' + (pages.length + 1),
              width: p.width,
              height: p.height,
              margin: p.margin,
              bleed: p.bleed,
            });
    if (mode !== 'master') pages.splice(this.master ? pages.length : pages.indexOf(p) + 1, 0, next);
    if (
      this.commit(mode === 'master' ? 'Create master' : 'Add page', {
        ...this.doc,
        pages,
        masters: mode === 'master' ? [...this.doc.masters, next] : this.doc.masters,
      })
    )
      this.go(next.id);
  }
  removePage() {
    if (!this.master && this.doc.pages.length === 1) return;
    const keep = (p: Page) => p.id !== this.pageId;
    if (
      this.commit(
        'Delete page',
        withoutLinks({ ...this.doc, pages: this.doc.pages.filter(keep), masters: this.doc.masters.filter(keep) })
      )
    )
      this.go(this.doc.pages[0]!.id);
  }
  reorder(offset: number) {
    const pages = [...this.doc.pages];
    const i = pages.indexOf(this.page);
    if (i < 0 || !pages[i + offset]) return;
    pages.splice(i + offset, 0, pages.splice(i, 1)[0]!);
    this.commit('Move page', { ...this.doc, pages });
  }

  setTransparency(grid: TransparencyGrid) {
    this.transparency = grid;
    try {
      localStorage.setItem(appearanceKey, JSON.stringify(grid));
    } catch {
      this.tell('The transparency setting applies only to this tab.');
    }
    this.refresh();
  }
  toggleAuto() {
    this.auto = !this.auto;
    try {
      localStorage.setItem('nitro-prism.autosave', this.auto ? 'on' : 'off');
    } catch {
      this.tell('This setting applies only to this tab.');
    }
    if (this.auto && this.stored < this.counter) void this.flush();
    this.refresh();
  }
  async flush() {
    while (this.saving) {
      try {
        await this.saving;
      } catch {
        return;
      }
    }
    if (!this.auto || Math.max(this.deletedThrough, this.stored) >= this.counter) return;
    const version = this.counter;
    this.status = 'Saving…';
    this.refresh();
    try {
      this.saving = saveVersion(
        { docKey: this.docKey, title: this.doc.title, id: uid(), timestamp: Date.now(), bytes: encoded(this.doc) },
        'prism'
      );
      await this.saving;
      this.stored = version;
      if (this.counter === version) this.status = 'Saved ' + clock();
      if (this.panel === 'Version history' || this.panel === 'File' || this.inspector === 'History')
        void this.history();
    } catch {
      this.status = 'Not saved. Browser storage is full or blocked';
      this.warn('Browser storage is unavailable or full. Save a .prism copy to keep your changes.');
    } finally {
      this.saving = undefined;
      this.refresh();
    }
  }
  async history() {
    try {
      this.versions = await listVersions('prism');
      this.refresh();
    } catch (e) {
      this.warn(e);
    }
  }
  async forget(key: string) {
    if (!confirm('Delete the saved versions of this project from this browser?')) return;
    await this.saving;
    await deleteDraft(key, 'prism');
    if (key === this.docKey) {
      this.deletedThrough = this.counter;
      this.stored = 0;
      this.status = 'Not saved. Its versions were deleted';
      clearTimeout(this.timer);
    }
    await this.history();
  }
  async replace(doc: Project) {
    await verifyImages(doc);
    await this.flush();
    if (this.pending && !confirm('Discard the current unsaved changes?')) return;
    this.core.reset(doc);
    this.applied = [];
    this.past = [];
    this.future = [];
    this.docKey = uid();
    this.deletedThrough = this.counter = this.downloaded = this.stored = 0;
    this.status = '';
    this.panel = null;
    this.error = '';
    this.go(this.doc.pages[0]!.id);
    this.setTool('move');
  }
  restore(id: string) {
    void this.task('Opening copy', async () => {
      const record = await readVersion(id, 'prism');
      if (!record) throw new Error('Version no longer available.');
      await this.replace(JSON.parse(new TextDecoder().decode(record.bytes)));
    });
  }
  newProject(doc: Project = example()) {
    void this.task('Opening project', () => this.replace(doc));
  }
  pick(place = false) {
    this.place = place;
    this.show(null);
    const input = this.fileInput!;
    input.accept = (place ? '' : '.prism,.psd,') + '.png,.jpeg,.jpg,.webp,.svg';
    input.click();
  }
  open(file: File, place: boolean) {
    void this.task('Opening file', async () => {
      if (file.size > 112 * 1024 * 1024) throw new Error('File exceeds the 112 MiB limit.');
      const title = file.name.replace(/\.[^.]+$/, '');
      if (/\.prism$/i.test(file.name)) {
        await this.replace(JSON.parse(await file.text()));
        return;
      }
      let imported: Page;
      if (/\.svg$/i.test(file.name)) imported = importSvg(await file.text());
      else if (/\.psd$/i.test(file.name)) imported = await importPSD(file);
      else {
        if (!/\.(png|jpe?g|webp)$/i.test(file.name))
          throw new Error('Choose a .prism, PSD, SVG, PNG, WebP or JPEG file.');
        const canvas = await decodeImage(file);
        const { width, height } = canvas;
        imported = page({
          width,
          height,
          margin: 0,
          bleed: 0,
          background: 'none',
          layers: [layer('image', { name: title, width, height, src: canvas.toDataURL() })],
        });
      }
      if (place) {
        await verifyImages(project('Artwork', [imported]));
        const factor = Math.min(1, this.page.width / imported.width, this.page.height / imported.height);
        this.add(
          imported.layers.map((l) => ({
            ...resizeLayer(l, l.width * factor, l.height * factor),
            x: l.x * factor,
            y: l.y * factor,
            ...(l.fontSize && { fontSize: l.fontSize * factor }),
          })),
          'Place artwork'
        );
      } else await this.replace(project(title || 'Artwork', [imported]));
      if (imported.layers[0]?.name === 'PSD composite')
        this.tell('This PSD uses unsupported effects or groups. Opened the merged image.');
    });
  }
  download(format: string, blob: Blob, name = this.doc.title) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name.replace(/[/\\]/g, '-') + '.' + format;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }
  save() {
    this.download('prism', new Blob([encoded(this.doc)], { type: 'application/octet-stream' }));
    this.downloaded = this.counter;
    if (!this.auto) this.status = 'Saved ' + clock();
    this.show(null);
    this.tell('Downloaded an editable .prism copy');
  }
  export(format: string, scale = 1, bleed = false, marks = false) {
    void this.task('Exporting ' + format.toUpperCase(), async () => {
      const doc = this.doc,
        p = this.page;
      const layered = format === 'pdf' || format === 'psd' || format === 'svg';
      const flattened = layered && (format === 'pdf' ? doc.pages : [p]).some((item) => needsFlattening(doc, item));
      let blob: Blob;
      if (format === 'pdf') {
        const { exportPdf } = await import('../../prism/embedding/pdf.web');
        blob = new Blob([(await exportPdf(doc, renderPage, { bleed, marks, creator: this.studioName, prepare: (item) => flattenComposed(doc, item) })).slice().buffer], {
          type: 'application/pdf',
        });
      } else if (format === 'psd') {
        blob = new Blob([(await exportPSD(doc, await flattenComposed(doc, p), renderPage)).slice().buffer], {
          type: 'image/vnd.adobe.photoshop',
        });
      } else if (format === 'svg') blob = new Blob([exportSvg(doc, await flattenComposed(doc, p))], { type: 'image/svg+xml' });
      else {
        const canvas = await renderPage(doc, p, bleed, scale);
        if (format === 'jpeg') {
          const ctx = canvas.getContext('2d')!;
          ctx.globalCompositeOperation = 'destination-over';
          ctx.fillStyle = 'white';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (b) =>
              b && b.type === 'image/' + format
                ? resolve(b)
                : reject(new Error('This format is unavailable in your browser.')),
            'image/' + format,
            0.95
          )
        );
      }
      this.download(format, blob);
      this.show(null);
      this.tell(
        'Exported ' + format.toUpperCase() + (flattened ? '. Adjustments, clips and effects became pictures.' : '')
      );
    });
  }
}
