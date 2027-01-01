import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { routeAndroidMetroToReverse } from "./android-metro-loopback.mjs";

const bundle = "ai.nitroforge.cadence.studio", id = "12345678-1234-1234-1234-123456789abc";
for (const previous of [undefined, '<map><string name="other">keep</string></map>']) {
  test("routes and restores " + (previous ? "existing" : "absent") + " app preferences", () => {
    const dir = mkdtempSync(join(tmpdir(), "forge-metro-")), path = join(dir, "shared_prefs", bundle + "_preferences.xml");
    try {
      if (previous) { mkdirSync(join(dir, "shared_prefs")); writeFileSync(path, previous); }
      const run = (file, args, options = {}) => {
        assert.equal(file, "adb");
        assert.deepEqual(args.slice(0, 3), ["-s", "emulator-5554", "shell"]);
        const m = /^run-as ai\.nitroforge\.cadence\.studio sh -c '([^']*)'$/.exec(args[3]);
        assert.ok(m);
        const result = spawnSync("sh", ["-c", m[1]], { cwd: dir, encoding: "utf8" });
        if (result.status !== 0 && !options.optional) throw new Error(result.stderr);
        return result.stdout;
      };
      const restore = routeAndroidMetroToReverse("adb", "emulator-5554", bundle, id, run);
      assert.match(readFileSync(path, "utf8"), /debug_http_host.*127\.0\.0\.1:8081/);
      restore();
      if (previous) assert.equal(readFileSync(path, "utf8"), previous);
      else assert.equal(existsSync(path), false);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}
test("rejects physical devices and unsafe identities without touching adb", () => {
  const never = () => { throw new Error("unexpected adb call"); };
  assert.throws(() => routeAndroidMetroToReverse("adb", "physical", bundle, id, never), /requires an emulator/);
  assert.throws(() => routeAndroidMetroToReverse("adb", "emulator-5554", "bad;command", id, never), /Invalid/);
});
