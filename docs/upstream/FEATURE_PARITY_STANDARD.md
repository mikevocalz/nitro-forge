# Upstream feature parity — independent acceptance gate

## Non-negotiable distinction

The ArtCraft observer answers **what changed upstream**. The parity ledger answers
**whether Nitro Forge actually delivers each relevant capability**. A changed
observed SHA, a reviewed commit range, a green sync workflow, a release tag, or
a merged source-sync PR MUST NOT change feature-parity status.

The two ledgers are deliberately independent:

| Ledger | Source of truth | What completion means |
| --- | --- | --- |
| Synchronization | `upstream.candidates.json` and `tooling/upstream/review.json` | Observed source heads and contiguous commit ranges have been reviewed |
| Feature parity | `tooling/upstream/feature-parity.json` | Every applicable upstream capability has a disposition, implementation evidence, and passing tests |

## Required lifecycle for every source and Forge target

1. **Inventory:** inspect the full source diff, reachable merged PRs, release notes and user-visible workflows. Record each distinct capability, not merely commit titles.
2. **Map:** link each capability to the owning Forge app, package, engine operation, shared control or explicit non-goal. Do not map by name alone.
3. **Disposition:** mark each item `required`, `not-applicable`, `deferred` or `blocked`, with a reason for every non-required item.
4. **Implement:** required features move through `not-started`, `in-progress`, `implemented`. A placeholder, disabled control, mock response or TODO is not implemented.
5. **Verify:** attach automated test names/results and user-workflow evidence. Tests must exercise real engine behavior, undo/redo, save/reopen and relevant import/export where applicable.
6. **Accept:** only a complete inventory with every required feature implemented and passing may be marked `verified`. Deferred or blocked items prevent full parity; they remain visible and are never silently waived.

## What counts as evidence

- Exact upstream commit SHA and source file/PR references.
- Forge package/engine/control path and the corresponding typed operation.
- Tests that execute real behavior, including negative/error paths and regression coverage.
- Platform evidence for each supported target: iOS, Android, web/WASM, macOS, Windows, visionOS, Quest and PICO where applicable. Unsupported targets must be explicitly recorded, not implied passing.
- License, NOTICE, asset and transitive-dependency review before source is admitted.

## Architecture constraints

- Keep ArtCraft upstream and Nitro Forge independently maintained; never overwrite Forge-specific design or engine contracts.
- NYC-Tron UI owns reusable general UI primitives. Forge consumes its pinned public APIs; Forge-specific editor controls stay in `@nitro-forge/editor-controls`.
- Rust Ignition engines remain the single source of truth for document state, commands, undo/redo and snapshots.
- Zustand is the shared UI state store. Do not introduce React `useState`.
- Never copy third-party source without exact SHA, file-level license review and NOTICE/provenance updates. CapCraft remains isolated behind its AGPL review gate.
- A sync PR and a feature implementation PR may be separate. A sync PR must never claim feature parity.

## Release gates

A Forge app is eligible for a parity-complete release only when:
- upstream synchronization is reviewed through the selected contiguous commit;
- inventory is complete for all applicable upstream capabilities;
- all required features are implemented and tested;
- no required feature remains deferred, blocked or failing;
- required platform, format, security and license evidence is attached;
- the independent reviewer confirms the ledger matches the actual diff and app.

The CI check validates the ledger's structure and prevents a source from being labelled verified with missing evidence. It does not pretend to execute device/browser tests; those results must be produced by the owning test jobs and recorded in the ledger.

## Initial state

All 28 currently tracked upstream routes are seeded as `not-assessed`. This is intentional:
zero inventory entries mean **not yet assessed**, never zero gaps or 100% parity.
