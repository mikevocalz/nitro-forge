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
  type Rect,
  type Studio,
} from '../../prism/embedding/model';
import type { Core } from '../../prism/embedding/core.web';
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
import { decodeImage, exportPSD, importPSD } from '../../prism/embedding/pixel.web';
import { flattenComposed, needsFlattening, verifyImages, renderLayer, renderPage } from '../../prism/embedding/render.web';
import {
  saveVersion,
  readVersion,
  listVersions,
  deleteDraft,
  type DraftVersion,
} from '../../quill/embedding/quill-draft-store.web';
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
  | 'New project'
  | 'Export'
  | 'Commands'
  | 'Edit text'
  | 'Page setup'
  | 'Preflight'
  | 'Rename'
  | 'Import'
  | 'Version history';
type View = { page: string; selection: string[] };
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
  bucket: 'Flood fill',
  clone: 'Clone stamp',
  selection: 'Marquee',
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
  private past: View[] = [];
  private future: View[] = [];
  private location(): View {
    return { page: this.page.id, selection: this.selection.slice() };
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
  area: Rect | undefined;
  clone: Point | undefined;
  pageId = '';
  color = '#ff6040';
  stroke = '#161724';
  lineWidth = 0;
  size = 42;
  opacity = 1;
  hardness = 0.82;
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
  status = 'Ready';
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
  setTool(tool: Tool) {
    this.points = [];
    this.node = -1;
    this.tool = tool;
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
    this.node = -1;
    this.pageId = id;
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
    this.counter++;
    this.status = 'Unsaved changes';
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
      this.core.commit(label, doc);
      this.future = [];
      this.past.push(view);
      if (this.past.length > 50) this.past.shift();
      this.changed();
      return true;
    } catch (e) {
      this.warn(e);
      return false;
    }
  }
  undo(redo = false) {
    if (!(redo ? this.core.redoLabel : this.core.undoLabel)) return;
    try {
      const view = this.location();
      redo ? this.core.redo() : this.core.undo();
      (redo ? this.past : this.future).push(view);
      const next = (redo ? this.future : this.past).pop();
      if (next) {
        if (this.pageId !== next.page) this.go(next.page);
        this.selection = next.selection;
      }
      this.node = -1;
      this.points = [];
      this.area = undefined;
      this.clone = undefined;
      this.changed();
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
  /** Goes just above the selected layer, and changes everything beneath it. */
  adjust(type: AdjustType) {
    const { width, height } = this.page;
    const { label } = adjustments[type];
    const next = layer('adjust', {
      name: label,
      width,
      height,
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
        'Remove page',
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
      if (this.counter === version) this.status = 'Saved in browser';
      if (this.panel === 'Version history' || this.panel === 'File' || this.inspector === 'History')
        void this.history();
    } catch {
      this.status = 'AutoSave failed';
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
      this.status = 'Local versions deleted';
      clearTimeout(this.timer);
    }
    await this.history();
  }
  async replace(doc: Project) {
    await verifyImages(doc);
    await this.flush();
    if (this.pending && !confirm('Discard the current unsaved changes?')) return;
    this.core.reset(doc);
    this.past = [];
    this.future = [];
    this.docKey = uid();
    this.deletedThrough = this.counter = this.downloaded = this.stored = 0;
    this.status = 'Ready';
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
  private download(format: string, blob: Blob) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = this.doc.title.replace(/[/\\]/g, '-') + '.' + format;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }
  save() {
    this.download('prism', new Blob([encoded(this.doc)], { type: 'application/octet-stream' }));
    this.downloaded = this.counter;
    if (!this.auto) this.status = 'Copy downloaded';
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
