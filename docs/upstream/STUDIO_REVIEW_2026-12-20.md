# Folio, Cadence and Splice upstream review — 2026-12-20

This review started from Forge `master` at
`397e76a11a5e16b63ccb4cc9e7fe5c17578da592`. It inspected the open
`feature/splice-motion-studio` integration at
`127c2b591fb51a33b01d850484d8b5034e6b956b` before changing Forge. All 35
workflows on that integration head were successful when reviewed. The already
merged PR #149 also had no editor-blocking integration failure to carry into a
follow-up.

The generated queues contained 23 fresh Folio records, 38 Cadence records and
169 Splice records. `studio-review.json` was reviewed across recovery/file
integrity, import/export, playback/timing, editing, interaction/accessibility
and general/unclassified work. No review cursor in
`tooling/upstream/review.json` moved in this run. Observed heads are not admitted
or shipped source.

A follow-up observation while PR #160 remained open found eight newer source
heads. The complete incremental `studio-review.json`, including its general and
unclassified work, was reviewed. Only LoopCraft and the shared Craft Libs range
route to these studios; the six other moved heads belong to other Forge apps.

## Examined source state

| Route | Examined head | Fresh main range | Outcome |
| --- | --- | --- | --- |
| PDFCraft → Folio | `040569a38491ff93ff07e872de38c54fc41402b6` | from `062efe5250c405a5c6269da1f3fa37324c4133af` (23 commits) | External-file images covered by a redaction are already removed whole by Forge's structural redaction. XFA/FormCalc, PDF JavaScript close actions, upstream OCR and upstream desktop compilation have no equivalent Forge runtime surface. |
| PDFCraft Android → Folio native | `6873a87e0acecae61c0ac02422deb99e890abdf7` | no head change | No native-contract delta. |
| SoundCraft → Cadence | `073a24ba363165a5a763d56e2235a578cd90f833` | from `66c48a5a9a1b9cde76df40a9943ab4ef10e64085` (31 commits) | Return-to-start and clip-gain behavior are already represented in Forge. Status-region wording and track-folder drops depend on SoundCraft-specific UI. The live held-key state exposed by this range identified the applicable visual gap described below. |
| LoopCraft → Cadence patterns | `a8f03bf63b1191e0b69f4b98cdef11c6f3462890` | initial 7 commits from `05aad58a8444c2ebab34040d3ba48c9249339bc3`, then 14 commits from `2ac7abc739f921edd1ca5ce4c97de61560becca2` | Forge already rejects negative/fractional note and insert indices without mutation; regression assertions were added. Added the independently designed `heldPitches` piano-key display contract. The newer concurrent-version-save fix exposed the applicable native copy race fixed below. Loop/deferred/record marker metronome clicks and MCP script undo grouping have no Forge transport/script surface; fixed-enum automation already rejects unknown names, and authoritative refresh already cancels active editor gestures. |
| FilmCraft → Splice | `c4e987c11c3b06e9f2d337421b6697ce7bb081d0` | from `202fd7dbe1f40cdc6bba9f208e689f46ffd58259` (13 commits) | Pointer-hold cleanup is already covered by Forge gesture cancellation. QuickTime ARGB decoding and nightly launcher parsing belong to FilmCraft's native decoder/packager, not Forge's browser media contract. Nightly tag `v0.21.1-nightly.20261220.50573740178.1.gc4e987c11c3b` was inspected. |
| FilmCraft Android → Splice native | `c41b58467edd28d098336286528159b24c5203b5` | no head change | No native-contract delta. |
| EffectCraft → Splice Motion | `fac86c57d9bf7a6ec4f546687be173db133785ed` | from `ff8ec84680155b190bcb91974c21e422a0df00d8` (156 commits) | Footage recovery/relink timing was compared with the recovery work already on Forge master and the open integration. Render-log modes, 8 MiB native render threads, SAM2 DirectX builds and desktop packaging have no Forge web/WASM equivalent. Property-selection preservation remains covered by the Motion atomic-edit tests. Release-preparation commits for 0.27.0-rc.1 and 0.27.1 were examined; no corresponding new tag was published. |
| AniCraft → Splice Motion animation | `08ab8e5a1a36079f50d9495d9c62e12885091be3` | no head change | No source delta. New nightly tag `v0.3.0-nightly.20261220.50558421964.1.g08ab8e5a1a36` points at the already observed head; no cursor advance. |
| CapCraft Android → opt-in Splice route | `31b4109dbee216612c5416eb400532e4d01a8a16` | no head change | No delta; AGPL route remains opt-in and isolated. |
| Craft Libs shared | `2b7a350b6de84b51ab0e53c720792906cbf7280b` | 251 commits from `9445575783d0144db44cc12f3ef4500e03ee5e4c`, then 8 commits from `e38a9b0a80051ce3b0c4f22a588c5378d4ee438f` | Full ranges, merged PRs and direct commits were queued. Deep-zoom edge autoscroll belongs to a canvas behavior Forge's three editors do not expose, and advance-only HVAR handling belongs to the upstream CFF2 font parser. UI gesture, document, path, font and PDF changes remain unadmitted and isolated. |
| Craft Fonts shared | `0a3de2629c4138c3afc0edba320e4cd3748d5300` | no head change | No delta. |
| Craft I18n shared | `f6bf38b4737a2ad98b571baa2f33fa7904981c2b` | no head change | No delta. |

