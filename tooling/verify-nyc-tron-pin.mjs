#!/usr/bin/env node
/**
 * Fails when any package.json or committed pnpm-lock.yaml refers to an
 * @nyc-tron/* package by anything other than the tarball URL pinned in
 * tooling/nyc-tron.json, when a pnpm workspace or lockfile patches
 * a tested @nyc-tron archive, or when a Forge source
 * file imports the editor controls from their old NYC-Tron location.
 *
 *   node tooling/verify-nyc-tron-pin.mjs            # manifests, lockfiles, patches, imports
 *   node tooling/verify-nyc-tron-pin.mjs --download # also re-hash the release assets
 *
 * Install sections (dependencies, devDependencies, optionalDependencies) must
 * use the exact pinned URL. peerDependencies must be a caret range that the
 * pinned version satisfies, because a consumer resolves the peer from its own
 * tarball dependency.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SKIP = new Set(["node_modules", ".git", "target", "dist", "build", "android", "ios", ".expo", ".turbo"]);
const SOURCE = /\.(?:[cm]?[jt]sx?)$/;

/** package.json files and JS/TS source files under `dir`, skipping build and install output. */
export function findFiles(dir, found = { manifests: [], sources: [] }) {
  for (const entry of readdirSync(dir)) {
    if (SKIP.has(entry)) continue;
    const path = join(dir, entry);
    const stats = statSync(path);
    if (stats.isDirectory()) findFiles(path, found);
    else if (entry === "package.json") found.manifests.push(path);
    else if (SOURCE.test(entry)) found.sources.push(path);
  }
  return found;
}

const INSTALL_SECTIONS = ["dependencies", "devDependencies", "optionalDependencies"];

export function checkManifests(root, pin, manifestPaths) {
  const problems = [];
  let references = 0;
  for (const manifestPath of manifestPaths) {
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    const where = relative(root, manifestPath);
    for (const section of [...INSTALL_SECTIONS, "peerDependencies"]) {
      for (const [name, spec] of Object.entries(manifest[section] ?? {})) {
        if (!name.startsWith("@nyc-tron/")) continue;
        references++;
        const pinned = pin.packages[name];
        if (!pinned) {
          problems.push(`${where} ${section}.${name}: package is not in tooling/nyc-tron.json`);
          continue;
        }
        if (section === "peerDependencies") {
          if (spec !== "^" + pinned.version)
            problems.push(`${where} peerDependencies.${name} is "${spec}", expected "^${pinned.version}"`);
        } else if (spec !== pinned.url) {
          problems.push(`${where} ${section}.${name} is "${spec}", expected the pinned URL ${pinned.url}`);
        }
      }
    }
  }
  return { problems, references };
}

/**
 * The entries of a top-level `patchedDependencies:` map in pnpm YAML
 * (pnpm-workspace.yaml or pnpm-lock.yaml), as a Map of key to value, plus the
 * text with that block removed.
 */
