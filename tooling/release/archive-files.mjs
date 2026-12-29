import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync, realpathSync, statfsSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';

export const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
export const json = file => JSON.parse(readFileSync(file, 'utf8'));

/** No symlink or traversal may make a staged package depend on its producer. */
export function inside(root, path) {
  if (typeof path !== 'string' || !path || isAbsolute(path) || path.includes('\\'))
    throw new Error(`Invalid package-relative path: ${path}`);
  const full = resolve(root, path);
  const rel = relative(resolve(root), full);
  if (!rel || rel.startsWith(`..${sep}`) || rel === '..') throw new Error(`Escaping path: ${path}`);
  return full;
}

export function files(root) {
  const result = [];
  function walk(dir) {
    for (const name of readdirSync(dir).sort()) {
      const path = resolve(dir, name);
      const stat = lstatSync(path);
      if (stat.isSymbolicLink()) throw new Error(`Symlink in archive input: ${path}`);
      if (stat.isDirectory()) walk(path);
      else if (stat.isFile()) result.push(relative(root, path).split(sep).join('/'));
      else throw new Error(`Unsupported archive input: ${path}`);
    }
  }
  walk(root);
  return result;
}

export function requireDisk(path, reserveBytes = 0) {
  const stat = statfsSync(path);
  const available = Number(stat.bavail) * Number(stat.bsize);
  if (available - reserveBytes < 10_000_000_000)
    throw new Error(`Disk guard: ${available} bytes available; reserve ${reserveBytes} would cross owner 10 GB floor`);
  return available;
}

export function assertInstalledInside(app, file) {
  const rel = relative(realpathSync(app), realpathSync(file));
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel))
    throw new Error(`Installed dependency escapes clean consumer: ${file}`);
}

/** Check every concrete exported file, including Node's private generated imports. */
export function checkExports(root, pkg) {
  const targets = [pkg.main, pkg.types];
  function collect(value) {
    if (typeof value === 'string') targets.push(value);
    else if (value && typeof value === 'object') Object.values(value).forEach(collect);
  }
  collect(pkg.exports);
  for (const target of targets.filter(Boolean)) {
    if (!lstatSync(inside(root, target)).isFile()) throw new Error(`Missing export ${pkg.name}: ${target}`);
  }
  for (const values of [pkg.dependencies, pkg.optionalDependencies, pkg.peerDependencies]) {
    for (const [name, version] of Object.entries(values ?? {})) {
      if (/^(workspace:|link:|file:)/.test(version)) throw new Error(`Unresolved local dependency: ${name}@${version}`);
    }
  }
  // Conditional private imports are part of the installed package contract.
  // Validate every branch (not merely the default), and never accept external targets.
  const available = new Set(files(root).map(p => `./${p}`));
  function checkPrivate(target, pattern) {
    if (target && typeof target === 'object' && !Array.isArray(target) && Object.keys(target).length) {
      for (const branch of Object.values(target)) checkPrivate(branch, pattern);
      return;
    }
    if (typeof target !== 'string' || !target.startsWith('./') ||
        target.split('/').slice(1).some(part => !part || part === '.' || part === '..' || part === 'node_modules') ||
        target.includes('\\') || target.includes('%'))
      throw new Error(`Unsupported private import mapping: ${target}`);
    inside(root, target);
    const parts = target.split('*');
    if (parts.length > 2 || (parts.length === 2 && !pattern))
      throw new Error(`Unsupported private import mapping: ${target}`);
    const exists = parts.length === 1 ? available.has(target) :
      [...available].some(p => p.startsWith(parts[0]) && p.endsWith(parts[1]) &&
        p.length > parts[0].length + parts[1].length);
    if (!exists) throw new Error(`Missing generated private import: ${target}`);
  }
  for (const [key, target] of Object.entries(pkg.imports ?? {}))
    checkPrivate(target, key.includes('*'));
}

/** Check literal source imports independently of the all-studio fixture graph.
 * Metro/typecheck still own actual module interpretation and platform branches.
 */
export function checkSourceClosure(root, pkg) {
  const available = new Set(files(root));
  const declared = new Set(Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies, ...pkg.optionalDependencies }));
  for (const file of available) {
    if (!file.startsWith('src/') || !/\.[cm]?[jt]sx?$/.test(file)) continue;
    const text = readFileSync(resolve(root, file), 'utf8');
    const imports = [...text.matchAll(/\b(?:import|export)\s+(?:[^;'"\n]*(?:\n[^;'"\n]*)*?\sfrom\s*)?['"]([^'"]+)['"]/g)].map(m => m[1]);
    for (const name of imports) {
      if (name.startsWith('node:') || name.startsWith('#')) continue;
      if (name.startsWith('.')) {
        const target = relative(root, resolve(dirname(resolve(root, file)), name)).split(sep).join('/');
        if (![target, ...['.ts', '.tsx', '.js', '.cjs', '.mjs', '/index.ts', '/index.tsx', '/index.js'].map(ext => target + ext)].some(p => available.has(p)))
          throw new Error(`Missing relative module ${pkg.name}: ${file} -> ${name}`);
      } else {
        const packageName = name.startsWith('@') ? name.split('/').slice(0, 2).join('/') : name.split('/')[0];
        if (packageName !== pkg.name && !declared.has(packageName)) throw new Error(`Undeclared module ${pkg.name}: ${file} -> ${name}`);
      }
    }
  }
}
