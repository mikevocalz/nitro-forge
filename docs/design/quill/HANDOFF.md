# Quill floating chrome: handoff

The four chrome primitives Quill's iPad layout is built from, and the WordCraft host plumbing under
them. Direction A ("Tool column") places them; this file specifies the parts. Placement rules from
the direction (top-left tool column, right-edge panel rail, bottom-right history group) are repeated
only where a primitive has to support them.

Source: `packages/editor-controls/src/chrome/`, imported as
`@nitro-forge/editor-controls/chrome/<module>`. WordCraft plumbing: `packages/quill/embedding/`
(`wordcraft-config.ts`, `wordcraft-bridge.web.tsx`, `wordcraft-canvas.web.tsx`,
`wordcraft-canvas-layout.ts`, `wordcraft-selection.ts`).

## Shared rules

| Rule | Value | Where it is enforced |
| --- | --- | --- |
| Outer radius of a group or panel | 6 pt, `forgeRadius.md` | `FloatingGroup`, `DetachedPanel`; `tests/chrome.test.mjs` |
| Radius of controls inside | 4 pt (`rounded-control`) | NYC-Tron `ToolRail`, `ContextualToolbar`; `PanelRail` openers |
| `rounded-full` | Not used | `tests/chrome.test.mjs` |
| Edge | 1 pt `border-float-edge`, 3:1 or more on page and desk | `theme-contrast.test.ts` |
| Touch target | 44 pt minimum (`CHROME_TOUCH_TARGET`) | `ToolRail` (`min-h-11 min-w-11`), `PanelRail`, `ContextualToolbar` |
| Layer | Groups at `z.chrome` (20), panels at `z.panel` (60) | `FloatingGroup`, `DetachedPanel` |
| Colours | Theme classes only, no hex in components | `tests/chrome.test.mjs`, `check-no-hardcoded.mjs` |
| Rulers | Never covered | The host passes both ruler bands as `obstacles` to `ContextBar` and keeps groups at least `chrome.canvasInset` clear of them |

### Tokens added (2026-12-09)

In `packages/studio-workspace/src/tokens.ts`, generated into `theme.css` and `theme.native.css` by
`build-theme.mjs`, and mirrored in `packages/editor-controls/src/tokens.ts`:

| Token | CSS variable | Value | Use |
| --- | --- | --- | --- |
| `chrome.canvasInset` | `--chrome-canvas-inset` | 12 px (`space.inset`) | Gap between floating chrome and the canvas edge or a ruler |
| `chrome.groupPadding` | `--chrome-group-padding` | 4 px (`space.stack`) | Padding inside a group |
| `chrome.groupGap` | `--chrome-group-gap` | 4 px (`space.stack`) | Gap between controls in a group |
| `chrome.stackGap` | `--chrome-stack-gap` | 8 px (`space.element`) | Gap between stacked groups or panels |
| `chrome.notch` | `--chrome-notch` | 8 px (`space.element`) | Side of the contextual bar's notch |
| `chrome.anchorGap` | `--chrome-anchor-gap` | 4 px (`space.stack`) | Gap from the selection to the notch tip |
| `chrome.panelWidth` | `--chrome-panel-width` | 288 px | Default detached panel width |
| `chrome.panelMaxHeight` | `--chrome-panel-max-height` | 560 px | Panel height before its body scrolls |
| `color.floatEdge` | `--color-float-edge` | light `#6E7280`, dark `#8A8D99` | Edge of every floating group, panel and notch |

Mirrored without new values: `z.chrome`, `z.panel`, `duration.popover` (150 ms),
`duration.panelDock` (190 ms).

`color.floatEdge` exists because `controlBorder` reaches only 2.51:1 on WordCraft's light desk
gutter (`#D5D5D5`). The backdrops it is tested against (`floatEdgeBackdrops`) were sampled from the
pinned WordCraft canvas in Chrome on 2026-12-09: light page `#FFFFFF`, desk `#E6E6E6`, gutter
`#D5D5D5`; dark desk `#141414`, page `#FFFFFF`, or `#333333` in dark-page mode. Forge's own
`paper`, `base`, `deep` and `raised` are in the list too. The lowest pair is light `#6E7280` on
`#D5D5D5` at 3.27:1.

