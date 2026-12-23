import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkForgeImports, checkLockfile, verify } from "./verify-nyc-tron-pin.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const pin = JSON.parse(readFileSync(join(root, "tooling/nyc-tron.json"), "utf8"));
const url = pin.packages["@nyc-tron/ui"].url;

function withDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), "forge-pin-test-"));
  try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("lockfiles must resolve the exact tested tarball without patches", () => {
  const workspace = { patches: new Map() };
  const snapshot = `packages:
  '@nyc-tron/ui@${url}':
    resolution: {tarball: ${url}}
`;
  assert.deepEqual(checkLockfile("lock", snapshot, pin, workspace), []);
  assert.match(checkLockfile("lock", snapshot.replaceAll(url, "https://example.org/old.tgz"), pin, workspace).join(), /not the pinned URL/);
  assert.match(checkLockfile("lock", "  '@nyc-tron/ui@1.0.0-rc.2':", pin, workspace).join(), /from a registry/);
  const patch = "@nyc-tron/ui@1.0.0-rc.3";
  assert.match(checkLockfile("lock", `patchedDependencies:
  '${patch}': hash
`, pin, workspace).join(), /patches/);
  assert.match(checkLockfile("lock", snapshot, pin, { patches: new Map([[patch, "patch-file"]]) }).join(), /patches/);
});

test("old editor-control imports are reported by file and line; the new paths pass", () => withDir((dir) => {
  const old = "@nyc-tron/ui/components/" + "forge/audio/LevelFader";
  writeFileSync(join(dir, "a.tsx"), `import { X } from "@nitro-forge/editor-controls/audio/LevelFader";\nimport { Y } from "${old}";\n`);
  writeFileSync(join(dir, "b.ts"), `export const entries = ['${old}'];\nimport("@nyc-tron/ui/components/shell/PrecisionScrubber");\n`);
  const problems = checkForgeImports(dir, [join(dir, "a.tsx"), join(dir, "b.ts")]);
  assert.equal(problems.length, 2);
  assert.match(problems[0], /^a\.tsx:2 /);
  assert.match(problems[1], /^b\.ts:1 /);
}));

test("the repository passes every check", () => {
  assert.deepEqual(verify(root, pin).problems, []);
});
