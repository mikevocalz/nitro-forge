# F6 clean tarball consumer: CI run bound to master 680346e, 2026-11-29

This is an execution record for gate F6 ("Expo consumer path"). It is not a
reviewer signature, and it does not mark F6 passed. Independent R2
source/runtime/visual/license review is still required.

## Which source ran

- Workflow: `.github/workflows/forge-clean-consumer.yml` ("Forge clean tarball
  consumer"), added to master by PR #130.
- Run: [46303909802](https://github.com/mikevocalz/nitro-forge/actions/runs/46303909802),
  attempt 2, event `pull_request` on PR
  [#130](https://github.com/mikevocalz/nitro-forge/pull/130).
- PR head: `e93249d5d5307adc9f3476deca1a4d98e5d61663`.
- Tested merge (`refs/pull/130/merge`, what every job checked out):
  `f327f1f1fa55f72995505a88d10635281d042844`, parents
  `79afd6c75ab47e7243d58cb740b3864326e00bfb` (master after #103) and the PR head.
- PR #130 merged as `680346ed6e124bdab75dfeea019d3d59e44682a4` with the same
  two parents. Both commits have tree
  `e8a09cf73e8b2c2607f7d976c33d16ff3b6719cd`, so the run tested exactly the
  source now on master. Checked with `git log -1 --format='%H %P %T'` on both.

The workflow runs on `pull_request` only (path-filtered), so master itself has
no run of it; this record binds the PR run to master by tree identity.

## Jobs

| Job | Attempt 2 result | Job log |
|---|---|---|
| source | success | [141485025696](https://github.com/mikevocalz/nitro-forge/actions/runs/46303909802/job/141485025696) |
| apple-payload | success | [141485023293](https://github.com/mikevocalz/nitro-forge/actions/runs/46303909802/job/141485023293) |
| android-payload | success | [141485024895](https://github.com/mikevocalz/nitro-forge/actions/runs/46303909802/job/141485024895) |
| archives | success | [141487398139](https://github.com/mikevocalz/nitro-forge/actions/runs/46303909802/job/141487398139) |
| bundle | success | [141488014992](https://github.com/mikevocalz/nitro-forge/actions/runs/46303909802/job/141488014992) |
| native-compile (xcode-27, ios) | success | [141488295515](https://github.com/mikevocalz/nitro-forge/actions/runs/46303909802/job/141488295515) |
| native-compile (ubuntu-latest, android) | success | [141488295632](https://github.com/mikevocalz/nitro-forge/actions/runs/46303909802/job/141488295632) |

Attempt 1 is kept for the record: `apple-payload` failed on a runner DNS error
("Could not resolve host: static.crates.io") and the three downstream jobs
were skipped. Only the failed jobs were re-run; no source changed between
attempts.

## What the native jobs did

Per `tooling/release/native-ui/README.md` (at this tree), each native-compile
job installs the eight release tarballs into a new Expo app with
`tooling/release/native-consumer-smoke.mjs`, prebuilds with the optionless
config plugin and no hand-edited native files, builds a Release app, then runs
`tooling/release/native-ui/run.mjs`. That runner drives the installed app
through Maestro 2.12.1 OS touches (XCTest on the iOS Simulator; a 320 × 800
mdpi Android emulator) over one flow that, for each of Prism, Cadence, Splice,
Folio, Pitch, Tally and Quill, opens, edits, saves, closes, reopens on a fresh
host, edits again, undoes and redoes, rejects a malformed restore, restarts the
process and reopens the saved document. The flow runs twice; the runner exits
non-zero on any failed assertion, missing screenshot or missing OS file, and
writes `runtime-proof.json` on success.

Both `run.mjs` steps executed (iOS step started 20:53:15Z; both jobs ended
near 21:23Z) and both jobs concluded success. The job logs print only the
commands; the proofs are in the run's artifacts:

- `forge-consumer-ios-runtime-attempt-2` (artifact 15330471292)
- `forge-consumer-android-runtime-attempt-2` (artifact 15329934280)
- `forge-consumer-ios-compile-attempt-2`, `forge-consumer-android-compile-attempt-2`
- `forge-candidate` (digest `sha256:732bd33ffc3953f3b8f59da1e97b5e7b47f558b103200a3c65d20060b9f16c5e`),
  `forge-consumer-graph` (digest `sha256:9058f4a18726f5c035a1ad6bdda955485339268fe03168cf9b402d1374b31648`),
  `forge-license-materials`, `forge-native-apple`, `forge-native-android`

Artifacts are retained for 14 days from 2026-11-29.

## Not checked here

- The artifact contents (`runtime-proof.json`, screenshots, accessibility
  trees, JUnit files) were not downloaded or inspected for this record: the
  environment that wrote it could not reach GitHub's artifact storage. A
  reviewer should download both runtime artifacts and check the proofs.
- The license materials include one supplement: `alloc-stdlib@0.2.4` ships no
  license text, so its text is taken from the sibling crate
  `alloc-no-stdlib@2.0.4` (same repository and author,
  https://github.com/dropbox/rust-alloc-no-stdlib), pinned by SHA256 in
  `tooling/release/package-inventory.json`. It needs the F6 license review.
- iOS ran on a CI simulator and Android on an emulator. Physical devices are
  NOT RUN. Local Argent is NOT RUN.
