import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

test('publish only reviewed paths, recover a blocked PR, reuse it, and protect manual changes', t => {
  const root = mkdtempSync(join(tmpdir(), 'forge-publish-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cwd = join(root, 'checkout');
  const files = join(root, 'artifact');
  const path = 'tooling/upstream/office-releases.json';
  const env = { ...process.env, PATH: root + ':' + process.env.PATH,
    GITHUB_REF: 'refs/heads/master', GITHUB_EVENT_NAME: 'schedule', GITHUB_REPOSITORY: 'test/forge',
    GITHUB_STEP_SUMMARY: join(root, 'summary'), GITHUB_RUN_ID: '1234' };
  mkdirSync(cwd);
  const run = (cmd, ...args) => execFileSync(cmd, args, { cwd, env, encoding: 'utf8', stdio: 'pipe' }).trim();
  const git = (...args) => run('git', ...args);
  const publish = () => run('bash', fileURLToPath(new URL('./propose.sh', import.meta.url)), 'tally', files);
  const branch = 'bot/embedded-tally-release';
  const ref = () => git('ls-remote', 'origin', 'refs/heads/' + branch).split('\t')[0];
  git('init', '-q', '-b', 'master');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'user.name', 'test');
  git('init', '--bare', '-q', join(root, 'remote'));
  git('remote', 'add', 'origin', join(root, 'remote'));
  git('commit', '--allow-empty', '-qm', 'base');
  env.GITHUB_SHA = git('rev-parse', 'HEAD');
  git('push', 'origin', 'master');
  mkdirSync(join(files, 'tooling/upstream/commands'), { recursive: true });
  const commands = 'tooling/upstream/commands/tally.txt';
  writeFileSync(join(files, commands), 'file.save');
  writeFileSync(join(files, 'extra'), 'ignored');
  writeFileSync(join(files, path), 'first');
  writeFileSync(join(root, 'gh'), `#!/bin/sh
if [ "$2" = list ]; then echo "$EXISTING"; exit 0; fi
if [ -n "$EXISTING" ]; then echo 'duplicate PR' >&2; exit 1; fi
echo 'GitHub Actions is not permitted to create or approve pull requests' >&2
exit 1
`, { mode: 0o755 });
  assert.match(publish(), /GitHub blocked/);
  assert.match(readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8'), /compare\/master/);
  const first = ref();
  assert.equal(git('ls-tree', '--name-only', '-r', first), commands + '\n' + path);
  git('reset', '--hard', 'HEAD');
  env.EXISTING = 'https://github.com/test/forge/pull/1';
  publish();
  assert.equal(ref(), first);
  git('reset', '--hard', 'HEAD');
  writeFileSync(join(files, path), 'second');
  publish();
  assert.equal(git('show', ref() + ':' + path), 'second');
  git('merge-base', '--is-ancestor', first, ref());
  assert.match(readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8'), /Updated existing/);
  git('reset', '--hard', 'HEAD');
  git('switch', '-qc', 'manual', ref());
  git('config', 'user.email', 'person@example.invalid');
  git('commit', '--allow-empty', '-qm', 'manual change');
  git('push', 'origin', 'HEAD:refs/heads/' + branch);
  git('switch', '-q', 'master');
  const manual = ref();
  assert.throws(publish, /manual changes/);
  assert.equal(ref(), manual);
  env.GITHUB_EVENT_NAME = 'pull_request';
  assert.throws(publish);
});

test('a scheduled single ZIP replaces all numbered WordCraft parts, including on refresh', t => {
  const root = mkdtempSync(join(tmpdir(), 'forge-quill-upgrade-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cwd = join(root, 'checkout');
  const files = join(root, 'artifact');
  const archive = 'tooling/vendor/quill/wordcraft-web.zip';
  const env = { ...process.env, PATH: root + ':' + process.env.PATH, GITHUB_REF: 'refs/heads/master',
    GITHUB_EVENT_NAME: 'schedule', GITHUB_REPOSITORY: 'test/forge', GITHUB_STEP_SUMMARY: join(root, 'summary') };
  const run = (cmd, ...args) => execFileSync(cmd, args, { cwd, env, encoding: 'utf8', stdio: 'pipe' }).trim();
  const git = (...args) => run('git', ...args);
  mkdirSync(join(cwd, 'tooling/vendor/quill'), { recursive: true });
  git('init', '-q', '-b', 'master');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'user.name', 'test');
  git('init', '--bare', '-q', join(root, 'remote'));
  git('remote', 'add', 'origin', join(root, 'remote'));
  for (const suffix of ['.00', '.01', '.notes']) writeFileSync(join(cwd, archive + suffix), 'old');
  git('add', '.');
  git('commit', '-qm', 'multipart release');
  env.GITHUB_SHA = git('rev-parse', 'HEAD');
  git('push', 'origin', 'master');
  writeFileSync(join(root, 'gh'), '#!/bin/sh\necho https://github.com/test/forge/pull/1\n', { mode: 0o755 });
  for (const path of [archive, 'tooling/upstream/commands/quill.txt', 'packages/quill/embedding/wordcraft-build.json',
    'packages/quill/embedding/wordcraft-release.json']) {
    mkdirSync(join(files, path, '..'), { recursive: true });
    writeFileSync(join(files, path), 'new');
  }
  for (const release of ['first', 'second']) {
    writeFileSync(join(files, archive), release);
    run('bash', fileURLToPath(new URL('./propose.sh', import.meta.url)), 'quill', files);
    const sha = git('ls-remote', 'origin', 'refs/heads/bot/embedded-wordcraft-release').split('\t')[0];
    assert.equal(git('show', sha + ':' + archive), release);
    assert.equal(git('ls-tree', '-r', '--name-only', sha, 'tooling/vendor/quill'), archive + '\n' + archive + '.notes');
    git('reset', '--hard', 'HEAD');
  }
});
