import test from "node:test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { readLedger, requireVerifiedParity, validateFeatureParity } from "./feature-parity.mjs";

test("all 28 upstream routes are tracked separately from feature parity", async () => {
  const result = validateFeatureParity(await readLedger());
  assert.equal(result.sourceCount, 28);
  assert.equal(result.featureCount, 6454);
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

test("Folio candidate mappings reference real catalog features and exported operations", async () => {
  const ledger = await readLedger();
  const pdf = ledger.sources.find(source => source.name === "pdfcraft");
  const featureIds = new Set(pdf.featureParity.features.map(feature => feature.id));
  const mapping = JSON.parse(await readFile(new URL("./folio-operation-map.json", import.meta.url), "utf8"));
  const index = await readFile(new URL("../../packages/folio/src/index.ts", import.meta.url), "utf8");
  const block = index.match(/export const OPS\s*=\s*\{([\s\S]*?)\}\s*(?:as const)?/);
  assert.ok(block, "Folio must export its OPS registry");
  const operations = new Set([...block[1].matchAll(/^\s*([A-Za-z_$][\w$]*)\s*:/gm)].map(match => match[1]));
  for (const entry of mapping.entries) {
    assert.ok(featureIds.has(entry.sourceFeature), "Unknown PdfCraft feature: " + entry.sourceFeature);
    assert.ok(["candidate", "gap"].includes(entry.status));
    assert.equal(entry.verification, "not-assessed");
    for (const op of entry.candidateOps) assert.ok(operations.has(op), "Unknown Folio op: " + op);
  }
});

test("release gate rejects unverified and unknown routes", async () => {
  const ledger = await readLedger();
  assert.throws(() => requireVerifiedParity(ledger, "pdfcraft"), /not verified/);
  assert.throws(() => requireVerifiedParity(ledger, "missing-route"), /Unknown upstream route/);
});

test("release gate accepts only an independently verified complete inventory", async () => {
  const ledger = await readLedger();
  const source = ledger.sources[0];
  source.featureParity = {
    status: "verified", inventoryComplete: true, lastAssessedAt: "2027-01-01",
    reviewedBy: "independent-review",
    features: [{
      id: "fixture", title: "Fixture", sourceCommit: "a".repeat(40),
      targetPackage: "@nitro-forge/prism", disposition: "required",
      implementation: "implemented", tests: "passing", evidence: ["fixture test"],
    }],
  };
  assert.equal(requireVerifiedParity(ledger, source.name).name, source.name);
  source.featureParity.features[0].sourceCommit = "not-a-pinned-commit";
  assert.throws(() => requireVerifiedParity(ledger, source.name), /malformed/);
});
