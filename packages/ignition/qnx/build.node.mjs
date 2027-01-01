import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

test("QNX cargo configuration survives apostrophes in the checkout path", () => {
  const root = mkdtempSync(join(tmpdir(), "forge's checkout-"));
  try {
    const qnx = join(root, "packages/ignition/qnx");
    const bin = join(root, "bin");
    mkdirSync(qnx, { recursive: true });
    mkdirSync(bin);
    copyFileSync(fileURLToPath(new URL("./build.sh", import.meta.url)), join(qnx, "build.sh"));
    const cargo = join(bin, "cargo");
    writeFileSync(cargo, `#!/usr/bin/env node
const fs = require("node:fs");
fs.writeFileSync(process.env.CARGO_ARGS_LOG, JSON.stringify({ cwd: process.cwd(), args: process.argv.slice(2) }));
console.log("getrandom v0.3.4 (https://github.com/qnx-ports/getrandom-rs?rev=example)");
console.log("getrandom v0.4.3 (https://github.com/qnx-ports/getrandom-rs?rev=example)");
`);
    chmodSync(cargo, 0o755);
    const log = join(root, "args.json");
    execFileSync("bash", [join(qnx, "build.sh"), "--check-ports"], {
      env: { ...process.env, PATH: bin + ":" + process.env.PATH, CARGO_ARGS_LOG: log },
    });
    const { cwd, args } = JSON.parse(readFileSync(log, "utf8"));
    assert.equal(cwd, root);
    assert.deepEqual(args.slice(0, 6), [
      "+1.101.0", "--config", join(qnx, "ports.toml"), "--config",
      "resolver.lockfile-path='packages/ignition/qnx/Cargo.lock'", "tree",
    ]);
    assert.ok(args.includes("--locked"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
