# ArtCraft intake and release gates

> **Independent acceptance rule:** the 28-source observer and commit review queue track synchronization only. Feature implementation and acceptance are tracked separately in [FEATURE_PARITY_STANDARD.md](FEATURE_PARITY_STANDARD.md) and [feature-parity.json](../../tooling/upstream/feature-parity.json). Never advance a source's feature-parity status because its observed head or reviewed commit cursor moved.


Forge uses two update paths. The [review queue](../../reports/upstream/review-queue.md) tracks source changes. Verified release proposals update the embedded browsers used by Quill, Tally and Pitch. Nothing here merges a PR, publishes a package, changes a consumer app or admits a source into an Ignition engine.

## Daily jobs on master

| UTC | Job | Result |
| --- | --- | --- |
| 10:41 | ArtCraft observed-commit intake | One summary by editor and a JSON file per upstream. The bot refreshes `bot/artcraft-observed-heads` when there is a change. |
| 11:17 | Embedded WordCraft release | Pin the stable archive digest and source commit, reapply Quill patches, rebuild, check offline DOCX and the browser workflow, then prepare `bot/embedded-wordcraft-release`. |
| 11:31 | Embedded GridCraft and DeckCraft releases | Check each stable web archive independently, verify the download and browser behavior, then prepare `bot/embedded-tally-release` or `bot/embedded-pitch-release`. |

The schedules take effect when the workflows reach the default branch. Dispatch a job on master to run it on demand. A PR changing Quill’s build recipe first checks the submitted archive and then rehearses the rebuild in a read-only job, even at the same release version. The offline test for WordCraft 0.21.0 and later checks that custom defaults carry into new documents and that a reset preserves the open document. Reviewers can download the tested build from a successful run. A PR can never run a publishing job.

Quill 0.21.0 stores the verified ZIP in six numbered parts. Run `node packages/quill/embedding/wordcraft-web-assets.cjs --archive` from the repository root to get the path to the complete ZIP. The helper checks each part against its Git object ID and checks the assembled ZIP against the SHA-256 in `wordcraft-build.json`. The offline kit uses the same ZIP. A subsequent single-archive proposal removes the numbered parts together with the old pin.

### Which features reach each editor

- **Quill, Tally and Pitch** use the new embedded runtime after its verified update merges and the host is rebuilt. Check the diff in `tooling/upstream/commands/<studio>.txt` for added and removed browser command IDs. Review changed arguments, selection rules, search, ribbon placement, shortcuts, fonts and file behavior. A listed command can require a dialog, platform capability or an explicit adapter. Never execute arbitrary new commands during discovery.
- **Prism** keeps its own Vector, Pixel and Layout document model. Route PhotoCraft and LightCraft to Pixel and color, VectorCraft to paths and geometry, DesignCraft to pages and typography, FigCraft to interchange and ProCraft to brushes. Port applicable changes in a separate implementation PR with a regression fixture. The Prism compatibility job checks the Rust source, rebuilds and compares the WebAssembly binary, runs the binding and interchange suites and exercises editing and export in Chromium.
- **Native and shared work** goes to the corresponding Ignition engine or control owner. See [all routes](../../tooling/upstream/review.json) for Folio, Splice, Cadence, Photo, Motion, Design, Draft, Scene, Android controls, fonts, localization and craft-libs. Keep CapCraft work inside its opt-in AGPL track. Only a reviewed SDK release and a consumer update deliver a native change to a client.

### How to work the queue

