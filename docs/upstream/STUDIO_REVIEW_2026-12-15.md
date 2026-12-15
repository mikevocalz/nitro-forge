# Folio, Cadence and Splice · December 15, 2026

Master `c72dbbb6` includes #149. This scan uses the committed review cursors and the [December 14 observations](https://github.com/mikevocalz/nitro-forge/blob/d1cfeacf75d199d28554020676f97a9cd3b5d279/docs/upstream/STUDIO_REVIEW_2026-12-14.md) for the daily difference. AniCraft follows Splice Motion as in #154.

## Observed source history

The queue counted all ancestors since each review cursor, including direct commits and nested merges. It verified the earlier head and the review cursor as ancestors and checked totals against Git. PR hints count distinct numbers in commit titles. Release links reflect the GitHub release inventory checked alongside Git tags. No cursor, admission, runtime pin or license changed.

| Source | Review cursor | Examined through | New | Outstanding | PR hints | Latest release |
| --- | --- | --- | ---: | ---: | ---: | --- |
| anicraft | [3466648aa8](https://github.com/storytold/anicraft/commit/3466648aa8061c1be02d08f400b600b4163254fd) | [3466648aa8](https://github.com/storytold/anicraft/commit/3466648aa8061c1be02d08f400b600b4163254fd) | 0 | 0 | 0 | [v0.3.0-nightly.20261210.48438955287.1.g6571a734d0b3](https://github.com/storytold/anicraft/releases/tag/v0.3.0-nightly.20261210.48438955287.1.g6571a734d0b3) |
| capcraft-android | [5aee26b887](https://github.com/bearcraft-studios/capcraft-android/commit/5aee26b887ec2383acb9769714613b9691135f66) | [31b4109dbe](https://github.com/bearcraft-studios/capcraft-android/commit/31b4109dbee216612c5416eb400532e4d01a8a16) | 0 | 27 | 8 | [v0.0.4-beta](https://github.com/bearcraft-studios/capcraft-android/releases/tag/v0.0.4-beta) |
| craft-fonts | [b076417b58](https://github.com/storytold/craft-fonts/commit/b076417b5880bd4154bd22f00695b1d28c6bea83) | [cf83e50122](https://github.com/storytold/craft-fonts/commit/cf83e5012234ebe3b1b5c90adab216511328c06d) | 3 | 33 | 13 | None |
| craft-i18n | [217f4130d7](https://github.com/storytold/craft-i18n/commit/217f4130d7d3dbb21a160f23f6b0021918906cc0) | [4a57ceb456](https://github.com/storytold/craft-i18n/commit/4a57ceb456943c399609afad91dc8673f3afc30e) | 7 | 299 | 60 | [language-packs-2](https://github.com/storytold/craft-i18n/releases/tag/language-packs-2) |
| craft-libs | [476e89cae7](https://github.com/storytold/craft-libs/commit/476e89cae7da3095924a405860d376087ea8b6b2) | [6f983e441c](https://github.com/storytold/craft-libs/commit/6f983e441ccd7c910f3d2db1df4a8f54e556df67) | 689 | 6,698 | 1145 | None |
| effectcraft | [9d7baea5cc](https://github.com/storytold/effectcraft/commit/9d7baea5cce3ddb4a1a33a0f1f6c3de439eddae3) | [40a9e70bf3](https://github.com/storytold/effectcraft/commit/40a9e70bf3cf69671cec237faa132309f650643c) | 9 | 2,424 | 707 | [v0.26.0-nightly.20261215.49443333728.1.g212e73e0a0af](https://github.com/storytold/effectcraft/releases/tag/v0.26.0-nightly.20261215.49443333728.1.g212e73e0a0af) |
| filmcraft-android | [c41b58467e](https://github.com/bearcraft-studios/filmcraft-android/commit/c41b58467edd28d098336286528159b24c5203b5) | [c41b58467e](https://github.com/bearcraft-studios/filmcraft-android/commit/c41b58467edd28d098336286528159b24c5203b5) | 0 | 0 | 0 | [v0.0.2-beta](https://github.com/bearcraft-studios/filmcraft-android/releases/tag/v0.0.2-beta) |
| filmcraft | [68919ed87a](https://github.com/storytold/filmcraft/commit/68919ed87aa6a097a4d21414ec7c438883f5fe22) | [a01561b0a4](https://github.com/storytold/filmcraft/commit/a01561b0a497ef2b7285345e1566285529146739) | 192 | 4,278 | 758 | [v0.21.1-nightly.20261215.49452385128.1.g65a0315353e6](https://github.com/storytold/filmcraft/releases/tag/v0.21.1-nightly.20261215.49452385128.1.g65a0315353e6) |
| loopcraft | [7a36f4dfed](https://github.com/storytold/loopcraft/commit/7a36f4dfed99515c6a143f9cd46de58de30e08c3) | [0af1bfcd1e](https://github.com/storytold/loopcraft/commit/0af1bfcd1e28567f1970bfdafb92eea58a83d032) | 84 | 97 | 32 | [v0.1.1-nightly.20261214.49229209906.1.g85dd66a75516](https://github.com/storytold/loopcraft/releases/tag/v0.1.1-nightly.20261214.49229209906.1.g85dd66a75516) |
| pdfcraft-android | [c643244e0e](https://github.com/bearcraft-studios/pdfcraft-android/commit/c643244e0e00c1f0b746ceaff4661a91921e907e) | [6873a87e0a](https://github.com/bearcraft-studios/pdfcraft-android/commit/6873a87e0acecae61c0ac02422deb99e890abdf7) | 0 | 17 | 10 | [v0.0.7-beta](https://github.com/bearcraft-studios/pdfcraft-android/releases/tag/v0.0.7-beta) |
| pdfcraft | [1303684851](https://github.com/storytold/pdfcraft/commit/1303684851f45b0d798d34bfed78a90880516ef5) | [4ef3448a69](https://github.com/storytold/pdfcraft/commit/4ef3448a69025b0a440df3ecee3ed34be9b3d7de) | 559 | 5,376 | 1165 | [v0.23.2-nightly.20261214.49241633321.1.gcf6d7a863c60](https://github.com/storytold/pdfcraft/releases/tag/v0.23.2-nightly.20261214.49241633321.1.gcf6d7a863c60) |
| soundcraft | [8444edf075](https://github.com/storytold/soundcraft/commit/8444edf075eae24ad37b128675c939fd5d370a60) | [81133b96e4](https://github.com/storytold/soundcraft/commit/81133b96e4fb44b3cf44e2235ff81fbecb5feee0) | 158 | 1,036 | 314 | [v0.21.0-nightly.20261215.49472492118.1.gf09c13792c67](https://github.com/storytold/soundcraft/releases/tag/v0.21.0-nightly.20261215.49472492118.1.gf09c13792c67) |

## Review by area

The nine editor queues contain 13,255 commit records, including 1,002 new records. Three shared sources add 7,030 records, including 699 new ones. These counts include documentation and merges. Title triage covers every row in studio-review.json. Only the examples below received targeted follow-up. No range has been cleared.

| Area | New | Outstanding |
| --- | ---: | ---: |
| Recovery and file integrity | 49 | 885 |
| General review | 653 | 7,904 |
| Playback and timing | 74 | 875 |
| Editing | 138 | 1,602 |
| Interaction and accessibility | 40 | 448 |
| Import and export | 48 | 1,541 |

- **Editing** · SoundCraft [`805bd387c7`](https://github.com/storytold/soundcraft/commit/805bd387c7611b20349e53ff0a931f02487324d3) prompted a browser reproduction of an invalid note selection after Undo. The Cadence patch stores note selection with each history entry and keeps offscreen notes out of the edit controls. Browser Redo remains outside this patch.
- **Recovery** · FilmCraft [`ca01dced7c`](https://github.com/storytold/filmcraft/commit/ca01dced7cf6e9c9d383dece334fd18d7f51e116) and [`69f51c1d9d`](https://github.com/storytold/filmcraft/commit/69f51c1d9da713839bde34b5df3e51558c53e472) prompted a separate review of stale reel writes. Project folders and bin backups remain open. PDFCraft [`e4beb8786d`](https://github.com/storytold/pdfcraft/commit/e4beb8786dca4ed00e12d67a6e92fc228eb72461) concerns OCR results after edits. Folio has no equivalent browser OCR pipeline. #155 covers competing draft revisions.
- **Playback and timing** · SoundCraft [`695dfd82ee`](https://github.com/storytold/loopcraft/commit/695dfd82ee0364d5ba0fe58444ccb5e5fb60a41d) targets legato handoff. Forge synthesizes independent notes. FilmCraft [`65a0315353`](https://github.com/storytold/filmcraft/commit/65a0315353e61f1dbd14bed609df4201fd097d56) covers unaligned range audio in the December 15 nightly. Verify sample alignment separately from browser capture.
- **Import and export** · PDFCraft [`db9099e859`](https://github.com/storytold/pdfcraft/commit/db9099e859153b887eb40bb5fa65c58d5b094cd0) covers XFDF pop-ups. Cadence cue validation [`7dc717b3be`](https://github.com/storytold/loopcraft/commit/7dc717b3be0bb0a057250e9d8af3937abbc8283a) concerns ADPCM blocks. Neither parser is part of these web changes.
- **Interaction and accessibility** · SoundCraft [`528cf83bcf`](https://github.com/storytold/loopcraft/commit/528cf83bcfbd886489bbf0d39496bcdb44878713) covers a scrolled keyboard menu. Check against the shared menu owner before changing controls. PDFCraft signature panels remain a separate gap.
- **General review** · PDFCraft [`3af595e9fe`](https://github.com/storytold/pdfcraft/commit/3af595e9fe54378c66d6917ab60352921aeba6e4) concerns XMP namespace handling. Splice has no equivalent to FilmCraft reverse shuttle processing [`273c1fe0aa`](https://github.com/storytold/filmcraft/commit/273c1fe0aac46fd56b0655297d76cd2980efba46). The unclassified backlog remains open.

The new SoundCraft, FilmCraft and EffectCraft releases were nightlies. Their source commits are in the scanned graphs. EffectCraft's media dependency alignment, LoopCraft plugin controls, CraftLibs localization, Vietnamese glyph coverage in Craft Fonts and Brazilian Portuguese strings in Craft i18n remain unported. Neither Android variant nor AniCraft added commits. CapCraft Android stays behind the opt-in AGPL boundary. No upstream implementation files, fonts or translations were copied.
