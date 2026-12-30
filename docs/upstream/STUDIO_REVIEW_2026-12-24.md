# ArtCraft studio review — 2026-12-24

## Scope and safety

Reviewed Nitro Forge master at `e353eff77905209a712443119c1d5ac2f161672f`, the open Forge PRs affecting Folio/Cadence/Splice, the merged `feature/splice-motion-studio` integration, and the ArtCraft observer output for all 28 tracked sources.

This report is an observation and review ledger, not a source-admission record. No ArtCraft source was copied into Forge. All `admittedSha` values remain null and all `licenseReview` values remain `unreviewed`. CapCraft remains an opt-in AGPL-only route.

## Observer run and artifacts

- Observer job rerun: success; all history fetches and ancestry checks completed with no failures.
- Proposal job: failed because the rerun was attached to the old workflow commit (`8748592c8df46cb8c6e0618f6c9bf5f47f5b5245`) after master had moved. The exact error was “master moved during verification. Retry against the current revision.” This was a stale-run race, not a source-fetch or review failure.
- Review artifact: `artcraft-review-queue`, artifact ID `17773290646`, SHA-256 `c9c16dfd60d95893512587e65d73b8cbb97543fbfb75fb48adf60b42fa342fda`.
- Observation artifact: artifact ID `17773475222`, SHA-256 `fb2a9b05f66b0b7edd5a3a554ed2f082802455b62cd2ba1f999dca50cc93e8cc`.
- `studio-review.json`: 21,500 worklist records; zero source failures. All areas, including General review, are included below.
- `incoming.json`: 34,905 commits across all 28 sources since the prior observation. The 12 routes in this report account for 7,492 incoming commits.
- `tooling/upstream/queue.mjs` remains unchanged at blob `11db910a0af5161ec150525f515c82284d61f293`.
- `tooling/upstream/review.json` remains unchanged at blob `e904923fd0d1fdd790b9e669ed43ee9182424214`. No review cursor was advanced.

## Current source heads and review backlog

The review-queue counts are the full commit ranges after each independent `review.json` cursor. They include direct commits and nested/merged history; they are not defect counts. The incoming column is the incremental set since the previous observation.

| Forge route / source | Review cursor after | Observed main SHA | Pending commits | Studio worklist | General review | Incoming |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Folio / pdfcraft | `1303684851f45b0d798d34bfed78a90880516ef5` | `f38a5d82557b94dabdfa3ad7aad930fffa246597` | 6,279 | 6,279 | 4,421 | 245 |
| Folio Android / pdfcraft-android | `c643244e0e00c1f0b746ceaff4661a91921e907e` | `6873a87e0acecae61c0ac02422deb99e890abdf7` | 17 | 17 | 16 | 0 |
| Cadence / soundcraft | `8444edf075eae24ad37b128675c939fd5d370a60` | `48673392dc1fcea070afaa787717b4baccbcd8dc` | 4,716 | 4,716 | 3,031 | 2,630 |
| Cadence Patterns / loopcraft | `7a36f4dfed99515c6a143f9cd46de58de30e08c3` | `82d385947f9370ae5c3de463e1e5dd60ba7514bc` | 1,593 | 1,593 | 756 | 1,057 |
| Splice / filmcraft | `68919ed87aa6a097a4d21414ec7c438883f5fe22` | `5a1dcee991cd920338c7fa9eb81d4581a9d2da61` | 4,856 | 4,856 | 2,641 | 32 |
| Splice Android / filmcraft-android | `c41b58467edd28d098336286528159b24c5203b5` | `c41b58467edd28d098336286528159b24c5203b5` | 0 | 0 | 0 | 0 |
| Splice Motion / effectcraft | `9d7baea5cce3ddb4a1a33a0f1f6c3de439eddae3` | `dfa38e9280a9ca421931f1f651d6f3b1c2763ef2` | 3,947 | 3,947 | 2,304 | 663 |
| Splice Motion Animation / anicraft | `3466648aa8061c1be02d08f400b600b4163254fd` | `b7c4984d8405c4acc3a69d625372a918288a9334` | 65 | 65 | 45 | 31 |
| Splice opt-in / capcraft-android | `5aee26b887ec2383acb9769714613b9691135f66` | `31b4109dbee216612c5416eb400532e4d01a8a16` | 27 | 27 | 16 | 0 |
| Shared / craft-libs | `476e89cae7da3095924a405860d376087ea8b6b2` | `95a8f5b7cd5876a545711080ab9e9a297d3e1d0e` | 11,859 | — | — | 2,500 |
| Shared / craft-fonts | `b076417b5880bd4154bd22f00695b1d28c6bea83` | `0a3de2629c4138c3afc0edba320e4cd3748d5300` | 42 | — | — | 0 |
| Shared / craft-i18n | `217f4130d7d3dbb21a160f23f6b0021918906cc0` | `2288e68621828718312eeb16fe5932863c154e8a` | 681 | — | — | 334 |

