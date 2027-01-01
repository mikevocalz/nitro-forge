import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { files, hash, inside, json } from './archive-files.mjs';

export const NITRO_LICENSE_SHA256 = '833ee7046f3908173364391ad4a2028560029503faf3a29e8acb77506dfe52ea';
export const RUST_ROOT_NOTICES = ['LICENSE-MIT', 'LICENSE-APACHE', 'COPYRIGHT'];

export function rustCompilerSource(verbose) {
  assert.equal(typeof verbose, 'string', 'Actual producing compiler verbose metadata required');
  const commitHash = verbose.match(/^commit-hash: ([0-9a-f]{40})$/m)?.[1];
  const release = verbose.match(/^release: (\d+\.\d+\.\d+)$/m)?.[1];
  assert.ok(commitHash && release, 'Exact stable producing Rust compiler source identity required');
  return { commitHash, release };
}
export function rustNoticeUrl(commitHash, name) {
  assert.match(commitHash, /^[0-9a-f]{40}$/);
  assert.ok(RUST_ROOT_NOTICES.includes(name), 'Only the actual compiler root notice files are admitted');
  return `https://raw.githubusercontent.com/rust-lang/rust/${commitHash}/${name}`;
}

/** Called on the producing runner after compilation, before artifact upload. */
export function registrySourceRecords(metadata, checksums) {
  return nativeClosure(metadata).filter(pkg => pkg.source).map(pkg => {
    assert.ok(pkg.source.startsWith('registry+'), `Unadmitted producing source: ${pkg.id}`);
    const checksum = checksums.get(`${pkg.name}@${pkg.version}|${pkg.source}`);
    assert.match(checksum ?? '', /^[0-9a-f]{64}$/);
    const directory = dirname(pkg.manifest_path);
    return { id: pkg.id, checksum, files: Object.fromEntries(files(directory).filter(path => !['.cargo-ok', '.cargo-checksum.json'].includes(path)).sort().map(path => [path, hash(inside(directory, path))])) };
  });
}

export function checkProducerSources(producers, registryIds, id, sourceChecksums) {
  for (const platform of ['apple', 'android']) {
    const records = producers[platform];
    assert.ok(Array.isArray(records), `Missing ${platform} producer source inventory`);
    assert.deepEqual(records.map(record => record.id).sort(), [...registryIds].sort(), `${platform} producer source closure differs`);
    const record = records.find(record => record.id === id);
    assert.equal(record.checksum, sourceChecksums.archiveSha256, `${platform} producer locked archive differs: ${id}`);
    assert.deepEqual(record.files, sourceChecksums.files, `${platform} compiled source differs from locked archive: ${id}`);
  }
}

