// Create a portable, local-file distribution for embedding Quill in an existing
// React Native app. The normal headless release remains independent of Studio UI.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { checkExports, hash, inside, json } from './archive-files.mjs';
import { readWorkspaceManifests } from './pack-tarballs.mjs';
import { tarballFileName } from './tarball-deps.mjs';
import { unpackArchive } from './unpack-archive.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const { values } = parseArgs({ options: {
  out: { type: 'string' }, ignition: { type: 'string' }, 'js-only': { type: 'boolean' },
} });
assert.ok(values.out && Boolean(values.ignition) !== Boolean(values['js-only']),
  'Usage: node tooling/release/pack-quill-kit.mjs --out <new directory> (--ignition <Quill-only native archive> | --js-only)');
const destination = resolve(values.out);
assert.ok(!existsSync(destination), 'Choose a new output directory');
mkdirSync(dirname(destination), { recursive: true });
const temp = mkdtempSync(join(dirname(destination), '.forge-quill-kit-'));
const archives = join(temp, 'archives');
const manifests = readWorkspaceManifests(root);
const components = ['ignition', 'quill', 'studio-workspace', 'studio-layout', 'icons', 'editor-controls'];
const kit = { mode: values.ignition ? 'native' : 'js-only', archives: {}, runtime: {} };
const pin = json(join(root, 'tooling/nyc-tron.json'));
const app = json(join(root, 'apps/example/package.json'));
const nitro = manifests.ignition.peerDependencies['nitro-core'];

try {
  mkdirSync(archives);
  let version = manifests.quill.version;
  if (values.ignition) {
    const native = unpackArchive(resolve(values.ignition), join(temp, 'native'));
    const pkg = json(join(native, 'package.json'));
    assert.equal(pkg.name, manifests.ignition.name);
    version = pkg.version;
    checkExports(native, pkg);
    const assets = json(join(native, 'native/assets.json'));
    assert.deepEqual(assets.engines, ['quill'], 'Supply an Ignition archive built with NF_ENGINES=quill');
    assert.equal(assets.nitroVersion, nitro);
    assert.equal(assets.sourceCommit, execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
      'Build the kit and native archive from the same Forge commit');
    for (const file of assets.files) assert.equal(hash(inside(native, file.path)), file.sha256, file.path);
    const name = tarballFileName(pkg.name, version);
    cpSync(resolve(values.ignition), join(archives, name));
    kit.archives[pkg.name] = { file: name, sha256: hash(join(archives, name)) };
  }

  // Build the normal Ignition and Quill entry points and editor declarations.
  for (const name of ['editor-controls', 'ignition', 'quill']) {
    execFileSync('corepack', ['pnpm', '--filter', manifests[name].name, 'build'], { cwd: root, stdio: 'inherit' });
  }
  for (const component of components) {
    if (component === 'ignition' && values.ignition) continue;
    const pkg = structuredClone(manifests[component]);
    const source = join(root, 'packages', component);
    const staged = join(temp, component, 'package');
    mkdirSync(staged, { recursive: true });
    pkg.version = version;
    // A kit is installed from all six local archives in one transaction. No
    // dependency on the unpublished Forge npm scope may escape this closure.
    for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
      for (const [name, spec] of Object.entries(pkg[field] ?? {})) {
        if (!String(spec).startsWith('workspace:')) continue;
        assert.ok(components.some(short => manifests[short].name === name), `Missing kit dependency ${name}`);
        pkg[field][name] = version;
      }
    }
    const ship = new Set(pkg.files ?? ['src']);
    if (component === 'editor-controls') ship.add('dist');
    if (component === 'quill') {
      ship.add('embedding');
      pkg.exports['./editor'] = './embedding/editor.tsx';
      pkg.peerDependencies['@nitro-forge/studio-workspace'] = version;
      pkg.peerDependenciesMeta = { ...pkg.peerDependenciesMeta, '@nitro-forge/studio-workspace': { optional: true } };
    }
    for (const extra of ['README.md', 'THIRD_PARTY_NOTICES.md', 'licenses']) {
      if (existsSync(join(source, extra))) ship.add(extra);
    }
    for (const file of ship) {
      if (file === 'LICENSE') continue;
      cpSync(inside(source, file), inside(staged, file), { recursive: true,
        filter: path => !/\.test\.[cm]?[jt]sx?$/.test(path) });
    }
    cpSync(existsSync(join(source, 'LICENSE')) ? join(source, 'LICENSE') : join(root, 'LICENSE'), join(staged, 'LICENSE'));
    delete pkg.devDependencies;
    delete pkg.scripts;
    delete pkg.files;
    writeFileSync(join(staged, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');
    checkExports(staged, pkg);
    const archive = tarballFileName(pkg.name, version);
    execFileSync('tar', ['-czf', join(archives, archive), '-C', dirname(staged), 'package']);
    kit.archives[pkg.name] = { file: archive, sha256: hash(join(archives, archive)) };
  }
  for (const name of ['react', 'react-native', 'react-native-nitro-modules', 'nitro-core', 'react-native-gesture-handler', 'react-native-svg', 'zustand']) {
    kit.runtime[name] = app.dependencies[name];
  }
  for (const name of ['@nyc-tron/core', '@nyc-tron/ui']) kit.runtime[name] = pin.packages[name].url;
  writeFileSync(join(archives, 'kit.json'), JSON.stringify(kit, null, 2) + '\n');
  cpSync(join(root, 'tooling/release/install-quill-kit.mjs'), join(archives, 'install.mjs'));
  writeFileSync(join(archives, 'INSTALL.md'), `# Embedding Quill\n\nCopy this entire directory into your app (for example, vendor/quill-kit). From the app root run \`node vendor/quill-kit/install.mjs\`. The installer verifies the files and uses npm to record relative tarball dependencies. Review the exact React Native and Nitro versions in kit.json before installing.\n\nImport the document API from \`@nitro-forge/quill\` and the React Native editor from \`@nitro-forge/quill/editor\`.\n\n${kit.mode === 'js-only' ? 'This JS-only kit has no native engine binaries. Use a supplied EngineHost or produce the native kit before opening documents through native Ignition.' : 'The included native Ignition archive was built for Quill alone. Rebuild the native application after installation.'}\n`);
  renameSync(archives, destination);
  console.log(`Created ${kit.mode} Quill kit at ${destination}`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
