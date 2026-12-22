# Folio, Cadence and Splice upstream review — 2026-12-18

This record separates source examination, implemented Forge work and work that
is still open. It does not admit upstream source, change a licence decision or
advance a cursor in `tooling/upstream/review.json`. The review walked the full
Git DAG from every retained cursor, including direct commits, nested merges,
merged pull requests, releases, shared dependencies and general/unclassified
records.

## Examined source heads

| Route | Examined head | New records | Outcome |
| --- | --- | ---: | --- |
| PDFCraft | `bb5a0a00552eab89a404418207f2dc1e1a3177a2` | 286 | Form-draft identity and save/reopen integrity map to Folio. Text replacement, XFA and signing remain outside the current browser contract. |
| PDFCraft Android | `6873a87e0acecae61c0ac02422deb99e890abdf7` | 0 | No new native-control work. |
| SoundCraft | `eb875fb5a98575d6d701142be7fae2faf27ba5d8` | 551 | Note history and selection fixes remain applicable to Cadence; the WAV channel-layout release work is implemented in PR #156. |
| LoopCraft | `6e5eef4693f3c8c76955e7664ecfc601daa303e3` | 83 | Timed autosave, additive piano selection and grouped fader movement remain open for individual review. |
| FilmCraft | `2b73242aa68e6e0dfee1e53066547fbc05d78a3a` | 33 | Relink/media identity and bulk timeline editing remain open; native folder-permission and codec work is outside the browser surface. |
| FilmCraft Android | `c41b58467edd28d098336286528159b24c5203b5` | 0 | No new native-control work. |
| EffectCraft | `a2fc3f2250703e94dcc0100b7482aba16d0ae37d` | 143 | History-branch identity, preview caching and stale-selection guards remain open for Splice Motion. |
| AniCraft | `9426d63b0c0e6c078a59529f7c91c7796287d6b0` | 10 | Motion is routed through Splice. Affine/compositor compatibility remains open; Wayland pen-pressure work is native-specific. |
| CapCraft Android | `31b4109dbee216612c5416eb400532e4d01a8a16` | 0 | The opt-in AGPL boundary is unchanged. |
| CraftLibs | `2100590e3a4b463ac7e4fed153c89edc7003b190` | 733 | Shared media, text and UI records remain isolated pending individual review. |
| CraftFonts | `435d4e174cef1a0f179d177d1e4be03e2889587b` | 0 | Existing assets remain isolated pending licence review. |
| CraftI18n | `ac8a7b239c0607c7620e2eb344a19eab0c617d08` | 8 | Localization changes remain isolated pending individual review. |

The studio routing pass retained 1,096 fresh records: 286 for Folio, 634 for
Cadence and 176 for Splice before the separate AniCraft-to-Splice routing fix in
PR #159. It also retained 680 general/unclassified records instead of treating
them as reviewed or irrelevant. Source heads moved while the scan was running;
the table records the final heads written by the December 18 observation pass.

## Releases and verified Forge work

- SoundCraft published `v0.21.0-nightly.20261218.50233031897.1.g3eb1734f112c`.
- FilmCraft published `v0.21.1-nightly.20261218.50214411083.1.gcc68f986edf7`.
- EffectCraft published `v0.26.0-nightly.20261218.50205958754.1.geabfa177d6ea`.
- AniCraft published `v0.3.0-nightly.20261218.50190885728.1.g89ad30ba5dcd`.
- PR #156 adds stereo, mono, left-only and right-only WAV exports while keeping
  stereo as the existing native/default contract. The browser regression checks
  the mono WAV header rather than only the UI selection.
- PRs #157 and #158 now measure the automatic-version count before deletion and
  assert that exactly one matching recovery version is removed. This corrects
  the production and dock CI regression without weakening recovery coverage.
- PR #140 records the December 18 observations. Its queue/watch tests pass and
  its commit leaves every review cursor unchanged.
- PR #149 is merged; its 34 checks are green and no Folio, Cadence or Splice
  integration failure was found.

No ArtCraft implementation or asset was copied into Forge during this pass.
All changes are independent implementations under the existing Forge licences
and native contracts.

## Remaining open work

No cursor advances in this run. Outstanding work includes Folio form/text
scope, Cadence timed backups, additive piano selection and grouped faders,
FilmCraft relink and bulk-selection behavior, EffectCraft preview/history
identity, AniCraft affine/compositor compatibility, and the retained
general/unclassified and shared-dependency queues. Open PR work is not counted
as shipped until its integration and required checks are green.
