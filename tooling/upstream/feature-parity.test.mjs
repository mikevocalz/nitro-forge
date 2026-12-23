import test from "node:test";
import assert from "node:assert/strict";
import { readLedger, validateFeatureParity } from "./feature-parity.mjs";

test("all 28 upstream routes are tracked separately from feature parity", async () => {
  const result = validateFeatureParity(await readLedger());
  assert.equal(result.sourceCount, 28);
  assert.equal(result.featureCount, 4752);
});

test("a route cannot be marked verified with no inventory", async () => {
  const ledger = await readLedger();
  ledger.sources[0].featureParity.status = "verified";
  ledger.sources[0].featureParity.inventoryComplete = true;
  ledger.sources[0].featureParity.lastAssessedAt = "2026-12-23";
  ledger.sources[0].featureParity.reviewedBy = "independent-review";
  assert.throws(() => validateFeatureParity(ledger), /cannot be verified/);
});

test("required implemented features need passing tests and evidence", async () => {
  const ledger = await readLedger();
  ledger.sources[0].featureParity.features.push({
    id: "feature-1", title: "Example capability", sourceCommit: "a".repeat(40),
    targetPackage: "@nitro-forge/prism", disposition: "required",
    implementation: "implemented", tests: "passing", evidence: []
  });
  assert.throws(() => validateFeatureParity(ledger), /passing tests need evidence/);
});

test("unclassified upstream features cannot be treated as implemented", async () => {
  const ledger = await readLedger();
  ledger.sources[0].featureParity.features.push({
    id: "upstream-feature-1", title: "Unmapped upstream capability",
    sourceCommit: "b".repeat(40), targetPackage: "@nitro-forge/folio",
    disposition: "unclassified", implementation: "not-assessed",
    tests: "not-assessed", evidence: [],
    reason: "Awaiting Forge applicability mapping and implementation verification."
  });
  ledger.sources[0].featureParity.status = "verified";
  ledger.sources[0].featureParity.inventoryComplete = true;
  ledger.sources[0].featureParity.lastAssessedAt = "2026-12-23";
  ledger.sources[0].featureParity.reviewedBy = "independent-review";
  assert.throws(() => validateFeatureParity(ledger), /cannot be verified/);
});
