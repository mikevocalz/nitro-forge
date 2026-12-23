// Materialize the Quill build of WordCraft for a local, offline WebView.
// No module import or WASM fetch crosses a file:// origin at runtime.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

export const WORDCRAFT_RELEASE = JSON.parse(readFileSync(new URL('./wordcraft-build.json', import.meta.url), 'utf8'));

export function prepareWordCraft(zip, output) {
  const destination = resolve(output);
  if (existsSync(destination)) throw new Error('Choose a new WordCraft asset directory.');
  const digest = createHash('sha256').update(readFileSync(zip)).digest('hex');
  if (digest !== WORDCRAFT_RELEASE.sha256) throw new Error('Unexpected Quill WordCraft archive checksum.');
  mkdirSync(dirname(destination), { recursive: true });
  const scratch = mkdtempSync(join(dirname(destination), '.wordcraft-'));
  const source = join(scratch, 'wordcraft-web-' + WORDCRAFT_RELEASE.version);
  try {
    execFileSync('unzip', ['-q', resolve(zip), '-d', scratch]);
    const modules = readdirSync(source).filter(name => /^wordcraft-web-[a-f0-9]+\.js$/.test(name));
    if (modules.length !== 1) throw new Error('Expected one WordCraft JavaScript entry point.');
    const base = modules[0].slice(0, -3);
    const dataUrl = text => 'data:text/javascript;base64,' + Buffer.from(text).toString('base64');
    // Rewrite module specifiers only. wasm-bindgen also uses the original relative
    // name as a WASM import-object key, which must remain byte-for-byte identical.
    const module = readFileSync(join(source, modules[0]), 'utf8').replace(
      /^(import [^\n]+? from )(['"])(\.\/snippets\/[a-zA-Z0-9_.\/-]+\.js)\2/gm,
      (_, prefix, quote, path) => {
        if (path.split('/').includes('..')) throw new Error('Unexpected WordCraft helper path');
        return prefix + quote + dataUrl(readFileSync(join(source, path))) + quote;
      },
    );
    const compressed = gzipSync(readFileSync(join(source, base + '_bg.wasm')));
    // 192 KiB slices keep temporary Base64 strings and Uint8Arrays small.
    const slices = [];
    for (let i = 0; i < compressed.length; i += 196608) {
      slices.push('<script type="application/octet-stream">' + compressed.subarray(i, i + 196608).toString('base64') + '</script>');
    }
    const bridge = readFileSync(new URL('./wordcraft-page.js', import.meta.url), 'utf8');
    const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' data: blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; connect-src 'none'; frame-src 'none'; worker-src blob:; base-uri 'none'; form-action 'none'"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WordCraft</title>
<style>html,body,#wordcraft_canvas{margin:0;width:100%;height:100%;overflow:hidden}#wordcraft_canvas{display:block}#wordcraft_loading{position:fixed;inset:0;display:grid;place-items:center;pointer-events:none;font:16px system-ui}</style></head>
<body><canvas id="wordcraft_canvas" data-host="page"></canvas><div id="wordcraft_loading">Opening WordCraft…</div>
<script>${bridge}</script>${slices.join('')}
<script type="module">
try {
  const blocks = Array.from(document.querySelectorAll('script[type="application/octet-stream"]'));
  const gz = new ReadableStream({pull(controller) {
    const node = blocks.shift();
    if (!node) {controller.close(); return;}
    controller.enqueue(Uint8Array.from(atob(node.textContent), c => c.charCodeAt(0)));
    node.remove();
  }});
  const bytes = await new Response(gz.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const {default: init} = await import(${JSON.stringify(dataUrl(module))});
  await init({ module_or_path: bytes });
} catch (error) {
  document.getElementById('wordcraft_loading').textContent = String(error);
  document.getElementById('wordcraft_canvas').dispatchEvent(new CustomEvent('wordcraft:failed',{detail:{error:String(error)}}));
}
</script></body></html>`;
    const staged = join(scratch, 'bundle');
    mkdirSync(staged);
    writeFileSync(join(staged, 'index.html'), page);
    for (const file of readdirSync(source)) {
      if (/^(NOTICE$|ATTRIBUTION|LICENSE-|OFL-|QUILL-BUILD\.txt$|(rounded-avatars|scoped-control-corners|font-picker|title-controls)\.patch$)/.test(file)) cpSync(join(source, file), join(staged, file));
    }
    renameSync(staged, destination);
  } finally { rmSync(scratch, { recursive: true, force: true }); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 4) throw new Error('Usage: node wordcraft-assets.mjs <quill-release.zip> <new-output-directory>');
  prepareWordCraft(process.argv[2], process.argv[3]);
}
