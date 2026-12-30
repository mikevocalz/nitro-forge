# ArtCraft studio review for December 30, 2026

Checked Forge master `97ade7052fc12b9488a817846c9df5046ec9b158` and open PRs #164, #168, #181 and #182. #154 and #197 had already merged. All 14 workflows passed on #197’s final PR head. #149 had 16 successful merge-commit workflows.

## Source history

The queue verified ancestry from the pinned review cursors, traversing direct commits and merged branches. New counts use the December 28 examined heads, independently of the observation baseline on master.

| Source | Examined main SHA | Retained | Since December 28 | Latest GitHub release |
| --- | --- | ---: | ---: | --- |
| craft-libs | `3d2478791e94fc46df2b75bf262bb734101bc550` | 17386 | 1497 | No release returned |
| craft-fonts | `1e673feb67de59af0a2449277c7381822247298a` | 44 | 1 | No release returned |
| craft-i18n | `951452be12daba79ba2bda179d0ca6305026a92f` | 1723 | 5 | [language-packs-2](https://github.com/storytold/craft-i18n/releases/tag/language-packs-2) (2026-11-03 UTC) |
| pdfcraft | `58b865115e42fe941dddc5390461ee21bd1e87f5` | 6881 | 129 | [v0.23.2-nightly.20261229.52478674793.1.g82d2a9414b99](https://github.com/storytold/pdfcraft/releases/tag/v0.23.2-nightly.20261229.52478674793.1.g82d2a9414b99) (2026-12-29 UTC) |
| pdfcraft-android | `6873a87e0acecae61c0ac02422deb99e890abdf7` | 17 | 0 | [v0.0.7-beta](https://github.com/bearcraft-studios/pdfcraft-android/releases/tag/v0.0.7-beta) (2026-11-03 UTC) |
| filmcraft | `d38888bbac7c28559a08272ecd4b76c45450f92f` | 4950 | 28 | [v0.21.1-nightly.20261230.52668089048.1.gdf6f86f4bbce](https://github.com/storytold/filmcraft/releases/tag/v0.21.1-nightly.20261230.52668089048.1.gdf6f86f4bbce) (2026-12-30 UTC) |
| filmcraft-android | `c41b58467edd28d098336286528159b24c5203b5` | 0 | 0 | [v0.0.2-beta](https://github.com/bearcraft-studios/filmcraft-android/releases/tag/v0.0.2-beta) (2026-10-29 UTC) |
| capcraft-android | `31b4109dbee216612c5416eb400532e4d01a8a16` | 27 | 0 | [v0.0.4-beta](https://github.com/bearcraft-studios/capcraft-android/releases/tag/v0.0.4-beta) (2026-11-04 UTC) |
| effectcraft | `79446981c6bf38da8fb0c72d77704d0ea68b823e` | 4295 | 16 | [v0.27.0-nightly.20261230.52659333997.1.g41cdc40341d1](https://github.com/storytold/effectcraft/releases/tag/v0.27.0-nightly.20261230.52659333997.1.g41cdc40341d1) (2026-12-30 UTC) |
| soundcraft | `195d68d017002847d66987e8a366b4c1fd02f702` | 8978 | 1582 | [v0.21.0-nightly.20261228.52232409745.1.g9a2368189d16](https://github.com/storytold/soundcraft/releases/tag/v0.21.0-nightly.20261228.52232409745.1.g9a2368189d16) (2026-12-28 UTC) |
| loopcraft | `c18f997803778656418abff2c1646969107b638f` | 1991 | 39 | [v0.1.1-nightly.20261229.52464321107.1.g091f12543ccf](https://github.com/storytold/loopcraft/releases/tag/v0.1.1-nightly.20261229.52464321107.1.g091f12543ccf) (2026-12-29 UTC) |
| anicraft | `5e07c6a5dd9e360c762e60dbca1ccca1f30be4a7` | 144 | 26 | [v0.4.0](https://github.com/storytold/anicraft/releases/tag/v0.4.0) (2026-12-30 UTC) |

The [December 22 suite bundle](https://github.com/zamkara/storytold/releases/tag/artcraft-suite-r50950972945.g6c95e965b0d5) remained the latest suite release. AniCraft 0.4.0 was published December 30. Its native save and publish safeguards, encoder options and interchange remain separate from Splice’s browser AutoSave and movie delivery.

## Studio worklist

| Area | Retained |
| --- | ---: |
| Recovery and file integrity | 823 |
| General review | 16954 |
| Import and export | 2501 |
| Playback and timing | 2888 |
| Interaction and accessibility | 818 |
| Editing | 3299 |

27283 records remain, including the explicit unclassified queue. Individual classification is incomplete. Review cursors stay pinned. Android routes had no new commits since December 28. CapCraft remains inside the opt-in AGPL boundary. No upstream source or assets were imported.

## Selected dispositions

- PDFCraft [#6749](https://github.com/storytold/pdfcraft/pull/6749) removes stale thumbnails on redaction. Folio’s structural redaction independently clears the target page thumbnail and matching standard page thumbnail references. Other references can keep the image reachable. PDFCraft page-region export remains a separate operation to map.
- AniCraft [#1131](https://github.com/storytold/anicraft/pull/1131) handles failed background AutoSave. Splice offers an explicit retry after a transient storage failure and retains its revision conflict check. AniCraft native output replacement and publish recovery remain open.
- EffectCraft [#5814](https://github.com/storytold/effectcraft/pull/5814) relocates pasted layers past a shorter composition’s end. Forge has no equivalent layer clipboard operation. Cross-composition reparenting has a different state and ownership contract.
- SoundCraft multi-version recovery and LoopCraft end-marker MIDI export and partial capture recovery still require separate mapping. FilmCraft multi-selection transform edits remain a separate editor feature. Craft Libs, Fonts and I18n incoming work requires compatibility and attribution review.
