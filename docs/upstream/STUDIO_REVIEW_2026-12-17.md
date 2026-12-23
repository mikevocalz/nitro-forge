# Folio, Cadence and Splice upstream review — 2026-12-17

This record distinguishes source examination from shipped Forge work. It does
not admit upstream source, change a licence decision, or advance any cursor in
`tooling/upstream/review.json`. The complete Git DAG was read from each cursor,
including direct commits, nested merges and merged pull requests. Generated
review data retained recovery, import/export, timing, editing, interaction and
general work; unclassified work was not discarded.

## Examined source heads

| Route | Current head | New since 2026-12-16 | Outcome |
| --- | --- | ---: | --- |
| PDFCraft | `52ee875f6d0b74ac129c209a325ef9abdd25c2b5` | 136 | Export-reopen validation and form-save isolation are applicable to Folio. Certificate signing, XFA and native print remain outside its current browser contract. |
| PDFCraft Android | `6873a87e0acecae61c0ac02422deb99e890abdf7` | 0 | No new native-control work. |
| SoundCraft | `76c0a0cfd2d4d60ca0cd232e9bc2808d8d13b0e1` | 122 | Safe clip healing, note selection and quantize work remain under review for Cadence. |
| LoopCraft | `b1bb7eccb2140e1a0b18c39abfd1e3aaf8df494d` | 135 | Stacked-note selection and quantization-length work remain under review for Cadence patterns. |
| FilmCraft | `0b5bcb0c69209a7e224a3752d76fe932ae82191e` | 298 | Guarded Delete shortcuts are applicable to Splice; AV1/VP9, proxy and codec work remains queued. |
| FilmCraft Android | `c41b58467edd28d098336286528159b24c5203b5` | 0 | No new native-control work. |
| EffectCraft | `4f9764be527c994bf0b3882f75f48facd6d0131d` | 130 | Saved-baseline rollback and preview scheduling remain under review for Splice Motion. |
| AniCraft | `51ffa0a8130a576b152d77d66215d5b150403fec` | 8 | Motion remains routed through Splice. Affine compatibility and compositor work remain open. |
| CapCraft Android | `31b4109dbee216612c5416eb400532e4d01a8a16` | 0 | The opt-in AGPL boundary is unchanged. |
| CraftLibs | `782b36abd95f728e16b28fbba967e5aebe168a1b` | 520 | Shared media, text and UI changes remain isolated pending individual review. |
| CraftFonts | `435d4e174cef1a0f179d177d1e4be03e2889587b` | 0 | No new font work. Existing assets remain isolated pending licence review. |
| CraftI18n | `b8387ff587855b18c9674844b58fac9e3310e6ae` | 2 | New localization work remains isolated pending review. |

The open ranges contain 14,804 studio records and 8,613 shared records. There
are 829 newly examined studio records: 43 initially classified as recovery,
105 import/export, 144 playback/timing, 65 editing, 21 interaction/accessibility
and 451 general records. Thirty of the apparent recovery records were ordinary
“change” titles caught by an unbounded `hang` match; this PR corrects that
classifier and tests both cases. Counts are review workload, not shipped work.

## Releases and Forge integration

- FilmCraft published `v0.21.1-nightly.20261217.49964665365.1.g7e11b76f2d68`.
- SoundCraft published `v0.21.0-nightly.20261217.49984515993.1.gab5ca5ded674`.
- EffectCraft published `v0.26.0-nightly.20261217.49955712304.1.g4f9764be527c`.
- AniCraft published `v0.3.0-nightly.20261217.49939700087.1.g1f25f54f58ff`.
- PR #149 remains merged with all 34 checks passing and no editor integration blocker.
- PRs #154–#159 have green production-web editor checks. Native dependency
  downloads, not editor behavior, account for the incomplete checks on #155,
  #156 and #158.
- #157 and #158 overlap in Splice persistence and shortcuts. Their revision and
  open-dialog guards must both survive integration before either is counted as shipped.

## Remaining open work

No review cursor advances in this run. Highest-priority work remains Folio
export/form integrity, combined Splice version/relink/offline persistence,
Cadence stacked-note and selection semantics, EffectCraft rollback identity,
AniCraft affine compatibility and the general/unclassified queue. Shared
sources and all assets remain isolated until their individual licence review.