## Forge changes in this run

- `MIDIPianoRoll` accepts a bounded, duplicate-free `heldPitches` list and
  visibly marks matching keys supplied by a live MIDI or typing-keyboard host
  without creating a second audio or document authority. The initial shared
  control alone does not establish integration with any host.
- The held-key state is exposed to accessibility and does not enter the
  control identity, so an input-state repaint cannot cancel an in-flight note
  edit. Both passive and interactive keys expose the selected state.
- Cadence engine tests explicitly prove negative and fractional note/insert
  indices reject without mutating the document.
- Native save-copy requests are serialized per picked directory URI in one
  JS runtime, so each save re-lists after the prior write. A failed provider
  write still attempts to remove its partial file and releases the queue.
  Expo does not expose exclusive native create in this adapter; cross-process
  or provider-alias races remain an open file-integrity gap.

## Open gaps and gates

- `feature/splice-motion-studio` remains unmerged by instruction; its green
  head is observed, not counted as shipped.
- Rust engine tests require CI because this runner has no `cargo` executable.
- `bash tooling/upstream/verify-editor.sh production` passed TypeScript and the
  production Vite build, then stopped at browser launch because the runner had
  no Playwright Chromium. The prescribed install was attempted and the CDN
  returned 403/connection resets. Browser evidence therefore remains a CI
  gate, not a product-test failure.
- All ArtCraft candidates remain `unreviewed`, `not-integrated` and
  `admittedSha: null`; no license status, source admission or review cursor was
  advanced.

## Verification completed locally

- Editor-controls typecheck and full Node suite: 649 passed.
- Cadence typecheck, MIDI parser tests and focused mixer/piano-roll render
  tests: 33 passed.
- Upstream queue/watch/studio routing tests: 13 passed.
- Example/native file contract: 46 passed, 1 skipped, including concurrent
  distinct-byte saves and recovery after a provider write failure.
- Production TypeScript compilation and Vite build passed before the browser
  launch limitation recorded above.


## Further review while PR #160 is pending

Another successful `watch.mjs --check` snapshot covered all 28 candidates;
there were no ancestry or history-fetch failures. Six observed heads moved.
Only LoopCraft and Craft Libs were in the Folio/Cadence/Splice intake scope.
The other four source heads are recorded in the observation catalog and
remain in their own studio review queues.