export function splitPatchedDependencies(text) {
  const entries = new Map();
  const kept = [];
  let inBlock = false;
  for (const line of text.split("\n")) {
    if (/^patchedDependencies:\s*$/.test(line)) { inBlock = true; continue; }
    if (inBlock && (/^\s/.test(line) || line === "")) {
      const match = line.match(/^\s+(['"]?)(.+?)\1:\s*(?:(['"])(.*?)\3|(\S+))\s*$/);
      if (match && !line.trimStart().startsWith("#")) entries.set(match[2], match[4] ?? match[5]);
      continue;
    }
    inBlock = false;
    kept.push(line);
  }
  return { entries, rest: kept.join("\n") };
}

/** V2 packages ship their complete export maps. Reapplying a patch changes the tested artifacts. */
export function checkLockfile(lockPath, lock, pin, workspace) {
  const problems = [];
  const { entries, rest } = splitPatchedDependencies(lock);
  for (const key of new Set([...entries.keys(), ...workspace.patches.keys()])) {
    if (key.startsWith("@nyc-tron/")) problems.push(`${lockPath} patches ${key}; use the unmodified v2 packages`);
  }
  // Every @nyc-tron tarball any committed lockfile resolves must be a pinned URL.
  // pnpm 12 records SHA-512 integrity for URL tarballs; `--download` independently
  // checks the release's SHA-256 pins and published checksum manifest as well.
  const pinnedUrls = new Set(Object.values(pin.packages).map((p) => p.url));
  for (const match of rest.matchAll(/(@nyc-tron\/[a-z-]+)@(https:\/\/[^\s'(]+?\.tgz)/g)) {
    if (!pinnedUrls.has(match[2]) || pin.packages[match[1]]?.url !== match[2])
      problems.push(`${lockPath} resolves ${match[1]} from ${match[2]}, which is not the pinned URL`);
  }
  for (const match of rest.matchAll(/(@nyc-tron\/[a-z-]+)@(\d[^\s'(:]*)/g)) {
    problems.push(`${lockPath} resolves ${match[1]}@${match[2]} from a registry, not the pinned tarball`);
  }
  return problems;
}

// Built from parts so this file does not match its own check.
const OLD_CONTROLS = new RegExp("[\"'`]@nyc-tron/ui/components/" + "forge/");

/**
 * The editor controls moved from @nyc-tron/ui/components/forge/* to
 * @nitro-forge/editor-controls (2026-11-28). Report any reference to the retired
 * namespace by file and line.
 */
export function checkForgeImports(root, sourcePaths) {
  const problems = [];
  for (const path of sourcePaths) {
    const lines = readFileSync(path, "utf8").split("\n");
    lines.forEach((line, index) => {
      if (OLD_CONTROLS.test(line))
        problems.push(`${relative(root, path)}:${index + 1} imports the editor controls from NYC-Tron; use @nitro-forge/editor-controls (see packages/editor-controls/README.md)`);
    });
  }
  return problems;
}

function findLockfiles(root, dir) {
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || SKIP.has(entry.name)) continue;
    const candidate = join(dir, entry.name, "pnpm-lock.yaml");
    if (existsSync(candidate)) found.push(relative(root, candidate));
  }
  return found;
}

export function verify(root, pin) {
  const { manifests, sources } = findFiles(root);
  const { problems, references } = checkManifests(root, pin, manifests);
  for (const lockPath of ["pnpm-lock.yaml", ...findLockfiles(root, join(root, "examples"))]) {
    const dir = dirname(join(root, lockPath));
    const workspaceFile = join(dir, "pnpm-workspace.yaml");
    const patches = existsSync(workspaceFile) ? splitPatchedDependencies(readFileSync(workspaceFile, "utf8")).entries : new Map();
    problems.push(...checkLockfile(lockPath, readFileSync(join(root, lockPath), "utf8"), pin, { patches }));
  }
  problems.push(...checkForgeImports(root, sources));
  return { problems, references, sources: sources.length };
}

async function checkRelease(pin) {
  const problems = [];
  const sumsResponse = await fetch(pin.sha256sumsUrl);
  if (!sumsResponse.ok) throw new Error(`GET ${pin.sha256sumsUrl} failed: ${sumsResponse.status}`);
  const sums = new Map((await sumsResponse.text()).trim().split("\n")
    .map((line) => line.trim().split(/\s+/)).map(([hash, file]) => [file, hash]));
  for (const [name, pinned] of Object.entries(pin.packages)) {
    if (sums.get(pinned.file) !== pinned.sha256)
      problems.push(`${name}: SHA256SUMS lists ${sums.get(pinned.file) ?? "nothing"}, pin has ${pinned.sha256}`);
    const response = await fetch(pinned.url);
    if (!response.ok) {
      problems.push(`${name}: GET ${pinned.url} failed: ${response.status}`);
      continue;
    }
    const actual = createHash("sha256").update(Buffer.from(await response.arrayBuffer())).digest("hex");
    if (actual !== pinned.sha256) problems.push(`${name}: downloaded sha256 ${actual}, pin has ${pinned.sha256}`);
  }
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
  const pin = JSON.parse(readFileSync(join(root, "tooling/nyc-tron.json"), "utf8"));
  const download = process.argv.includes("--download");
  const { problems, references, sources } = verify(root, pin);
  if (download) problems.push(...await checkRelease(pin));
  if (problems.length) {
    process.stderr.write("NYC-Tron pin check failed:\n" + problems.map((p) => "  - " + p).join("\n") + "\n");
    process.exit(1);
  }
  process.stdout.write(`NYC-Tron pin ${pin.version}: ${references} manifest references match; ` +
    `unmodified v2 packages; no old editor-control imports in ${sources} source files` +
    (download ? "; release assets re-hashed" : "") + "\n");
}
