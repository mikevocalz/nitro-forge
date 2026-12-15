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
- **Playback and timing** · LoopCraft [`695dfd82ee`](https://github.com/storytold/loopcraft/commit/695dfd82ee0364d5ba0fe58444ccb5e5fb60a41d) targets legato handoff. Forge synthesizes independent notes. FilmCraft [`65a0315353`](https://github.com/storytold/filmcraft/commit/65a0315353e61f1dbd14bed609df4201fd097d56) covers unaligned range audio in the December 15 nightly. Verify sample alignment separately from browser capture.
- **Import and export** · PDFCraft [`db9099e859`](https://github.com/storytold/pdfcraft/commit/db9099e859153b887eb40bb5fa65c58d5b094cd0) covers XFDF pop-ups. LoopCraft cue validation [`7dc717b3be`](https://github.com/storytold/loopcraft/commit/7dc717b3be0bb0a057250e9d8af3937abbc8283a) concerns ADPCM blocks. Neither parser is part of these web changes.
- **Interaction and accessibility** · LoopCraft [`528cf83bcf`](https://github.com/storytold/loopcraft/commit/528cf83bcfbd886489bbf0d39496bcdb44878713) covers a scrolled keyboard menu. Check against the shared menu owner before changing controls. PDFCraft signature panels remain a separate gap.
- **General review** · PDFCraft [`3af595e9fe`](https://github.com/storytold/pdfcraft/commit/3af595e9fe54378c66d6917ab60352921aeba6e4) concerns XMP namespace handling. Splice has no equivalent to FilmCraft reverse shuttle processing [`273c1fe0aa`](https://github.com/storytold/filmcraft/commit/273c1fe0aac46fd56b0655297d76cd2980efba46). The unclassified backlog remains open.

The new SoundCraft, FilmCraft and EffectCraft releases were nightlies. Their source commits are in the scanned graphs. EffectCraft's media dependency alignment, LoopCraft plugin controls, CraftLibs localization, Vietnamese glyph coverage in Craft Fonts and Brazilian Portuguese strings in Craft i18n remain unported. Neither Android variant nor AniCraft added commits. CapCraft Android stays behind the opt-in AGPL boundary. No upstream implementation files, fonts or translations were copied.

## Follow-up review

The second scan compared each previous observed head above with the new main branch on the complete Git graph. It also rechecked release tags and GitHub releases. No new release appeared. The table lists sources that moved. All seven other heads were unchanged. These are observations only.

| Source | Examined through | Additional records | Still queued |
| --- | --- | ---: | ---: |
| craft-libs | [`c4f911fac3`](https://github.com/storytold/craft-libs/commit/c4f911fac3e9d62edffca41c03d566525b181edc) | 21 | 6,719 |
| filmcraft | [`a53b098bdd`](https://github.com/storytold/filmcraft/commit/a53b098bdd6aca9c8ed7616fed538e5e462843ee) | 2 | 4,280 |
| loopcraft | [`e19a83bbcc`](https://github.com/storytold/loopcraft/commit/e19a83bbcc22a5e9294683f3a04b4c01f0e2b069) | 7 | 104 |
| pdfcraft | [`fe69d663a4`](https://github.com/storytold/pdfcraft/commit/fe69d663a423d817c08add7eed7a6e5135e55e30) | 12 | 5,388 |
| soundcraft | [`8cc7ea758f`](https://github.com/storytold/soundcraft/commit/8cc7ea758f58852cb7512bfa86077efd68e03db2) | 27 | 1,063 |

The studio queue grew by 48 records to 13,303. The shared queue grew by 21 to 7,051. These totals include merges and documentation. No review cursor moved.

| Review area | Additional records | Review outcome |
| --- | ---: | --- |
| Recovery and file integrity | 0 | [Splice #157](https://github.com/mikevocalz/nitro-forge/pull/157) adds local versions with media. Folder-based projects remain open. [Cadence #156](https://github.com/mikevocalz/nitro-forge/pull/156) protects stale mixes and preserves a recording when the mounted studio hides. |
| Editing | 6 | [Folio #155](https://github.com/mikevocalz/nitro-forge/pull/155) keeps typed signatures until placement, protects signed PDFs and handles primary-button ink. Cadence adds Redo. Shift-selection in upstream waveform ranges needs a matching range editor. |
| Playback and timing | 6 | Preserve quiet samples and track start offsets in float WAV stems. LoopCraft playlist-to-mixer routing remains separate from Cadence’s one-channel-per-track design. |
| Import and export | 2 | Cadence renders one stereo WAV per included track. Rendered synth tracks remain audio. MIDI event files are outside this export. |
| Interaction and accessibility | 2 | The LoopCraft insert-menu changes need a matching insert picker. Cadence provides an accessible Clear all solos action with Undo. |
| General review | 32 | Folio Find folds full-width digits and dashes within numbers. This does not redact content. FilmCraft source timecode consolidation, SoundCraft comments and translation changes remain open. |

Shared CraftLibs entries covered swatches, dialog focus and test selection. The implementations and dependencies were not imported. The unclassified backlog remains open.

### Source references

- [loopcraft `b6107c1cd5`](https://github.com/storytold/loopcraft/commit/b6107c1cd542cf31cb12d69b36073697fd20bf6a) fix: Reveal the focused mixer choice when reopening the menu
- [loopcraft `b0e3ec24c3`](https://github.com/storytold/loopcraft/commit/b0e3ec24c3e8fb954e350584a8a234fd0794ad42) fix: Preserve quiet playlist stems and reject MIDI lane splits
- [pdfcraft `b5497af25f`](https://github.com/storytold/pdfcraft/commit/b5497af25fae853bd38ef3e12a857e840766ad5e) fix(fill-sign): preserve text drafts when placement fails
- [loopcraft `e19a83bbcc`](https://github.com/storytold/loopcraft/commit/e19a83bbcc22a5e9294683f3a04b4c01f0e2b069) feat: Link a playlist track to a mixer track
- [loopcraft `ade830adfa`](https://github.com/storytold/loopcraft/commit/ade830adfa40dbb87315711f1447b8b1538b596a) feat: Split exports into one stem per playlist track
- [filmcraft `0197548766`](https://github.com/storytold/filmcraft/commit/0197548766b56674bf40b73572e362d130649475) #6138 Preserve source timecode when consolidating duplicates
- [pdfcraft `bba02bbf3e`](https://github.com/storytold/pdfcraft/commit/bba02bbf3e48db470897119ab4443892fc182f97) redact: a dash variant set off by spaces no longer joins two groups of digits
- [pdfcraft `53d6286c3f`](https://github.com/storytold/pdfcraft/commit/53d6286c3f5057e1cf3efa477cadc068f4f73ad5) Fill & Sign: a primary press joining a right-button drag starts its own stroke
- [pdfcraft `90c6254ee5`](https://github.com/storytold/pdfcraft/commit/90c6254ee585d513509168db6a0181639fd30950) Fill & Sign: only the primary button draws in the signature pad
- [soundcraft `408624ba5f`](https://github.com/storytold/soundcraft/commit/408624ba5f43240af23a882782ec1738ae25dcaa) Counters: a solo key that shows a solo and clears every solo

## Follow-up on routing, scanned pages and shot metadata

Master remains at `c72dbbb6`. Integration PR #149 is merged and its 34 workflows passed. Splice Motion #154 at `0f74f026` passed 34 workflows including iOS acceptance. The following observations extend the previous table without changing a review cursor. Counts include direct commits, merge commits and merged branch history. A commit count is not a count of missing features.

| Source | Observed head | New records | Since cursor |
| --- | --- | ---: | ---: |
| anicraft | [`3466648aa8061c1be02d08f400b600b4163254fd`](https://github.com/storytold/anicraft/commit/3466648aa8061c1be02d08f400b600b4163254fd) | 0 | 0 |
| capcraft-android | [`31b4109dbee216612c5416eb400532e4d01a8a16`](https://github.com/bearcraft-studios/capcraft-android/commit/31b4109dbee216612c5416eb400532e4d01a8a16) | 0 | 27 |
| craft-fonts | [`dd4b94f3b77678c8ac6ac405a2965f2aa5265b74`](https://github.com/storytold/craft-fonts/commit/dd4b94f3b77678c8ac6ac405a2965f2aa5265b74) | 5 | 38 |
| craft-i18n | [`4a57ceb456943c399609afad91dc8673f3afc30e`](https://github.com/storytold/craft-i18n/commit/4a57ceb456943c399609afad91dc8673f3afc30e) | 0 | 299 |
| craft-libs | [`db013a4f3d6e979754aefd80bd824c42394fd58a`](https://github.com/storytold/craft-libs/commit/db013a4f3d6e979754aefd80bd824c42394fd58a) | 9 | 6728 |
| effectcraft | [`40a9e70bf3cf69671cec237faa132309f650643c`](https://github.com/storytold/effectcraft/commit/40a9e70bf3cf69671cec237faa132309f650643c) | 0 | 2424 |
| filmcraft-android | [`c41b58467edd28d098336286528159b24c5203b5`](https://github.com/bearcraft-studios/filmcraft-android/commit/c41b58467edd28d098336286528159b24c5203b5) | 0 | 0 |
| filmcraft | [`c9d6063ca0a0eb11d5a06d5bda08471d5b80c075`](https://github.com/storytold/filmcraft/commit/c9d6063ca0a0eb11d5a06d5bda08471d5b80c075) | 25 | 4305 |
| loopcraft | [`5ba3685fa16db9fbe5cce5663c9cf6943f13da29`](https://github.com/storytold/loopcraft/commit/5ba3685fa16db9fbe5cce5663c9cf6943f13da29) | 4 | 108 |
| pdfcraft-android | [`6873a87e0acecae61c0ac02422deb99e890abdf7`](https://github.com/bearcraft-studios/pdfcraft-android/commit/6873a87e0acecae61c0ac02422deb99e890abdf7) | 0 | 17 |
| pdfcraft | [`100bfd1d02f1db7c76885950894ff7a2de8c6a29`](https://github.com/storytold/pdfcraft/commit/100bfd1d02f1db7c76885950894ff7a2de8c6a29) | 4 | 5392 |
| soundcraft | [`a460e9cb954b1d41f538d8eaf7f289b550e70b15`](https://github.com/storytold/soundcraft/commit/a460e9cb954b1d41f538d8eaf7f289b550e70b15) | 50 | 1113 |

No new release IDs appeared across the 12 release feeds. Rechecked Git tags. CraftLibs OpenType handling and CraftFonts Vietnamese coverage remain shared review items. The runtime pins and isolated Android routes are unchanged. CapCraft remains opt-in. No ArtCraft code was imported.

### Area review

The studio report contains 13,386 records. The following dispositions describe pending Forge changes and work still open.

| Area | Since cursor | New | Disposition |
| --- | ---: | ---: | --- |
| Recovery and file integrity | 886 | 1 | FilmCraft #6361 concerns VHS desaturation, despite the classification. Review the effect separately. Filesystem take cleanup is outside the browser draft store. |
| Playback and timing | 905 | 24 | Cadence group levels, mute and pan affect playback, stems and mixdown. Camera dissolve timing, marker bands and rotated PDF text layout still require review. |
| Editing | 1619 | 11 | FilmCraft #6313 informed Splice project-only metadata editing. Mixed selections preserve untouched fields in one history entry. Circular PDF text and nested mix folders remain open. |
| Import and export | 1547 | 4 | Splice Motion has a separate offline WebM change under test. MCC sidecar export and SoundCraft filesystem references across imports and undo remain open. |
| Interaction and accessibility | 450 | 0 | No new entries. Earlier insert picker and keyboard navigation issues remain queued. The shot editor uses a named modal with explicit clearing. |
| General review | 7979 | 43 | Includes unclassified titles. Folio adds local English OCR for finding scanned text. No searchable PDF rewriting or redaction. Cadence adds routing, inherited take output and unique take numbering. Plugin parameter automation, proxy relinking and Plateau Wipe remain open. |

### Changes informing this pass

- [filmcraft `b96f2f675b`](https://github.com/storytold/filmcraft/commit/b96f2f675bc25c11f94583ca09f1dfe0d00ee5be) #6361: Adjust VHS Damage desaturation without changing the noise
- [loopcraft `90bf98a686`](https://github.com/storytold/loopcraft/commit/90bf98a686eb352ac287b7a8626b95e11e8c3bdc) fix(automation): start a curve at the plugin's own normalized default, and keep a replaced plugin's copy out of it (#162)
- [filmcraft `0f0d4a70f4`](https://github.com/storytold/filmcraft/commit/0f0d4a70f44c09a0149c40bd22fc2d71d22cb3c5) #6391: Move the Motion Camera dissolve without retiming the camera
- [filmcraft `caa4d83012`](https://github.com/storytold/filmcraft/commit/caa4d830121bf82ea8f5b16d5abdb88207918a60) #6308: edit selected clips’ log fields in one undo step
- [filmcraft `e31a15f24d`](https://github.com/storytold/filmcraft/commit/e31a15f24d16b4b522a32597ebe87ba49df1725e) #6308: edit selected clips’ log fields in one undo step
- [filmcraft `e1e6253110`](https://github.com/storytold/filmcraft/commit/e1e62531109d42f2b4bbe1b61ba3020b3d878da1) #4024: MCC export can write a packet on every frame
- [pdfcraft `a2996d31c2`](https://github.com/storytold/pdfcraft/commit/a2996d31c2dcf2e8ed883649247bdb40a62ed29f) M5: edited text boxes fit in their displayed orientation on turned pages (#7700)
- [soundcraft `70c45bbb68`](https://github.com/storytold/soundcraft/commit/70c45bbb683a3993a78a29a266e44d22611255d3) Keep take files the saved session names
- [soundcraft `f89c32d481`](https://github.com/storytold/soundcraft/commit/f89c32d481499bec31dbbec717e06e73b3ab768c) Keep take files that Undo or an import still names
- [soundcraft `63a00df0fd`](https://github.com/storytold/soundcraft/commit/63a00df0fd430f72d1c861807959f4220f7ba5d0) Mix: the strip name plate reports whether its track is selected

## Focused stamps, mixer stems and source recovery

Continuing from the PDFCraft signature review through `37648990` in #158 and the other eleven heads above, the queue found 24 additional studio commits and seven shared commits. Direct commits and merged history are included. All twelve tag and release inventories were rechecked. No new tag or release ID appeared. Master remained at `c72dbbb6`. #149 and #154 passed 34 workflows each.

| Source | Examined through | New | Since cursor |
| --- | --- | ---: | ---: |
| anicraft | [`3466648aa8061c1be02d08f400b600b4163254fd`](https://github.com/storytold/anicraft/commit/3466648aa8061c1be02d08f400b600b4163254fd) | 0 | 0 |
| capcraft-android | [`31b4109dbee216612c5416eb400532e4d01a8a16`](https://github.com/bearcraft-studios/capcraft-android/commit/31b4109dbee216612c5416eb400532e4d01a8a16) | 0 | 27 |
| craft-fonts | [`dd4b94f3b77678c8ac6ac405a2965f2aa5265b74`](https://github.com/storytold/craft-fonts/commit/dd4b94f3b77678c8ac6ac405a2965f2aa5265b74) | 0 | 38 |
| craft-i18n | [`4a57ceb456943c399609afad91dc8673f3afc30e`](https://github.com/storytold/craft-i18n/commit/4a57ceb456943c399609afad91dc8673f3afc30e) | 0 | 299 |
| craft-libs | [`b9bdb0b8777077dcbd47b1211b0720722db7278c`](https://github.com/storytold/craft-libs/commit/b9bdb0b8777077dcbd47b1211b0720722db7278c) | 7 | 6735 |
| effectcraft | [`40a9e70bf3cf69671cec237faa132309f650643c`](https://github.com/storytold/effectcraft/commit/40a9e70bf3cf69671cec237faa132309f650643c) | 0 | 2424 |
| filmcraft-android | [`c41b58467edd28d098336286528159b24c5203b5`](https://github.com/bearcraft-studios/filmcraft-android/commit/c41b58467edd28d098336286528159b24c5203b5) | 0 | 0 |
| filmcraft | [`c9d6063ca0a0eb11d5a06d5bda08471d5b80c075`](https://github.com/storytold/filmcraft/commit/c9d6063ca0a0eb11d5a06d5bda08471d5b80c075) | 0 | 4305 |
| loopcraft | [`e380fb35f531c67ee14cfbe85d5d4acbcc4ae478`](https://github.com/storytold/loopcraft/commit/e380fb35f531c67ee14cfbe85d5d4acbcc4ae478) | 22 | 130 |
| pdfcraft-android | [`6873a87e0acecae61c0ac02422deb99e890abdf7`](https://github.com/bearcraft-studios/pdfcraft-android/commit/6873a87e0acecae61c0ac02422deb99e890abdf7) | 0 | 17 |
| pdfcraft | [`93219b022284a9a6302c164b7d6f7c4890a7001a`](https://github.com/storytold/pdfcraft/commit/93219b022284a9a6302c164b7d6f7c4890a7001a) | 2 | 5401 |
| soundcraft | [`a460e9cb954b1d41f538d8eaf7f289b550e70b15`](https://github.com/storytold/soundcraft/commit/a460e9cb954b1d41f538d8eaf7f289b550e70b15) | 0 | 1113 |

The studio report contains 13,417 records, including 7,993 under General review. These counts describe history. They do not measure completed features or confirmed defects. The following are changes in open PRs and their limits.

| Area | New | Outcome |
| --- | ---: | --- |
| Recovery and file integrity | 0 | #157 revisits earlier FilmCraft and EffectCraft relink cases. Reject corrupt and short media before changing any cut. Keep edits, positions and same-name imports separate. Proxy matching across folders remains open. |
| Editing | 8 | #156 scopes copy, cut and paste to one selected piano-roll note. Multi-note selection and a playlist clipboard remain open. |
| Playback and timing | 4 | #156 separates channels and track identities for MIDI releases and handles sustain during tempo changes. Program changes and editable automation remain open. |
| Interaction and accessibility | 3 | #155 supports selecting a stamp and placing it with Enter. The page crop and orientation constrain placement. #156 protects inspector fields from note clipboard commands. |
| Import and export | 2 | #156 preserves the individual stems option and adds aligned post-fader bus WAVs. Direct tracks are separate and the optional master is a reference mix. |
| General review | 7 | Unclassified work included wrapped peaks, delayed effect tails, merge housekeeping and UI framework changes. The browser does not implement LoopCraft’s send effects or loop wrapping. Stem rendering preserves a late entrance after silence. |

The seven CraftLibs records concern APP13 bounds, PSD paths and Lab color controls. No shared decoder or upstream implementation was imported. Android routes remain isolated. CapCraft stays opt-in. AniCraft stays within Splice Motion. Review cursors have not moved.

### Selected source evidence

- [loopcraft `1c03abcb43`](https://github.com/storytold/loopcraft/commit/1c03abcb434dfcfeada7c5a312f2a7534bbfa8a6) fix: Preserve master echoes and limit wrapped stem peaks
- [loopcraft `83bb71277b`](https://github.com/storytold/loopcraft/commit/83bb71277b5238a39d895d6391225e1c68389bae) fix: Preserve delayed stem tails and limit insert output
- [loopcraft `dd8005ed24`](https://github.com/storytold/loopcraft/commit/dd8005ed248392c313a6af30f092f21422fc874a) fix: Capture mixer stems at each insert’s post-fader output
- [loopcraft `672649a3e5`](https://github.com/storytold/loopcraft/commit/672649a3e53be56a3b62a0b189467d2797be7fd9) fix: Check that a shifted paste pastes time, once
- [loopcraft `95d91a8148`](https://github.com/storytold/loopcraft/commit/95d91a814804675007b7abfc0fd03897caab83b7) fix: Route each clipboard gesture by its own pointer; keep field cuts out of the audio editor
- [loopcraft `e380fb35f5`](https://github.com/storytold/loopcraft/commit/e380fb35f531c67ee14cfbe85d5d4acbcc4ae478) feat: Render mixer-track stems from each insert's own output
- [loopcraft `fbe3e303bb`](https://github.com/storytold/loopcraft/commit/fbe3e303bb7dad6450c801585dfec7c1c3c8d88f) Let Ctrl/Cmd+C, X and V copy, cut and paste notes from the keyboard
- [pdfcraft `73b5c25ed3`](https://github.com/storytold/pdfcraft/commit/73b5c25ed3cc604885c5695745196a26775c1c97) M5: choose focused stamps with Enter (#8308)
- [soundcraft `6a87da9cf7`](https://github.com/storytold/soundcraft/commit/6a87da9cf75a9f5ad1bc0bff9d7d47b682c29de8) io: check a MIDI file in full before the session changes (#911) (#1157)
- [effectcraft `b7e848a629`](https://github.com/storytold/effectcraft/commit/b7e848a629763907a7c0e10dfbc9b1dec0802b2b) Import, Relink: index sequence runs and folder listings; probe relink candidates once (#3000)
- [filmcraft `125c5b988f`](https://github.com/storytold/filmcraft/commit/125c5b988f2ab52e909c48982941532e3484daf1) Keep relinked media portable and skip disabled folder projects on startup
- [filmcraft `ed246b162b`](https://github.com/storytold/filmcraft/commit/ed246b162ba8ab9322beff2f2de2809d666f10a6) #5735: Media: a job started before a clip was relinked doesn't mark it unreadable
- [filmcraft `004f12337a`](https://github.com/storytold/filmcraft/commit/004f12337abb84124e4cfc04aac0fd02b40d9c63) #5735: Media: a source kept from before a replacement can't mark the clip unreadable
- [pdfcraft `a2996d31c2`](https://github.com/storytold/pdfcraft/commit/a2996d31c2dcf2e8ed883649247bdb40a62ed29f) M5: edited text boxes fit in their displayed orientation on turned pages (#7700)
- [soundcraft `af7c16b570`](https://github.com/storytold/soundcraft/commit/af7c16b570fe898b8f1fcd79f2ffa698ebb57820) Release MIDI notes whose note-off lands on the clip end (#1562)
- [soundcraft `2688ccac88`](https://github.com/storytold/soundcraft/commit/2688ccac8859c45cc0830fb193c5979952507b16) io: import a MIDI file with stray bytes after its last track (#1528) (#1540)
