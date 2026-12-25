# ArtCraft upstream source audit — 2026-12-23

## Purpose and interpretation

This report is a source-inventory and synchronization-cursor audit for Nitro Forge. It is **not** a claim that Nitro Forge has achieved any of the upstream projects' target-product parity scores.

Three different measures must stay distinct:

1. **ArtCraft target-product parity** — each upstream project’s own assessment against Photoshop, Word, Excel, PowerPoint, Acrobat, Premiere, Pro Tools, InDesign, After Effects, etc.
2. **Nitro Forge operation surface** — exported engine `OPS` registry entry counts in the current Forge TypeScript packages.
3. **Nitro Forge feature parity** — per-feature applicability mapping, implementation evidence and passing tests in `tooling/upstream/feature-parity.json`.

Only the third measure can make a Forge product parity-verified.

## Imported upstream feature catalogs

All 28 tracked source routes now have an initial feature inventory: 13 complete source-catalog snapshots and 15 partial, area-level or README scope inventories. All 28 Forge applicability inventories remain incomplete. Every imported record is deliberately `unclassified`, `not-assessed` for Forge implementation, and `not-assessed` for Forge tests until it is mapped and verified.

| Upstream source | Forge target | Imported records | Source catalog |
|---|---|---:|---|
| PhotoCraft | Prism | 712 unique menu command IDs | `crates/ui-egui/src/menu_catalog.rs` |
| WordCraft | Quill | 504 unique command IDs (529 catalog rows; repeated IDs retained as occurrence metadata) | `crates/engine/src/catalog.rs` |
| GridCraft | Tally | 296 unique command IDs (306 tuple rows) | `crates/engine/src/catalog.rs` |
| DeckCraft | Pitch | 191 feature checklist rows | `docs/parity-checklist.md` |
| PdfCraft | Folio | 870 feature records | `parity/acrobat-features.toml` |
| SoundCraft | Cadence | 512 menu leaves | `crates/engine/catalog/menus.txt` |
| DesignCraft | Design | 280 feature checklist rows | `docs/parity-checklist.md` |
| EffectCraft | Motion | 308 effect records | `docs/effects.md` |
| LightCraft | Photo | 588 feature/menu/shortcut rows | `docs/parity-checklist.md` |
| CADCraft | Draft | 491 AutoCAD menu leaves | `xtask/data/menu-catalog.txt` |
| ProCraft | Prism | 17 README scope features (incomplete seed) | `README.md` |
| AniCraft | Motion | 14 README scope features (incomplete seed) | `README.md` |
| TextureCraft | Scene | 10 README scope features (incomplete seed) | `README.md` |
| MaterialCraft | Scene | 10 README scope features (incomplete seed) | `README.md` |
| VectorCraft | Prism | 24 feature areas (area-level only) | `docs/target-app-parity.md` |
| FilmCraft | Splice | 94 codec/container/format records | `docs/codec-parity.md`, `docs/file-format-parity.md` |
| FigCraft | Design | 240 unique menu command IDs + 22 area assessments | `crates/engine/src/catalog.rs`, `docs/target-app-parity.md` |
| SolidCraft | Draft | 1,004 generated command records | `docs/features.md` |
| craft-libs | Shared | 163 documented libraries (278 crate manifests reported) | `README.md` |
| craft-fonts | Shared | 40 font families / 81 faces | `fonts/manifest.txt`, `fonts/latin-manifest.txt` |
| craft-i18n | Shared | 26 shared capabilities/app catalog records | `ROADMAP.md` |
| LightCraft Android | Photo | 5 README scope records | `README.md` |
| WordCraft Android | Quill | 5 README scope records | `README.md` |
| GridCraft Android | Tally | 4 README scope records | `README.md` |
| PdfCraft Android | Folio | 9 README scope records | `README.md` |
| FilmCraft Android | Splice | 6 README scope records | `README.md` |
| CapCraft Android | Splice (AGPL opt-in only) | 5 README scope records | `README.md` |
| LoopCraft | Cadence | 4 README scope records | `README.md` |
| **Total** | | **6,454** | |

The imported rows are a starting source inventory, not a completed Forge inventory. They still need applicability decisions, package/command mapping, test evidence, and platform evidence. N/A or cloud-only items must receive an explicit reason; they must not disappear.

## ArtCraft target-product context (not Forge parity)

