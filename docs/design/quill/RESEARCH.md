# Quill research: who writes on iPad, and the jobs Quill must make fast

2026-12-09. Lane S1+S2 of the Quill iPad-first redesign. Skill: `design:user-research` (the plugin
copy; no unscoped `user-research` skill is installed in this environment).

## Method and limits

This is desk research. No interviews, usability sessions or surveys were run, so every statement
about writers below is a working assumption to test, and each one says what it rests on.

Evidence used:

- 219 App Store iPad gallery images from 30 apps, indexed in
  [`../reference-index.json`](../reference-index.json) and read in [TEARDOWN.md](TEARDOWN.md).
  Capture codes such as `AF-03` and source ids such as `[H14]` are defined there.
- Maker handbooks and press, listed in TEARDOWN.md under Sources.
- Apple's iPad user guide on Pencil input:
  [A1] https://support.apple.com/guide/ipad/enter-text-with-scribble-ipad355ab2a7/ipados and
  [A2] https://support.apple.com/guide/ipad/draw-with-apple-pencil-ipadc55b6c7a/ipados.
- Microsoft's Word for iOS feature table [H53], for the features iPad writers already expect.

Not run: interviews, diary study, task timing. A five-to-eight person interview round is proposed at
the end.

## Who writes on iPad

Three working groups. They overlap; one person can be all three in a week.

| Group | What they do on iPad | What it rests on | Confidence |
| --- | --- | --- | --- |
| Keyboard writers | Draft long text with a Magic Keyboard or Smart Keyboard attached, often away from a desk | Thurrott's hands-on notes that Affinity keeps its touch layout even with a Magic Keyboard attached and wishes it would not [H2]; Mockup added iPadOS menu-bar key commands in 4.0 [H40] | Medium. Shows keyboard use is common enough for makers to design for it, not how many people do it |
| Pencil editors | Mark up, comment and revise with Apple Pencil; write short text by hand | Scribble converts handwriting in any text field, and Pencil gestures select, delete and insert text [A1]; Word for iPad ships a Draw tab, pens and an ink editor on tablets [H53], [H55], [H56] | Medium. Platform and Word support it; frequency unknown |
| Layout and long-form makers | Build multi-page documents with type, pages, masters and grids | Affinity's iPad Layout studio claims documents from brochures to 500-page books, with master pages and grids [H6], [H3]; Procreate added Page Assist for multi-page work (PC-10, [H15]) | Low to medium. Maker claims, not usage data |

What all three share, from the references: they work on a 13-inch or 11-inch screen held in either
orientation, switch between touch, Pencil and keyboard inside one session, and expect the document to
fill the screen. The apps closest to Quill's direction (Affinity, Procreate, Concepts, Inkpad) keep
resting chrome to thin rails, capsules or pills and open everything else on demand (TEARDOWN.md). The
exceptions are Mockup and Express, which dock full-height panels and narrow the canvas (MU-07, EX-02).

## The five jobs Quill must make fast

Each job lists what "fast" means, then what each reference app does for the equivalent job. Rulers
are covered in job 3 because the owner has asked that WordCraft's top and side rulers stay visible.

### 1. Write and revise text without chrome in the way

Fast means the page fills the screen, typing or Scribble goes straight into the document, and nothing
has to be dismissed before writing.

| Reference | Equivalent | Evidence |
| --- | --- | --- |
| Procreate | Four-finger tap hides the whole interface; tap again or the corner indicator to restore | [H12], [H13] |
| Sketchbook | Auto Hide UI hides chrome while drawing, back after 0.4 to 2 s | [H23] |
| Concepts | Hidden mode keeps only the Concepts button, which restores everything | [H28], CO-01 |
| Inkpad | Small translucent pills at the corners leave the canvas full-bleed | IP-01 to IP-09 |
| Affinity | Floating capsules and rails inset from the edges; no full-width top bar | AF-01 to AF-05 |
| iPadOS | Scribble works in any text field; scratch out to delete, touch and hold to insert | [A1] |

### 2. Format what is selected

Fast means one bar near the selection shows only the controls that apply to it (type for text, cell
controls for a table) and reflects the selection's current values.

