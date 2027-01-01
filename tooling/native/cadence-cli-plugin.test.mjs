import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("the Cadence app directly links the React Native SPM CLI plugin at its RN version", () => {
  const app = new URL("../../examples/native-cadence/", import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL("package.json", app), "utf8"));
  const version = manifest.dependencies["react-native"];
  assert.equal(manifest.devDependencies["@react-native/community-cli-plugin"], version);
  const lock = readFileSync(new URL("pnpm-lock.yaml", app), "utf8");
  const start = lock.lastIndexOf("\n  .:\n");
  assert.ok(start >= 0, "app lockfile importer missing");
  const end = lock.indexOf("\n  ../../", start);
  const importer = lock.slice(start, end < 0 ? undefined : end);
  const match = /      '@react-native\/community-cli-plugin':\n        specifier: ([^\n]+)\n        version: ([^\n]+)/.exec(importer);
  assert.ok(match, "direct CLI plugin lock entry missing");
  assert.equal(match[1], version);
  assert.ok(match[2].startsWith(version + "("), "CLI plugin peer snapshot mismatch");
  assert.ok(lock.includes("  '@react-native/community-cli-plugin@" + match[2] + "':"), "CLI plugin snapshot missing");
});
