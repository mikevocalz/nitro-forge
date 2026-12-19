# Folio, Cadence and Splice upstream review — 2026-12-19

This record separates source examination, implemented Forge work and work that
remains open. It does not admit upstream source, alter a licence decision or
advance a cursor in `tooling/upstream/review.json`. The review walked the full
Git DAG from every retained cursor and the incremental range from the December
18 observed heads, including direct commits, nested merges, pull requests,
releases, shared dependencies and general/unclassified work.

## Examined source heads

| Route | Examined head | New records | Outcome |
| --- | --- | ---: | --- |
| PDFCraft | `062efe5250c405a5c6269da1f3fa37324c4133af` | 80 | Quick-bar fill and page-scaling fixes remain queued; the late comparison-script test adds no Folio behavior. Page scaling is not exposed by Folio's current browser contract. |
| PDFCraft Android | `6873a87e0acecae61c0ac02422deb99e890abdf7` | 0 | No new native-control work. |
| SoundCraft | `66c48a5a9a1b9cde76df40a9943ab4ef10e64085` | 168 | Plug-in browser and preset recovery work is outside the current browser surface. |
| LoopCraft | `05aad58a8444c2ebab34040d3ba48c9249339bc3` | 65 | The released one-to-four-bar count-in applies to Cadence and is implemented in PR #156. Piano-roll edge, MIDI-import and armed-track fixes remain queued for their matching surfaces. |
| FilmCraft | `202fd7dbe1f40cdc6bba9f208e689f46ffd58259` | 5 | The new 3D-roll transition is not part of Splice's current transition contract. |
| FilmCraft Android | `c41b58467edd28d098336286528159b24c5203b5` | 0 | No new native-control work. |
| EffectCraft | `ff8ec84680155b190bcb91974c21e422a0df00d8` | 501 | Cache-purge recovery, render arithmetic and text-path editing remain open for individual review. Browser downloads already preserve existing files on cancellation. |
| AniCraft | `08ab8e5a1a36079f50d9495d9c62e12885091be3` | 14 | Motion remains routed through Splice. Native file replacement is outside the browser download contract; toolbar flyouts and legacy FLA scanning remain queued. |
| CapCraft Android | `31b4109dbee216612c5416eb400532e4d01a8a16` | 0 | The opt-in AGPL boundary is unchanged. |
| CraftLibs | `9445575783d0144db44cc12f3ef4500e03ee5e4c` | 372 | Shared media, text and UI work remains isolated pending individual review. The late TopRow/window-title UI contracts are not imported by Forge. |
| CraftFonts | `0a3de2629c4138c3afc0edba320e4cd3748d5300` | 2 | New font assets remain isolated pending licence review. |
| CraftI18n | `f6bf38b4737a2ad98b571baa2f33fa7904981c2b` | 2 | Localization changes remain isolated pending review. |

The incremental route review retained 833 studio records: 80 for Folio, 233
for Cadence and 520 for Splice including AniCraft Motion. Areas were 48 recovery
and file-integrity, 111 import/export, 60 playback/timing, 94 editing, 19
interaction/accessibility and 501 general/unclassified records. The broader
required-source delta contained 1,209 records after shared sources were added.
No category was discarded as irrelevant.

## Releases and verified Forge work

- SoundCraft published `v0.21.0-nightly.20261219.50449383618.1.gf37a63b8ef82`.
- LoopCraft published `v0.1.1-nightly.20261219.50453940577.1.g05aad58a8444`.
- FilmCraft published `v0.21.1-nightly.20261219.50435432980.1.g202fd7dbe1f4`.
- AniCraft published `v0.3.0-nightly.20261219.50416746352.1.g9426d63b0c0e`;
  its current head also prepares 0.4.0 but is not counted as a release.
- PR #156 adds a default-off one-to-four-bar Cadence count-in. Playback can be
  cancelled during the lead-in, the playhead stays at the requested start and
  playback/loop/seek behavior remains unchanged when count-in is off.
- The targeted TypeScript check, ten production-web unit tests and the complete
  production build pass locally. The browser phase requires the GitHub runner
  because the local environment cannot download Playwright Chromium.
- PR #140 records the December 19 observations. Its queue, watcher and routing
  tests pass and every review cursor remains unchanged.
- PR #149 remains merged with all 34 checks green; no Folio, Cadence or Splice
  integration blocker was found.

No ArtCraft code or asset was copied into Forge. All implemented behavior is an
independent Forge implementation under the existing licences and contracts.

## Remaining open work

No cursor advances in this run. Outstanding work includes Folio form/text and
page-editing scope, Cadence timed backups and the newly classified piano/MIDI
edge cases, EffectCraft cache/history/render identity, AniCraft affine and
compositor compatibility, FilmCraft relink/bulk-selection behavior, and the
retained shared and general/unclassified queues. Open PR work is not counted as
shipped until its integration and required checks are green.