### Breakpoints

Sizes are in points, for the window the app gets. 13-inch is 1376 × 1032 landscape and 1032 × 1376
portrait. 11-inch is 1194 × 834 landscape and 834 × 1194 portrait. Split View and Stage Manager can
give a smaller window; use the window size, not the device.

| Window | Tool group | Panel rail and panels | Contextual bar |
| --- | --- | --- | --- |
| 13-inch landscape | Vertical, `edge="left"` | Rail at the right edge; panels open in a `DetachedPanelColumn` beside it at `chrome.panelWidth`; two can stand side by side | Anchored, centred or away from the Pencil hand |
| 13-inch portrait | Vertical | Rail right; one column of panels, stacked | Anchored |
| 11-inch landscape | Vertical | Rail right; panels stack in one column | Anchored |
| 11-inch portrait | Vertical | Rail right. An open panel must not hide the selection: the host scrolls the page so the caret stays clear of the panel, or lets the panel take the rail's place. `panelWidthFor(canvasWidth)` narrows the panel when the canvas is narrower than 288 + 2 × 12 | Anchored; flips below more often because WordCraft's canvas is taller |

The primitives do not switch layout themselves. The shell picks `edge`, the panel column and the
anchor bounds from the window size.

## FloatingGroup

A detached group of controls over the canvas.

**Layout.** It aligns its children on the cross axis, with a `chrome.groupPadding` inset and a
`chrome.groupGap` gap. `direction` is `row` or `column`. The host positions it (absolute offset or
a column of groups); the group never positions itself.

**API.** `label` (required accessible name), `direction`, `role` (`toolbar` for commands, `group`,
or `none` when a child carries the semantics), `enterFrom`, `stack` and `regionKey` (registers its
window rectangle so a tap on it never closes panels), `unstyled`.

**States.**

| State | Look |
| --- | --- |
| Resting | `bg-surface-raised`, 1 pt `border-float-edge`, `shadow-float-sm`, 6 pt radius |
| Entering | Fades in and slides `spacing.off5` (5 pt) from `enterFrom` over `duration.popover` |
| Unstyled | No surface, border, shadow or padding; layout, semantics and region stay |

**Accessibility.** `role="toolbar"` gets `aria-orientation` from `direction`. The label is announced
as the group's name.

**Edge cases.** A group with nothing in it still draws its surface, so hosts should not mount an
empty group. The region is removed when the group unmounts.

## ToolGroup

A narrow set of icon tools with one selected. It is NYC-Tron UI's `ToolRail` inside a
`FloatingGroup`: NYC-Tron owns reusable controls, so Forge does not redraw the rail.

**Layout.** `edge="left"` or `"right"` gives a column, `edge="bottom"` a row. Each tool is a
44 × 44 pt toggle with a 4 pt radius. The floating group supplies the 6 pt outer radius, the
`float-edge` border and the shadow. The rail's own surface and edge border are turned off with
`style`, so the floating edge is the only border.

**API.** `tools` (`{id, label, icon, shortcut?, disabled?, variants?}`), `selectedId`, `onSelect`,
`edge`, `label` (default "Tools"), `groupSelection`, `usableRegions`, `expanded`, `scope`,
`disabled`, `stack`.

**States.** Resting tools use `bg-surface-raised`; the selected tool uses `bg-primary` and
`text-on-primary`. Disabled tools are dimmed. Grouped tools show a corner mark and open a flyout of
variants on long press, on the arrow key away from the edge, or through a screen-reader action.
Focus shows a 2 pt `ring-focus`.

**Keyboard and assistive tech.** On web the rail is one Tab stop with arrow-key movement. VoiceOver
reads each tool as a toggle with its selected state.

**Edge cases.** NYC-Tron's `ToolRail` supports the left, right and bottom edges only. A horizontal
group at the top of the canvas would open flyouts upward, off screen. Direction A puts the tool
column on the left, so this does not block the build. A top edge would be an NYC-Tron change and a
new pin, not a Forge workaround.

## ContextBar

One bar whose contents follow the selection context.

