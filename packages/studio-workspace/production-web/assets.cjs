// Keep PDF.js and its matching worker on the application's own origin.
const { mkdirSync, copyFileSync, cpSync, readFileSync, writeFileSync } = require('node:fs');
const { gunzipSync } = require('node:zlib');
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

  // Load no OCR on startup. One local classic worker carries its own WASM and
  // English model, so recognition needs no CDN, language service or extra fetch.
  const model = require.resolve('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz');
  const core = require.resolve('tesseract.js-core/tesseract-core-lstm.wasm.js');
  const data = gunzipSync(readFileSync(model)).toString('base64');
  writeFileSync(join(target, 'ocr.worker.js'), [
    '// Third-party notices: OCR-NOTICES.txt and OCR-LICENSE.txt',
    readFileSync(core, 'utf8'),
    `const englishModel = "${data}";`,
    readFileSync(join(__dirname, 'folio-ocr.worker.js'), 'utf8'),
  ].join('\n'));
  copyFileSync(require.resolve('tesseract.js-core/LICENSE'), join(target, 'OCR-LICENSE.txt'));
  copyFileSync(join(__dirname, 'folio-ocr-notices.txt'), join(target, 'OCR-NOTICES.txt'));
};