| Upstream | Target | Reported feature breadth | Reported real-work readiness | Notes |
|---|---|---:|---:|---|
| PhotoCraft | Photoshop 2026 | ~79% estimated | ~45% estimated | 711/715 menu items live in the current checklist |
| WordCraft | Word 365 | ~85% estimated | ~63% estimated | 517/529 catalog entries have commands |
| GridCraft | Excel 365 | ~75% estimated | ~50% estimated | 282/296 commands in current checklist |
| DeckCraft | PowerPoint 365 | 84% measured checklist | ~55% estimated | 191 rows; P0 92%, P1 82%, P2 56% |
| PdfCraft | Acrobat Pro | ~67% weighted measured | ~50% estimated | Assessment reports 808 features, but current TOML has 870 |
| FilmCraft | Premiere Pro 2026 | ~86% estimated | ~56% estimated | 94 codec/container/format records imported; full workflow inventory still incomplete |
| SoundCraft | Pro Tools Ultimate | ~70% estimated | ~40% estimated | 481/512 menu leaves with engine + UI; 397/512 engine-only |
| VectorCraft | Illustrator | ~99% breadth estimated/measured in part | ~71% full readiness estimated | 816/816 menu items wired; 91/92 tools; 24 area-level records imported, not a detailed catalog |
| DesignCraft | InDesign 2026 | ~80% estimated | ~47% estimated | Current checklist has 280 rows; target assessment says 275 |
| EffectCraft | After Effects 2026 | ~91% estimated | ~45% estimated | Current generated effects catalog has 308; assessment says 306 |
| LightCraft | Lightroom Classic 15.5 / Lightroom 9.6 | ~77% estimated (83.9% current checklist weighted) | ~62% estimated | Target assessment says 546 in-scope rows; current checklist has 553 in-scope / 588 total |
| CADCraft | AutoCAD 2027 | ~50% measured-stale | ~38% estimated | Current checklist says 306/491; target assessment text also reports 298/491 and older 245/491 |

These are source-project statements and use different methodologies. They are not directly comparable and are not substituted for Nitro Forge scores.

## Nitro Forge operation surface (counts only)

The current exported `OPS` tables contain the following number of entries:

| Forge package | Exported OPS entries |
|---|---:|
| Prism | 83 |
| Quill | 84 |
| Tally | 80 |
| Pitch | 75 |
| Folio | 36 |
| Splice | 34 |
| Cadence | 59 |

An operation count does not prove that a target feature is present, complete, exposed in the editor UI, accessible, or working on every platform. It is retained only as a mapping aid.

## First app mapping: Folio

The first operation-map pass is in `tooling/upstream/folio-operation-map.json`:
- 31 PdfCraft feature IDs checked against Folio's 870-record source catalog.
- 28 candidate mappings to existing Folio operations and 3 explicit no-operation gaps.
- Candidate operations are validated against the actual `packages/folio/src/index.ts` OPS registry.
- Every mapping remains `verification: not-assessed`; a registered operation is not proof of full Acrobat behavior, UI availability, or cross-platform correctness.
- Clear initial gaps include incremental-save (no exposed incremental update operation) and cryptographic signature creation (the current signature listing operation is read-only).

This is a mapping seed. The next pass must inspect implementation and regression tests, then turn each candidate into verified behavior or a concrete missing-feature PR.

## Synchronization cursor audit

The stored review cursor in `tooling/upstream/review.json` is far behind the observed head in every one of the first ten primary product sources examined.

| Source | Commits ahead of stored review cursor |
|---|---:|
| PhotoCraft | 26,867 |
| WordCraft | 5,036 |
| GridCraft | 2,635 |
| DeckCraft | 1,571 |
| PdfCraft | 6,034 |
| FilmCraft | 4,824 |
| SoundCraft | 2,086 |
| VectorCraft | 26,460 |
| DesignCraft | 4,066 |
| EffectCraft | 3,284 |

Every compare response returned 300 changed-file entries, so the changed-file inventory was capped. Large commit ranges were also beyond the useful single-response review window. **No review cursor was advanced.** These sources require paginated, bounded commit intake and file-level review before they can be called synchronized. A successful observer workflow is not evidence that the entire range has been reviewed.

## Discrepancies discovered

- PdfCraft's target assessment says 808 features; its current TOML catalog has 870 feature records (479 shipped, 145 partial, 223 planned, 23 N/A).
- DesignCraft's target assessment refers to 275 checklist rows; the current checklist has 280.
- EffectCraft's target assessment says 306 effects; the current generated effects document has 308.
- WordCraft has 529 catalog rows but 504 unique command IDs; repeated IDs are retained as occurrence metadata.
- GridCraft has 306 tuple rows but 296 unique command IDs.

These discrepancies are recorded rather than silently normalized. Upstream docs and catalogs need reconciliation before percentages can be treated as fresh.

## Next work required

1. Expand the 15 partial/area/README scope inventories (including VectorCraft and FigCraft feature details, all Android controls, LoopCraft/AniCraft, shared library coverage and remaining source subprojects) into complete catalogs.
2. Reconcile every source's stale review cursor through bounded commit pages and inspect each changed file.
3. Map each imported source feature to a Forge package, operation, UI control, data model and supported platform.
4. Mark features `required`, `not-applicable`, `deferred` or `blocked` with reasons.
5. Implement missing required behavior in app-specific PRs; add real engine, UI, round-trip, regression and platform tests.
6. Only mark a Forge product `verified` after its inventory is complete and every required feature has passing evidence.

**Current result:** all 28 tracked source routes have initial inventories containing 6,454 records. 13 source catalogs are complete snapshots; 15 are partial/area/README scope inventories. All 28 Forge applicability inventories remain incomplete. All 6,454 records remain unclassified for Forge applicability and not-assessed for Forge implementation/tests; zero Forge feature-parity claims are made.
