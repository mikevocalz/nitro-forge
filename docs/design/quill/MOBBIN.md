# Quill Mobbin pass

2026-12-09. Status: **NOT RUN.**

Every Mobbin row in this file would be marked "iPhone, component only". Mobbin has no iPad filter, so
its results can inform a single component and never a Quill layout. iPad layout evidence lives in
[TEARDOWN.md](TEARDOWN.md) and [../reference-index.json](../reference-index.json).

## Why it did not run

Both Mobbin MCP tools refused the first call of this pass with a plan error. The exact text was:

```
Mobbin MCP requires a paid plan. Upgrade at https://mobbin.com/pricing?utm_source=claude-code&utm_medium=ai-assistant&utm_source_platform=mcp to continue.
```

| Tool | Platform | Query | Result |
| --- | --- | --- | --- |
| `search_screens` | ios | drawing app floating tool palette on canvas | Refused, paid plan required |
| `search_flows` | ios | notes app text formatting toolbar above keyboard | Refused, paid plan required |

No screen was described from memory and no row below has a source. The earlier Mobbin harvest in
`design/references/mobbin-studio-switch-ios.md` (run 2026-11-04 for the Prism persona switcher) is a
different task. Its rows are not copied here, because they were judged against a rotary persona
control and not against Quill's surfaces. Three of its rows touch Quill surfaces and are listed under
"Carry-over to re-check" so the re-run can confirm or drop them.

## Queries to run when access returns

Run each with `platform: ios`, then once with `platform: web` where noted. Keep `task_intent`
constant: "Component patterns for an iPad word processor: tool group, selection bar, detached panels,
document list, comments." Mark every row "iPhone, component only" (or "web, component only").

| Quill surface | Query | Extra query | What to judge |
| --- | --- | --- | --- |
| Tool group (write, select, ink, comment, table, insert) | vertical tool rail in a drawing app | floating tool palette in a notes app | Where the active tool shows its options; how many tools stay visible; whether options open beside the owning control |
| Contextual selection bar | text selection formatting bar in a notes app | selected shape action bar in a whiteboard app | Position relative to the selection; what it shows for text vs. a table cell vs. an object; how it avoids covering the selection and the keyboard |
| Detached panels (Type, Styles, Outline, Review, Page) | text style picker in a writing app | document outline navigator (also `web`) | Open and close affordance without a title bar or close box; stacking; how a panel stays tied to the control that opened it |
| Document list and start screen | document gallery in a writing app | new document from template (flow) | Sort and recency; template entry without an app grid; empty state |
| Comments and review | comment thread on selected text in a document app (also `web`) | accept or reject suggested edit | Anchor from text to thread; resolve; accept and reject placement next to the change |

## Carry-over to re-check

These rows come from `design/references/mobbin-studio-switch-ios.md`. They were TAKE verdicts for a
different control. Re-open each link before using it for Quill.

| Source row | App | Link | Possible Quill use | Status |
| --- | --- | --- | --- | --- |
| 1 | Obsidian (canvas) | https://mobbin.com/screens/f660ba6a-02b7-4f05-9103-2b13a84763dd | Chip bar anchored above the selection (contextual selection bar). iPhone, component only | Not re-checked |
| 5 | Freeform | https://mobbin.com/screens/7ebb47c9-24a6-4d7d-b8c4-3b7e72e097b9 | One bar whose contents swap to selection actions when something is selected (contextual selection bar). iPhone, component only | Not re-checked |
| 33 | Fabric | https://mobbin.com/screens/86f0c2db-75a5-4f85-9aa6-8801e774548c | Tool options in a popover attached to the active tool (tool group). iPhone, component only | Not re-checked |

## Refused in advance

These patterns are on the program's kill list, so a re-run should log them as refused if they come
back: tabbed command categories in a sheet or bar, a fixed font-name and size row at the top, a ruler
added by Quill as persistent chrome, panel title bars with close boxes, a bottom status strip.
WordCraft's own top and side rulers are outside this list: the owner asked for them to stay visible.