/** Material presence/identity checks, never a permissive-license classifier. */
export function checkLicenseMembers(root, pkg, originalSha, expectedSource) {
  assert.equal(pkg.license, 'MIT', `Missing original-code license metadata: ${pkg.name}`);
  assert.equal(hash(resolve(root, 'LICENSE')), originalSha, `Missing/changed original-code license: ${pkg.name}`);
  if (pkg.name === '@nitro-forge/ignition') {
    assert.ok(existsSync(resolve(root, 'THIRD_PARTY_NOTICES.md')), 'Missing Ignition generated/native notices');
    assert.equal(hash(resolve(root, 'licenses/Nitro-MIT.txt')), NITRO_LICENSE_SHA256, 'Changed/missing pinned Nitro license text');
    const packetRoot = resolve(root, 'native/licenses');
    const packet = json(resolve(packetRoot, 'provenance.json'));
    assert.equal(packet.schemaVersion, 1);
    assert.match(packet.sourceCommit ?? '', /^[0-9a-f]{40}$/);
    if (expectedSource) assert.equal(packet.sourceCommit, expectedSource);
    assert.equal(packet.originalLicenseSha256, originalSha);
    assert.deepEqual(files(packetRoot).sort(), ['provenance.json', ...packet.files.map(f => f.path)].sort(), 'Missing/extra native license material');
    for (const material of packet.files) assert.equal(hash(inside(packetRoot, material.path)), material.sha256, `Changed native license material: ${material.path}`);
    assert.equal(hash(resolve(packetRoot, 'Cargo.lock')), packet.cargoLockSha256);
    const lockedSources = lockChecksums(readFileSync(resolve(packetRoot, 'Cargo.lock'), 'utf8'));
    const selected = nativeClosure(packet.resolvedGraph);
    assert.deepEqual(selected.map(p => p.id).sort(), packet.components.map(p => p.id).sort(), 'Native component list does not match resolved closure');
    for (const component of packet.components) {
      const declared = selected.find(p => p.id === component.id);
      assert.equal(component.licenseExpression, declared.license);
      assert.ok(component.materials.length > 0, `Missing license/source materials for ${component.id}`);
      if (declared.source) {
        assert.ok(Array.isArray(component.notices) && component.notices.length > 0, `Missing actual registry notice material: ${component.id}`);
        for (const notice of component.notices) assert.ok(component.materials.some(material => material.path === notice.path && material.sha256 === notice.sha256), `Unbound registry notice material: ${component.id}`);
        if (component.licenseSupplement) {
          const supplement = component.licenseSupplement;
          assert.notEqual(supplement.from, component.id, `License supplement cannot borrow from its own crate: ${component.id}`);
          assert.ok(selected.some(p => p.id === supplement.from && p.source === declared.source && p.license === declared.license), `License supplement source is outside the closure: ${component.id}`);
          assert.ok(component.notices.some(notice => notice.sha256 === supplement.sha256 && notice.path.startsWith(`components/${declared.name}-${declared.version}/supplement/`)), `Unbound license supplement: ${component.id}`);
          // The borrowed text must be the sibling's own locked archive member,
          // from the same repository; the sibling's inventory is itself bound
          // to Cargo.lock and both producers when that component is checked.
          const sibling = packet.components.find(c => c.id === supplement.from);
          assert.ok(sibling && component.repository && sibling.repository === component.repository, `License supplement must come from the same repository: ${component.id}`);
          const siblingSources = sibling.materials.find(m => m.path.endsWith('/source-checksums.json'));
          assert.ok(siblingSources, `License supplement source has no verified source inventory: ${component.id}`);
          assert.equal(json(inside(packetRoot, siblingSources.path)).files?.[supplement.path], supplement.sha256, `License supplement text is not the sibling's locked archive member: ${component.id}`);
        }
        assert.match(component.checksum ?? '', /^[0-9a-f]{64}$/);
        assert.equal(component.checksum, lockedSources.get(`${declared.name}@${declared.version}|${declared.source}`), `Packed source checksum differs from Cargo.lock: ${component.id}`);
        assert.ok(component.materials.some(m => m.path.startsWith('sources/') && m.sha256 === component.checksum), `Missing exact registry source archive: ${component.id}`);
        const sourceHashes = component.materials.find(m => m.path.endsWith('/source-checksums.json'));
        assert.ok(sourceHashes, `Missing verified source inventory: ${component.id}`);
        const sourceChecksums = json(inside(packetRoot, sourceHashes.path));
        assert.equal(sourceChecksums.archiveSha256, component.checksum);
        checkProducerSources(packet.producerRegistrySources, selected.filter(p => p.source).map(p => p.id), component.id, sourceChecksums);
      }
      for (const material of component.materials) assert.equal(hash(inside(packetRoot, material.path)), material.sha256);
    }
    for (const name of ['LICENSE-MIT', 'LICENSE-APACHE', 'COPYRIGHT', 'COPYRIGHT-library.html']) {
      const material = packet.toolchain.materials.find(m => m.path === `rust-toolchain/${name}`);
      assert.ok(material, `Missing Rust toolchain ${name}`);
      assert.equal(hash(inside(packetRoot, material.path)), material.sha256);
      assert.ok(readFileSync(inside(packetRoot, material.path)).length > 0, `Empty Rust toolchain notice: ${name}`);
      if (RUST_ROOT_NOTICES.includes(name)) {
        const identity = rustCompilerSource(packet.toolchain.verbose);
        assert.equal(packet.toolchain.sourceCommit, identity.commitHash);
        assert.ok(packet.toolchain.producerCompilerSources, 'Both actual producing Rust source identities required');
        for (const platform of ['apple', 'android']) assert.deepEqual(packet.toolchain.producerCompilerSources[platform], identity, `Packed ${platform} producing Rust source differs`);
        assert.equal(material.origin?.compilerCommitHash, identity.commitHash);
        if (material.origin.kind === 'upstream-compiler-source') assert.equal(material.origin.url, rustNoticeUrl(identity.commitHash, name));
        else {
          assert.equal(material.origin.kind, 'installed-producing-toolchain');
          assert.ok([name, `share/doc/rust/${name}`, `share/doc/rustc/${name}`].includes(material.origin.relativePath));
        }
      }
    }
  }
}