**Content.** The host passes `context` (the output of `useSelectionContext()`: `text`, `table`,
`trackedChange`, `comment`, `ink` or `none`) and either:
- `contexts`: custom content per context, or
- `items` with `appliesTo` per item, which NYC-Tron's `ContextualToolbar` renders. Low-priority items
  move into "More" when the bar runs out of width.

With nothing for the current context, the bar is not rendered. Direction A's content per context:
text range: style, B/I/U, colour, link, comment. Table: row and column insert and delete, merge,
split. Tracked change: accept, reject, next. Comment: reply, resolve. Font name and size never
appear in the bar.

**Anchoring.** With `anchor={rect, bounds, obstacles?, hand?}` the bar floats beside the selection
(`placeAnchoredBar`):

| Rule | Behaviour |
| --- | --- |
| Side | Above the selection, offset by `chrome.anchorGap + chrome.notch / 2` |
| Flip | Below when the space above leaves `bounds` or covers an obstacle (both rulers, other groups, a heading above the selection) |
| Neither side clear | Takes the side with more room and is clamped inside `bounds` |
| Horizontal | Centred on the selection; with `hand="right"` the bar sits left of the selection, with `hand="left"` to the right, so the hand does not cover it |
| Clamp | Never leaves `bounds` horizontally |
| Notch | An 8 pt square turned 45°, half outside the bar, pointing at the selection centre and kept `chrome.notch + chrome.groupPadding` from the corners. Only its two outer sides carry the edge colour, so the border runs into the notch unbroken |
| First frame | Hidden (`opacity: 0`) until the bar has measured itself, so it never shows in the wrong place |

Rectangles are in the coordinate space of the bar's parent. For WordCraft use the caret from
`useWordCraftCanvas().caret`, converted with the `toHost` function `WordCraftCanvasFrame` hands its
children.

**Motion.** It enters from the side away from the selection (from below when it sits above) over
`duration.popover`, with 5 pt travel. A context change remounts the content and replays the
entrance. Reduce Motion shows it in place at once.

**Accessibility.** Native: `AccessibilityInfo.announceForAccessibility` speaks `announce[context]`
when the context changes. Web: the bar is an `aria-live="polite"` region. With custom content the
group is a `toolbar`; with `items` the toolbar semantics come from `ContextualToolbar`.

**Edge cases.**
- `items` without `onAction` throws, so a bar never renders dead controls.
- A selection that spans several lines anchors to the caret, the only selection rectangle the
  WordCraft API reports.
- When the anchor scrolls off the canvas, the bar is clamped to the nearest edge of `bounds`. The
  host should hide it when the caret is outside `bounds`.

## DetachedPanel, PanelRail, DetachedPanelColumn, DetachedPanelLayer

On-demand instrument panels (Type, Styles, Outline, Review, Page).

**Layout.** The panel is `chrome.panelWidth` wide by default and grows to `chrome.panelMaxHeight`,
after which its body scrolls. A small header label (12 pt semibold, `text-text-muted`) sits at
12 pt inset. There is no title bar and no close box. `DetachedPanelColumn` stacks open panels with
`chrome.stackGap` and passes touches through its empty space. `PanelRail` is the slim launcher at the
right edge: a column `FloatingGroup` of 44 pt openers.

**API.**
- `createPanelStack(initiallyOpen = [])`: a Zustand store. `toggle`, `show`, `close`, `dismissTop`,
  `dismissAll`, `dismissOutside(point)`, `setRegion(key, rect)`. Open panels are listed oldest first.
- `DetachedPanel({stack, id, label, width?, maxHeight?, enterFrom?, onDismiss?})`.
- `PanelRail({stack, panels: [{id, label, icon?, disabledReason?}], label?, edge?})`.
- `DetachedPanelLayer({stack, canvasDocuments?})` wraps the canvas and its chrome.
- `usePanelOpener(stack, id)`: for an opener that is not inside a registered group.

**States.**

| State | Behaviour |
| --- | --- |
| Collapsed (default) | Not rendered |
| Open | Rendered on `z.panel` with `shadow-float-md`; its window rectangle is registered |
| Several open | All stay open. The last one opened is on top and closes first on Escape |
| Opener, open | `bg-primary`, `aria-expanded=true` |
| Opener, disabled | Dimmed and still focusable; VoiceOver reads ", unavailable" and the reason as the hint |

