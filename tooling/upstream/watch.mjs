/**
 * ArtCraft observer: records NEW PUBLIC upstream HEADs in an observation-only
 * catalog. It never changes admitted source pins, Rust dependencies or SDK code.
 *
 * Usage:
 *   node tooling/upstream/watch.mjs --validate
 *   node tooling/upstream/watch.mjs --check   # exit code 2 if drift detected
 *   node tooling/upstream/watch.mjs --write   # update observed pins only
 */
import { collect, digest, validateRoutes } from "./queue.mjs";
import { studioReview } from "./studio-review.mjs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve, dirname, join } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const sourceFile = join(root, "upstream.candidates.json");
const outputReport = join(root, "reports/upstream/last-observed-update.md");
const shaPattern = /^[a-f0-9]{40}$/;
const namePattern = /^[a-z][a-z0-9-]{1,80}$/;

function repositoryFor(name) {
  if (name === "solidcraft") return "tangency-labs/solidcraft";
  const owner = name.endsWith("-android") || name === "procraft" ? "bearcraft-studios" : "storytold";
  return owner + "/" + name;
}

export function validateCatalog(catalog) {
  if (catalog === null || typeof catalog !== "object"
    || catalog.schemaVersion !== 1 || !Array.isArray(catalog.candidates)) {
    throw new Error("Expected schemaVersion 1 and candidates array");
  }
  const names = new Set();
  for (const candidate of catalog.candidates) {
    if (candidate === null || typeof candidate !== "object"
      || typeof candidate.name !== "string" || !namePattern.test(candidate.name)
      || candidate.repository !== repositoryFor(candidate.name)
      || candidate.baseRef !== "main"
      || typeof candidate.lastObservedSha !== "string"
      || !shaPattern.test(candidate.lastObservedSha)
      || (candidate.admittedSha !== null
        && (typeof candidate.admittedSha !== "string" || !shaPattern.test(candidate.admittedSha)))
      || !["unreviewed", "reviewed"].includes(candidate.licenseReview)
      || !["not-integrated", "source-admitted", "runtime-verified"].includes(candidate.runtimeStatus)
      || (candidate.runtimeStatus !== "not-integrated"
        && (candidate.admittedSha === null || candidate.licenseReview !== "reviewed"))) {
      throw new Error("Invalid candidate: " + String(candidate?.name ?? "<missing>"));
    }
    if (names.has(candidate.name)) throw new Error("Duplicate upstream candidate: " + candidate.name);
    names.add(candidate.name);
  }
  if (names.size === 0 || names.size > 40) throw new Error("Expected 1..40 candidates");
  return catalog;
}

export function compareObserved(catalog, observedHeads) {
  const changes = [];
  for (const entry of catalog.candidates) {
    const head = observedHeads[entry.name];
    if (typeof head !== "string" || !shaPattern.test(head)) {
      throw new Error("Missing valid observed head for " + entry.name);
    }
    if (entry.lastObservedSha !== head) {
      changes.push({
        name: entry.name,
        repository: entry.repository,
        before: entry.lastObservedSha,
        after: head,
        admittedSha: entry.admittedSha,
      });
    }
  }
  return changes;
}

export function updateObserved(catalog, changes) {
  const byName = new Map(changes.map((item) => [item.name, item.after]));
  return {
    ...catalog,
    candidates: catalog.candidates.map((entry) =>
      byName.has(entry.name)
        ? { ...entry, lastObservedSha: byName.get(entry.name) }
        : { ...entry },
    ),
  };
}

