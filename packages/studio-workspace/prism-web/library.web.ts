import type { Brush } from '../../prism/embedding/brush';
import { builtIn, defaultBrush, mine, readBrush, readBrushes, writeBrushes } from '../../prism/embedding/brushes';
import { builtInPresets, readPreset, type Preset, type Step } from '../../prism/embedding/looks';
import { uid } from '../../prism/embedding/model';

type Saved = { brushes: Brush[]; brushStars: string[]; recent: string[]; presets: Preset[]; presetStars: string[] };
const place = 'nitro-prism.library';
const texts = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string').slice(0, 500) : []);

/** Brushes and adjustment presets kept in this browser, apart from any project. */
export class Library {
  private saved: Saved = { brushes: [], brushStars: [], recent: [], presets: [], presetStars: [] };
  constructor(private failed: () => void) {
    try {
      const from = JSON.parse(localStorage.getItem(place) ?? '{}');
      this.saved = {
        brushes: Array.isArray(from.brushes) ? from.brushes.flatMap((b: Brush) => (typeof b?.id === 'string' ? (readBrush(b, b.id) ?? []) : [])) : [],
        presets: Array.isArray(from.presets) ? from.presets.flatMap((p: unknown) => readPreset(p) ?? []) : [],
        brushStars: texts(from.brushStars),
        presetStars: texts(from.presetStars),
        recent: texts(from.recent),
      };
    } catch {
      /* A damaged or blocked store starts empty. */
    }
  }
  private save(next: Partial<Saved>) {
    this.saved = { ...this.saved, ...next };
    try {
      localStorage.setItem(place, JSON.stringify(this.saved));
    } catch {
      this.failed();
    }
  }
  get brushes() {
    return [...this.saved.brushes, ...builtIn];
  }
  get presets() {
    return [...this.saved.presets, ...builtInPresets];
  }
  get recent() {
    return this.saved.recent.flatMap((id) => this.brushes.find((b) => b.id === id) ?? []);
  }
  brush = (id: string) => this.brushes.find((b) => b.id === id) ?? defaultBrush;
  owns = (id: string) => this.saved.brushes.some((b) => b.id === id) || this.saved.presets.some((p) => p.id === id);
  starred = (kind: 'brushStars' | 'presetStars', id: string) => this.saved[kind].includes(id);
  star(kind: 'brushStars' | 'presetStars', id: string) {
    const held = this.saved[kind];
    this.save({ [kind]: held.includes(id) ? held.filter((v) => v !== id) : [...held, id] });
  }
  used(id: string) {
    if (this.saved.recent[0] !== id) this.save({ recent: [id, ...this.saved.recent.filter((v) => v !== id)].slice(0, 8) });
  }
  addBrush(from: Brush, name: string) {
    const next = { ...from, id: uid(), set: mine, name };
    this.save({ brushes: [next, ...this.saved.brushes] });
    return next;
  }
  editBrush(id: string, props: Partial<Brush>) {
    this.save({ brushes: this.saved.brushes.map((b) => (b.id === id ? (readBrush({ ...b, ...props }, id) ?? b) : b)) });
  }
  removeBrush(id: string) {
    const not = (v: string) => v !== id;
    this.save({ brushes: this.saved.brushes.filter((b) => b.id !== id), recent: this.saved.recent.filter(not), brushStars: this.saved.brushStars.filter(not) });
  }
  exportBrushes = () => writeBrushes(this.saved.brushes);
  importBrushes(text: string) {
    const added = readBrushes(text, uid);
    this.save({ brushes: [...added, ...this.saved.brushes] });
    return added;
  }
  addPreset(name: string, steps: Step[]) {
    this.save({ presets: [{ id: uid(), name, steps }, ...this.saved.presets] });
  }
  renamePreset(id: string, name: string) {
    this.save({ presets: this.saved.presets.map((p) => (p.id === id ? { ...p, name } : p)) });
  }
  removePreset(id: string) {
    this.save({ presets: this.saved.presets.filter((p) => p.id !== id), presetStars: this.saved.presetStars.filter((v) => v !== id) });
  }
}
