# ArtCraft studio review for December 28, 2026

Forge master was e4e72b2caa11573548226f5a46d9cc2cddb4f808. Open studio platform, chrome, parity and dependency PRs were inspected before changes. Splice Motion #154 was already merged. PR #149 has 16 successful merge-commit workflows and no editor blocker was identified.

## Source history

The Git queue checked ancestry and traversed each full commit range from tooling/upstream/review.json. Incoming counts are relative to the last observation stored on Forge master.

| Source | Observed main SHA | Commits in review range | Incoming |
| --- | --- | ---: | ---: |
| pdfcraft | 55f251413671a56dd573754e5a8ab3e2d2cb4411 | 6752 | 473 |
| pdfcraft-android | 6873a87e0acecae61c0ac02422deb99e890abdf7 | 17 | 0 |
| soundcraft | 4abbb08a33b4721cb7e814a7197a5f6582befe40 | 7396 | 2680 |
| loopcraft | 7c137ec5cd23bfeb7030efbfe4f127d4418b769d | 1952 | 359 |
| filmcraft | ac0624ea55d7bb2b5992c8e3d0504b272f6c3985 | 4922 | 66 |
| filmcraft-android | c41b58467edd28d098336286528159b24c5203b5 | 0 | 0 |
| effectcraft | b2af70654a77dcfcf7dec2526006582ea5bb81d5 | 4279 | 332 |
| anicraft | 8bdf667a6ec610313377e61695141db9fdd6334a | 118 | 53 |
| capcraft-android | 31b4109dbee216612c5416eb400532e4d01a8a16 | 27 | 0 |
| craft-libs | 705bf5dd4a3d1def99bf4be3ecc88afb08f3849e | 15889 | 4030 |
| craft-fonts | 0979481178612d08f4a2b9a3b316f401196b69b2 | 43 | 1 |
| craft-i18n | fa24f0d1b1096c62f67f4b4906683e0f62e01299 | 1718 | 1037 |

## Studio worklist

| Area | Retained | Incoming |
| --- | ---: | ---: |
| Recovery and file integrity | 736 | 146 |
| General review | 15749 | 2519 |
| Import and export | 2460 | 266 |
| Editing | 3158 | 403 |
| Interaction and accessibility | 768 | 68 |
| Playback and timing | 2592 | 561 |

25463 studio records remain in the review range. Shared sources are counted in the source table. The area counts are routing information. Individual classification of the retained work, including General review, remains open.

## Dispositions

- Folio now reveals the selected thumbnail when the Pages panel reopens, following [PDFCraft #10791](https://github.com/storytold/pdfcraft/pull/10791). Page extraction, tagged combines, editable text and page-box fixes still require individual comparison. PDFCraft Android remains on its existing native contract.
- Cadence guards insert indices, automation-point indices and EQ response counts before narrowing to a platform-sized integer. [LoopCraft’s step bounds fix](https://github.com/storytold/loopcraft/commit/a2f58ec1080b946f1eeb9b66b754ce62d28656f9) is the source analogue. SoundCraft headless recovery and plug-in checkpoints and LoopCraft cue-marker chopping and reversed-clip playback still need contract review.
- Splice now rejects an export when the decoded source ends before the saved cut. [FilmCraft #7081](https://github.com/storytold/filmcraft/pull/7081) identifies the upstream export-reporting gap. Forge already has transactional revision conflict detection. FilmCraft Android remains on its native contract.
- EffectCraft staged replacement remains native export work. AniCraft multilayer tween and XFL behavior still need review within Splice Motion. CapCraft Android remains isolated behind its opt-in AGPL boundary.
- Shared Craft Libs, Fonts and I18n require individual compatibility and attribution review. The changes in this PR are independent Forge implementations. Review cursors stay pinned while unresolved records remain.

The [December 22 ArtCraft bundle](https://github.com/zamkara/storytold/releases/tag/artcraft-suite-r50950972945.g6c95e965b0d5) remains the latest suite release returned by GitHub.

## Latest app release listings

- anicraft [untagged-d44b36947093edc2685d](https://github.com/storytold/anicraft/releases/tag/untagged-d44b36947093edc2685d), published 2026-12-28T12:20:07Z UTC.
- capcraft-android [v0.0.4-beta](https://github.com/bearcraft-studios/capcraft-android/releases/tag/v0.0.4-beta), published 2026-11-04T20:21:55Z UTC.
- craft-i18n [language-packs-2](https://github.com/storytold/craft-i18n/releases/tag/language-packs-2), published 2026-11-03T01:53:43Z UTC.
- effectcraft [v0.27.0-nightly.20261228.52219119362.1.gb2af70654a77](https://github.com/storytold/effectcraft/releases/tag/v0.27.0-nightly.20261228.52219119362.1.gb2af70654a77), published 2026-12-28T05:30:44Z UTC.
- filmcraft-android [v0.0.2-beta](https://github.com/bearcraft-studios/filmcraft-android/releases/tag/v0.0.2-beta), published 2026-10-29T12:42:04Z UTC.
- filmcraft [v0.21.1-nightly.20261228.52214306584.1.gaaa70ec8a1fd](https://github.com/storytold/filmcraft/releases/tag/v0.21.1-nightly.20261228.52214306584.1.gaaa70ec8a1fd), published 2026-12-28T05:18:18Z UTC.
- loopcraft [v0.1.1-nightly.20261228.52258744083.1.g935e5c0e2d60](https://github.com/storytold/loopcraft/releases/tag/v0.1.1-nightly.20261228.52258744083.1.g935e5c0e2d60), published 2026-12-28T10:03:36Z UTC.
- pdfcraft-android [v0.0.7-beta](https://github.com/bearcraft-studios/pdfcraft-android/releases/tag/v0.0.7-beta), published 2026-11-03T16:53:22Z UTC.
- pdfcraft [v0.23.2-nightly.20261225.51752527494.1.g5843caa8a976](https://github.com/storytold/pdfcraft/releases/tag/v0.23.2-nightly.20261225.51752527494.1.g5843caa8a976), published 2026-12-25T10:06:03Z UTC.
- soundcraft [v0.21.0-nightly.20261228.52232409745.1.g9a2368189d16](https://github.com/storytold/soundcraft/releases/tag/v0.21.0-nightly.20261228.52232409745.1.g9a2368189d16), published 2026-12-28T06:57:26Z UTC.

LoopCraft arrangement signature and typed export inputs, PDFCraft 3D saved views, EffectCraft deep-colour and 16-bit image output, and AniCraft encoder options remain separate gaps or applicability reviews. Native device acceptance remains open.

## Verification

Cadence passed 79 engine tests on x86-64. The new regression reproduced the wraparound on 32-bit WASI before the fix and passed after it. The WASI suite passed 77 tests, with two thread-dependent cases covered by the x86-64 suite. Folio, Motion and Splice engine suites passed 340 tests combined. Production-web unit tests and the component-scope check passed.

The repository-wide observer could not verify SolidCraft, which is outside these 12 routes. All 12 requested histories succeeded independently and are recorded above.
