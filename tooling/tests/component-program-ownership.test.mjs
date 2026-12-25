import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { validateGateFile } from "../validate-v1.mjs";

const json = path => JSON.parse(readFileSync(new URL("../../" + path, import.meta.url), "utf8"));

test("F7 owns the application program, keeps every ledger platform column, scopes v1 to ios, android and web, and identifies the tested consumer build", () => {
  const readiness = json("docs/release/v1-readiness.json"), gate = readiness.gates.find(gate => gate.id === "F7");
  const program = gate.componentProgram;
  const completion = json(program.completionLedger), adopted = json(program.adoptedLedger);
  assert.equal(program.owner, "Nitro Forge");
  assert.equal(program.baselineRows, completion.components.length);
  assert.equal(program.baselineRows, adopted.components.length);
  assert.equal(program.additionalRows, adopted.additions.length);
  assert.deepEqual(program.ledgerPlatforms, completion.requiredPlatforms);
  assert.deepEqual(program.ledgerPlatforms, adopted.requiredPlatforms);
  const scope = program.v1Scope;
  assert.deepEqual([...scope.platforms, ...scope.postV1Platforms].sort(), [...program.ledgerPlatforms].sort());
  assert.deepEqual(scope.platforms, ["ios", "android", "web"]);
  assert.ok(gate.acceptance.some(text => text.includes("Owner decision D2") && text.includes(scope.rows)));
  const derived = json(scope.rows);
  assert.ok(Array.isArray(derived.postV1.rows) && derived.postV1.rows.length > 0);
  assert.deepEqual(derived.postV1.platforms, scope.postV1Platforms);
  assert.ok(readFileSync(new URL("../../" + scope.derivation, import.meta.url)).length > 0);
  assert.equal(program.consumerReleasePin, "tooling/nyc-tron.json");
  const pin = json(program.consumerReleasePin);
  assert.equal(pin.repository, "mikevocalz/NYC-Tron-UI");
  assert.match(pin.commit, /^[0-9a-f]{40}$/);
  assert.equal(pin.tag, "v" + pin.version);
  assert.equal(pin.sha256sumsUrl, `https://github.com/mikevocalz/NYC-Tron-UI/releases/download/${pin.tag}/SHA256SUMS`);
  assert.match(pin.sha256sumsSha256, /^[0-9a-f]{64}$/);
  assert.equal(pin.packages["@nyc-tron/ui"].version, pin.version);
  assert.match(pin.packages["@nyc-tron/ui"].sha256, /^[0-9a-f]{64}$/);
  assert.ok(gate.acceptance.some(text => text.includes("Forge owns") && text.includes("exact Tron build")));
  assert.deepEqual(validateGateFile(readiness).errors, []);
});