| Reference | Equivalent | Evidence |
| --- | --- | --- |
| Affinity Layout | A text bar appears when a text frame is selected, showing that frame's font and size | AF-03 |
| Illustrator | A pill bar under the selection: eight actions for an object, three for an artboard | AI-06, AI-10; [H46] |
| Inkpad | Font popover (font list, weight, size slider, alignment) anchored to a bottom pill, with no close box | IP-07 |
| Concepts | The top readout switches from zoom to width and height when a shape is selected | CO-07 |
| Acrobat | The tool rail grows the active tool's options (highlighter adds colour and eraser) | AC-09 |
| Express | Docked Text panel with font search, weight, size, alignment, lists, colour | EX-02 (feature checklist only; the docked panel is refused) |

### 3. Shape the document: styles, outline, pages, page setup

Fast means structure panels open from an icon, stay out of the way when closed, and never cost the
page its rulers.

| Reference | Equivalent | Evidence |
| --- | --- | --- |
| Affinity | Pages panel with masters and sections floats from the right rail with a grab handle and pin | AF-03 |
| Procreate | Page Assist shows a page filmstrip at the bottom only while it is switched on | PC-10, [H15] |
| Concepts | Precision panel opens from the status bar and holds grid, snap, measure and guides | CO-07, [H29] |
| Illustrator | Precision item in the taskbar holds Rulers and Guides checkboxes; guides drag out of the ruler | AI-02, [H46] |
| Sketchbook | Ruler and guides toggle from one toolbar icon; tap again to dismiss | [H22] |
| Fresco | Ruler moved into Precision > Drawing aids; users could not find it | [H51], [H52] |

Rulers: no reference app keeps a ruler on screen by default, and the Fresco thread shows the cost of
burying one. Quill keeps WordCraft's horizontal ruler and side ruler visible, and no floating group
may sit over either. The references are still useful for how a guide is created (Illustrator: drag
from the ruler) and how a grid is turned on (Concepts: one checkbox).

### 4. Review: comment, track changes, accept and reject, mark up with Pencil

Fast means a comment is anchored to the text it is about, a tracked change offers accept and reject
next to the change, and ink goes on the page without a mode hunt.

| Reference | Equivalent | Evidence |
| --- | --- | --- |
| Acrobat | Sticky-note comment pins and highlights placed on the page | AC-02, AC-09 |
| Photoshop | Threaded comments with author, date and reply in a side panel | PS-07 |
| Procreate Dreams | Context menus anchored to the selected clip | PD-04 |
| Mockup | Pencil squeeze opens a canvas menu; hover previews the tool before it marks | [H37], [H38] |
| Word for iPad (coverage) | Threaded comments, track changes with accept and reject, ink with an action pen | WD-06; [H53], [H54], [H56] |

### 5. Insert and edit tables and objects

Fast means inserting a table is one step from the tool group, and once inside a table the contextual
bar shows row, column, merge and style controls and nothing else.

| Reference | Equivalent | Evidence |
| --- | --- | --- |
| Illustrator | Context bar contents change with what is selected | AI-06, AI-10 |
| Mockup | Squeeze menu adds columns and rows to a frame | [H37] |
| Inkpad | Arrange popover (forward, back) anchored to its pill | IP-03 |
| Concepts | Dimension labels on the selected shape | CO-07 |
| Word for iPad (coverage) | Contextual table commands: insert, delete, merge, shading, table styles | WD-04 |

## What these findings change for the designers

- Selection-driven chrome is the common pattern in the apps closest to Quill's direction (Affinity
  Layout, Illustrator, Concepts). Quill's contextual bar should follow WordCraft's selection state, as
  AF-03 follows the text frame.
- Every app that hides tools offers one fixed way back (Concepts' button, Procreate's corner
  indicator). Quill needs one too.
- Affinity's panels, Inkpad's popovers and Procreate's Brushes and Layers popovers show no
  title-bar close box (AF-01, IP-07, PC-02). How they dismiss cannot be seen in a still; confirm on
  a device before copying the behaviour.
- Rulers are the one place Quill departs from every reference, by the owner's instruction. Floating
  groups must be placed so they clear both WordCraft rulers.

## Interview plan (not run)

Recruit six people who wrote or edited a document longer than two pages on an iPad in the last month:
two with a keyboard attached, two who edit with Pencil, two who lay out multi-page documents. Use the
plugin's five-part guide (warm-up, context, deep dive, reaction, wrap-up). In the deep dive, ask each
person to show their last iPad document session and time the five jobs above in their current app.
In the reaction step, show Quill's floating chrome with the rulers visible and ask what they would
tap first to change a heading's style.
