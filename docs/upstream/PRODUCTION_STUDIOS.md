# Folio, Cadence and Splice

Web Folio runs [PdfCraft](https://github.com/storytold/pdfcraft)'s official browser build, pinned in `tooling/upstream/office-releases.json`, inside the same shell as Tally and Pitch. [FOLIO_ACROBAT_COMPARISON.md](../FOLIO_ACROBAT_COMPARISON.md) lists what is tested, partial and missing. iOS and Android Folio still use the Forge PDF engine.

Open the suite at `#/apps/folio`, `#/apps/cadence` or `#/apps/splice`. Expo web uses `/editor/<id>`. Vite development retains each Rust test surface at `#/apps/<id>/nfd`. Expo uses `?mode=nfd`. iOS and Android use the Nitro editors with NFD open and save. Cadence exports WAV, Splice exports a render plan and Folio imports and exports PDF. Native Folio uses structured page and form controls without a PDF raster preview. Browser projects and native NFD snapshots have separate formats.

The suite lists Splice once. In the browser, legacy Motion links select the Motion workspace. Standalone and NFD document routes retain their engines. On iOS and Android the Splice switcher keeps two independent NFD documents open. Save both before leaving. Motion preview uses Skia and the Motion engine. To hand off both together, choose Edit → Export render plan → Include Motion. The version 2 JSON plan includes the composition as an NFD snapshot (up to 32 MiB) aligned at time zero. Edit only keeps the version 1 format. Use web Deliver for encoded movies.

## Coverage and remaining work

| Editor | Browser workflow | Open gaps |
| --- | --- | --- |
| Folio | Edit text and images, organize pages, comment, recognize scans, redact, build and fill forms, protect, compare and convert. Folio adds certificate signing and batch jobs over many files. | See the comparison. Files stay in the browser. |
| Cadence | Generated stems, editable 40–240 BPM tempo, microphone takes, piano roll, audio import, MIDI notes, channel level and pan, solo, mute, loop, beat offsets, local recovery and stereo WAV bounce. | One local mix. Format 0/1 PPQ MIDI becomes a single synth track. No instrument program, controller or SysEx playback, plug-in host or automation editor. Recorded and imported audio retain their original speed. |
| Splice | Import playable local video, trim and arrange shots, preview, title, grade, mix clip audio with a separate soundtrack, adjust fades and trim, recover locally, export a PNG or record a 720p or 1080p movie. Edit, Motion, Color, Audio and Deliver share one history and playhead. Animate titles, text, shapes and particles with keyframes, easing and reveal masks. Import a local Cadence mix as a copy. | One local sequence with one independent audio lane. Up to 12 graphic layers per shot. No stacked video. Codec availability depends on the browser. Real-time recording requires a visible tab and can drop frames. |

### Splice offline export

In Deliver, choose 720p or 1080p, then **Render offline**. Where WebCodecs is available, Splice renders the sequence on a 30 fps clock, including trims, Motion layers, color, clip gain and the soundtrack. The output is a VP8 WebM with Opus when audio is present. Splice uses the encoder’s color description so the player can interpret HD footage correctly. Cancel stops the job without downloading a partial file.

The timeline limit is five minutes. Distinct unmuted audio inputs together must fit within five minutes and 128 MiB before trimming. The encoded video limit is 256 MiB. If the browser cannot decode audio from an imported video, mute that shot to omit its audio or use **Render sequence** for real-time capture.

### Related editor work

Check the status of [Folio search and signature protection](https://github.com/mikevocalz/nitro-forge/pull/155), [Cadence mix buses and stems](https://github.com/mikevocalz/nitro-forge/pull/156) and [Splice versions and metadata](https://github.com/mikevocalz/nitro-forge/pull/157) separately. Each targets master independently of the Motion branch.

IndexedDB storage belongs to one browser origin and profile. Export important work before clearing site data. Local drafts do not sync across devices. Review large files, private browsing, real touch devices and assistive technology separately.

## Source review on December 14, 2026

Counts cover the complete Git ancestry after each review cursor in `tooling/upstream/review.json`. They include nested merges and direct commits. A commit may affect multiple features or none. The counts do not measure parity.

| Target | Repository | Head | Pending commits |
| --- | --- | --- | ---: |
| Cadence | storytold/soundcraft | [54844ed9c0](https://github.com/storytold/soundcraft/commit/54844ed9c05727ba802dc2224db1c471dd26284d) | 866 |
| Cadence · Patterns | storytold/loopcraft | [d8dceb8eae](https://github.com/storytold/loopcraft/commit/d8dceb8eaee039aafcc935015961916325cb8d31) | 8 |
| Folio | storytold/pdfcraft | [c066ceafd4](https://github.com/storytold/pdfcraft/commit/c066ceafd4c9f55cf6c9177ed62668ed076d627a) | 4710 |
| Folio · Native controls | bearcraft-studios/pdfcraft-android | [6873a87e0a](https://github.com/bearcraft-studios/pdfcraft-android/commit/6873a87e0acecae61c0ac02422deb99e890abdf7) | 17 |
| Splice | storytold/filmcraft | [1619d9120f](https://github.com/storytold/filmcraft/commit/1619d9120fec6db3a18b1057258e9abd3177bb89) | 4070 |
| Splice / Motion | storytold/effectcraft | [2fed98c30d](https://github.com/storytold/effectcraft/commit/2fed98c30dcfdd2f89a0891a60c9f2655403adf9) | 2415 |
| Splice · Native controls | bearcraft-studios/filmcraft-android | [c41b58467e](https://github.com/bearcraft-studios/filmcraft-android/commit/c41b58467edd28d098336286528159b24c5203b5) | 0 |
| Splice · Opt-in AGPL components only | bearcraft-studios/capcraft-android | [31b4109dbe](https://github.com/bearcraft-studios/capcraft-android/commit/31b4109dbee216612c5416eb400532e4d01a8a16) | 27 |
| Splice / Motion · Animation | storytold/anicraft | [3466648aa8](https://github.com/storytold/anicraft/commit/3466648aa8061c1be02d08f400b600b4163254fd) | 0 |

Since the December 13 check, Git history gained 237 PDFCraft, 16 SoundCraft, 7 LoopCraft and 75 FilmCraft records. EffectCraft and the three Android sources were unchanged. Splice now also receives AniCraft animation changes under the Motion workspace. FilmCraft, EffectCraft and AniCraft each retain a separate review cursor. The nine queues contain 12,113 records.

- [SoundCraft tempo input](https://github.com/storytold/soundcraft/commit/bd6650815477bfe19ccae6d620a07be6432b91f3) informed the Cadence signed-value fix. Entering `+132` sets 132 BPM. Escape restores the previous value. See `cadence-tempo.test.mjs` for numeric parsing coverage.
- [PDFCraft multiline preview](https://github.com/storytold/pdfcraft/commit/f6929a2a511fe99e4f3808f5e954682c980b3a21) prompted wrapping long field labels and constraining multiline inputs in Folio. A separate review of [XFA field integrity](https://github.com/storytold/pdfcraft/commit/465c70e28d7d65a3bacbe694453866ba7a2103d2) identified a risk in Folio’s form writer. Folio's batch refuses XFA before pdf-lib can strip the packet. See `office-web/pdf/pdf.test.ts`.

LoopCraft [#117](https://github.com/storytold/loopcraft/pull/117) informs the missing-tempo regression case. Splice reports decoder failures and hides stale frames. FilmCraft [#5904](https://github.com/storytold/filmcraft/pull/5904) informs the soundtrack fade cap after trim. These changes do not clear an entire source range. CapCraft Android remains isolated under its opt-in license boundary.

## Update procedure

1. Run `FORGE_REVIEW_DIR=/tmp/forge-review node tooling/upstream/watch.mjs --check`. Exit 2 indicates drift and 1 indicates an incomplete scan. The observer artifact includes `incoming.json` with newly observed commits and failures, plus the full outstanding queue per repository. Review shared libraries too. The workflow also generates `studio-review.json` with individual commit links and routing hints. It preserves failures and unclassified work. A local pass over the nine source ranges retained every source and commit pair. Title matches do not establish applicability or verification.
2. Reproduce applicable changes on the relevant Forge surface. Record the source commit, scope, implementation or reason for exclusion, and regression test. Preserve the native contracts, browser layouts, draft compatibility and license boundaries.
3. After installing workspace dependencies, run `node --test packages/studio-workspace/production-web/*.test.mjs tooling/upstream/{queue,watch,studio-review}.test.mjs` and `bash tooling/upstream/verify-editor.sh production` with Chromium installed. Run engine and device tests for native changes. The production web workflow also checks PRs that change the observer catalog and review reports.
4. Keep unresolved changes in the review queue. Only advance a contiguous reviewed range with evidence. Observation PRs update metadata. Delivering a feature requires a code change, review, merge and rebuild.

## Review workload by title hint

| Editor | Recovery and file integrity | Import and export | Playback and timing | Editing | Interaction and accessibility | General review | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Folio | 330 | 410 | 113 | 561 | 169 | 3,144 | 4,727 |
| Cadence | 43 | 54 | 103 | 104 | 24 | 546 | 874 |
| Splice | 454 | 1,007 | 581 | 772 | 204 | 3,494 | 6,512 |
