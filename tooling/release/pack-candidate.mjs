/**
 * F6 candidate packer: the eight release packages plus Ignition's prebuilt
 * Apple/Android payload, packed once into immutable archives for the clean
 * Expo consumer (native-consumer-smoke.mjs). Local files only: it never
 * publishes, tags or uploads.
 *
 * Packing is the release packer's: each package is staged (its built `lib/`
 * and the rest of its `files` allowlist), given the candidate version, and
 * packed by `packWithTarballDeps` from pack-tarballs.mjs, so archive names and
 * the `@nitro-forge/*` release-tarball-URL rewrite are exactly those of
 * `pnpm run check:packages`. Each archive is then checked by package-verify's
 * `verifyPackedPackage`, and by the candidate's own export, source-closure
 * and license-material checks.
 *
 * Build first (`pnpm run check:packages` builds, typechecks and verifies the
 * release set); a package with a build script and no lib/ fails.
 *
 *   node tooling/release/pack-candidate.mjs --native <merged native dir> \
 *     --output <new dir> --version 1.0.0-f6.<run>.<attempt>
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { checkExports, checkSourceClosure, files, hash, inside, json, requireDisk } from './archive-files.mjs';
import engineSelection from '../../packages/ignition/plugin/withForge.cjs';
import { unpackArchive } from './unpack-archive.mjs';
import { checkLicenseMembers } from './license-materials.mjs';
import { RELEASE_PACKAGES, formatSha256Sums, verifyPackedPackage } from './package-verify.mjs';
import { packWithTarballDeps, readWorkspaceManifests } from './pack-tarballs.mjs';
import { releaseTarballUrl, workspaceIndex } from './tarball-deps.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const { values } = parseArgs({ options: { native: { type: 'string' }, output: { type: 'string' }, version: { type: 'string' } } });
assert.match(values.version ?? '', /^\d+\.\d+\.\d+-[a-zA-Z0-9.-]+$/, 'Explicit prerelease candidate --version required; no stable/publication operation');
assert.ok(values.native && values.output, '--native and --output required');
const native = resolve(values.native), output = resolve(values.output);
assert.ok(!existsSync(output), 'Candidate output already exists; never replace immutable bytes');
const inventory = json(resolve(root, 'tooling/release/package-inventory.json'));
assert.deepEqual(inventory.packages, [...RELEASE_PACKAGES], 'package-inventory.json must list the release set of package-verify.mjs');
const manifests = readWorkspaceManifests(root);
const nitroPin = manifests.ignition.peerDependencies['react-native-nitro-modules'];
assert.equal(inventory.runtime['react-native-nitro-modules'], nitroPin, 'Inventory Nitro pin differs from Ignition peerDependencies');
assert.equal(inventory.runtime['nitro-core'], manifests.ignition.peerDependencies['nitro-core'], 'Inventory nitro-core pin differs from Ignition peerDependencies');
const sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const originalLicenseSha256 = hash(resolve(root, 'LICENSE'));
const payload = [];
for (const platform of ['apple', 'android']) {
  const fragment = json(resolve(native, `${platform}.json`));
  assert.equal(fragment.schemaVersion, 1);
  assert.equal(fragment.platform, platform);
  assert.equal(fragment.sourceCommit, sourceCommit, 'Native fragment/source identity mismatch');
  assert.equal(fragment.nitroVersion, nitroPin);
  assert.ok(fragment.files.length > 0);
  for (const entry of fragment.files) {
    const file = inside(native, entry.path);
    assert.equal(hash(file), entry.sha256, `Native fragment hash mismatch: ${entry.path}`);
    payload.push({ path: `native/${entry.path}`, sha256: entry.sha256 });
  }
}
assert.equal(hash(resolve(root, 'packages/ignition/cpp/nf_v1.h')), hash(resolve(root, 'rust/nf-sys/include/nf_v1.h')), 'Stale copied C ABI header');
const required = [
  'native/ForgeRust.xcframework/Info.plist',
  ...['ios-arm64', 'ios-arm64_x86_64-simulator'].flatMap(slice => [
    `native/ForgeRust.xcframework/${slice}/libnf_sys.a`, `native/ForgeRust.xcframework/${slice}/Headers/nf_v1.h`,
  ]),
  ...inventory.androidAbis.map(abi => `native/android/${abi}/libnf_sys.a`),
];
assert.equal(new Set(payload.map(p => p.path)).size, payload.length, 'Duplicate native fragment file');
for (const path of required) assert.ok(payload.some(p => p.path === path), `Incomplete native payload: ${path}`);
// Both platform builders write their actual Cargo feature selection alongside
// the library. Reject partial/mixed archives before using the selection as
// the consumer plugin's native capability declaration.
const markers = [
  'ForgeRust.engines.txt',
  ...inventory.androidAbis.map(abi => `android/${abi}/engines.txt`),
];
const engineLists = markers.map(marker => {
  assert.ok(payload.some(entry => entry.path === `native/${marker}`), `Missing native engine selection: ${marker}`);
  return engineSelection.parseEngineList(readFileSync(inside(native, marker), 'utf8'), marker);
});
const [engines] = engineLists;
for (const selection of engineLists) assert.deepEqual(selection, engines, 'Rust engines differ across native archives');
const licensing = json(resolve(native, 'licenses/provenance.json'));
assert.equal(licensing.sourceCommit, sourceCommit, 'Native license/source packet identity mismatch');
assert.equal(licensing.originalLicenseSha256, originalLicenseSha256);
assert.equal(licensing.cargoLockSha256, hash(resolve(root, 'Cargo.lock')));
assert.ok(licensing.components.some(p => p.name === 'nf-sys'), 'Missing resolved nf-sys provenance');
assert.deepEqual(files(resolve(native, 'licenses')).sort(), ['provenance.json', ...licensing.files.map(f => f.path)].sort(), 'Incomplete native license/source packet');
for (const entry of licensing.files) assert.equal(hash(inside(resolve(native, 'licenses'), entry.path)), entry.sha256, `Changed license/source material: ${entry.path}`);
for (const path of files(resolve(native, 'licenses'))) payload.push({ path: `native/licenses/${path}`, sha256: hash(resolve(native, 'licenses', path)) });
const reserve = payload.reduce((size, p) => size + statSync(inside(native, p.path.slice(7))).size, 0) * 4;
requireDisk(root, reserve);

// Every release manifest at the candidate version: archive names and release
// URLs both come from it, exactly as pack-tarballs.mjs derives them.
const candidateManifests = Object.values(manifests).map(pkg =>
  inventory.packages.some(n => pkg.name === `@nitro-forge/${n}`) ? { ...pkg, version: values.version } : pkg);
const workspace = workspaceIndex(candidateManifests);
const releaseSpecs = Object.fromEntries(inventory.packages.map(n =>
  [`@nitro-forge/${n}`, releaseTarballUrl(`@nitro-forge/${n}`, values.version)]));
const LIFECYCLE = ['prepack', 'prepare', 'postpack', 'prepublish', 'prepublishOnly'];

const stage = mkdtempSync(resolve(tmpdir(), 'forge-candidate-'));
mkdirSync(output, { recursive: true });
const archives = [];
try {
  for (const name of inventory.packages) {
    const sourceDir = resolve(root, 'packages', name), target = resolve(stage, name);
    mkdirSync(target, { recursive: true });
    const pkg = structuredClone(manifests[name]);
    assert.equal(pkg.name, `@nitro-forge/${name}`);
    assert.ok(!pkg.private, `Private package cannot enter producer inventory: ${name}`);
    for (const script of LIFECYCLE) assert.ok(!pkg.scripts?.[script], `${name}: pack lifecycle script ${script} would run inside the candidate pack`);
    if (pkg.scripts?.build) assert.ok(existsSync(resolve(sourceDir, 'lib')), `${name}: lib/ is not built; run pnpm run check:packages before packing the candidate`);
    // The original-code license is the authoritative root text, never a
    // packer-discovered parent file.
    cpSync(resolve(root, 'LICENSE'), resolve(target, 'LICENSE'));
    // pnpm pack always ships README/CHANGELOG; keep the release tarball's set.
    for (const file of readdirSync(sourceDir).filter(f => /^(readme|changelog)(\.[^/]*)?$/i.test(f))) cpSync(resolve(sourceDir, file), resolve(target, file));
    for (const item of pkg.files) {
      if (item === 'LICENSE') continue;
      assert.ok(existsSync(inside(sourceDir, item)), `Allowlisted path missing: ${name}/${item}`);
      cpSync(inside(sourceDir, item), inside(target, item), { recursive: true });
    }
    if (name === 'ignition') {
      // Native payload is supplied only by identity-checked platform producers.
      assert.ok(!existsSync(resolve(target, 'native')), 'Ignition files allowlist must not ship a checkout native/ tree');
      for (const entry of payload) {
        const dest = inside(target, entry.path);
        mkdirSync(resolve(dest, '..'), { recursive: true });
        cpSync(inside(native, entry.path.slice(7)), dest);
      }
      writeFileSync(resolve(target, 'native/assets.json'), JSON.stringify({
        schemaVersion: 1, sourceCommit, nitroVersion: nitroPin, engines, files: payload,
        architectures: { ios: inventory.iosArchitectures, android: inventory.androidAbis },
      }, null, 2) + '\n');
      pkg.files = [...pkg.files, 'native'];
    }
    pkg.version = values.version;
    // `pkg` keeps the workspace: specs the release rewrite keys on. The staged
    // package.json names them by version, as pnpm pack does inside the
    // workspace; workspace-only devDependencies are dropped (the release
    // rewrite drops every @nitro-forge devDependency anyway).
    const staged = structuredClone(pkg);
    for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
      for (const [dep, spec] of Object.entries(staged[field] ?? {})) {
        if (!String(spec).startsWith('workspace:')) continue;
        assert.ok(inventory.packages.some(n => dep === `@nitro-forge/${n}`), `${name}: ${field}.${dep} is outside the candidate set`);
        staged[field][dep] = values.version;
      }
    }
    if (staged.devDependencies) {
      staged.devDependencies = Object.fromEntries(Object.entries(staged.devDependencies).filter(([, spec]) => !String(spec).startsWith('workspace:')));
    }
    writeFileSync(resolve(target, 'package.json'), JSON.stringify(staged, null, 2) + '\n');
    files(target); // Reject staged symlinks before packing.
    const packed = packWithTarballDeps(target, output, workspace, { source: pkg });
    assert.deepEqual(packed.errors, [], `${name}: candidate pack failed`);
    const archive = packed.file;
    const extracted = unpackArchive(resolve(output, archive), resolve(stage, `${name}-inspect`));
    const packedPkg = json(resolve(extracted, 'package.json'));
    assert.equal(packedPkg.name, pkg.name);
    assert.equal(packedPkg.version, values.version);
    assert.deepEqual(verifyPackedPackage({ packedDir: extracted, source: pkg, releaseVersions: releaseSpecs }), [], `${name}: packed candidate failed package verification`);
    checkExports(extracted, packedPkg);
    checkSourceClosure(extracted, packedPkg);
    checkLicenseMembers(extracted, packedPkg, originalLicenseSha256, sourceCommit);
    archives.push({ name: pkg.name, version: pkg.version, archive, sha256: hash(resolve(output, archive)),
      contents: files(extracted).map(path => ({ path, sha256: hash(resolve(extracted, path)) })) });
  }
  writeFileSync(resolve(output, 'candidate.json'), JSON.stringify({
    schemaVersion: 1, sourceCommit, version: values.version, runtime: inventory.runtime, originalLicenseSha256,
    archives, deferred: inventory.deferred, deferralReason: inventory.deferralReason,
    nativeFragments: ['apple', 'android'].map(p => ({ platform: p, manifestSha256: hash(resolve(native, `${p}.json`)) })),
    packing: 'tooling/release/pack-tarballs.mjs packWithTarballDeps; @nitro-forge dependencies name release tarball URLs',
    publicationAuthorized: false, nativeRuntimeAcceptance: 'NOT RUN',
  }, null, 2) + '\n');
  writeFileSync(join(output, 'SHA256SUMS'), formatSha256Sums(archives.map(a => ({ file: a.archive, sha256: a.sha256 }))));
  console.log(JSON.stringify({ stage: 'candidate-archives', sourceCommit, archives: archives.length, output }));
} catch (error) {
  // Partial candidates cannot be mistaken for complete immutable output.
  writeFileSync(resolve(output, 'INCOMPLETE.txt'), String(error) + '\n');
  throw error;
} finally { rmSync(stage, { recursive: true, force: true }); }