Total pending review range across these 12 sources: **34,082 commits**. Total studio worklist: **21,500 records**. General review: **13,230 records**. The six studio areas are:

| Area | Records |
| --- | ---: |
| General review (unclassified) | 13,230 |
| Editing | 2,755 |
| Import and export | 2,194 |
| Playback and timing | 2,031 |
| Interaction and accessibility | 700 |
| Recovery and file integrity | 590 |

General review is deliberately retained as unclassified work; it is not silently discarded or treated as a defect. Shared libraries, fonts and localization are tracked in the incoming queue and review-queue report rather than the studio worklist.

## Highest-priority source findings

These are source-side findings and candidates for mapping. Open PRs are not merged features and have not been imported.

### Folio

- PDFCraft PR [#10923](https://github.com/storytold/pdfcraft/pull/10923) merged a data-loss fix: Split, Extract, Optimize and Office export now apply text still being edited before producing the output. This is relevant only if/when Forge exposes the corresponding editable-text workflow; current Folio operations do not yet provide full PDF inline text editing.
- PDFCraft PR [#10936](https://github.com/storytold/pdfcraft/pull/10936) remains open: preserve an explicitly selected printer paper form when switching to Save as PDF.
- PDFCraft Android PR [#118](https://github.com/bearcraft-studios/pdfcraft-android/pull/118) adds Polish localization; it is not an engine parity change.

### Cadence

- SoundCraft PR [#2704](https://github.com/storytold/soundcraft/pull/2704) remains open for versioned autosave checkpoints and recovery of earlier edits after interrupted writes.
- SoundCraft PR [#2701](https://github.com/storytold/soundcraft/pull/2701) merged isolated Bounce/Save Copy export state so export does not mutate the open session.
- LoopCraft PR [#560](https://github.com/storytold/loopcraft/pull/560) rejects negative, fractional and out-of-range step indices instead of clamping them into valid cells.
- LoopCraft PR [#559](https://github.com/storytold/loopcraft/pull/559) preserves a channel's MIDI keyboard input binding across save/load of channel state.
- LoopCraft PR [#506](https://github.com/storytold/loopcraft/pull/506) addresses playback of the surviving portion of a reversed clip after trimming.

The LoopCraft step-index and MIDI-routing changes should be checked against Forge's existing Cadence command validation and native input ownership before any implementation.

### Splice and Motion

- FilmCraft PR [#7090](https://github.com/storytold/filmcraft/pull/7090) remains open for concurrent-window save conflicts and stale AutoSave overwrites. This is a high-priority data-loss candidate.
- FilmCraft PR [#7081](https://github.com/storytold/filmcraft/pull/7081) remains open to surface failed exports and missing-media warnings instead of reporting silent success.
- EffectCraft PR [#5638](https://github.com/storytold/effectcraft/pull/5638) remains open for durable recovery of an output file when a render is killed during replacement.
- EffectCraft PR [#5441](https://github.com/storytold/effectcraft/pull/5441) remains open for automation-root confinement of autosave and template writes.
- AniCraft PR [#933](https://github.com/storytold/anicraft/pull/933) is merged into its source: autosave temporary files use random names and exclusive creation, preventing a planted symlink/temp file from being followed.
- AniCraft PR [#1010](https://github.com/storytold/anicraft/pull/1010) remains open: copied animation frames survive File > New/Open.
- CapCraft Android PR [#35](https://github.com/bearcraft-studios/capcraft-android/pull/35) remains open for MediaCodec fallback, output validation and safer MediaStore publishing. It stays behind the opt-in AGPL boundary.

### Shared dependencies

- Craft Libs PR [#11196](https://github.com/storytold/craft-libs/pull/11196) adds bounded iXML track metadata to range-backed WAV reads, relevant to labeled production-audio channels.
- Craft Fonts PR [#86](https://github.com/storytold/craft-fonts/pull/86) adds validation that manifest font and licence paths remain under `fonts/`. Keep this security/license boundary in the review.
- Craft I18n PR [#901](https://github.com/storytold/craft-i18n/pull/901) adds Bengali, Marathi, Telugu, Malayalam and Odia shared/WordCraft catalogs. Catalog content and attribution still require normal review before use.

## Releases

The latest suite release found in this run is the ArtCraft bundle published **December 22, 2026**: [suite releases](https://github.com/zamkara/storytold/releases). It lists PDFCraft 0.23.1, SoundCraft 0.21.0, LoopCraft 0.1.1, FilmCraft 0.21.1, EffectCraft 0.27.1 and AniCraft 0.4.0. No newer suite release was found in this lookup.

## Forge integration and verification

- PR [#149](https://github.com/mikevocalz/nitro-forge/pull/149) is the Quill/Tally/Pitch/Prism integration, not the Folio/Cadence/Splice integration. All 16 reported jobs on its merge commit succeeded. No #149 failure blocking these three editors was found.
- Folio/Cadence integration PR [#151](https://github.com/mikevocalz/nitro-forge/pull/151) merged December 13.
- Splice Motion PR [#154](https://github.com/mikevocalz/nitro-forge/pull/154) merged December 22; this includes `feature/splice-motion-studio`.
- Focused Folio/Cadence/Splice follow-up PR [#160](https://github.com/mikevocalz/nitro-forge/pull/160) merged December 23. Its 12 reported merge-commit workflows succeeded. Its recorded CI run on head `79e41d9e12e37161b9b696816b5d8d0b4c9ae976` passed `bash tooling/upstream/verify-editor.sh production`; this command was not rerun on the current master head during this review.
- Current master `e353eff77905209a712443119c1d5ac2f161672f` has successful office adapter/Folio bridge, Cadence adapter, Splice engine, Chromium rendered-web acceptance, workspace/dock and required CI workflows.
- PR [#165](https://github.com/mikevocalz/nitro-forge/pull/165) remains a 284-file draft for shared editor chrome and Folio/Cadence/Splice UI. Its stated verification does not cover physical iPad, Safari, Expo web export or native apps.
- PR [#163](https://github.com/mikevocalz/nitro-forge/pull/163) and [#164](https://github.com/mikevocalz/nitro-forge/pull/164) remain open and affect the NYC-Tron pin/native dependency baseline and Expo SDK 59 beta baseline respectively.
- PR [#168](https://github.com/mikevocalz/nitro-forge/pull/168) remains a draft feature-parity ledger. Its imported feature records are not implementation or parity evidence.

## Remaining work

1. Review and disposition the 13,230 General-review records; keep each unclassified item visible until classified.
2. Map the high-risk save/recovery/export/MIDI findings above to the actual Forge engine and host contracts, then implement only independently justified behavior with regression fixtures.
3. Complete file-level license, NOTICE, font and dependency-isolation checks. CapCraft remains opt-in AGPL only.
4. Re-run `bash tooling/upstream/verify-editor.sh production` on the current master after any implementation changes; retain separate native-device acceptance gates.
5. Re-run the observer proposal against the current master revision. The old rerun's propose job was stale because master moved during verification.
6. Do not advance `tooling/upstream/review.json` until the corresponding source range is fully reviewed and all unresolved work is explicitly dispositioned.

No review cursor was advanced, no source was admitted, and no editor feature is counted as shipped by this report.