- LoopCraft `a8f03bf63b1191e0b69f4b98cdef11c6f3462890` →
  `7c9eba2ab7494d8d1ecde9a2a974866fcab8bb55`: 16 records, including 8
  playback/timing, 5 editing and 3 general/unclassified. PR #270 and its
  direct commits address port/channel/note ownership across rack preview,
  disconnects and rescans. PRs #339/#363 and #340/#362 address exact
  modifiers and reserved navigation keys, respectively. The analogous
  Forge issue is overly broad fixed shortcut matching; Forge does not
  expose configurable rack-preview channels, keyboard binding scripts or
  the upstream rack model. Those remain unapplied. No newer LoopCraft release
  tag appeared beyond the already reviewed December 19 nightly.
- Craft Libs `2b7a350b6de84b51ab0e53c720792906cbf7280b` →
  `56fbb719a63999d343ae590214bab7de69543740`: 9 records, including PR #10171
  (nested layer drop below final row), PR #10173 (floating-dialog fitted
  resize floor), and direct fixes/tests, including one reverted change.
  Forge's existing sibling-reorder and explicit reparent controls do not
  expose this pointer-drop contract or that floating-dialog resize contract.
  No shared source was admitted and no license status changed.

The complete retained studio queue has **17,102 records** (not a count of
confirmed defects): Folio 6,074; Cadence 2,690; Splice 8,338. Its categories
are 477 recovery/file integrity, 1,955 import/export, 1,375 playback/timing,
2,148 editing, 582 interaction/accessibility and 10,565 general/unclassified.
These are open review records, not closed work. Explicit prior open areas
remain Folio forms/text/page editing; Cadence timed backups, MIDI/piano
edges and native live input; EffectCraft cache/history/render identity;
AniCraft affine/compositor compatibility; FilmCraft relink/bulk selection;
shared general/unclassified work. No cursor advances across them.

The old PR #160 head's `v1-component-scope` job failed because the generated
reachable-file inventory was stale. Regenerated from the complete studio
scanner coverage, without changing acceptance or evidence statuses; the
scope check and its 10 regression tests passed. PR #149 and PR #154 were
not sources of this failure.

### Focused follow-up implementation and verification

- All three production web editors use independent exact-chord resolution.
  Extra modifiers no longer trigger a shorter command, and repeated discrete
  save/find/split/toggle events no longer run unintended operations. Existing
  supported undo/redo and intentional navigation repeats retain their behavior.
- Cadence production web piano roll now offers explicit typing-keyboard and
  Web MIDI audition. It uses the studio's existing AudioContext, bounded
  voices, per-input/channel/note ownership, note-off and velocity-zero release,
  disconnection cleanup, and blur/visibility/editor-lifetime cleanup. Held
  pitches are visually highlighted and exposed to accessibility; audition is
  preview-only and neither alters MIDI clip notes nor writes an Undo entry.
  Native live-input routing, real-hardware validation, rack-channel mapping
  and cross-process exclusive native file create remain unresolved.
- The open Splice Motion PR #154 also changes Splice's keyboard handlers and
  browser tests. Reconcile the exact-chord resolver during integration with
  that branch's new undo/redo shortcuts and broader focus guards. Neither PR
  has been merged or counted as shipped by this review.
- The final generated component-scope inventory grows from 314 to 318 reachable
  files (native copy helper, audition hook and dependency-free voice core,
  and shared shortcut resolver).
  All existing v1/post-v1/unmapped counts and acceptance statuses are preserved.

Verification: 649 editor-controls tests, 192 workspace unit tests (including
three exact-chord tests), 12 focused production-web unit tests (including two
voice ownership/budget tests), 46 example/native tests (one skipped), 13 intake
queue/watch/routing tests, and 10 component scope tests passed. Editor-controls,
Cadence, workspace and preview TypeScript checks passed. The prescribed
`bash tooling/upstream/verify-editor.sh production` completed the type,
theme and production Vite build phases but could not launch Chromium; its
installation was retried and failed with HTTP 403. Browser tests were added
for all three live production handlers, including deterministic Web MIDI
input ownership, but remain pending CI execution on the new head. Physical
MIDI devices and Rust engines are not locally available; the previous PR head's
editor engine and browser workflows passed, which is not evidence for this new
head.

