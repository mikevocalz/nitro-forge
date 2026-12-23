import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TABLET_QUERY, isTablet } from './tablet.ts';

test('stylesheets use the same tablet query as the layout code', () => {
  for (const file of ['../production-web/tablet.css', '../prism-web/tablet.css', '../../quill/embedding/quill-ribbon.web.tsx']) {
    const queries = String(readFileSync(join(dirname(fileURLToPath(import.meta.url)), file))).match(/@media[^{]*pointer:coarse\) and[^{]*/g) ?? [];
    assert.ok(queries.length, file + ' has no tablet rules');
    for (const query of queries) assert.ok(query.includes(TABLET_QUERY), file + ': ' + query);
  }
});

test('servers and native apps never report a tablet browser', () => assert.equal(isTablet(), false));