1. Open the latest successful Actions run and download `artcraft-review-queue`. Each JSON file includes the source, target, exact range and every reachable commit in that range, including direct commits and nested merges. The concise Markdown digest shows samples. PR numbers come from recognizable merge and squash titles. Other commits still appear by SHA. Title categories are hints. Check the actual diff before classifying a change.
2. Record the affected source range, relevant fixes or features, excluded changes and reasons in a follow-up PR. For embedded apps, compare against the exact release, including work on release branches. Check licenses, NOTICE, assets, transitive changes and the regression on the affected platforms. For Tally and Pitch, verify the font revisions in `tooling/licenses/office-web-fonts.txt`.
3. Advance only the corresponding `after` in `tooling/upstream/review.json` through the last **contiguous** assessed commit. Include the implementation or disposition evidence. Leave unresolved work in the range. Do not infer completion from `lastObservedSha`, a new tag or a release PR. The bot never changes this cursor or `admittedSha`.
4. The observer retries a failed fetch once. If the retry fails or a prior SHA is no longer an ancestor, inspect its history before changing either checkpoint. The scan fails, keeps the previous bot branch intact and uploads results from healthy repositories. Release checks run independently.

The 28 routes start at the existing observation checkpoints, known imported revisions where available, or the first captured head for a newly tracked source. SolidCraft routes to Draft and Scene. LightCraft, CADCraft, TextureCraft, MaterialCraft and SolidCraft retain the earlier review checkpoints from [the original 16-source proposal](https://github.com/mikevocalz/nitro-forge/pull/142). Zero commits indicates no change since that starting point. It says nothing about older feature coverage. The source scan fetches only Git history for public main branches under the configured owners, with no checkout of upstream code. It does not track open PRs.

### Prism browser review

Two independent implementations address specific behavior observed on December 13, 2026. Both reuse Prism controls and browser APIs. Neither imports upstream code, assets, fonts or dependencies. The surrounding histories remain open for review, so the source cursors stay in place.

| Upstream change | Prism behavior | Regression check |
| --- | --- | --- |
| [VectorCraft 21bccd26](https://github.com/storytold/vectorcraft/commit/21bccd26bcdc1a263e0d0f6ecaa55760583a0717) | File → Transparency grid sets the checker size and colors for this browser. Equal colors give a solid backdrop. Shift+G toggles visibility. Prism has no per-document checker settings. | Preview, cancel, persistence after reload, reset, unchanged project data and a transparent PNG corner. |
| [PhotoCraft dbb0868d](https://github.com/storytold/photocraft/commit/dbb0868d3b70134df5dc23eeeaf92c7eded5999d) | Alt-click samples the next shape’s fill without changing the selected layer. Empty pixels leave the color intact. The separate PhotoCraft polygon fixture change does not apply to Prism’s model. | Save before and after sampling, compare layers, draw an ellipse, verify its fill, and check a transparent sample in the pixel fixture. |

### Proposals and recovery

The read-only job verifies and uploads its outputs before the trusted master job copies allowlisted files. The publisher checks for an existing PR, preserves its history and refuses stale builds or manual edits on a bot branch. If GitHub blocks automatic PR creation, follow the compare link in the job summary to open the prepared branch. Future runs reuse that PR. Do not add a personal token or weaken branch protection.

If a candidate breaks a test, keep the installed pin. Repair the adapter or patch and repeat verification. To roll back a merged upgrade, revert the complete release change including manifests, command list and any vendored archive, then rebuild and verify the host.

## Engineering roster

| ID | Expertise / owner | Required outcome | Evidence | Status |
| --- | --- | --- | --- | --- |
| UP-01 | GitHub automation | Preserve source review and independent stable release paths | Live main histories, browser fixtures, local Git publication tests | Previous daily scan pushed [#140](https://github.com/mikevocalz/nitro-forge/pull/140) but PR creation was denied. New schedule pending merge. |
| UP-02 | Source reviewer | inspect all changed commits/merged PRs, stable SHA, license, NOTICE, transitive crates, codegen | signed-off candidate report | PLANNED |
| UP-03 | Rust engineer | admit reviewed source by exact SHA only after ABI/feature tests | cargo host/iOS/Android/WASM compile & execution | PLANNED |
| UP-04 | Engine maintainer | map upstream functionality to Ignition typed ops without breaking existing APIs | op-level regression/negative tests and docs/ENGINE_OPS updates | PLANNED |
| UP-05 | Security reviewer | reject unsupported filesystem/plugin/remote/AI command surfaces; malformed imports | fuzz/panic/memory and permission tests | PLANNED |
| UP-06 | Formats engineer | prove binary/document import/export fidelity, metadata and undo/redo | real fixture corpus per format | PLANNED |
| UP-07 | Graphics/native reviewer | render with Skia **v3 Graphite**, and verified Dawn/TypeGPU interop only as appropriate | device screenshot/parity, memory and GPU-loss traces | PLANNED |
| UP-08 | Browser/WASM reviewer | independently compile and run web adapter | browser edits/snapshots/worker cancellation | PLANNED |
| UP-09 | Release engineer | semver SDK, provenance, GitHub Release tarballs with `SHA256SUMS` (never npm), feature manifest | package install + native/web matrix and changelog | PLANNED |
| UP-10 | App consumer leads | Moyo and second app adopt same released package through review PRs | CI+device acceptance per host; rollback instructions | PLANNED |

## Admission gates and mandatory skills
- [ArtCraft project intake skill / PR #2](https://github.com/mikevocalz/nitro-forge/pull/2), [Margelo C++/Swift/Kotlin and Nitro](https://github.com/margelo/react-native-skills/tree/1e9e17be6f41c838db472d6a4b943fc26355a3be/skills), [Expo module skill](https://github.com/expo/skills/blob/a9e5bd3fa00b4e61f632e43f85da73aee1942582/plugins/expo/skills/expo-module/SKILL.md), [Everything Claude Code security review](https://github.com/WorldFlowAI/everything-claude-code/blob/432485ba6b92c14fb357276a98957f348bcff9ee/skills/security-review/SKILL.md), [No AI Slop](https://github.com/petergyang/no-ai-slop/blob/000650b156983f5159695b441477f4e63b25dc85/skills/no-ai-slop/SKILL.md), [Callstack RN performance](https://github.com/callstackincubator/agent-skills/blob/59e9d17446a248b21d86f078fcd0bd2d36db1ca4/skills/react-native-best-practices/SKILL.md).
- Canonical source provenance: repository, commit SHA, Cargo.lock SHA, LICENSE/NOTICE, optional fonts/icons/media, cryptography/archive codecs and transitive dependencies. **No ArtCraft branding assets are admitted merely because source code is available.**
- Engine API and format compatibility must be explicit. Existing `NFD1` snapshots, atomic operations and undo commands must continue working or have an engineered migration path.
- Real native iOS/Android, WebAssembly and document-format tests all pass before publishing any new capability. A latest commit observation or Cargo check alone is not release readiness.
- Update downstream apps via their own dependency PRs, never patch ArtCraft sources separately in each app. Canary one app, then coordinate compatibility baseline and rollback as needed.

## Verification

```sh
node tooling/upstream/watch.mjs --validate
node --test tooling/upstream/*.test.mjs
# Read-only, returns 2 on drift and 1 on failure
FORGE_REVIEW_DIR="$(mktemp -d)" node tooling/upstream/watch.mjs --check
node tooling/upstream/office-release.mjs --studio tally --check
node tooling/upstream/office-release.mjs --studio pitch --check
node tooling/upstream/wordcraft-release.mjs
# With the workspace installed and Chromium available
bash tooling/upstream/verify-editor.sh prism
```

Use `watch.mjs --write` to regenerate observation metadata. The release workflows use `--write` in isolated checkouts and record the browser command list only when a verified candidate is being prepared. For a local browser rerun, replace `prism` with `quill`, `tally` or `pitch` and leave `FORGE_RECORD_COMMANDS` unset to assert the checked-in command list.

See [Folio, Cadence and Splice](PRODUCTION_STUDIOS.md) for browser coverage, outstanding features, the incoming changes artifact and editor checks.
