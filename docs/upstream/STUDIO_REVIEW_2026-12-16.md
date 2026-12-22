# Folio, Cadence and Splice upstream review — 2026-12-16

This record distinguishes source examination from shipped Forge work. It does
not admit upstream source, change a licence decision, or advance any cursor in
`tooling/upstream/review.json`. The complete Git DAG was read from each cursor,
including direct commits and nested merges. Generated `studio-review.json`
classification retained recovery, import/export, timing, editing, interaction
and general work. General work was not discarded.

## Examined source heads

| Route | Current head | New since the last examined head | Outcome |
| --- | --- | ---: | --- |
| PDFCraft | `0c240f8fa4b1396c47195dd1af946029cfc97277` | 129 | Find-with-Escape behavior already exists on #155; add browser coverage. Certificate signing, XFA and native print work do not match Folio's current typed-mark/browser contract. |
| PDFCraft Android | `6873a87e0acecae61c0ac02422deb99e890abdf7` | 0 | No new work. Previous native-control review stays open. |
| SoundCraft | `df036095b11eb73f0ba299fdc46c92aa82d93024` | 104 | Multi-insert bypass nightly release is outside the current insert-free Cadence contract. Selection, gesture history, focus and naming work remains queued. |
| LoopCraft | `bc68e32288f3b48b0c049cb0af49135fc4322c20` | 78 | Automation, group, stereo-width, polarity, score export and playlist work remains queued. Note-release work is covered by #156. |
| FilmCraft | `861449f29cde5ef0c147197d5db48cdba6a0390a` | 177 | Frame-clock, proxy, AVIF, MOV and effect work remains queued. Offline movie audio regressions found during Forge review are fixed on #158. |
| FilmCraft Android | `c41b58467edd28d098336286528159b24c5203b5` | 0 | No new work. |
| EffectCraft | `b03f318620f9aaf980ffa40f120005ea4be6aecc` | 66 | Persistence logging, guarded history identity, sequence import and Lottie ordering remain open for Splice Motion. |
| AniCraft | `1f25f54f58ff4d52f0fd9cf344f568f0fb829234` | 2 | Legacy affine compatibility work must appear under Splice Motion. The generated-review routing defect is fixed in this PR; compositor coverage remains open. |
| CapCraft Android | `31b4109dbee216612c5416eb400532e4d01a8a16` | 0 | No new work. The opt-in AGPL boundary is unchanged. |
| CraftLibs | `1af0b251c513ef887a71c1222675d8b6187545a7` | 979 | Unreviewed shared media, text, timeline and UI work remains isolated. No blanket import. |
| CraftFonts | `435d4e174cef1a0f179d177d1e4be03e2889587b` | 2 | New CJK font assets remain unreviewed and unported pending licence review. |
| CraftI18n | `b31b587b9b7635a628380fce75aae176d4bb8a49` | 36 | New dictionaries/catalogues remain unreviewed and unported. |

The open ranges contain 13,975 studio records and 8,091 shared records. There
are 1,573 newly examined records: 26 recovery, 73 import/export, 62 playback or
timing, 46 editing, 20 interaction/accessibility, and 327 general records in
the generated studio set, plus the two AniCraft records omitted by the old
router. Counts include overlapping and unclassified history and are not a
claim that the work shipped.

## Releases and Forge integration

- SoundCraft added `v0.21.0-nightly.20261216.49727291436.1.g66cc5b7b3a7c`.
- EffectCraft added `v0.26.0-nightly.20261216.49697810287.1.g40a9e70bf3cf`.
- FilmCraft added tag `v0.21.1-nightly.20261216.49707008711.1.g62e43e92dacf`; no matching GitHub release was present during this review.
- #149 is merged and all 34 checks pass. It does not block Folio, Cadence or Splice.
- #154 is open, mergeable and all 34 checks pass. #158 remains stacked on it.
- #156 must keep the `renderWav` API consumed by #154's Cadence-to-Splice handoff. A compatibility fix is part of the current update.
- #154/#158 and #157 overlap in project persistence and editor UI. A combined production run remains required before those branches are integrated.

## Remaining open work

No review cursor advances in this run. Source ranges remain open until each
contiguous change has implementation evidence or an explicit disposition.
Highest-priority remaining work includes combined Splice Motion/version/relink
testing, EffectCraft persistence/history guards, AniCraft affine compatibility,
FilmCraft proxy/frame-clock coverage, Cadence selection and gesture semantics,
and the general/unclassified queue. Shared sources and all new font or
dictionary assets remain isolated until their individual licence review.
