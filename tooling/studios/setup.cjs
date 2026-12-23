#!/usr/bin/env node
'use strict';
// Put this studio's engine files where the app serves static files.
const fs = require('node:fs');
const path = require('node:path');

const { studio } = require('./studio.json');
const target = process.argv[2];
if (!target || process.argv.length > 3) {
  console.error(`Usage: npx forge-${studio}-setup <folder>   for example: npx forge-${studio}-setup public/forge`);
  process.exit(1);
}
const out = path.resolve(target);
if (studio === 'prism' || studio === 'folio') fs.cpSync(path.join(__dirname, 'files'), out, { recursive: true });
else if (studio === 'quill') require('./quill/wordcraft-web-assets.cjs').prepareWordCraftWeb(path.join(out, 'engines/wordcraft'));
else require('./upstream/office-web.cjs').prepareOfficeWeb(path.join(out, 'engines'), studio);
console.log(`${studio} files are in ${path.relative(process.cwd(), out) || '.'}`);
