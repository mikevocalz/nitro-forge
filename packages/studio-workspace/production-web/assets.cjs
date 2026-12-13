// Keep PDF.js and its matching worker on the application's own origin.
const { mkdirSync, copyFileSync, cpSync } = require('node:fs');
const { join, dirname } = require('node:path');

module.exports = function prepareFolio(publicRoot) {
  const target = join(publicRoot, 'folio');
  mkdirSync(target, { recursive: true });
  const root = dirname(require.resolve('pdfjs-dist/package.json'));
  for (const dir of ['cmaps', 'standard_fonts', 'wasm']) {
    cpSync(join(root, dir), join(target, dir), { recursive: true });
  }
  for (const name of ['legacy/build/pdf.min.mjs', 'legacy/build/pdf.worker.min.mjs', 'LICENSE']) {
    copyFileSync(require.resolve('pdfjs-dist/' + name), join(target, name.replace('legacy/build/', '')));
  }
};
