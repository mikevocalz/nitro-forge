// Classic script included before WordCraft starts. The upstream editor reads
// and writes document bytes using its native canvas host-event contract.
(() => {
  const canvas = document.getElementById('wordcraft_canvas');
  const pending = new Map();
  let dirty = false;
  let ready = false;
  let lastDirty;
  let saveRequest;
  let counter = 0;
  const session = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  function emit(message) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(message));
    else window.dispatchEvent(new CustomEvent('nitro-quill:message', { detail: message }));
  }
  function reportDirty() {
    const unsaved = dirty || !!pending.size || !!saveRequest;
    if (lastDirty !== unsaved) {
      lastDirty = unsaved;
      emit({ type: 'dirty', dirty: unsaved });
    }
  }
  function decode(base64) {
    const maxBytes = 512 * 1024 * 1024; // WordCraft's MAX_OPEN_BYTES.
    const length = Math.floor(base64.length * 3 / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
    if (length > maxBytes) throw new Error('WordCraft accepts documents up to 512 MiB.');
    if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(base64);
    const bytes = new Uint8Array(length);
    for (let i = 0; i < base64.length; i += 32768) {
      const block = atob(base64.slice(i, i + 32768));
      for (let j = 0; j < block.length; j++) bytes[i * 3 / 4 + j] = block.charCodeAt(j);
    }
    return bytes;
  }
  function encode(bytes) {
    if (typeof bytes.toBase64 === 'function') return bytes.toBase64();
    const parts = [];
    // Each slice contains a multiple of three bytes so its Base64 can be joined.
    for (let i = 0; i < bytes.length; i += 24576) {
      parts.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))));
    }
    return parts.join('');
  }
  function reportError(id, e) {
    emit({ type: 'error', ...(id ? { id } : {}), message: e instanceof Error ? e.message : String(e) });
  }
  // WordCraft exposes tab selection via uiInspect but has no tab-change event.
  // Only sample when the native host is displaying a picker. Contextual tabs
  // and direct canvas selections can change without a document mutation.
  let watchingRibbon = false;
  let readingRibbon = false;
  let ribbonTimer;
  let lastTab;
  async function readRibbon() {
    if (!watchingRibbon || !ready || document.hidden || readingRibbon) return;
    readingRibbon = true;
    try {
      const { ui } = await window.wordcraft.uiInspect({});
      const tab = ui.backstage ? 'File' : ui.tab;
      if (watchingRibbon && typeof tab === 'string' && tab !== lastTab) {
        lastTab = tab;
        emit({ type: 'ribbonState', tab });
      }
    } catch { /* Startup and renderer restarts may briefly make inspection unavailable. */ }
    finally { readingRibbon = false; }
  }
  function refreshRibbon() {
    if (ribbonTimer !== undefined) clearInterval(ribbonTimer);
    ribbonTimer = undefined;
    if (watchingRibbon && ready && !document.hidden) {
      void readRibbon();
      ribbonTimer = setInterval(readRibbon, 1000);
    }
  }
  window.NitroQuillWordCraft = {
    watchRibbon(enabled) {
      watchingRibbon = enabled === true;
      lastTab = undefined;
      refreshRibbon();
    },
    async send(command) {
      const id = command?.id;
      try {
        if (!ready || typeof id !== 'string' || !id) throw new Error('WordCraft is not ready or a request ID is missing.');
        switch (command.type) {
          case 'open': {
            if (dirty || pending.size || saveRequest) throw new Error('Save and confirm the current file before opening another document.');
            if (typeof command.base64 !== 'string' || typeof command.name !== 'string' || !command.name) throw new Error('Expected a document name and bytes.');
            const bytes = decode(command.base64);
            canvas.dispatchEvent(new CustomEvent('wordcraft:open', { detail: { name: command.name, bytes } }));
            // Upstream queues the open. It has no file-opened receipt.
            emit({ type: 'opened', id });
            break;
          }
          case 'save': {
            if (saveRequest || pending.size) throw new Error('A save is awaiting confirmation.');
            saveRequest = id;
            reportDirty();
            try {
              await window.wordcraft.execute('file.save', {});
              emit({ type: 'dispatched', id });
            }
            catch (error) {
              if (saveRequest === id) saveRequest = undefined;
              reportDirty();
              throw error;
            }
            break;
          }
          case 'ribbon':
            if (typeof command.tab !== 'string' || !command.tab) throw new Error('Expected a ribbon tab name.');
            await window.wordcraft.execute('ui.tab', { tab: command.tab });
            void readRibbon();
            emit({ type: 'dispatched', id });
            break;
          case 'tool': {
            if (typeof command.tool !== 'string' || !command.tool) throw new Error('Expected a document tool name.');
            const result = await window.wordcraft.execute('ui.dialog', { name: command.tool });
            if (result?.dialog !== command.tool) throw new Error('This tool is unavailable for the current selection.');
            emit({ type: 'dispatched', id });
            break;
          }
          case 'retry':
            if (!pending.has(id)) throw new Error('Unknown pending save.');
            emit(pending.get(id));
            break;
          case 'ack':
            if (!pending.delete(id)) throw new Error('Unknown pending save.');
            emit({ type: 'acknowledged', id });
            reportDirty();
            break;
          default: throw new Error('Unknown WordCraft host command.');
        }
      } catch (e) { reportError(id, e); }
    },
  };
  document.addEventListener('visibilitychange', refreshRibbon);
  canvas.addEventListener('wordcraft:ready', event => {
    ready = true;
    refreshRibbon();
    emit({ type: 'ready', appVersion: event.detail.appVersion });
  });
  canvas.addEventListener('wordcraft:failed', event => reportError(undefined, event.detail.error));
  canvas.addEventListener('wordcraft:dirty', event => { dirty = event.detail.dirty; reportDirty(); });
  canvas.addEventListener('wordcraft:save', event => {
    const { name, saveAs, bytes } = event.detail;
    const id = saveRequest ?? (session + '-' + ++counter);
    saveRequest = undefined;
    const file = { type: 'file', id, name, saveAs, base64: encode(new Uint8Array(bytes)) };
    pending.set(id, file);
    reportDirty();
    emit(file);
  });
  window.addEventListener('beforeunload', event => {
    if (dirty || pending.size || saveRequest) { event.preventDefault(); event.returnValue = ''; }
  });
})();
