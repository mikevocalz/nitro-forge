import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve, dirname } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const ledgerPath = resolve(root, "tooling/upstream/feature-parity.json");
const allowedParity = new Set(["not-assessed", "inventory-in-progress", "implementation-in-progress", "verified", "blocked"]);
const allowedDisposition = new Set(["required", "not-applicable", "deferred", "blocked", "unclassified"]);
const allowedImplementation = new Set(["not-assessed", "not-started", "in-progress", "implemented"]);
const allowedTests = new Set(["not-assessed", "not-run", "passing", "failing", "not-applicable"]);

export function validateFeatureParity(ledger) {
  if (ledger?.schemaVersion !== 1 || !Array.isArray(ledger.sources) || ledger.sources.length !== 28) {
    throw new Error("Feature parity ledger must contain exactly 28 tracked ArtCraft routes (schemaVersion 1)");
  }
  const names = new Set();
  for (const source of ledger.sources) {
    if (!source?.name || !source.repository || !source.product || names.has(source.name)) {
      throw new Error("Each upstream route needs a unique name, repository and Forge product");
    }
    names.add(source.name);
    const parity = source.featureParity;
    if (!parity || !allowedParity.has(parity.status) || !Array.isArray(parity.features)) {
      throw new Error(source.name + ": invalid featureParity state");
    }
    const ids = new Set();
    for (const feature of parity.features) {
      if (!feature?.id || !feature.title || !feature.sourceCommit || !feature.targetPackage
        || ids.has(feature.id) || !allowedDisposition.has(feature.disposition)
        || !allowedImplementation.has(feature.implementation) || !allowedTests.has(feature.tests)) {
        throw new Error(source.name + ": malformed or duplicate feature entry");
      }
      ids.add(feature.id);
      if (feature.disposition === "required" && feature.implementation === "implemented" && feature.tests !== "passing") {
        throw new Error(source.name + "/" + feature.id + ": implemented required features need passing tests");
      }
      if (feature.disposition !== "required" && !feature.reason) {
        throw new Error(source.name + "/" + feature.id + ": non-required disposition needs a reason");
      }
      if (feature.tests === "passing" && (!Array.isArray(feature.evidence) || feature.evidence.length === 0)) {
        throw new Error(source.name + "/" + feature.id + ": passing tests need evidence");
      }
    }
    if (parity.status === "verified") {
      if (!parity.inventoryComplete || parity.features.length === 0
        || parity.features.some(f => f.disposition === "required" && (f.implementation !== "implemented" || f.tests !== "passing"))
        || parity.features.some(f => ["deferred", "blocked", "unclassified"].includes(f.disposition))) {
        throw new Error(source.name + ": cannot be verified with incomplete inventory or unresolved parity gaps");
      }
      if (!parity.lastAssessedAt || !parity.reviewedBy) {
        throw new Error(source.name + ": verified parity needs assessment date and independent reviewer");
      }
    }
  }
  return { sourceCount: names.size, featureCount: ledger.sources.reduce((n, s) => n + s.featureParity.features.length, 0) };
}

export async function readLedger() {
  return JSON.parse(await readFile(ledgerPath, "utf8"));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = validateFeatureParity(await readLedger());
    console.log("Feature parity ledger valid: " + result.sourceCount + " routes, " + result.featureCount + " inventoried features.");
    console.log("Unassessed routes remain unassessed; this check does not claim feature parity.");
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
