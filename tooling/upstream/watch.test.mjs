import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCatalog, compareObserved, updateObserved, buildReport } from "./watch.mjs";

const shaA = "a".repeat(40);
const shaB = "b".repeat(40);
const sample = () => ({
  schemaVersion: 1,
  candidates: [{
    name: "photocraft",
    repository: "storytold/photocraft",
    baseRef: "main",
    lastObservedSha: shaA,
    admittedSha: null,
    licenseReview: "unreviewed",
    runtimeStatus: "not-integrated",
  }],
});

test("validates fixed repo identity and exact SHAs", () => {
  assert.equal(validateCatalog(sample()).candidates.length, 1);
  assert.throws(() => validateCatalog({
    ...sample(), candidates: [{
      ...sample().candidates[0], repository: "untrusted/redirect",
    }],
  }));
  assert.throws(() => validateCatalog({
    ...sample(), candidates: [{
      ...sample().candidates[0], lastObservedSha: "main",
    }],
  }));
});

test("records observed HEAD drift without admitting upstream code", () => {
  const before = sample();
  const changes = compareObserved(before, { photocraft: shaB });
  assert.equal(changes.length, 1);
  assert.equal(before.candidates[0].lastObservedSha, shaA);
  const after = updateObserved(before, changes);
  assert.equal(after.candidates[0].lastObservedSha, shaB);
  assert.equal(after.candidates[0].admittedSha, null);
  assert.equal(after.candidates[0].runtimeStatus, "not-integrated");
});

test("no changes leaves catalog identical and excludes report rows", () => {
  const before = sample();
  const changes = compareObserved(before, { photocraft: shaA });
  assert.deepEqual(changes, []);
  assert.deepEqual(updateObserved(before, changes), before);
});

test("summary contains compare link and explicit review requirement", () => {
  const text = buildReport(compareObserved(sample(), { photocraft: shaB }));
  assert.match(text, /photocraft/);
  assert.match(text, /compare/);
  assert.match(text, /No code is admitted/);
});

test("invalid output SHA fails closed", () => {
  assert.throws(() => compareObserved(sample(), { photocraft: "latest" }));
});

test("cannot mark observed-only source admitted without a pinned and reviewed source", () => {
  const candidate = sample().candidates[0];
  assert.throws(() => validateCatalog({
    schemaVersion: 1,
    candidates: [{ ...candidate, runtimeStatus: "source-admitted" }],
  }));
  assert.throws(() => validateCatalog({
    schemaVersion: 1,
    candidates: [{ ...candidate, runtimeStatus: "source-admitted", admittedSha: shaA }],
  }));
  assert.throws(() => validateCatalog({
    schemaVersion: 1,
    candidates: [{ ...candidate, runtimeStatus: "runtime-verified", licenseReview: "reviewed" }],
  }));
  const reviewed = {
    ...candidate, runtimeStatus: "source-admitted",
    admittedSha: shaA, licenseReview: "reviewed",
  };
  assert.equal(validateCatalog({ schemaVersion: 1, candidates: [reviewed] }).candidates.length, 1);
  const updated = updateObserved({ schemaVersion: 1, candidates: [reviewed] },
    [{ name: "photocraft", after: shaB }]);
  assert.equal(updated.candidates[0].admittedSha, shaA,
    "Observed HEAD updates may not replace admitted source");
  assert.equal(updated.candidates[0].licenseReview, "reviewed");
});

import { mergedPrs, inspectChange } from "./merged-prs.mjs";

test("collects paginated exact merge commits, deduplicates associations, reports overflow", async () => {
  const target = { repository: "storytold/wordcraft", baseRef: "main" };
  const merge = { number: 9, title: "styles", merged: true, baseRefName: "main", repository: { nameWithOwner: target.repository }, mergeCommit: { oid: shaA } };
  const pages = [];
  const result = await mergedPrs(target, async page => {
    pages.push(page);
    return { status: "ahead", total_commits: 2, commits: [{ sha: page === 1 ? shaA : shaB, node_id: page === 1 ? "a" : "b" }] };
  }, async batch => batch.map(id => ({
    oid: id === "a" ? shaA : shaB, associatedPullRequests: {
      pageInfo: { hasNextPage: id === "b" },
      nodes: [merge, { ...merge, number: 10, mergeCommit: { oid: "c".repeat(40) } }, { ...merge, number: 11, baseRefName: "dev" }],
    },
  })));
  assert.deepEqual(pages, [1, 2]);
  assert.deepEqual(result.prs, [{ number: 9, title: "styles" }]);
  assert.match(result.warnings.join(" "), /More than 20/);
  assert.equal(result.total, 2);
});

test("reports rewritten history and missing API coverage explicitly", async () => {
  const result = await mergedPrs({}, async () => ({ status: "diverged" }), assert.fail);
  assert.match(result.warnings[0], /rewritten/);
  const missing = await inspectChange({}, async () => { throw Error("status 403"); }, "token");
  assert.match(missing.warnings[0], /incomplete.*403/);
});

test("untrusted upstream titles cannot insert HTML, links, or mentions", () => {
  const [change] = compareObserved(sample(), { photocraft: shaB });
  change.details = { prs: [{ number: 9, title: "[bad](fake) <img> @all\n" }], warnings: [], total: 2 };
  const text = buildReport([change]);
  assert.match(text, /pull\/9/);
  assert.doesNotMatch(text, /\[bad\]|<img>|@all/);
});
