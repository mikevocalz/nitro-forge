# ArtCraft studio review for December 31, 2026

Forge master was `97ade7052fc12b9488a817846c9df5046ec9b158`. Open PRs #164, #168, #181, #182 and #200 were inspected. Splice Motion #154 was already merged. PR #149 had 16 successful merge-commit workflows.

## Source history

All 12 source histories passed the queue ancestry checks. The traversal includes direct and merged commits since each pinned review cursor. The December 30 heads below the comparison came from the still-open #200 ledger.

| Source | Examined main SHA | Retained | Since December 30 | Latest GitHub release |
| --- | --- | ---: | ---: | --- |
| craft-libs | `33a8acee7311a664d55ea7707d0e01550fa6092f` | 17776 | 390 | No release returned |
| craft-fonts | `1e673feb67de59af0a2449277c7381822247298a` | 44 | 0 | No release returned |
| craft-i18n | `951452be12daba79ba2bda179d0ca6305026a92f` | 1723 | 0 | [language-packs-2](https://github.com/storytold/craft-i18n/releases/tag/language-packs-2) (2026-11-03 UTC) |
| pdfcraft | `04ca55ba5130260adc25934746d8f6a14d93fc09` | 6887 | 6 | [v0.23.2-nightly.20261231.52928607274.1.g04ca55ba5130](https://github.com/storytold/pdfcraft/releases/tag/v0.23.2-nightly.20261231.52928607274.1.g04ca55ba5130) (2026-12-31 UTC) |
| pdfcraft-android | `6873a87e0acecae61c0ac02422deb99e890abdf7` | 17 | 0 | [v0.0.7-beta](https://github.com/bearcraft-studios/pdfcraft-android/releases/tag/v0.0.7-beta) (2026-11-03 UTC) |
| filmcraft | `fe83bceacc9a6f808212da72866065186cff4f64` | 4954 | 4 | [v0.21.1-nightly.20261230.52668089048.1.gdf6f86f4bbce](https://github.com/storytold/filmcraft/releases/tag/v0.21.1-nightly.20261230.52668089048.1.gdf6f86f4bbce) (2026-12-30 UTC) |
| filmcraft-android | `c41b58467edd28d098336286528159b24c5203b5` | 0 | 0 | [v0.0.2-beta](https://github.com/bearcraft-studios/filmcraft-android/releases/tag/v0.0.2-beta) (2026-10-29 UTC) |
| capcraft-android | `31b4109dbee216612c5416eb400532e4d01a8a16` | 27 | 0 | [v0.0.4-beta](https://github.com/bearcraft-studios/capcraft-android/releases/tag/v0.0.4-beta) (2026-11-04 UTC) |
| effectcraft | `41106262d75a0416f2e6bf326739881718d9fbc4` | 4358 | 63 | [v0.27.0-nightly.20261231.52883071336.1.gc2edff5987e9](https://github.com/storytold/effectcraft/releases/tag/v0.27.0-nightly.20261231.52883071336.1.gc2edff5987e9) (2026-12-31 UTC) |
| soundcraft | `db9bc8d4a3367d39424d12bf08381fe8be88f674` | 9602 | 624 | [v0.21.0-nightly.20261228.52232409745.1.g9a2368189d16](https://github.com/storytold/soundcraft/releases/tag/v0.21.0-nightly.20261228.52232409745.1.g9a2368189d16) (2026-12-28 UTC) |
| loopcraft | `85c9d6f017fa98962f0cc51fe406c6aef51385e6` | 2029 | 38 | [v0.1.1-nightly.20261229.52464321107.1.g091f12543ccf](https://github.com/storytold/loopcraft/releases/tag/v0.1.1-nightly.20261229.52464321107.1.g091f12543ccf) (2026-12-29 UTC) |
| anicraft | `c77cbdf313107c50d30f4f4d3c159340d9b3b949` | 147 | 3 | [v0.4.0-nightly.20261231.52869001918.1.gf61d51f8d7e0](https://github.com/storytold/anicraft/releases/tag/v0.4.0-nightly.20261231.52869001918.1.gf61d51f8d7e0) (2026-12-31 UTC) |

## Studio worklist

| Area | Retained |
| --- | ---: |
| Recovery and file integrity | 847 |
| Editing | 3356 |
| General review | 17426 |
| Import and export | 2575 |
| Interaction and accessibility | 846 |
| Playback and timing | 2971 |

28021 studio records remain in the review ranges. Individual classification, including General review, is incomplete. Review cursors remain pinned, and shared library compatibility and attribution remain open. No source or assets were imported. CapCraft remains opt-in.

## Selected dispositions

- Cadence preserves its live track selection on mixer undo and redo, following [LoopCraft #690](https://github.com/storytold/loopcraft/pull/690). Structural and MIDI-note undo still restore editor selection.
- Cadence offers a retry after transactional AutoSave failure without requiring a second edit, following the [SoundCraft recovery retry change](https://github.com/storytold/soundcraft/commit/f0c87f8fb91b8e9137d7f08ab374a85a72f4397a). Existing revision conflict checks still refuse stale writes. Full multi-version recovery remains open.
- Splice’s held monitor scrub now restores its original playhead on Escape, following the [EffectCraft scrub cancellation change](https://github.com/storytold/effectcraft/commit/ef0a49c1757f110acefb37aeb96eaa236417c15c). Reel Versions and Shot Metadata already use native dialog keyboard behavior and modal shortcut guards.
- Folio’s pinned PDFCraft 0.23.2 browser runtime remains a separate release intake. The December 31 nightly contains desktop OCR-dialog and dependency work. PR #200’s independent Folio engine thumbnail fix and Splice AutoSave retry remain under review.
- FilmCraft changed proxy-aspect and GPU limits, tests and Linux packaging. Forge’s media proxy and native export support require separate mapping. Android FilmCraft and PDFCraft and the opt-in CapCraft route stayed on the same heads.
- AniCraft added numbered image-sequence import and prepared 0.4.1. The December 31 release listing showed a 0.4.0 nightly. Splice Motion image-sequence import remains an open feature.
- The latest ArtCraft suite bundle remained [December 22, 2026](https://github.com/zamkara/storytold/releases/tag/artcraft-suite-r50950972945.g6c95e965b0d5).

## Integration

PR #200 passed the source, engine, browser, Expo web and Android consumer checks. The Apple jobs in its native Cadence, clean tarball and Quill kit runs were cancelled. GitHub accepted targeted retries; Apple validation remains pending. No editor-blocking failure was found on PR #149.
