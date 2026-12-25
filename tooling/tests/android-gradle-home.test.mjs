import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = new URL('../../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const action = read('.github/actions/android-gradle-home/action.yml');
const initScript = read('tooling/native/ci-gradle/init.d/central-mirror.gradle');
const properties = read('tooling/native/ci-gradle/gradle.properties');
const mirror = 'https://maven-central.storage-download.googleapis.com/maven2/';

// Every job that runs Gradle, split out of each workflow by its top-level key.
function gradleJobs() {
  const jobs = [];
  for (const file of readdirSync(new URL('.github/workflows/', root)).filter(name => name.endsWith('.yml'))) {
    const source = read('.github/workflows/' + file);
    const body = source.slice(source.indexOf('\njobs:\n'));
    const parts = body.split(/\n(?=  [a-z0-9_-]+:\n)/).slice(1);
    for (const job of parts) {
      if (!/gradle-assemble\.sh|\.\/gradlew /.test(job)) continue;
      jobs.push({ file, name: job.match(/^  ([a-z0-9_-]+):/)[1], job });
    }
  }
  return jobs;
}

test('every Gradle job restores the CI Gradle home first and saves the module cache right after its first build', () => {
  const jobs = gradleJobs();
  assert.deepEqual(jobs.map(({ file, name }) => file + ':' + name).sort(), [
    'app-identity.yml:rebranded-android-build', 'audio-sdk58-native-build.yml:android-native-build', 'board-skia-android-build.yml:android-native',
    'cadence-native-consumer.yml:android', 'forge-bluetooth-v1-codegen.yml:android-native-build',
    'forge-clean-consumer.yml:native-compile',
  ]);
  for (const { file, name, job } of jobs) {
    const steps = job.split(/\n(?=      - )/);
    const where = (pattern) => steps.findIndex(step => pattern.test(step));
    const restore = where(/uses: \.\/\.github\/actions\/android-gradle-home\n\s+with:\n\s+mode: restore\n/);
    const save = where(/uses: \.\/\.github\/actions\/android-gradle-home\n\s+with:\n\s+mode: save\n/);
    const build = where(/gradle-assemble\.sh|\.\/gradlew /);
    const java = where(/uses: actions\/setup-java@/);
    assert.ok(java >= 0 && java < restore && restore < build, file + ':' + name + ' restores after setup-java, before Gradle');
    assert.equal(save, build + 1, file + ':' + name + ' saves straight after the first Gradle build');
    assert.match(steps[java], /uses: actions\/setup-java@(v6|[0-9a-f]{40} # v6\.[0-9.]+)\n/);
    const key = step => step.match(/cache-key: (.+)/)[1];
    assert.equal(key(steps[restore]), key(steps[save]));
    assert.ok(key(steps[restore]).startsWith(file.replace('.yml', '') + '-' + name));
    assert.equal(steps.filter(step => step.includes('android-gradle-home')).length, 2);
    if (/matrix\.platform/.test(steps[build])) {
      for (const step of [steps[restore], steps[save]]) assert.match(step, /if: matrix\.platform == 'android'\n/);
    }
    // A change to the shared Gradle home reruns this workflow's Android job.
    const source = read('.github/workflows/' + file);
    const paths = source.slice(source.indexOf('  pull_request:'), source.indexOf('\n  workflow_dispatch:'));
    for (const path of ['.github/actions/android-gradle-home/**', 'tooling/native/ci-gradle/**']) {
      assert.ok(paths.includes(path), file + ' pull_request paths include ' + path);
    }
  }
});

test('the composite action restores and saves exactly the same module cache paths under one key', () => {
  const paths = [...action.matchAll(/path: \|\n((?: {10}.+\n)+)/g)].map(match => match[1]);
  assert.equal(paths.length, 3);
  assert.ok(paths.every(path => path === paths[0]));
  assert.equal(paths[0].trim().split('\n').map(line => line.trim()).join(' '),
    '~/.gradle/caches/modules-2 !~/.gradle/caches/modules-2/*.lock !~/.gradle/caches/modules-2/gc.properties');
  assert.equal(action.match(/key: \$\{\{ steps\.key\.outputs\.key \}\}/g).length, 3);
  assert.match(action, /uses: actions\/cache\/restore@[0-9a-f]{40} # v6\.[0-9.]+\n\s+with:[\s\S]+restore-keys: \$\{\{ steps\.key\.outputs\.prefix \}\}/);
  assert.match(action, /lookup-only: true/);
  assert.match(action, /if: inputs\.mode == 'save' && steps\.lookup\.outputs\.cache-hit != 'true'\n\s+uses: actions\/cache\/save@[0-9a-f]{40} # v6\.[0-9.]+/);
  assert.match(action, /PREFIX: android-gradle-v1-\$\{\{ runner\.os \}\}-\$\{\{ inputs\.cache-key \}\}-/);
  // The properties are appended, never replacing the runner's file.
  assert.match(action, /cat "\$SOURCE\/gradle\.properties"; \} >> "\$home\/gradle\.properties"/);
  assert.match(action, /cp "\$SOURCE\/init\.d\/central-mirror\.gradle" "\$home\/init\.d\/central-mirror\.gradle"/);
});

test('CI Gradle properties only lengthen the transient download retry Gradle already performs', () => {
  const settings = properties.split('\n').filter(line => line && !line.startsWith('#'));
  // Names read by ErrorHandlingModuleComponentRepository for module and plugin downloads.
  assert.deepEqual(settings, [
    'systemProp.org.gradle.internal.repository.max.tentatives=6',
    'systemProp.org.gradle.internal.repository.initial.backoff=2000',
  ]);
});

test('the Central mirror init script only changes the endpoint Gradle uses for Maven Central', () => {
  assert.equal(initScript.match(/https:\/\/[^'\s]+/g).sort().join(' '),
    ['https://maven-central.storage-download.googleapis.com/maven2/', 'https://repo.maven.apache.org/maven2', 'https://repo1.maven.org/maven2'].join(' '));
  assert.ok(initScript.indexOf('repo.name ==~ /MavenRepo[0-9]*/') < initScript.indexOf('repo.url?.'));
  for (const origin of ['plugins', 'settings.dependencyResolutionManagement.repositories', 'project.buildscript.repositories', 'project.repositories']) {
    assert.ok(initScript.includes('mirrorCentral(' + origin + ')'), origin);
  }
  assert.match(initScript, /filter\.excludeModuleByRegex\('\.\+', '\.\+\[\.\]gradle\[\.\]plugin'\)/);
  assert.match(initScript, /plugins\.isEmpty\(\) && files\.every/);
  const code = initScript.replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(code, /useModule|force\(|\.clear\(|remove|allowInsecureProtocol|credentials|includeGroup|addFirst/);
});

function gradle() {
  const probe = spawnSync('gradle', ['--version'], { encoding: 'utf8' });
  return probe.status === 0 ? 'gradle' : null;
}

test('with the init script, Gradle sees the mirror where Central was and in front of the implicit Plugin Portal', { skip: !gradle() && 'gradle is not on PATH' }, t => {
  const dir = mkdtempSync(join(tmpdir(), 'forge-gradle-home-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const home = join(dir, 'home');
  mkdirSync(join(home, 'init.d'), { recursive: true });
  cpSync(fileURLToPath(new URL('tooling/native/ci-gradle/init.d/central-mirror.gradle', root)), join(home, 'init.d/central-mirror.gradle'));
  const run = (name, settings) => {
    const project = join(dir, name);
    mkdirSync(project);
    writeFileSync(join(project, 'settings.gradle'), settings + "\nrootProject.name = '" + name + "'\n");
    writeFileSync(join(project, 'build.gradle'), `
buildscript { repositories { mavenCentral() } }
repositories {
  google()
  mavenCentral()
  maven { name = 'Other'; url = 'https://repo.maven.apache.org/maven2/' }
}
tasks.register('repos') { doLast {
  def show = { list -> list.collect { it.name + '=' + it.url }.join(',') }
  println 'PLUGINS ' + show(gradle.settings.pluginManagement.repositories)
  println 'BUILDSCRIPT ' + show(buildscript.repositories)
  println 'PROJECT ' + show(repositories)
} }
`);
    const result = spawnSync('gradle', ['-q', '--offline', '--no-daemon', '-g', home, 'repos'], { cwd: project, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return Object.fromEntries(result.stdout.trim().split('\n').filter(line => /^[A-Z]+ /.test(line)).map(line => [line.slice(0, line.indexOf(' ')), line.slice(line.indexOf(' ') + 1)]));
  };
  const portal = 'Gradle Central Plugin Repository=https://plugins.gradle.org/m2';
  const implicit = run('implicit', '');
  assert.equal(implicit.PLUGINS, 'MavenCentralMirror=' + mirror + ',' + portal);
  assert.equal(implicit.BUILDSCRIPT, 'MavenRepo=' + mirror);
  // Order, names and custom repositories stay as declared.
  assert.equal(implicit.PROJECT, 'Google=https://dl.google.com/dl/android/maven2/,MavenRepo=' + mirror + ',Other=https://repo.maven.apache.org/maven2/');
  const explicit = run('explicit', 'pluginManagement { repositories { mavenCentral(); google(); gradlePluginPortal() } }');
  assert.equal(explicit.PLUGINS, 'MavenRepo=' + mirror + ',Google=https://dl.google.com/dl/android/maven2/,' + portal);
  const portalOnly = run('portal-only', 'pluginManagement { repositories { gradlePluginPortal() } }');
  assert.equal(portalOnly.PLUGINS, portal);
});