export function buildReport(changes) {
  const lines = [
    "# ArtCraft source changes requiring review",
    "",
    "This PR updates **observed** Git heads only. No code is admitted,",
    "compiled, linked, shipped, or enabled in an editor by this change.",
    "",
    "| Candidate | Previously observed | New observed | Compare | Admitted source |",
    "| --- | --- | --- | --- | --- |",
  ];
  for (const change of changes) {
    const url = "https://github.com/" + change.repository;
    const range = encodeURIComponent(change.before + "..." + change.after);
    lines.push(
      "| " + change.name + " | \`" + change.before.slice(0, 12) + "\`"
      + " | \`" + change.after.slice(0, 12) + "\`"
      + " | [review diff](" + url + "/compare/" + range + ")"
      + " | " + (change.admittedSha ? "\`" + change.admittedSha.slice(0, 12) + "\`" : "not admitted") + " |",
    );
  }
  lines.push(
    "",
    "Required follow-up: reviewer classifies merged upstream PRs, security,",
    "licenses/NOTICE and transitive dependencies; updates tested adapters in a",
    "separate PR after iOS/Android/WASM and document behavior evidence.",
    "",
  );
  return lines.join("\n");
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1 || !["--validate", "--check", "--write"].includes(args[0])) {
    throw new Error("Usage: watch.mjs --validate|--check|--write");
  }
  const catalog = validateCatalog(JSON.parse(await readFile(sourceFile, "utf8")));
  const routes = JSON.parse(await readFile(new URL("./review.json", import.meta.url), "utf8"));
  validateRoutes(catalog, routes);
  if (args[0] === "--validate") {
    console.log("Validated " + catalog.candidates.length + " ArtCraft observation candidates (no network)");
    return;
  }
  const { queues, heads, failures } = collect(catalog, routes);
  const changes = compareObserved(catalog, heads);
  const summary = digest(routes, queues);
  console.log(changes.length + " upstream source changes since last observation");
  for (const change of changes) console.log(change.name + ": " + change.before + " -> " + change.after);
  for (const name of failures) console.error("Could not verify history for " + name + ". Check connectivity and ancestry.");
  if (process.env.GITHUB_STEP_SUMMARY) {
    await writeFile(process.env.GITHUB_STEP_SUMMARY, summary, { flag: "a" });
  }
  // The run artifact is independent of branch publication. Even on a partial
  // outage reviewers can inspect all successfully fetched records.
  if (process.env.FORGE_REVIEW_DIR) {
    const dest = resolve(process.env.FORGE_REVIEW_DIR);
    const worklist = studioReview(queues);
    await mkdir(dest, { recursive: true });
    await writeFile(join(dest, "studio-review.json"), JSON.stringify({ failures, worklist }, null, 2) + "\n");
    await writeFile(join(dest, "review-queue.md"), summary);
    // One small inbox across every source. Keep unclassified commits and failures
    // visible and preserve the full per-source review backlog separately.
    const incoming = Object.entries(queues).flatMap(([source, queue]) => {
      const fresh = new Set(queue.newSinceObservation);
      return queue.commits.filter(c => fresh.has(c.id)).map(c => ({
        source, target: queue.target, ...c,
        url: 'https://github.com/' + queue.repository + '/commit/' + c.id,
      }));
    });
    await writeFile(join(dest, 'incoming.json'), JSON.stringify({ failures, incoming }, null, 2) + '\n');
    for (const [name, queue] of Object.entries(queues)) {
      await writeFile(join(dest, name + ".json"), JSON.stringify(queue, null, 2) + "\n");
    }
  }
  if (failures.length) {
    // Do not roll an in-flight bot branch back to master for a failed source.
    process.exitCode = 1;
    return;
  }
  if (args[0] === "--check") {
    if (changes.length) process.exitCode = 2;
    return;
  }
  await mkdir(dirname(outputReport), { recursive: true });
  await writeFile(join(dirname(outputReport), "review-queue.md"), summary);
  if (changes.length) {
    const next = validateCatalog(updateObserved(catalog, changes));
    await writeFile(sourceFile, JSON.stringify(next, null, 2) + "\n");
    await writeFile(outputReport, buildReport(changes));
  } else {
    // A new catalog may not yet have a previous observation report.
    try {
      await writeFile(outputReport, buildReport([]), { flag: "wx" });
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