The first updated remote head (`d00a0eecbbeddd9b24985222dc520a46ec2fb6dd`)
passed the v1 readiness gate but the production-web workflow stopped before
dependency installation: its new Node audition test imported React. Split the
voice core from the React hook so the dependency-free pre-install gate runs
without React. Both voice tests passed in an isolated temporary directory
with no installed packages; regenerated scope and all 10 scope tests passed.
This does not bypass or weaken the production browser test.


## 2026-12-21 source-head refresh (review remains open)

The 21 December main-branch refresh was compared against the exact heads recorded
above. The five changed ranges contain **449 commits** in total, including
direct commits and nested/merged PR commits. These are observations, not
admitted source or shipped Forge behavior.

| Route | Previously examined head | Current main head | New commits | Initial triage |
| --- | --- | --- | ---: | --- |
| PDFCraft → Folio | `040569a38491ff93ff07e872de38c54fc41402b6` | `ca3ef72a8f8ca513a52460ae9e7d7267ba9ad225` | 5 | Navigation/view-rail and Accessibility Checker scrolling; XFA embedded date defaults; saved-measurement/CSV reachability. Verify which behaviors map to the browser Folio surface before porting. |
| PDFCraft Android → Folio native | `6873a87e0acecae61c0ac02422deb99e890abdf7` | unchanged | 0 | No new Android source range. |
| SoundCraft → Cadence | `073a24ba363165a5a763d56e2235a578cd90f833` | `36a7fd34d70bba37e1d822279405ebeee6c98e3b` | 37 | Includes invalid plug-in automation parameter rejection, refused breakpoint-drag preservation, middle-button timeline panning and focus cancellation, clip mute inversion, and session-template folder confinement/loading. Determine which map to Cadence's exposed engine and web UI; do not assume plug-in-host parity. |
| LoopCraft → Cadence patterns | `7c9eba2ab7494d8d1ecde9a2a974866fcab8bb55` | `afe65414077602715638a5d91d11343ca15d9324` | 247 | Large range requiring full per-commit review. High-priority candidates include sample-edit state after undo-history compaction (`8e8b47bb6767974e4fd5fdb125cda74ebd0711ae`), clearing stale recovery copies on project replacement (`276be932a756a9475e9efbbc9ee2d4e4a3003bcc`), refusing destructive consolidation of frozen tracks (`b55fd604599d14ba7bdc34345f3d1ab9ae1c72da`), dotted-folder Save New Version paths (`f1912da7188aefdd4281da7ff4f836260400a423`), live MIDI hot-plug (`f00bbe4fd8580958f0f92c86e7b5c06bd56098a7`), linked-controller automation recording (`85aa7036776c733653449af2b1c23f4910ce1888`), and whole-song loop recording / half-speed / stretch / arrangement layering. These are candidates, not verified Forge gaps; inspect the corresponding Forge engine/session contracts and fixtures before changing code. |
| FilmCraft → Splice | `c4e987c11c3b06e9f2d337421b6697ce7bb081d0` | unchanged | 0 | No new main commits. The 20 December nightly remains the newest observed FilmCraft nightly. |
| FilmCraft Android → Splice native | `c41b58467edd28d098336286528159b24c5203b5` | unchanged | 0 | No new Android source range. |
| EffectCraft → Splice Motion | `fac86c57d9bf7a6ec4f546687be173db133785ed` | unchanged | 0 | No new main commits, but stable release `v0.27.0` was published 20 December. Its release notes call out export reliability, nested-composition overrides, MPEG timing and footage-recovery correctness, render-cache identity, Roto Brush/GPU work, and 3D features. Review the release/tag and web archive against Splice Motion before treating it as covered. |
| AniCraft → Splice Motion animation | `08ab8e5a1a36079f50d9495d9c62e12885091be3` | `1334d504592bfde9850a06f381ee1ef8c664823c` | 23 | Includes animation/render, stage-selection, symbol, timeline and security-path fixes. The `v0.4.0` release is marked prerelease (20 December) and advertises Lottie/dotLottie import, PSD import, bitmap-to-Lottie export, layer/keyframe effects and timeline additions. These are candidate Motion capabilities, not admitted code. |
| CapCraft Android → opt-in Splice route | `31b4109dbee216612c5416eb400532e4d01a8a16` | unchanged | 0 | No new range. Keep the AGPL route opt-in and isolated. |
| Craft Libs shared | `56fbb719a63999d343ae590214bab7de69543740` | `1ae890335f453554f3c46e4f72fcb28c0ac8bb8e` | 137 | Broad shared range includes document/UI contracts, image codecs, PDF masks, ZIP directory attributes, path operations, font discovery, and PPTX aspect-lock fixes. Inspect transitive/license impact and exact consumers; do not vendor or update a shared pin from title hints. |
| Craft Fonts shared | `0a3de2629c4138c3afc0edba320e4cd3748d5300` | unchanged | 0 | No new font/license range. |
| Craft I18n shared | `f6bf38b4737a2ad98b571baa2f33fa7904981c2b` | unchanged | 0 | No new localization range. |