**Dismissal.**

| Trigger | Result | Mechanism |
| --- | --- | --- |
| Opener pressed again | That panel closes (`reason: "opener"`) | `toggle` |
| Escape | Top panel closes | `DetachedPanelLayer` listens on the page and on each `canvasDocuments` entry (the WordCraft iframe document) |
| Tap on the canvas | All panels close (`"outside"`) | Native: the layer observes touches with `onStartShouldSetResponderCapture` and never claims them. Web: `pointerdown` on the page, tested against the registered regions. Any press inside the iframe document is outside |
| Tap on a panel, an opener, or any group given the same `stack` | Nothing closes | Registered regions |
| VoiceOver escape (two-finger Z) | That panel closes | `onAccessibilityEscape` |

`onDismiss(reason)` lets the host return focus to the opener.

**Motion.** Panels fade in and slide 8 pt from `enterFrom` (default `right`) over
`duration.panelDock`; Reduce Motion shows them at once. Closing is immediate in this version; an
exit animation would need deferred unmounting and is not built.

**Accessibility.** The panel is `role="dialog"`, `aria-modal=false`, and its accessible name is the
label. The label is a level-2 heading. Focus is not trapped: panels are non-modal instruments.

**Edge cases.**
- An opener outside any registered group must use `usePanelOpener`. Otherwise its own press counts
  as outside and closes the panel before toggling it open again.
- On an 11-inch portrait window the host must keep the selection visible (see Breakpoints).
- Duplicate panel ids on a rail, blank labels and blank disabled reasons throw.

## WordCraft host plumbing

The shell lane mounts these; the primitives do not depend on them.

- **Config seeding** (`seedWordCraftStorage`). It runs in `WordCraftBridgeProvider`'s first render,
  before the iframe exists, because WordCraft reads `localStorage['wordcraft/config.toml']` once at
  startup. Only top-level `ribbonCollapsed`, `quickAccessToolbar` and `showDiscord` lines change.
  With no stored config it writes a four-line partial config, which WordCraft 0.20.2 accepted in a
  browser on 2026-12-09: it applied all three settings and wrote back its full file. WordCraft's
  selection mini toolbar shows font name and size. Pass
  `seed={{...WORDCRAFT_HOST_SETTINGS, miniToolbar: false}}` to turn it off, as direction A requires.
- **Clipping** (`WordCraftCanvasFrame`, `frameClip`). The iframe grows by WordCraft's chrome insets
  and is offset so the title bar, tab strip, status bar and any side pane fall outside an
  `overflow: hidden` container. The canvas, including both rulers, fills the container, and the
  rulers stay interactive because they are part of the same iframe. The frame is shown whole on the
  start screen, in File, while a dialog is open, and before the first measurement. A container
  resize or rotation triggers `onLayout`, which recomputes the clip and asks WordCraft again.
- **Dialogs.** In WordCraft 0.20.2 `uiInspect().dialogs` stays empty while the Font, Paragraph,
  Insert table, Find, Page setup and Word count dialogs are on screen; only `focused` turns false.
  The bridge therefore records a dialog it opened through `run('ui.dialog', {name})` and forgets it
  once WordCraft reports focus again, or after 1.5 s if focus never left. A dialog WordCraft opens on
  its own, for example from a keyboard shortcut, is not detected and stays clipped. It is drawn in
  the middle of the frame, inside the canvas area, so it remains visible. An open WordCraft side pane
  (comments) is clipped away; Forge's Review panel replaces it.
- **Commands** (`useWordCraftCommand(id)`). `commands({search})` matches labels as well as ids, so
  the bridge keeps the exact id only. `edit.undo` and `edit.redo` follow `docInspect().canUndo` and
  `canRedo`, because `commands` reports both enabled with nothing to undo.
- **Selection context** (`useSelectionContext`). It is classified from `document.selection`,
  `document.paragraph`, `review.changes`, `view.state().draw.mode` and the availability of
  `table.insertRowBelow`. Priority: ink, tracked change, comment, table, text. `none` covers the
  start screen, File, an open dialog and no document. Offsets are UTF-8 bytes, and each inline object
  is one U+FFFC (3 bytes). A comment that spans paragraphs is not detected, because the API gives no
  range for it.
