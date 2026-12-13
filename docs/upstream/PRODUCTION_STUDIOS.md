# Folio, Cadence and Splice

Open the suite at `#/apps/folio`, `#/apps/cadence` or `#/apps/splice`. Expo web uses `/editor/<id>`. Vite development retains each Rust test surface at `#/apps/<id>/nfd`. Expo uses `?mode=nfd`. Native routes still open their Nitro editors. Browser projects and native NFD snapshots have separate formats.

## Coverage and remaining work

| Editor | Browser workflow | Open gaps |
| --- | --- | --- |
| Folio | PDF.js rendering with local worker, fonts, CMaps and codecs. Page thumbnails, ink, highlights, rotation, history, local drafts, PDF export. | The editor needs an unlocked PDF. Export flattens strokes into page content. No editable PDF text, OCR, signing, permission-aware form editing, redaction or interactive annotation interchange. Editing may invalidate existing signatures. |
| Cadence | Generated stems, audio import, MIDI notes, channel level and pan, solo, mute, loop, beat offsets, local recovery and stereo WAV bounce. | One local mix. Format 0/1 PPQ MIDI becomes a synthesized audio stem. No instrument program, controller or SysEx playback, piano roll, live recording, plug-in host or automation editor. Project tempo is fixed at 104 BPM. |
| Splice | Import playable local video, trim and arrange shots, preview, title, grade, mix clip audio, recover locally, export a PNG or record a 720p movie. | One local sequence. No stacked compositing, independent audio lanes, keyframe editor or offline frame-accurate encoding. Codec availability depends on the browser. Movie recording requires a visible tab and can drop frames. |

IndexedDB storage belongs to one browser origin and profile. Export important work before clearing site data. Local drafts do not sync across devices. Review large files, private browsing, real touch devices and assistive technology separately.

## Source review on December 13, 2026

Counts cover the complete Git ancestry after each review cursor in `tooling/upstream/review.json`. They include nested merges and direct commits. A commit may affect multiple features or none. The counts do not measure parity.

| Target | Repository | Head | Pending commits |
| --- | --- | --- | ---: |
| Cadence | storytold/soundcraft | [ccb07e4539](https://github.com/storytold/soundcraft/commit/ccb07e4539fa38a63793b11e21ced3a2f914e5fe) | 850 |
| Cadence · Patterns | storytold/loopcraft | [ae3ff760d0](https://github.com/storytold/loopcraft/commit/ae3ff760d064685cc78bef96d6270af982f1c8ea) | 1 |
| Folio | storytold/pdfcraft | [80acbd0701](https://github.com/storytold/pdfcraft/commit/80acbd07015bf99c396e170c260bbf323f1605fe) | 4473 |
| Folio · Native controls | bearcraft-studios/pdfcraft-android | [6873a87e0a](https://github.com/bearcraft-studios/pdfcraft-android/commit/6873a87e0acecae61c0ac02422deb99e890abdf7) | 17 |
| Splice | storytold/filmcraft | [31454960d4](https://github.com/storytold/filmcraft/commit/31454960d408aed8453a4b9eaed129c0416d216e) | 3995 |
| Splice / Motion | storytold/effectcraft | [2fed98c30d](https://github.com/storytold/effectcraft/commit/2fed98c30dcfdd2f89a0891a60c9f2655403adf9) | 2415 |
| Splice · Native controls | bearcraft-studios/filmcraft-android | [c41b58467e](https://github.com/bearcraft-studios/filmcraft-android/commit/c41b58467edd28d098336286528159b24c5203b5) | 0 |
| Splice · Opt-in AGPL components only | bearcraft-studios/capcraft-android | [31b4109dbe](https://github.com/bearcraft-studios/capcraft-android/commit/31b4109dbee216612c5416eb400532e4d01a8a16) | 27 |

LoopCraft [#117](https://github.com/storytold/loopcraft/pull/117) informs the missing-tempo regression case. Splice reports decoder failures and hides stale frames. Neither change clears an entire source range. CapCraft Android remains isolated under its opt-in license boundary.

## Update procedure

1. Run `FORGE_REVIEW_DIR=/tmp/forge-review node tooling/upstream/watch.mjs --check`. Exit 2 indicates drift and 1 indicates an incomplete scan. The observer artifact includes `incoming.json` with newly observed commits and failures, plus the full outstanding queue per repository. Review shared libraries too. Title classification is only a hint.
2. Reproduce applicable changes on the relevant Forge surface. Record the source commit, scope, implementation or reason for exclusion, and regression test. Preserve the native contracts, browser layouts, draft compatibility and license boundaries.
3. Run `node --test packages/studio-workspace/production-web/*.test.mjs tooling/upstream/{queue,watch}.test.mjs` and `bash tooling/upstream/verify-editor.sh production` with Chromium installed. Run engine and device tests for native changes. The production web workflow also checks PRs that change the observer catalog and review reports.
4. Keep unresolved changes in the review queue. Only advance a contiguous reviewed range with evidence. Observation PRs update metadata. Delivering a feature requires a code change, review, merge and rebuild.
