// Create a portable, local-file distribution for embedding Quill in an existing
// React Native app. The normal headless release remains independent of Studio UI.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import forgePlugin from '../../packages/ignition/plugin/withForge.cjs';
import { checkExports, hash, inside, json } from './archive-files.mjs';
import { readWorkspaceManifests } from './pack-tarballs.mjs';
import { tarballFileName } from './tarball-deps.mjs';
import { unpackArchive } from './unpack-archive.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const { values } = parseArgs({ options: {
  out: { type: 'string' }, ignition: { type: 'string' }, 'wordcraft-zip': { type: 'string' }, 'js-only': { type: 'boolean' },
} });
assert.ok(values.out && Boolean(values.ignition) !== Boolean(values['js-only']),
  'Usage: node tooling/release/pack-quill-kit.mjs --out <new directory> (--ignition <Quill-only native archive> | --js-only) [--wordcraft-zip <official WordCraft release.zip>]');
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
    forgePlugin.validateAssets(native, ['quill']);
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
      if (values['wordcraft-zip']) {
        pkg.exports['./wordcraft'] = './embedding/wordcraft.tsx';
        pkg.exports['./wordcraft/web'] = './embedding/wordcraft-frame.web.tsx';
        pkg.exports['./wordcraft/web-assets'] = './embedding/wordcraft-web-assets.cjs';
        pkg.exports['./wordcraft/plugin'] = './embedding/wordcraft-plugin.cjs';
        pkg.peerDependencies['react-native-webview'] = app.dependencies['react-native-webview'];
        pkg.peerDependenciesMeta['react-native-webview'] = { optional: true };
      }
    }
    for (const extra of ['README.md', 'THIRD_PARTY_NOTICES.md', 'licenses']) {
      if (existsSync(join(source, extra))) ship.add(extra);
    }
    for (const file of ship) {
      if (file === 'LICENSE') continue;
      cpSync(inside(source, file), inside(staged, file), { recursive: true,
        filter: path => !/\.test\.[cm]?[jt]sx?$/.test(path) });
    }
    if (component === 'ignition') {
      // This branch is the JS-only kit. Native projects embedding the optional
      // WordCraft WebView must not autolink a Rust archive that isn't shipped.
      writeFileSync(join(staged, 'react-native.config.cjs'),
        'module.exports = { dependency: { platforms: { ios: null, android: null } } };\n');
      for (const nativeOnly of ['Package.swift', 'NitroForgeV1.podspec', 'android']) {
        rmSync(join(staged, nativeOnly), { recursive: true, force: true });
      }
      delete pkg.swiftpmConfig;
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
  for (const name of ['react', 'react-native', 'react-native-nitro-modules', 'nitro-core', 'react-native-gesture-handler', 'react-native-svg', 'zustand', 'uniwind', 'tailwindcss']) {
    kit.runtime[name] = app.dependencies[name];
  }
  for (const name of ['@nyc-tron/core', '@nyc-tron/ui']) kit.runtime[name] = pin.packages[name].url;
  if (values['wordcraft-zip']) {
    const { WORDCRAFT_RELEASE } = await import('../../packages/quill/embedding/wordcraft-assets.mjs');
    const zip = resolve(values['wordcraft-zip']);
    assert.equal(hash(zip), WORDCRAFT_RELEASE.sha256, 'Expected the pinned upstream WordCraft archive');
    const file = new URL(WORDCRAFT_RELEASE.url).pathname.split('/').pop();
    cpSync(zip, join(archives, file));
    for (const resource of ['wordcraft-web-assets.cjs', 'wordcraft-release.json']) {
      cpSync(join(root, 'packages/quill/embedding', resource), join(archives, resource));
    }
    const webview = join(root, 'apps/example/node_modules/react-native-webview');
    const [packed] = JSON.parse(execFileSync('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', archives], {
      cwd: webview, encoding: 'utf8',
    }));
    assert.equal(packed.name, 'react-native-webview');
    assert.equal(packed.version, app.dependencies['react-native-webview']);
    for (const required of ['Package.swift', 'react-native-spm-prefix.h', 'react-native-webview.podspec', 'LICENSE']) {
      assert.ok(packed.files.some(entry => entry.path === required), `Packaged WebView is missing ${required}`);
    }
    kit.wordcraft = { file, sha256: WORDCRAFT_RELEASE.sha256, webview: {
      file: packed.filename, sha256: hash(join(archives, packed.filename)), version: packed.version,
    } };
  }
  writeFileSync(join(archives, 'kit.json'), JSON.stringify(kit, null, 2) + '\n');
  // Copy this stylesheet to the consuming app root. The @source paths are
  // relative to that root, independent of Forge's producer workspace.
  writeFileSync(join(archives, 'quill.css'), [
    "@import 'tailwindcss';", "@import 'uniwind';",
    "@import './node_modules/@nitro-forge/studio-workspace/src/theme.native.css';",
    "@source './node_modules/@nitro-forge/studio-workspace/src';",
    "@source './node_modules/@nitro-forge/editor-controls/src';",
    "@source './node_modules/@nitro-forge/icons/src';",
    "@source './node_modules/@nyc-tron/ui/dist/components';", '',
  ].join('\n'));
  cpSync(join(root, 'packages/quill/README.md'), join(archives, 'QUILL.md'));
  cpSync(join(root, 'tooling/release/install-quill-kit.mjs'), join(archives, 'install.mjs'));
  writeFileSync(join(archives, 'INSTALL.md'), `# Embedding Quill\n\nCopy this entire directory into your app (for example, vendor/quill-kit). From the app root run \`node vendor/quill-kit/install.mjs\`. The installer supports npm projects, verifies each archive and records relative tarball dependencies. Install your app’s existing dependencies first. Its installed React and React Native versions must match kit.json. Existing compatible dependency declarations are preserved. Review the exact React Native and Nitro versions in kit.json before installing.\n\nCopy quill.css to your app root (or merge its imports and @source paths into your existing Uniwind stylesheet). Configure withUniwindConfig in Metro with that CSS entry, then import the CSS in the app entry.\n\nImport the document API from \`@nitro-forge/quill\` and the React Native editor from \`@nitro-forge/quill/editor\`.\n\n${kit.mode === 'js-only' ? 'This JS-only kit has no native engine binaries. Use a supplied EngineHost or produce the native kit before opening documents through native Ignition.' : 'The included native Ignition archive was built for Quill alone. Set nitroForge.engines=quill in android/gradle.properties (Expo apps can set the engines plugin option to ["quill"]). Rebuild the native application after installation.'}\n\n${kit.wordcraft ? 'For a web app, stage the bundled browser editor with \`node vendor/quill-kit/wordcraft-web-assets.cjs public/engines/wordcraft\` and see QUILL.md for the iframe and Quill frame examples. For the native WebView editor, run the installer with --wordcraft and follow the native resource steps in QUILL.md.' : ''}\n`);
  renameSync(archives, destination);
  console.log(`Created ${kit.mode} Quill kit at ${destination}`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
