import { isWordCraftDocumentTool, isWordCraftRibbonTab, type WordCraftDocumentTool, type WordCraftRibbonTab } from './wordcraft-ribbon';
import { base64ToBytes, bytesToBase64 } from '@nitro-forge/ignition';

export interface WordCraftFile {
  name: string;
  bytes: Uint8Array;
}

export interface WordCraftWrite extends WordCraftFile {
  /** True when this output becomes the document's new file. False also covers export copies. */
  saveAs: boolean;
}

export interface WordCraftEditorHandle {
  /** Resolves when the upstream intake queue accepts the bytes. */
  open(file: WordCraftFile): Promise<void>;
  /** Resolves when the Save command is dispatched. Persistence goes through onWriteFile. */
  requestSave(): Promise<void>;
  openDocumentTool(tool: WordCraftDocumentTool): Promise<void>;
  selectRibbonTab(tab: WordCraftRibbonTab): Promise<void>;
  retrySave(): void;
  isDirty(): boolean;
}

export interface WordCraftEvents {
  onWriteFile: (file: WordCraftWrite) => Promise<void>;
  onError: (error: Error) => void;
  onReady?: (appVersion: string) => void;
  /** Includes contextual and custom tabs selected directly in the canvas. */
  onRibbonTabChange?: (tab: string) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

const asError = (value: unknown) => value instanceof Error ? value : new Error(String(value));
const safeName = (value: unknown): value is string =>
  typeof value === 'string' && !!value.trim() && value !== '.' && value !== '..' && !/[/\\\u0000-\u001f]/.test(value);

interface Request {
  reply: 'opened' | 'dispatched';
  resolve: () => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}
interface Write {
  id: string;
  file: WordCraftWrite;
  persisted: boolean;
}

/** One ordered write queue per WebView. Keep the first failed file until the host retries it. */
export class WordCraftSession implements WordCraftEditorHandle {
  private ready = false;
  private closed = false;
  private upstreamDirty = false;
  private reportedDirty = false;
  private sequence = 0;
  private requests = new Map<string, Request>();
  private writes: Write[] = [];
  private writing = false;
  private awaitingAck = false;
  private failed = false;

  constructor(
    private send: (message: Record<string, unknown>) => void,
    private events: () => WordCraftEvents,
  ) {}

  isDirty = () => this.upstreamDirty || this.writes.length > 0;

  private notifyDirty() {
    const dirty = this.isDirty();
    if (dirty === this.reportedDirty) return;
    this.reportedDirty = dirty;
    this.events().onDirtyChange?.(dirty);
  }

  private request(type: 'open' | 'save' | 'ribbon' | 'tool', fields: Record<string, unknown>) {
    if (!this.ready || this.closed) return Promise.reject(new Error('WordCraft is not ready.'));
    if (this.requests.size) return Promise.reject(new Error('A WordCraft command is still in progress.'));
    const id = `native-${++this.sequence}`;
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.requests.delete(id);
        reject(new Error(`WordCraft did not confirm the ${type} command.`));
      }, 30000);
      this.requests.set(id, { reply: type === 'open' ? 'opened' : 'dispatched', resolve, reject, timer });
      try { this.send({ type, id, ...fields }); }
      catch (error) { clearTimeout(timer); this.requests.delete(id); reject(asError(error)); }
    });
  }

  async open(file: WordCraftFile) {
    if (!this.ready || this.closed) throw new Error('WordCraft is not ready.');
    if (this.isDirty()) throw new Error('Save the current document before opening another file.');
    if (!safeName(file.name)) throw new Error('Supply the document filename without a directory.');
    if (file.bytes.byteLength > 512 * 1024 * 1024) throw new Error('WordCraft accepts files up to 512 MiB.');
    await this.request('open', { name: file.name, base64: bytesToBase64(file.bytes) });
  }

  requestSave = () => this.request('save', {});

  async openDocumentTool(tool: WordCraftDocumentTool) {
    if (!isWordCraftDocumentTool(tool)) throw new Error('Unknown WordCraft document tool.');
    await this.request('tool', { tool });
  }

  async selectRibbonTab(tab: WordCraftRibbonTab) {
    if (!isWordCraftRibbonTab(tab)) throw new Error('Unknown WordCraft ribbon tab.');
    await this.request('ribbon', { tab });
  }

  retrySave = () => {
    this.failed = false;
    this.awaitingAck = false;
    void this.drain();
  };

  private async drain() {
    const item = this.writes[0];
    if (!item || this.closed || this.failed || this.writing || this.awaitingAck) return;
    this.writing = true;
    try {
      if (!item.persisted) {
        await this.events().onWriteFile(item.file);
        item.persisted = true;
      }
      if (!this.closed && this.ready) {
        this.awaitingAck = true;
        this.send({ type: 'ack', id: item.id });
      }
    } catch (error) {
      this.failed = true;
      this.awaitingAck = false;
      if (!this.closed) this.events().onError(asError(error));
    } finally {
      this.writing = false;
      // Some hosts acknowledge synchronously.
      if (this.writes[0] !== item) void this.drain();
    }
  }

  receive(raw: string) {
    if (this.closed) return;
    try {
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') throw new Error('Invalid WordCraft response.');
      const { type, id } = data;
      switch (type) {
        case 'ready':
          if (!this.ready) {
            this.ready = true;
            this.events().onReady?.(String(data.appVersion ?? ''));
            void this.drain();
          }
          break;
        case 'ribbonState':
          if (typeof data.tab === 'string' && data.tab.length > 0 && data.tab.length <= 128) this.events().onRibbonTabChange?.(data.tab);
          break;
        case 'dirty':
          if (typeof data.dirty !== 'boolean') throw new Error('Invalid WordCraft dirty state.');
          this.upstreamDirty = data.dirty;
          this.notifyDirty();
          break;
        case 'opened':
        case 'dispatched':
        case 'error': {
          const pending = this.requests.get(id);
          if (pending && (type === pending.reply || type === 'error')) {
            clearTimeout(pending.timer);
            this.requests.delete(id);
            if (type === 'error') pending.reject(asError(data.message));
            else pending.resolve();
          } else if (type === 'error') throw asError(data.message);
          break;
        }
        case 'file':
          if (typeof id !== 'string' || !id || !safeName(data.name) || typeof data.base64 !== 'string' || typeof data.saveAs !== 'boolean')
            throw new Error('Invalid WordCraft file response.');
          if (!this.writes.some(item => item.id === id)) {
            this.writes.push({ id, persisted: false, file: { name: data.name, bytes: base64ToBytes(data.base64), saveAs: data.saveAs } });
            this.notifyDirty();
            void this.drain();
          }
          break;
        case 'acknowledged':
          if (this.writes[0]?.id === id && this.writes[0]?.persisted) {
            this.writes.shift();
            this.awaitingAck = false;
            this.notifyDirty();
            void this.drain();
          }
          break;
      }
    } catch (error) { this.events().onError(asError(error)); }
  }

  fail(error: Error) {
    this.ready = false;
    for (const request of this.requests.values()) {
      clearTimeout(request.timer);
      request.reject(error);
    }
    this.requests.clear();
    if (!this.closed) this.events().onError(error);
  }

  close() {
    this.closed = true;
    this.fail(new Error('WordCraft editor closed.'));
  }
}
