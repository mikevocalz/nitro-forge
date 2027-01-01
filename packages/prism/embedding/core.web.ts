import type { Project } from './model';

export interface Core {
  readonly state: Project;
  readonly undoLabel: string;
  readonly redoLabel: string;
  commit(label: string, next: Project): void;
  reset(next: Project): void;
  undo(): void;
  redo(): void;
}

interface Binding {
  memory: WebAssembly.Memory;
  prepare(length: number): number;
  execute(op: number): number;
  outputLength(): number;
}

const maxAssets = 96 * 1024 * 1024;
const invalid = () => new Error('Use a valid embedded PNG, JPEG or WebP image.');

export function dimensions(mime: string, data: string): [number, number] {
  // Read only the header. A JPEG with unusually large EXIF may have a later SOF marker.
  const header = atob(data.slice(0, 256 * 1024));
  const u8 = (i: number) => header.charCodeAt(i);
  const be16 = (i: number) => u8(i) * 256 + u8(i + 1);
  const le24 = (i: number) => u8(i) + u8(i + 1) * 256 + u8(i + 2) * 65536;
  if (mime === 'png' && header.startsWith('\x89PNG\r\n\x1a\n\0\0\0\rIHDR')) {
    return [be16(16) * 65536 + be16(18), be16(20) * 65536 + be16(22)];
  }
  if (mime === 'jpeg' && be16(0) === 0xffd8) {
    for (let i = 2; i + 8 < header.length && u8(i) === 255; ) {
      while (u8(i) === 255) i++;
      const marker = u8(i++);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return [be16(i + 5), be16(i + 3)];
      }
      const len = be16(i);
      if (len < 2 || marker === 0xda) break;
      i += len;
    }
  }
  if (mime === 'webp' && header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP') {
    switch (header.slice(12, 16)) {
      case 'VP8X':
        return [1 + le24(24), 1 + le24(27)];
      case 'VP8L':
        return [1 + (le24(21) % 16384), 1 + (Math.floor(le24(22) / 64) % 16384)];
      case 'VP8 ':
        return [(u8(26) + u8(27) * 256) % 16384, (u8(28) + u8(29) * 256) % 16384];
    }
  }
  throw invalid();
}

export function checkImage(url: string) {
  const prefix = /^data:image\/(png|jpeg|webp);base64,/.exec(url);
  if (!prefix) throw invalid();
  const data = url.slice(prefix[0].length);
  if (data.length % 4 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(data)) throw invalid();
  const [w, h] = dimensions(prefix[1]!, data);
  if (!(w > 0 && h > 0 && w <= 16384 && h <= 16384 && w * h <= 33554432))
    throw new Error('Image dimensions must fit 32 megapixels and 16,384 pixels per side.');
  return [w, h] as const;
}

interface Result {
  error?: string;
  project: Project;
  undoLabel: string;
  redoLabel: string;
  keep: number[];
}

/** Each instance owns its WASM memory, history and immutable image pool. A
 * project file still serializes as plain JSON with self-contained data URLs. */
export async function createCore(url: string, initial: Project): Promise<Core> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not load the Prism editor.');
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer());
  const wasm = instance.exports as unknown as Binding;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const assets = new Map<number, string>();
  const ids = new Map<string, number>();
  let sequence = 0;
  let current: Result;
  function run(op: number, label = '', project?: Project) {
    // Send only image handles. Repositioning a 20 MB photo must not send 20 MB
    // over the boundary for each edit, or retain a fresh copy in every undo step.
    const sizes: Record<string, number> = {};
    const pending = new Map<string, number>();
    let total = 0;
    const json = JSON.stringify({ label, project, sizes }, (key, value: unknown) => {
      if ((key !== 'src' && key !== 'mask') || value === undefined) return value;
      if (typeof value !== 'string') throw invalid();
      let id = ids.get(value) ?? pending.get(value);
      if (id === undefined) {
        if (value.length + total > maxAssets) throw new Error('Embedded images exceed 96 MiB.');
        checkImage(value);
        id = ++sequence;
        pending.set(value, id);
      }
      if (sizes[id] === undefined) total += value.length;
      sizes[id] = value.length;
      return id;
    });
    const input = encoder.encode(json);
    const start = wasm.prepare(input.length);
    if (!start) throw new Error('Project metadata exceeds 16 MiB.');
    new Uint8Array(wasm.memory.buffer, start, input.length).set(input);
    const address = wasm.execute(op);
    const result = JSON.parse(
      decoder.decode(new Uint8Array(wasm.memory.buffer, address, wasm.outputLength()))
    ) as Result;
    if (result.error) throw new Error(result.error);
    for (const [src, id] of pending) {
      assets.set(id, src);
      ids.set(src, id);
    }
    const retained = new Set(result.keep);
    for (const [id, src] of assets)
      if (!retained.has(id)) {
        assets.delete(id);
        ids.delete(src);
      }
    for (const page of [...result.project.pages, ...result.project.masters]) {
      for (const layer of page.layers) {
        if (layer.src !== undefined) layer.src = assets.get(Number(layer.src))!;
        if (layer.mask !== undefined) layer.mask = assets.get(Number(layer.mask))!;
      }
    }
    freeze(result.project);
    current = result;
  }
  run(0, '', initial);
  return {
    get state() {
      return current.project;
    },
    get undoLabel() {
      return current.undoLabel;
    },
    get redoLabel() {
      return current.redoLabel;
    },
    reset: (next) => run(0, '', next),
    commit: (label, next) => run(1, label, next),
    undo: () => run(2),
    redo: () => run(3),
  };
}

function freeze(value: unknown): void {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
}
