import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import catalog from '../../upstream.candidates.json' with { type: 'json' };
import routes from './review.json' with { type: 'json' };
import { history, digest, validateRoutes, collect, fetchHistory } from './queue.mjs';
import { validateCatalog, compareObserved, updateObserved } from './watch.mjs';

test('all counterpart and shared-source routes are present and pinned to their owners', () => {
  validateRoutes(validateCatalog(catalog), routes);
  const required = {
    Prism: 'photocraft vectorcraft designcraft figcraft lightcraft procraft lightcraft-android',
    Quill: 'wordcraft wordcraft-android', Tally: 'gridcraft gridcraft-android', Pitch: 'deckcraft',
    Shared: 'craft-i18n craft-fonts craft-libs', Folio: 'pdfcraft pdfcraft-android',
    Splice: 'filmcraft filmcraft-android capcraft-android effectcraft', Cadence: 'soundcraft loopcraft',
    Draft: 'cadcraft solidcraft', Motion: 'anicraft', Scene: 'texturecraft materialcraft',
  };
  for (const [target, sources] of Object.entries(required)) {
    for (const name of sources.split(' ')) assert.equal(routes[name].target.split(' ')[0], target);
  }
  assert.throws(() => validateRoutes({ candidates: catalog.candidates.slice(1) }, routes));
  assert.throws(() => validateRoutes(catalog, { ...routes, photocraft: { ...routes.photocraft, after: 'HEAD' } }));
  for (const name of ['procraft', 'solidcraft']) {
    const moved = structuredClone(catalog);
    moved.candidates.find(c => c.name === name).repository = 'storytold/' + name;
    assert.throws(() => validateCatalog(moved));
  }
});

test('unavailable source cannot hide a healthy queue or advance the failed checkpoint', () => {
  const result = collect(catalog, routes, (entry, route) => {
    if (entry.name === 'photocraft') throw Error('offline');
    return { ...route, repository: entry.repository, head: 'd'.repeat(40), commits: [] };
  });
  assert.deepEqual(result.failures, ['photocraft']);
  assert.equal(result.heads.photocraft, catalog.candidates.find(c => c.name === 'photocraft').lastObservedSha);
  assert.equal(result.queues.vectorcraft.head, 'd'.repeat(40));
  assert.match(digest(routes, result.queues), /Fetch or ancestry check failed/);
});

test('nested PRs, squash merges and direct fixes survive observation and subsequent scans', t => {
  const dir = mkdtempSync(join(tmpdir(), 'forge-queue-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  const commit = title => git('commit', '-q', '--allow-empty', '-m', title);
  commit('base');
  const after = git('rev-parse', 'HEAD');
  const entry = { ...catalog.candidates[0], lastObservedSha: after };
  const route = { target: 'Prism', after };
  git('switch', '-qc', 'feature');
  commit('Add layer masks (#125)');
  git('switch', '-q', 'main');
  commit('Fix loss on save');
  git('merge', '--no-ff', 'feature', '-m', 'Merge pull request #130 from upstream/batch', '-m', 'Add features');
  const first = history(dir, entry, route, 'main');
  assert.deepEqual(first.commits.map(c => c.pr).filter(Boolean).sort(), ['125', '130']);
  assert.equal(first.commits.length, 3);
  assert.ok(first.commits.some(c => !c.pr && c.kind === 'fix'));
  const initial = { candidates: [entry] };
  const seen = updateObserved(initial, compareObserved(initial, { [entry.name]: first.head })).candidates[0];
  assert.equal(first.newSinceObservation.length, 3);
  const unchanged = history(dir, seen, route, 'main');
  assert.deepEqual(unchanged.commits, first.commits);
  assert.deepEqual(unchanged.newSinceObservation, []);
  commit('Fix issue ` </a> ![image](https://example.invalid) @someone');
  const next = history(dir, seen, route, 'main');
  assert.equal(next.commits.length, 4);
  assert.deepEqual(next.newSinceObservation, [next.head]);
  assert.deepEqual(history(dir, entry, { ...route, after: next.head }, 'main').newSinceObservation, []);
  const report = digest({ [entry.name]: route }, { [entry.name]: next });
  assert.match(report, /\/pull\/130/);
  assert.ok(!report.includes('issue `'));
  assert.equal(history(dir, seen, { ...route, after: first.head }, 'main').commits.length, 1);
  assert.throws(() => history(dir, seen, route, after), /merge-base/);
});

test('a transient fetch failure retries the same source once, with ancestry still required', () => {
  const [entry] = catalog.candidates;
  const attempts = [];
  assert.throws(() => fetchHistory(entry, routes[entry.name], (dir, ...args) => {
    attempts.push([dir, ...args]);
    if (attempts.length === 1) throw new Error('Connection interrupted');
    // A successful fetch without a valid FETCH_HEAD must still fail closed.
  }), /rev-parse/);
  assert.equal(attempts.length, 2);
  assert.deepEqual(attempts[0], attempts[1]);
  assert.equal(attempts[1].at(-2), 'https://github.com/' + entry.repository + '.git');
  let fails = 0;
  assert.throws(() => fetchHistory(entry, routes[entry.name], () => {
    fails++;
    throw new Error('Still offline');
  }), /Still offline/);
  assert.equal(fails, 2);
});