export function lockChecksums(text) {
  const result = new Map();
  for (const block of text.split(/\n\[\[package\]\]\n/).slice(1)) {
    const field = key => block.match(new RegExp(`^${key} = "([^"]+)"`, 'm'))?.[1];
    if (field('source')) result.set(`${field('name')}@${field('version')}|${field('source')}`, field('checksum'));
  }
  return result;
}

/** All-target normal/build closure is a conservative superset of linked
 * dependencies. It excludes unrelated workspace packages and dev-only edges.
 */
export function nativeClosure(metadata) {
  assert.ok(metadata.resolve, 'Full resolved Cargo metadata required; --no-deps is not provenance');
  const packages = new Map(metadata.packages.map(p => [p.id, p]));
  const nodes = new Map(metadata.resolve.nodes.map(n => [n.id, n]));
  const roots = metadata.packages.filter(p => p.name === 'nf-sys' && !p.source);
  assert.equal(roots.length, 1, 'Expected exactly one first-party nf-sys root');
  const selected = new Set(), pending = [roots[0].id];
  while (pending.length) {
    const id = pending.pop();
    if (selected.has(id)) continue;
    selected.add(id);
    const node = nodes.get(id);
    assert.ok(node, `Missing Cargo resolution node: ${id}`);
    for (const dep of node.deps) {
      if (dep.dep_kinds.some(k => k.kind === null || k.kind === 'build')) pending.push(dep.pkg);
    }
  }
  return [...selected].map(id => {
    const pkg = packages.get(id);
    assert.ok(pkg, `Missing resolved Cargo package: ${id}`);
    assert.ok(pkg.license, `Unresolved license declaration: ${pkg.name}@${pkg.version}; license_file/custom terms need explicit review`);
    return pkg;
  }).sort((a, b) => a.id.localeCompare(b.id));
}

/** Archive members the packer copies as a crate's license/notice text. */
export function isLicenseMaterialPath(path) {
  return /(?:^|\/)(?:licen[cs]e|copying|copyright|notice|authors)(?:[.\/_-]|$)/i.test(path) || /(?:^|\/)LICENSES\//i.test(path);
}

/** A crate whose locked archive ships no license text may borrow it only
 * from another locked registry crate in the same closure, published from the
 * same repository under the same license expression, pinned by sha256.
 * This records where the text came from; it is not a license classification.
 */
export function licenseSupplement(supplements, pkg, selected) {
  const key = `${pkg.name}@${pkg.version}`;
  const entries = (supplements ?? []).filter(entry => entry.crate === key);
  if (!entries.length) return undefined;
  assert.equal(entries.length, 1, `Duplicate license supplement for ${key}`);
  const entry = entries[0];
  assert.ok(pkg.source?.startsWith('registry+'), `License supplement only applies to registry crates: ${key}`);
  assert.notEqual(entry.from, entry.crate, `License supplement for ${key} cannot borrow from itself`);
  const from = selected.filter(p => `${p.name}@${p.version}` === entry.from && p.source === pkg.source);
  assert.equal(from.length, 1, `License supplement source ${entry.from} is not in the locked closure for ${key}`);
  assert.ok(pkg.repository && from[0].repository === pkg.repository, `License supplement for ${key} must come from the same repository`);
  assert.equal(from[0].license, pkg.license, `License supplement for ${key} must carry the same license expression`);
  const segments = String(entry.path ?? '').split('/');
  assert.ok(segments.every(segment => /^[A-Za-z0-9._-]+$/.test(segment) && segment !== '.' && segment !== '..'), `Unsafe license supplement path for ${key}`);
  assert.match(entry.sha256 ?? '', /^[0-9a-f]{64}$/, `License supplement for ${key} needs a pinned sha256`);
  assert.ok(typeof entry.reason === 'string' && entry.reason.length > 0, `License supplement for ${key} needs a reason`);
  return { ...entry, fromPackage: from[0] };
}
