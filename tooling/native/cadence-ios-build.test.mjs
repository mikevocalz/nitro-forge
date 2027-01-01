import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./build-cadence-ios.sh", import.meta.url));
const udid = "76F23A9A-4125-41F1-BB30-303F85A79E46";

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "forge-ios-build-"));
  const xcode = join(dir, "xcodebuild");
  writeFileSync(xcode, '#!/usr/bin/env bash\nprintf "%s\\n" "$@" > "$ARGS_LOG"\necho "fake build output"\nexit "${BUILD_EXIT:-0}"\n');
  chmodSync(xcode, 0o755);
  const env = { ...process.env, PATH: dir + ":" + process.env.PATH, FORGE_IOS_UDID: udid, ARGS_LOG: join(dir, "args") };
  const args = [script, "App.xcodeproj", "App", join(dir, "derived"), join(dir, "build.log")];
  return { dir, env, args };
}

test("builds the prewarmed simulator without overriding the host macro SDK", () => {
  const { dir, env, args } = fixture();
  try {
    execFileSync("bash", args, { env });
    const actual = readFileSync(env.ARGS_LOG, "utf8").trim().split("\n");
    assert.equal(actual[actual.indexOf("-destination") + 1], "platform=iOS Simulator,id=" + udid);
    assert.ok(actual.includes("ONLY_ACTIVE_ARCH=YES"));
    assert.ok(!actual.includes("-sdk"));
    assert.ok(actual.includes("CODE_SIGNING_ALLOWED=NO"));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("rejects a missing destination and surfaces xcodebuild failures", () => {
  const { dir, env, args } = fixture();
  try {
    const invalid = spawnSync("bash", args, { env: { ...env, FORGE_IOS_UDID: "invalid" }, encoding: "utf8" });
    assert.notEqual(invalid.status, 0);
    assert.match(invalid.stderr, /Invalid simulator UDID/);
    const failed = spawnSync("bash", args, { env: { ...env, BUILD_EXIT: "65" }, encoding: "utf8" });
    assert.notEqual(failed.status, 0);
    assert.match(failed.stderr, /fake build output/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
