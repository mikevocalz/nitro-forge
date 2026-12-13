import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const sha = /^[a-f0-9]{40}$/;
const git = (cwd, ...args) => execFileSync('git', args, {
  cwd, encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, timeout: 120_000,
  env: { ...process.env, GH_TOKEN: undefined, GITHUB_TOKEN: undefined, GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

// Review cursors live separately from observation and release pins. The bot
// never advances one, even when a release or an observation PR is merged.
export function validateRoutes(catalog, routes) {
  assert.deepEqual(Object.keys(routes).sort(), catalog.candidates.map(c => c.name).sort(),
    'Every source needs exactly one review route');
  for (const { target, after } of Object.values(routes)) {
    assert.match(target, /^[a-zA-Z][a-zA-Z0-9 ·/\-]{1,90}$/);
    assert.match(after, sha);
  }
}

function parseCommit(line) {
  const [id, subject, detail] = line.split('\x1f');
  assert.match(id, sha);
  const pr = /^(?:Merge pull request #)(\d+)\b/.exec(subject)?.[1]
    ?? /\(#(\d+)\)\s*$/.exec(subject)?.[1];
  const title = subject.startsWith('Merge pull request #') && detail && !/^Co-authored-by:/i.test(detail)
    ? detail : subject;
  const kind = /\b(fix(?:es|ed)?|regression|panic|crash|prevent|avoid|correct|repair|restore)\b/i.test(title) ? 'fix'
    : /\b(feat|add(?:s)?|support|implement|enable|introduce|new)\b/i.test(title) ? 'feature' : 'other';
  return { id, pr, kind, title: title.slice(0, 300) };
}

export function history(dir, entry, route, ref = 'FETCH_HEAD') {
  const head = git(dir, 'rev-parse', '--verify', ref + '^{commit}').trim();
  assert.match(head, sha);
  for (const anchor of new Set([route.after, entry.lastObservedSha])) {
    // A force push or missing base needs explicit reconciliation.
    git(dir, 'merge-base', '--is-ancestor', anchor, head);
  }
  const range = route.after + '..' + head;
  // No first-parent filter. Craft apps frequently batch several PRs into
  // another merge. A compare API response or first-parent list can miss them.
  const raw = git(dir, 'log', '--no-show-signature', '--no-decorate', '--topo-order',
    '--format=%H%x1f%s%x1f%b%x00', range);
  const commits = raw.split('\0\n').filter(Boolean).map(row => parseCommit(row.split('\n', 1)[0]));
  assert.equal(commits.length, Number(git(dir, 'rev-list', '--count', range)));
  assert.equal(new Set(commits.map(c => c.id)).size, commits.length);
  // The observation cursor can be thousands of commits ahead of review.
  // Use set subtraction across the DAG, even when a new merge brings old commits.
  const fresh = new Set(git(dir, 'rev-list', head, '^' + entry.lastObservedSha, '^' + route.after)
    .trim().split('\n').filter(Boolean));
  const newSinceObservation = commits.filter(c => fresh.has(c.id)).map(c => c.id);
  assert.equal(newSinceObservation.length, fresh.size);
  return { ...route, repository: entry.repository, head, commits, newSinceObservation };
}

// A bare, tree-less fetch reads the complete commit graph without installing,
// checking out or running any upstream files. Never forward a Forge token.
export function fetchHistory(entry, route, fetch = git) {
  const dir = mkdtempSync(join(tmpdir(), 'forge-observe-'));
  try {
    git(dir, 'init', '-q', '--bare');
    const args = ['-c', 'protocol.version=2', 'fetch', '--quiet', '--no-tags', '--filter=tree:0',
      'https://github.com/' + entry.repository + '.git', 'refs/heads/main'];
    // Retry a dropped fetch once. Never retry or relax ancestry checks.
    try { fetch(dir, ...args); }
    catch { fetch(dir, ...args); }
    return history(dir, entry, route);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function collect(catalog, routes, read = fetchHistory) {
  validateRoutes(catalog, routes);
  const queues = {}, failures = [], heads = {};
  for (const entry of catalog.candidates) {
    const { name } = entry;
    heads[name] = entry.lastObservedSha;
    try {
      const queue = read(entry, routes[name]);
      assert.match(queue.head, sha);
      queues[name] = queue;
      heads[name] = queue.head;
    } catch {
      // Do not include untrusted git stderr in GitHub action commands.
      failures.push(name);
    }
  }
  return { queues, failures, heads };
}

function safeTitle(value) {
  return value.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/[`]/g, "'").slice(0, 130);
}

export function digest(routes, queues) {
  const lines = [
    '# ArtCraft review queue', '',
    'Review ranges stay open until a maintainer updates the matching cursor in ' +
    '[review.json](../../tooling/upstream/review.json). Counts include nested merges and direct commits. ' +
    'These changes have not been verified in Forge.', '',
    'The daily run attaches every commit as JSON per source. The examples below use title hints only. ' +
    'The full list also includes unclassified work. [Review and test instructions](../../docs/upstream/ARTCRAFT_INTAKE_ROSTER.md).', '',
    '| Forge target | Source | Commits | Linked PRs | Range |',
    '| --- | --- | ---: | ---: | --- |',
  ];
  const examples = [];
  for (const [name, { target, after }] of Object.entries(routes)) {
    const queue = queues[name];
    if (!queue) {
      lines.push('| ' + target + ' | ' + name + ' | — | — | **Fetch or ancestry check failed** |');
      continue;
    }
    const { repository, commits, head } = queue;
    const url = 'https://github.com/' + repository;
    const count = new Set(commits.flatMap(c => c.pr ? [c.pr] : [])).size;
    const range = commits.length ? '/compare/' + after + '...' + head : '/commit/' + head;
    lines.push('| ' + target + ' | [' + name + '](' + url + ') | ' + commits.length + ' | ' +
      count + ' | [' + head.slice(0, 10) + '](' + url + range + ') |');
    if (!commits.length) continue;
    examples.push('', '### ' + target + ' (' + name + ')', '');
    for (const kind of ['fix', 'feature', 'other']) {
      const candidate = c => c.kind === kind && c.title && !/^(Merge |Tests?:|CI:|chore:)/i.test(c.title);
      const item = commits.find(c => c.pr && candidate(c)) ?? commits.find(candidate);
      if (!item) continue;
      const link = item.pr ? ' [PR ' + item.pr + '](' + url + '/pull/' + item.pr + ')' : '';
      examples.push('- ' + kind + ' [' + item.id.slice(0, 9) + '](' + url + '/commit/' + item.id + ')' +
        link + ' `' + safeTitle(item.title) + '`');
    }
  }
  return [...lines, ...examples, ''].join('\n');
}
