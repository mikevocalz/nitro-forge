import assert from "node:assert/strict";
import test from "node:test";
import { routeAndroidMetroToReverse } from "./android-metro-loopback.mjs";

test("routes the owned emulator to adb reverse and restores the previous host", () => {
  let host = "10.0.2.2", calls = [];
  const run = (file, args) => {
    assert.equal(file, "adb");
    assert.deepEqual(args.slice(0, 3), ["-s", "emulator-5554", "shell"]);
    calls.push(args[3]);
    if (args[3] === "getprop") return host + "\n";
    const match = /^setprop metro\.host '([^']*)'$/.exec(args[3]);
    assert.ok(match); host = match[1]; return "";
  };
  const restore = routeAndroidMetroToReverse("adb", "emulator-5554", run);
  assert.equal(host, "127.0.0.1");
  restore();
  assert.equal(host, "10.0.2.2");
  assert.equal(calls.length, 4);
});

test("refuses physical devices and restores after a failed verification", () => {
  assert.throws(() => routeAndroidMetroToReverse("adb", "device-123", () => {
    throw new Error("must not run");
  }), /requires an emulator/);
  const calls = [];
  assert.throws(() => routeAndroidMetroToReverse("adb", "emulator-5554", (_, args) => {
    calls.push(args[3]); return args[3] === "getprop" ? "" : "";
  }), /Could not set/);
  assert.equal(calls.at(-1), "setprop metro.host ''");
});
