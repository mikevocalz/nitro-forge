# Studio source review · December 14, 2026

Base `c72dbbb6` includes #149. The separate #154 head `0f74f026` routes AniCraft to Splice Motion. This review used that mapping for reporting only. Neither the review cursors nor dependency pins have changed. No source or release assets were imported.

## Source ranges

The queue walks the entire Git graph after each review cursor and checks the count against git rev-list. PR numbers are unique per repository and inferred from subjects. Direct commits and nested merges are included in the total. Release links point to the latest published GitHub entry found during the scan, including prereleases. A release is not a compatibility verdict.

| Source | After | Examined through | Pending records | PR hints | Latest release |
| --- | --- | --- | ---: | ---: | --- |
| anicraft | [3466648aa8](https://github.com/storytold/anicraft/commit/3466648aa8061c1be02d08f400b600b4163254fd) | [3466648aa8](https://github.com/storytold/anicraft/commit/3466648aa8061c1be02d08f400b600b4163254fd) | 0 | 0 | [v0.3.0-nightly.20261210.48438955287.1.g6571a734d0b3](https://github.com/storytold/anicraft/releases/tag/v0.3.0-nightly.20261210.48438955287.1.g6571a734d0b3) |
| capcraft-android | [5aee26b887](https://github.com/bearcraft-studios/capcraft-android/commit/5aee26b887ec2383acb9769714613b9691135f66) | [31b4109dbe](https://github.com/bearcraft-studios/capcraft-android/commit/31b4109dbee216612c5416eb400532e4d01a8a16) | 27 | 8 | [v0.0.4-beta](https://github.com/bearcraft-studios/capcraft-android/releases/tag/v0.0.4-beta) |
| craft-fonts | [b076417b58](https://github.com/storytold/craft-fonts/commit/b076417b5880bd4154bd22f00695b1d28c6bea83) | [24784f1552](https://github.com/storytold/craft-fonts/commit/24784f1552471dad877558495d2f3acfc50430c5) | 30 | 12 | None |
| craft-i18n | [217f4130d7](https://github.com/storytold/craft-i18n/commit/217f4130d7d3dbb21a160f23f6b0021918906cc0) | [09ca7a56a0](https://github.com/storytold/craft-i18n/commit/09ca7a56a00e2de610d56c365704fc3e26109f5c) | 292 | 58 | [language-packs-2](https://github.com/storytold/craft-i18n/releases/tag/language-packs-2) |
| craft-libs | [476e89cae7](https://github.com/storytold/craft-libs/commit/476e89cae7da3095924a405860d376087ea8b6b2) | [2388e7b4cc](https://github.com/storytold/craft-libs/commit/2388e7b4cc2efe05320f1e2d717ff5a29bf1e00f) | 6,009 | 958 | None |
| effectcraft | [9d7baea5cc](https://github.com/storytold/effectcraft/commit/9d7baea5cce3ddb4a1a33a0f1f6c3de439eddae3) | [2fed98c30d](https://github.com/storytold/effectcraft/commit/2fed98c30dcfdd2f89a0891a60c9f2655403adf9) | 2,415 | 704 | [v0.26.0-nightly.20261214.49195643019.1.g2fed98c30dcf](https://github.com/storytold/effectcraft/releases/tag/v0.26.0-nightly.20261214.49195643019.1.g2fed98c30dcf) |
| filmcraft-android | [c41b58467e](https://github.com/bearcraft-studios/filmcraft-android/commit/c41b58467edd28d098336286528159b24c5203b5) | [c41b58467e](https://github.com/bearcraft-studios/filmcraft-android/commit/c41b58467edd28d098336286528159b24c5203b5) | 0 | 0 | [v0.0.2-beta](https://github.com/bearcraft-studios/filmcraft-android/releases/tag/v0.0.2-beta) |
| filmcraft | [68919ed87a](https://github.com/storytold/filmcraft/commit/68919ed87aa6a097a4d21414ec7c438883f5fe22) | [d0a7103504](https://github.com/storytold/filmcraft/commit/d0a71035048e263aac1af71daeb7a79245905e2b) | 4,086 | 705 | [v0.21.1-nightly.20261214.49203249390.1.ge94427b2837c](https://github.com/storytold/filmcraft/releases/tag/v0.21.1-nightly.20261214.49203249390.1.ge94427b2837c) |
| loopcraft | [7a36f4dfed](https://github.com/storytold/loopcraft/commit/7a36f4dfed99515c6a143f9cd46de58de30e08c3) | [02f95bb501](https://github.com/storytold/loopcraft/commit/02f95bb50135a4843b820fd6e088a0a63ef5bc3a) | 13 | 13 | [v0.1.1-nightly.20261214.49229209906.1.g85dd66a75516](https://github.com/storytold/loopcraft/releases/tag/v0.1.1-nightly.20261214.49229209906.1.g85dd66a75516) |
| pdfcraft-android | [c643244e0e](https://github.com/bearcraft-studios/pdfcraft-android/commit/c643244e0e00c1f0b746ceaff4661a91921e907e) | [6873a87e0a](https://github.com/bearcraft-studios/pdfcraft-android/commit/6873a87e0acecae61c0ac02422deb99e890abdf7) | 17 | 10 | [v0.0.7-beta](https://github.com/bearcraft-studios/pdfcraft-android/releases/tag/v0.0.7-beta) |
| pdfcraft | [1303684851](https://github.com/storytold/pdfcraft/commit/1303684851f45b0d798d34bfed78a90880516ef5) | [3f5709f024](https://github.com/storytold/pdfcraft/commit/3f5709f024863506f14241eada610d5f13a96c5a) | 4,817 | 981 | [v0.23.2-nightly.20261214.49241633321.1.gcf6d7a863c60](https://github.com/storytold/pdfcraft/releases/tag/v0.23.2-nightly.20261214.49241633321.1.gcf6d7a863c60) |
| soundcraft | [8444edf075](https://github.com/storytold/soundcraft/commit/8444edf075eae24ad37b128675c939fd5d370a60) | [54ea9b8283](https://github.com/storytold/soundcraft/commit/54ea9b8283bc3ddcc6136bcdfc749b9b648cdb4d) | 878 | 287 | [v0.21.0-nightly.20261214.49221054366.1.g04c6ae431d6f](https://github.com/storytold/soundcraft/releases/tag/v0.21.0-nightly.20261214.49221054366.1.g04c6ae431d6f) |

## Triage and remaining work

The nine studio queues total 12,253 records. Compared with the earlier #154 scan, 140 further records appeared across PDFCraft (107), SoundCraft (12), LoopCraft (5) and FilmCraft (16). The three shared queues add 6,331 records. These are history counts, including merge commits. No range has been cleared. The following groups use the same title routing as studio-review.json.

| Area | Outstanding | New since #154 scan |
| --- | ---: | ---: |
| Recovery and file integrity | 836 | 9 |
| Interaction and accessibility | 408 | 11 |
| Editing | 1,464 | 27 |
| General review | 7,251 | 67 |
| Import and export | 1,493 | 22 |
| Playback and timing | 801 | 4 |
- **Folio** · PDFCraft `ea72e4a5` and `7b8f469a` prompted a check of view state and session recovery. The Forge fix restores page and zoom on edited drafts, rejects stale saves and deletes, and allows a separate copy. Restoring groups of tabs remains open. General review included `c2b8afd7` on external PDF targets. The Forge editor does not add external launch or scripted form actions. PDFCraft Android document properties (`1fdfc817`) and OCR selection (`05e53b1e`) remain open.
- **Cadence** · SoundCraft `c4d6e963` and `54ea9b82` concern AAF recovery and MXF identity. The browser has no AAF import. LoopCraft `02f95bb5` requires hosted plug-in transport. Physical keyboard mapping (`5db41563`) and pattern picker activation (`b65f1329`) need a separate input review. No controller mapping changes were made.
- **Splice** · FilmCraft `d03053ee` and `d0a71035` concern the hard limiter and Cycle Evolution. Neither effect is exposed in the browser. Stereo AAF (`8c4accde`), Windows marker shortcuts and EffectCraft multi-view pointer routing (`2fed98c3`) remain separate work. FilmCraft Android and AniCraft had no outstanding records. CapCraft Android edge scrolling (`31b4109d`) stays isolated in the opt-in AGPL route.
- **Shared** · Reviewed title hints for hover previews (`2388e7b4`), Figtree fonts (`24784f15`) and localized strings (`cf9c0d15`). No font, translation or renderer was vendored. Check font licensing and translation applicability before adopting any assets.

The December 14 PDFCraft, SoundCraft, FilmCraft, EffectCraft and LoopCraft releases are nightlies. Follow-up should compare the next head against the exact links above and keep every unresolved commit in the queue, including unclassified titles.
