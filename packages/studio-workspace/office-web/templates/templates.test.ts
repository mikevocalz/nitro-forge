import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { strFromU8, unzipSync } from 'fflate';
import { loadTemplates, type TemplateStudio } from './index.ts';
import { thumbs } from './thumbs.ts';

const balanced = (source: string) => {
  const open: string[] = [];
  for (const [, close, name, self] of source.matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>/g)) {
    if (close) assert.equal(open.pop(), name);
    else if (!self) open.push(name!);
  }
  assert.deepEqual(open, []);
};

for (const studio of ['quill', 'tally', 'pitch'] as TemplateStudio[]) test(studio + ' templates are whole Office files with current pictures', async () => {
  for (const { id, make } of await loadTemplates(studio)) {
    const bytes = make();
    assert.deepEqual(make(), bytes, id + ' is the same every time');
    assert.ok(bytes.length < 24_000, id + ' is small');
    const files = unzipSync(bytes);
    const types = strFromU8(files['[Content_Types].xml']!);
    for (const [path, body] of Object.entries(files)) {
      const source = strFromU8(body);
      balanced(source.replace(/<\?.*?\?>/g, ''));
      if (!path.endsWith('.rels') && path !== '[Content_Types].xml') assert.ok(types.includes(`"/${path}"`), path + ' has a content type');
      // Every relationship leads to a part.
      if (path.endsWith('.rels')) for (const [, target] of source.matchAll(/Target="([^"]+)"/g)) {
        const folder = path.replace(/_rels\/[^/]+$/, '');
        const full = new URL(target!, 'file:///' + folder).pathname.slice(1);
        assert.ok(files[full], `${id}: ${path} points at ${full}`);
      }
    }
    assert.equal(thumbs[studio + '/' + id]?.hash, createHash('sha256').update(bytes).digest('hex').slice(0, 16), `${id} changed: run render-office-templates.mjs`);
  }
});
