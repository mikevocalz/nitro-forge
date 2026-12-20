# Folio, Cadence and Splice upstream review — 2026-12-20

This review started from Forge `master` at
`397e76a11a5e16b63ccb4cc9e7fe5c17578da592`. It inspected the open
`feature/splice-motion-studio` integration at
`127c2b591fb51a33b01d850484d8b5034e6b956b` before changing Forge. All 35
workflows on that integration head were successful when reviewed. The already
merged PR #149 also had no editor-blocking integration failure to carry into a
follow-up.

The generated queues contained 23 fresh Folio records, 38 Cadence records and
169 Splice records. `studio-review.json` was reviewed across recovery/file
integrity, import/export, playback/timing, editing, interaction/accessibility
and general/unclassified work. No review cursor in
`tooling/upstream/review.json` moved in this run. Observed heads are not admitted
or shipped source.

A follow-up observation while PR #160 remained open found eight newer source
heads. The complete incremental `studio-review.json`, including its general and
unclassified work, was reviewed. Only LoopCraft and the shared Craft Libs range
route to these studios; the six other moved heads belong to other Forge apps.

## Examined source state

| Route | Examined head | Fresh main range | Outcome |
| --- | --- | --- | --- |
| PDFCraft → Folio | `040569a38491ff93ff07e872de38c54fc41402b6` | from `062efe5250c405a5c6269da1f3fa37324c4133af` (23 commits) | External-file images covered by a redaction are already removed whole by Forge's structural redaction. XFA/FormCalc, PDF JavaScript close actions, upstream OCR and upstream desktop compilation have no equivalent Forge runtime surface. |
| PDFCraft Android → Folio native | `6873a87e0acecae61c0ac02422deb99e890abdf7` | no head change | No native-contract delta. |
| SoundCraft → Cadence | `073a24ba363165a5a763d56e2235a578cd90f833` | from `66c48a5a9a1b9cde76df40a9943ab4ef10e64085` (31 commits) | Return-to-start and clip-gain behavior are already represented in Forge. Status-region wording and track-folder drops depend on SoundCraft-specific UI. The live held-key state exposed by this range identified the applicable visual gap described below. |
| LoopCraft → Cadence patterns | `a8f03bf63b1191e0b69f4b98cdef11c6f3462890` | initial 7 commits from `05aad58a8444c2ebab34040d3ba48c9249339bc3`, then 14 commits from `2ac7abc739f921edd1ca5ce4c97de61560becca2` | Forge already rejects negative/fractional note and insert indices without mutation; regression assertions were added. Added the independently designed `heldPitches` piano-key display contract. The newer concurrent-version-save fix exposed the applicable native copy race fixed below. Loop/deferred/record marker metronome clicks and MCP script undo grouping have no Forge transport/script surface; fixed-enum automation already rejects unknown names, and authoritative refresh already cancels active editor gestures. |
| FilmCraft → Splice | `c4e987c11c3b06e9f2d337421b6697ce7bb081d0` | from `202fd7dbe1f40cdc6bba9f208e689f46ffd58259` (13 commits) | Pointer-hold cleanup is already covered by Forge gesture cancellation. QuickTime ARGB decoding and nightly launcher parsing belong to FilmCraft's native decoder/packager, not Forge's browser media contract. Nightly tag `v0.21.1-nightly.20261220.50573740178.1.gc4e987c11c3b` was inspected. |
| FilmCraft Android → Splice native | `c41b58467edd28d098336286528159b24c5203b5` | no head change | No native-contract delta. |
| EffectCraft → Splice Motion | `fac86c57d9bf7a6ec4f546687be173db133785ed` | from `ff8ec84680155b190bcb91974c21e422a0df00d8` (156 commits) | Footage recovery/relink timing was compared with the recovery work already on Forge master and the open integration. Render-log modes, 8 MiB native render threads, SAM2 DirectX builds and desktop packaging have no Forge web/WASM equivalent. Property-selection preservation remains covered by the Motion atomic-edit tests. Release-preparation commits for 0.27.0-rc.1 and 0.27.1 were examined; no corresponding new tag was published. |
| AniCraft → Splice Motion animation | `08ab8e5a1a36079f50d9495d9c62e12885091be3` | no head change | No source delta. New nightly tag `v0.3.0-nightly.20261220.50558421964.1.g08ab8e5a1a36` points at the already observed head; no cursor advance. |
| CapCraft Android → opt-in Splice route | `31b4109dbee216612c5416eb400532e4d01a8a16` | no head change | No delta; AGPL route remains opt-in and isolated. |
| Craft Libs shared | `2b7a350b6de84b51ab0e53c720792906cbf7280b` | 251 commits from `9445575783d0144db44cc12f3ef4500e03ee5e4c`, then 8 commits from `e38a9b0a80051ce3b0c4f22a588c5378d4ee438f` | Full ranges, merged PRs and direct commits were queued. Deep-zoom edge autoscroll belongs to a canvas behavior Forge's three editors do not expose, and advance-only HVAR handling belongs to the upstream CFF2 font parser. UI gesture, document, path, font and PDF changes remain unadmitted and isolated. |
| Craft Fonts shared | `0a3de2629c4138c3afc0edba320e4cd3748d5300` | no head change | No delta. |
| Craft I18n shared | `f6bf38b4737a2ad98b571baa2f33fa7904981c2b` | no head change | No delta. |

## Forge changes in this run

- `MIDIPianoRoll` accepts a bounded, duplicate-free `heldPitches` list and
  visibly marks matching keys from a live MIDI or typing-keyboard host without
  creating a second audio or document authority.
- The held-key state is exposed to accessibility and does not enter the
  control identity, so an input-state repaint cannot cancel an in-flight note
  edit.
- Cadence engine tests explicitly prove negative and fractional note/insert
  indices reject without mutating the document.
- Native save-copy requests are serialized per picked directory, so each save
  re-lists after the prior write and cannot replace another concurrent save.
  A failed provider write still removes its partial file and releases the queue.

## Open gaps and gates

- `feature/splice-motion-studio` remains unmerged by instruction; its green
  head is observed, not counted as shipped.
- Rust engine tests require CI because this runner has no `cargo` executable.
- `bash tooling/upstream/verify-editor.sh production` passed TypeScript and the
  production Vite build, then stopped at browser launch because the runner had
  no Playwright Chromium. The prescribed install was attempted and the CDN
  returned 403/connection resets. Browser evidence therefore remains a CI
  gate, not a product-test failure.
- All ArtCraft candidates remain `unreviewed`, `not-integrated` and
  `admittedSha: null`; no license status, source admission or review cursor was
  advanced.

## Verification completed locally

- Editor-controls typecheck and full Node suite: 649 passed.
- Cadence typecheck, MIDI parser tests and focused mixer/piano-roll render
  tests: 33 passed.
- Upstream queue/watch/studio routing tests: 13 passed.
- Example/native file contract: 46 passed, 1 skipped, including concurrent
  distinct-byte saves and recovery after a provider write failure.
- Production TypeScript compilation and Vite build passed before the browser
  launch limitation recorded above.