Release inventory checked: EffectCraft `v0.27.0` is a stable release dated
20 December; AniCraft `v0.4.0` is marked prerelease; LoopCraft published a
21 December nightly at `f30317956bab` (not the current main head
`afe654140776`); SoundCraft's newest listed nightly is 19 December; PDFCraft's
newest listed nightly is 14 December; FilmCraft's newest listed nightly is
20 December. No release was installed or pinned in Forge.

### Review state and blockers

- The current source heads above are recorded for this report only. The
  corresponding `after` values in `tooling/upstream/review.json` remain
  unchanged. No source was admitted, no license status was changed, and no
  cursor was advanced across unresolved work.
- The 21 December ArtCraft intake Actions run (run
  [50647200039](https://github.com/mikevocalz/nitro-forge/actions/runs/50647200039))
  completed successfully but exposes no downloadable artifacts. The updated
  `reports/upstream/review-queue.md` is available on the PR branch, but the
  run did not expose the per-source `studio-review.json` requested for a
  complete new-delta classification. The full 247-commit LoopCraft range and
  137-commit Craft Libs range therefore remain explicitly open; title-based
  summaries are not a substitute for reading each changed commit and license
  impact.
- No new ArtCraft source files or assets were copied into Forge. The high-risk
  LoopCraft cases above need contract-by-contract comparison and regression
  fixtures before any implementation. The EffectCraft and AniCraft releases
  need separate release/license review; the AniCraft route must retain the
  existing Motion isolation and must not silently pull AGPL CapCraft content.
- The previously reviewed PR #149 integration still has no verified
  Folio/Cadence/Splice blocking failure: all 34 reported checks completed
  successfully. The open `feature/splice-motion-studio` integration remains
  PR #154, unmerged; its 35 checks passed at head
  `127c2b591fb51a33b01d850484d8b5034e6b956b`. Keep the shortcut/undo/redo
  reconciliation between #154 and #160 open until reviewed on one combined
  head.
- PR #160 remains the focused follow-up for the verified shortcut, live MIDI
  audition, piano-roll held-pitch, engine-index, and native save-copy fixes.
  Its latest head `79e41d9e12e37161b9b696816b5d8d0b4c9ae976` has green CI,
  including the Folio/Cadence/Splice production browser workflow. This does
  not verify the newly advanced upstream ranges above.

Next review must obtain the per-source `studio-review.json` artifact (or
regenerate it with the repository's full-history observer), classify all
records including General/unclassified, inspect the EffectCraft/AniCraft
release contents and licenses, then compare the high-risk candidates against
Forge's current engine and recovery contracts. Keep every unresolved cursor
open until that evidence and the relevant native/web regression matrix exist.
