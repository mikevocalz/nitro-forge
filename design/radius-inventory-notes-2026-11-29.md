## Review notes (2026-11-29, written by hand)

This is the per-view inventory gate F8 asks for, done from source alone. Nothing
was rendered, captured or looked at on a device. Each row's role comes from the
first rule in `decideRole` that applies, and the Basis column names that rule. A
role is **firm** when it comes from nesting inside a rounded view, from a control,
or from a name (prop, holder, tag, role, testID or label). It is **inferred** when
it comes from the component's name, the surface it paints, or the bordered,
raised construction of a card. DIRECTION.md gives the outer and inner roles by
kind of view and the nesting rule ("a view inside an md view is sm or square").
It gives no rule for a view whose kind the source does not name, so those fall
back to nesting depth: the page root of a lab or harness is outer, and anything
else is inner.

### Fixed in this pass (straight md/sm token swaps, firm role)

| File:line | View | Was | Now | Why |
| --- | --- | --- | --- | --- |
| `packages/editor-controls/src/color/ColorPickerDialog.tsx:174` | the `role="dialog"` picker modal | `rounded-control` (sm) | `rounded-card` (md) | Dialogs are outer views. |
| `packages/editor-controls/src/layers/ArtboardNavigator.tsx:238` | artboard tile | `rounded-card` (md) | `rounded-control` (sm) | The tile sits in the `rounded-control` sunken well at line 260, and tiles are inner views. |

### Open questions (inferred roles, left unchanged)

1. `packages/studio-workspace/src/index.tsx:342`: the floating "Cancel move" container is bordered and raised, and uses `control`. Is it a toast or popover (md), or a control holder (sm)?
2. `packages/studio-workspace/src/index.tsx:351`: in canvas studios the status line floats over the canvas with a border and a shadow, and uses `control`. It reads as a toast (md). The 2026-11-23 inventory already raised this one.
3. `FillStrokeInspector.tsx:130` and `ShapeBuilder.tsx:74` (Prism), and `AudioPreview.tsx:47` and `RecordingTrack.tsx:78` (Audio Lab), all in `packages/editor-controls`: these component roots are bordered and raised on `rounded-control`. About 31 other editor-control roots built the same way use `rounded-card`. Whether an editor-control root is a card (md) or a section inside a panel (sm) depends on where the host places it, and the scan does not follow placement across files. In `apps/studio-preview` these roots sit on the square document stage.

4. Quill, added on master after 2026-11-29: the `RichTextRibbon` root (`packages/editor-controls/src/document/RichTextRibbon.tsx:92`, `rounded-control`), its host in `packages/studio-workspace/src/quill-format-toolbar.tsx:35` (`rounded-sm`, `workspaceScale.radius.control`), and the paper page in `packages/studio-workspace/src/text-editor.tsx:259` (`scale.radius.control`, painted `colors.paper`). The ribbon is bordered and raised like a card, and the page is the document frame, which DIRECTION.md keeps `rounded-md`. Should the page move to md, and is the ribbon a card (md) or a toolbar section (sm)?

Refreshed on 2026-12-23 against master 8748592: line numbers in questions 1 and 2 moved, and question 4 is new. The open count is now nine views.

### Other observations

- The Pitch slide frames (`stage.tsx:41`) and the Prism stage artboard (`stage.tsx:50`) have no radius. DIRECTION.md says "The artboard or document frame itself is a view and stays `rounded-md`". This is not counted as a mismatch, because a view with no radius is not a radius-setting view, but it needs a decision.
- In canvas studios the floating header (`index.tsx:266`) uses `control`. The 2026-11-23 inventory raised it, and this scan classifies it as fallback inner.
- `stage.tsx:101` (design studio, outside F8) is listed as an outer mismatch under "Not attributed". The unattributed packages hold 22 more role mismatches, mostly in editor controls that no studio entry reaches (79 files in `packages/editor-controls`). `--check` does not count either group.
- `node tooling/radius-inventory.mjs --check` exits 1 on the nine open views above. For that reason it is not wired into CI or `validate:v1`.
