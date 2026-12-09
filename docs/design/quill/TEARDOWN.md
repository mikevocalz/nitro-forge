# Quill iPad reference teardown

2026-12-09. Lane S1+S2 of the Quill iPad-first redesign.

This file records how each reference app arranges its iPad chrome, so Quill's floating groups can be
judged against real working structure. It does not propose Quill layouts. Word for iPad appears for
feature coverage only.

## How to read the citations

- **Captures** are cited as `CODE-NN`: the app code from the table below and the App Store iPad
  gallery slot. Each one has an entry in [`../reference-index.json`](../reference-index.json) under
  `quillCapture20261209.captures`, with id `<appStoreId>-ipad-NN`, source URL, sha256, pixel size and
  "cannot conclude from a still" notes. The images themselves stay in the private capture directory.
- **Handbook and press pages** are cited as `[Hn]` and listed under [Sources](#sources).
- Every capture is an official App Store iPad gallery image. None is a hands-on capture. Gestures,
  Pencil hover, squeeze, double-tap, barrel roll, animation, auto-hide and panel open and close
  behaviour cannot be read from any of them. Where this file states a behaviour, the citation is a
  handbook page, not a still.
- Most galleries are marketing composites: a device frame, a headline and sometimes panels enlarged or
  pulled outside the frame. Panel sizes below are rough fractions of the screen inside the frame.

| Code | App (maker) | App Store id | Listing version | iPad images |
| --- | --- | --- | --- | --- |
| AF | Affinity by Canva (Canva) | 6751323445 | 3.3.3 | 7 |
| PC | Procreate (Savage Interactive) | 425073498 | 5.4.15 | 10 |
| PD | Procreate Dreams (Savage Interactive) | 1595520602 | 2.1.3 | 9 |
| SB | Sketchbook (Sketchbook, Inc.) | 883738213 | 6.3.3 | 6 |
| CO | Concepts (TopHatch) | 560586497 | 6.38 | 10 |
| IP | Inkpad - Graphic Design (Envoza) | 1057007769 | 3.6.0 | 10 |
| IL | Inkpad Libre (Benjamin Burton) | 1522113334 | 2.1 | 6 |
| MU | Mockup - UI/UX Design (Apprime Studio) | 1527554407 | 4.6.3 | 10 |
| PS | Adobe Photoshop | 1457771281 | 7.8.2 | 10 |
| AI | Adobe Illustrator | 1018784575 | 3.0.10 | 10 |
| FR | Adobe Fresco | 1458660369 | 8.2.1 | 9 |
| LR | Adobe Lightroom for iPad | 804177739 | 12.0.11 | 9 |
| PR | Adobe Premiere | 6742757464 | 26.25.0 | 8 |
| EX | Adobe Express | 1051937863 | 31.3.0 | 10 |
| AC | Acrobat Reader | 469337564 | 26.11.00 | 10 |
| PX | Photoshop Express | 331975235 | 26.47.1 | 9 |
| SC | Adobe Scan | 1199564834 | 26.11.09 | 10 |
| CA | Adobe Capture | 1040200189 | 9.1.3 | 10 |
| XD | Adobe XD | 1146597773 | 50.3 | 4 |
| BE | Behance | 489667151 | 26.1201.215 | 5 |
| DE | Adobe Digital Editions | 952977781 | 4.5.11.2 | 4 |
| CN | Adobe Connect | 1533425942 | 4.6 | 10 |
| SG | Adobe Acrobat Sign | 481082197 | 3.33.7 | 5 |
| AA | Adobe Account Access | 1514571935 | 2.4 | 4 |
| LM | Adobe Learning Manager | 1029822614 | 4.2.8 | 5 |
| PT | Adobe Presenter | 517955602 | 1.2.2 | 5 |
| DL | DPS Learn | 436199090 | v32.6 | 2 |
| SO | Adobe Scout | 562450748 | 1.0.5 | 2 |
| SU | Adobe Summit EMEA 2019 | 1100803049 | 4.0.3 | 3 |
| WD | Microsoft Word (Microsoft) | 586447913 | 2.117 | 7 |

The listing version is the version on the App Store on 2026-12-09. No gallery states the build it was
captured from.

## Rulers and guides

The owner's instruction for this redesign is that WordCraft's horizontal ruler and vertical side ruler
stay visible. None of the reference apps keeps a measuring ruler on screen by default in its gallery.
The table records how each one brings rulers, grids or guides back when the user asks, because that is
the part Quill can learn from while keeping its own rulers on.

| App | Default in gallery | How it comes back on demand | Source |
| --- | --- | --- | --- |
| Affinity (v3) | No rulers in any of 7 captures. AF-03 shows only a page-edge line and a header rule. | View settings sit inside the three-dot menu (snapping, margins and guides, grids). The reviewer notes it takes a menu inside a menu. In the V2 iPad help, guides show from the Toggle Preview Mode menu and appear automatically when one is dragged out of a ruler. | AF-03, [H10], [H11] (V2) |
| Procreate | No guide in 10 captures. | Actions (wrench) > Canvas > Drawing Guide switch, or Layer Options > Drawing Assist. QuickMenu buttons can be set to "2D Guide Visibility" and similar toggles. | [H14], [H15], [H17] |
| Procreate Dreams | A time ruler is always on the timeline (PD-01, PD-03, PD-06 to PD-08). No canvas ruler. | Canvas snapping comes from holding a second finger while moving content. No visible stage guide is described. | [H20], [H21] |
| Sketchbook | Ruler and perspective icons sit in the top toolbar (SB-01, SB-03). | Tap the ruler or perspective icon in the toolbar; tap again to dismiss. Perspective lines can be hidden while the guide stays active. | SB-05, [H22], [H25], [H26] |
| Concepts | A grid fills the canvas in several captures (CO-02, CO-07). Zoom and angle readouts stay in the status bar. | The Precision toggle in the status bar opens a panel with Grid, Snap, Measure and Guide checkboxes. A multi-finger tap can be set to toggle the shape guide. | CO-07, [H28], [H29], [H30] |
| Inkpad | No grid drawn in 10 captures. | Settings (gear) > Snapping popover holds grid, grid spacing, grid type and dynamic guides. | IP-02, [H32] |
| Mockup | Dot grid inside device frames in most captures. | Pencil Pro squeeze opens a canvas menu that adds columns and rows. Layout guides with custom rows and columns came in 4.1. | MU-01, [H37], [H40] |
| Photoshop | No rulers in 10 captures. | The 2019 launch post (search excerpt only) puts toggles for rulers, grids and guides in Document properties. The current help pages read do not restate it. | [H45] |
| Illustrator | No rulers in 10 captures. | The Precision item in the right taskbar has checkboxes for Rulers, Guides, Snap to grid and Smart guides. Dragging from a ruler creates a guide; selecting a guide shows an on-canvas widget to move, copy or delete it. | AI-02, [H46], [H47] |
| Fresco | Grid icon in the right column (FR-03, FR-05, FR-07), no grid shown. | Grids and the ruler live in the Precision panel, under Drawing aids. A community thread records users struggling to find the ruler after it moved there. | [H50], [H51], [H52] |
| Lightroom | Guides appear only in Geometry > Guided Upright (LR-09). | Mode-bound: the guides exist only inside that tool. | LR-09 |
| Word for iPad | No ruler in 7 captures. | 2014 coverage lists a Ruler on/off command in the View ribbon. Current Microsoft pages read do not mention a ruler. | [H58], [H59] |

## Affinity by Canva (iPad, v3)

Primary reference. Seven captures, all landscape device composites; AF-07 is a mixed image that
places Canva's web editor beside the iPad.

- **Persistent.** Four floating, inset pieces with no full-width bar: a top-left capsule with the
  studio switcher (Sketch, Vector, Pixel, Layout, Canva AI), an overflow button and a menu button; a
  small top-right capsule with two view icons; a left vertical tool rail; and a right vertical rail of
  panel icons (AF-01 to AF-06). A round touch control sits at the lower left (AF-01, AF-03). Press
  describes it as a touch-based circular UI for keyboard shortcuts [H2]; the maker blog calls the
  shortcut tools Quick Actions and the Command Controller [H4].
- **Contextual.** A column of tool options opens beside the left rail for the active tool: brush
  preview, colour wells, size and opacity sliders (AF-02, AF-04). In Layout, selecting a text frame
  brings up a full-width bar along the bottom edge with font, weight, size stepper, bold, italic,
  underline, colour, paragraph, alignment, lists and indents (AF-03). The menu button opens a File,
  Edit, Document, Select, View strip under the top capsule (AF-07).
- **Where tools live.** Left rail for tools, right rail for panels. Studios change the tool set from
  the top-left switcher (AF-01 to AF-05; [H10]).
- **How panels open.** From the right rail icons. Panels float inset from the rail, carry a grab
  handle, a title and a pin icon, and show no close box (Stroke AF-01, Layers AF-05, Pages AF-03,
  Brushes AF-04, AI Actions AF-06). Two can be open at once, one on each side (AF-02). A user review
  says windows can be resized and pinned [H6]; a reviewer shows panels moving and snapping into place
  and dragging the Character panel into a sidebar [H10]. Open and close motion cannot be seen in a
  still.
- **Selection drives chrome.** Yes. AF-03 is the clearest case: the text bar shows the selected
  frame's font and size. AF-05 and AF-06 show selection bounds on canvas and the matching layer
  highlighted in the panel.
- **Rulers.** See the table above. No rulers in any capture; view aids sit two menus deep [H10].
- **Takes:** panels open from an icon rail, float inset with a grab handle and pin and no title-bar
  close box, and a text bar appears only while a text frame is selected (AF-01, AF-03, AF-05).
- **Refuses:** the labelled studio switcher reads as a row of tabs, and the Layout text bar runs the
  full screen width with a font-name field, which Quill's kill list rejects as permanent chrome
  (AF-03).

## Procreate

Ten landscape device composites.

- **Persistent.** One thin bar across the top edge, about 3% of the screen: Gallery and four edit
  icons on the left (Actions, Adjustments, Selection, Transform), and brush, smudge, eraser, layers
  and the colour dot on the right. A short slider sidebar sits on the left edge with size, opacity,
  modify and undo/redo (PC-01, PC-07 to PC-10; [H12]). The sidebar can move to the right edge and slide
  up and down [H12]. A four-finger tap hides all of it [H12], [H13].
- **Contextual.** Adjustments add a mode strip under the top bar and a floating slider bar at the
  bottom (PC-09). Page Assist shows a floating page filmstrip at the bottom (PC-10).
- **Where tools live.** Top bar, split by job: editing on the left, painting on the right [H12].
- **How panels open.** Brushes and Layers open as popovers with an arrow pointing at their top-bar icon
  (PC-02, PC-08). Colors and Palettes float with a grab handle and a small round close button
  (PC-01, PC-05, PC-07). Brush Studio takes the whole screen with Cancel and a check mark (PC-06).
- **Selection drives chrome.** Layer multi-select opens a context menu that acts on the selection
  (PC-08). Mode, not selection, drives the adjustment bar (PC-09).
- **Rulers.** Off by default; turned on from Actions > Canvas > Drawing Guide, and QuickMenu can hold
  guide-visibility toggles [H14], [H15], [H17].
- **Takes:** popovers anchored to the icon that opened them, and a bottom filmstrip for pages that
  appears only when page mode is on (PC-02, PC-10, [H15]).
- **Refuses:** the top bar is a full-width strip, and Colors and Palettes carry a close button,
  both on Quill's kill list (PC-01, PC-05).

## Procreate Dreams

Nine landscape device composites. Two chrome sets.

- **Persistent.** In timeline mode the stage takes the top 70% and a docked timeline the bottom 30%,
  with Theater, play and a plus button in its header (PD-01, PD-03, PD-06 to PD-08). In drawing mode a
  top bar holds a Flipbook or Drawing pill, text menus (Settings, Filters, Select, Transform) and the
  painting tools on the right (PD-02, PD-05, PD-09).
- **Contextual.** Compose, Perform and Keyframe are entered by tapping the mode name at the bottom of
  the interface; the playhead changes shape per mode [H20]. A selected element gets handles and a
  "..." button on the stage and its track turns red (PD-03, PD-07). Context menus anchor to clips
  (PD-04). Select mode adds a floating selection toolbar at the bottom (PD-09).
- **Where tools live.** Drawing tools in the top bar in drawing mode; timeline tools in the timeline
  header.
- **How panels open.** Brushes open as a popover from the brush icon (PD-05). The frame strip floats
  with a grab handle (PD-02). No close boxes are visible.
- **Selection drives chrome.** Yes: on-stage handles and overflow button, a red track outline, and an
  "Edit Flipbook" button that appears for the selected element (PD-03).
- **Rulers.** The time ruler is permanent in the timeline. Stage snapping comes from a second finger
  [H20], [H21].
- **Takes:** mode changes shown by the tool itself (the playhead changes shape) instead of a tab row
  [H20], and a selection toolbar that appears only in Select mode (PD-09).
- **Refuses:** the docked full-width timeline with rounded top corners belongs to a time-based app
  and has no counterpart in a document editor (PD-01).

## Sketchbook

Six landscape composites. SB-01 is half marketing checklist.

- **Persistent.** A floating light toolbar at top centre, about 65% of the screen width and inset
  from the edges, with about 17 icons including ruler, symmetry, perspective and text (SB-01, SB-03
  to SB-06; [H26]). A brush strip docks to one side edge and a layer strip with a colour puck to the
  other (SB-01, SB-04).
- **Contextual.** Choosing a tool stacks a dark secondary strip under the main toolbar; for symmetry
  it holds a close button, type icons, a Sections slider and a lock (SB-05; [H26]).
- **Where tools live.** The top toolbar. Corner double-taps run Undo, Redo, Fit to View and Clear
  Layer [H24]. A marking menu reaches tools without showing the interface [H24].
- **How panels open.** The brush library docks beside the brush strip (SB-02, SB-06).
- **Selection drives chrome.** Tool mode does (SB-05). Object selection is not shown.
- **Rulers.** Ruler, curved ruler and ellipse are toolbar toggles; tap the icon again to dismiss
  [H22]. Perspective lines can be hidden while the guide stays active [H25].
- **Hiding.** Auto Hide UI hides chrome while drawing and restores it after 0.4 to 2 seconds on
  mobile [H23].
- **Takes:** a second strip that appears under the toolbar only while a tool is active, with its own
  close (SB-05, [H26]).
- **Refuses:** docked brush and layer strips on both edges frame the canvas like sidebars (SB-01,
  SB-04).

## Concepts

Ten landscape composites. CO-04 to CO-06, CO-08 and CO-10 enlarge panels or place them outside the
device frame, so their on-screen size cannot be measured.

- **Persistent.** Small floating capsules along the top: gallery, document title, a capsule for
  grid, layers and shapes, a zoom and rotation readout, and import, export and settings (CO-02,
  CO-03, CO-07 to CO-10). Brushes live in a floating vertical rail on the left (CO-02, CO-03) or a
  radial tool wheel (CO-09, CO-10). The wheel turns into a bar when dragged to a screen edge [H28].
- **Contextual.** When a shape is selected the top readout switches from zoom to width and height and
  the shape shows its dimensions (CO-07). A selection toolbar replaces the top capsules when objects
  are selected (CO-06). The colour picker fans out from the wheel (CO-09).
- **Where tools live.** Wheel or side bar, user's choice [H28], [H30].
- **How panels open.** Precision opens at the bottom left with no title bar (CO-07). Library,
  Brushes, Export and Workspace open as rounded cards with a close button and tabs (CO-04, CO-05,
  CO-10). Panels can be dragged anywhere; a compact mode turns labels into icons; a hidden mode
  leaves only the Concepts icon, which brings everything back [H28].
- **Selection drives chrome.** Yes: readout and top toolbar change with the selection (CO-06,
  CO-07).
- **Rulers.** Precision toggle in the status bar opens Grid, Snap, Measure and Guide checkboxes
  [H29]. Measurements are live labels on strokes [H29], drawn on the canvas in CO-04 and CO-07.
- **Takes:** a status readout that changes meaning with the selection (zoom becomes W and H), and a
  hidden mode that keeps one button to restore the interface (CO-07, [H28]).
- **Refuses:** the cards carry a close button and in-panel tabs (CO-04, CO-10).

## Inkpad

Inkpad - Graphic Design (Envoza): ten composites. Inkpad Libre: six straight screen captures with no
captions. The original Inkpad source is at [H35].

- **Persistent (Envoza).** Small translucent pills over a full-bleed canvas: Gallery at top left, a
  title pill with the zoom level at top centre, settings and share at top right, a narrow floating
  tool rail on the left, Edit, Arrange and Path at bottom left, undo and redo at bottom centre, and
  style, fill and Layers at bottom right (IP-01 to IP-09).
- **Persistent (Libre).** The older form of the same model: docked top and bottom bars and a tool
  palette inset on the left (IL-01, IL-02, IL-04 to IL-06).
- **Contextual.** Choosing the rotate tool shows a rotation panel and pivot; a second finger
  constrains to 45 degrees; the readout takes a typed angle [H34]. Libre shows anchor and handle
  editing on a selected path (IL-02, IL-05).
- **Where tools live.** The narrow left rail [H34], IP-01.
- **How panels open.** Every panel in the Envoza build is a popover anchored to the pill that opened
  it, with no close box: Snapping (IP-02), Arrange (IP-03), Layers (IP-06), Font (IP-07), Fill
  (IP-08). Export is the exception, a full-screen mode with a docked list (IP-10).
- **Selection drives chrome.** Partly: the fill swatch shows the current fill (IP-04, IP-08).
- **Rulers.** Grid and dynamic guides sit in the settings popover (IP-02; [H32], [H33]).
- **Takes:** text settings (font list, weight, size slider, alignment) in one small popover anchored
  to a bottom pill, with no title-bar close (IP-07). How it dismisses is not visible.
- **Refuses:** Libre's docked top and bottom bars, which the Envoza build itself dropped
  (IL-01 compared with IP-01).

## Mockup

Ten captures. MU-02 is a collage of cropped cards. MU-10 shows the Mac and iPhone builds, not iPad,
and is not used here.

- **Persistent.** A top row of floating capsules: library, title, insert buttons (image, text, shapes,
  elements), pen toggle, undo and redo, and brush, play and share on the right. A floating drawing-tool
  strip and colour column on the left (MU-01, MU-03 to MU-07, MU-09).
- **Contextual.** Selected elements get purple handles and prototype link arrows (MU-01, MU-04,
  MU-07). Pencil Pro squeeze opens a canvas menu for columns, rows and canvas lock; squeeze can also
  change tool properties, select or undo [H37]. Hover previews tools before a mark and highlights
  objects under the Pencil [H37], [H38].
- **Where tools live.** Insert tools in the top capsules, drawing tools on the left strip.
- **How panels open.** The element and symbol library docks on the left (MU-01, MU-04, MU-05);
  Prototype and Export dock on the right with no close box (MU-07, MU-09). With both open the screen is
  three columns.
- **Selection drives chrome.** Yes: the Prototype inspector reflects the selected element (MU-07).
- **Rulers.** Dot grid inside frames by default; layout guides with custom rows and columns from 4.1;
  squeeze menu adds rows and columns [H37], [H40].
- **Takes:** a canvas menu bound to Pencil squeeze, and hover that previews the tool before it marks
  ([H37], [H38]). A still cannot show either.
- **Refuses:** left library plus right inspector docked at full height turns the canvas into a centre
  column (MU-01, MU-07).

## Adobe iPad apps

Adobe's developer page lists 33 entries; 22 are marked available on iPad and 21 of those are apps
with an iPad gallery (the 22nd is a bundle). All 21 were captured. Adobe Firefly: AI Generator,
Lightroom Photo Editor & Video, Adobe Life, Adobe Analytics dashboards, Adobe Advertising Cloud, Adobe
2027 Kickoff and Ultimate Success have no iPad gallery on their listings (iPhone or Mac only, or no
screenshots), so they have no iPad reference.

Photoshop, Illustrator and Fresco share one structure: a left toolbar, a right taskbar, a touch
shortcut, and tool options that float. That shared structure is the suite-cohesion lesson.

### Photoshop

- **Persistent.** Full-height left tool rail with colour chips (8 of 10 captures); right icon rail
  with layers, properties, adjustments and comments, plus a floating column of layer thumbnails
  (PS-01, PS-03). Help names the parts: header bar, toolbar, tool options, touch shortcut, taskbar
  [H42].
- **Contextual.** Tool options float beside the rail and can be dragged or docked under the toolbar
  [H42]; brush and smudge settings open as popovers on the active tool (PS-05, PS-06). Refine Edge
  hides both rails (PS-08).
- **Panels.** Dock on the right with a title and no close box: Properties (PS-03), Layers, Comments
  (PS-07).
- **Selection.** The properties panel names the selected layer (PS-03, PS-04). Help calls the UI
  context-aware, with tool options shown only when needed [H42].
- **Rulers.** Only the 2019 launch post mentions ruler, grid and guide toggles in Document properties [H45].
- **Takes:** the touch shortcut, a held circle that gives a primary and secondary modifier per tool
  [H43].
- **Refuses:** two full-height rails docked to both edges (PS-01).

### Illustrator

- **Persistent.** Full-height dark rails on both sides, no top bar in the captures (AI-03 to
  AI-10). Taskbar holds Layers, Properties, Precision and object actions [H46].
- **Contextual.** A floating pill bar under the selection: eight actions for an object, three for an
  artboard (AI-03, AI-06, AI-10; [H46], [H47]). Flyouts anchor to the right rail (AI-05).
- **Panels.** Dock on the right: Fonts with live previews (AI-03), Vectorize (AI-04), Precision
  (AI-02).
- **Rulers.** Rulers, Guides and grid checkboxes in the Precision panel; guides are dragged out of the ruler (AI-02; [H46], [H47]).
- **Takes:** a context bar under the selection whose action count follows what is selected
  (AI-06, AI-10).
- **Refuses:** the full-height rails on both edges (AI-03).

### Fresco

- **Persistent.** Thin top bar and a left tool rail docked edge to edge; a right icon column for
  layers, properties, grid and comments (FR-03, FR-05, FR-07). All nine are portrait composites with
  angled devices, several with little UI visible.
- **Contextual.** Tool options float beside the rail (FR-04). Pencil Pro squeeze gives recent
  brushes, colours, size and undo [H49].
- **Panels.** Colour popover with grab handle and close (FR-06).
- **Rulers.** Ruler and grids in Precision > Drawing aids [H50], [H51]; users report it is hard to
  find there [H52].
- **Takes:** the toolbar can move to the right edge for left-handed use [H49].
- **Refuses:** burying the ruler in a panel section, which the community thread shows users could not
  find [H52].

### Lightroom

- **Persistent.** Right edge only: a thin icon rail and an action row above the panel (LR-02 to
  LR-08). Seven of nine captures crop the app inside a frame with marketing badges.
- **Contextual.** Each tool (Edit, Remove, Masking, Healing, Geometry) docks its panel beside the rail
  and is committed with Done or abandoned with Cancel (LR-02, LR-03, LR-05, LR-06).
- **Rulers.** Guides exist only inside Geometry's guided upright (LR-09).
- **Takes:** modal tools with an explicit Done and Cancel.
- **Refuses:** nothing on the left, so all chrome sits on one side of a landscape screen (LR-02).

### Premiere

- **Persistent.** None visible. All eight captures are video frames with floating UI cards (PR-01 to
  PR-08).
- **Contextual.** Bottom sheets with a grab handle and a close button (Effects, Ease, Transitions), a
  timeline with a time ruler (PR-06), clip strips with trim handles (PR-01).
- **Takes:** nothing for layout; the gallery shows cards, not a workspace.
- **Refuses:** reconstructing a workspace from floating marketing cards.

### Express

- **Persistent.** A dark top bar across the full width and a labelled icon rail docked to the left
  edge (EX-01 to EX-10).
- **Contextual.** A properties panel docked between the rail and the canvas, about 20% of the width,
  whose contents follow the selection. The Text panel has font search, weight, size stepper, bold,
  italic, underline, alignment, lists, colour and layout presets (EX-02). Selected objects get a box
  with round corner and pill side handles (EX-01, EX-05).
- **Panels.** Title, back arrow and close button (EX-02, EX-05).
- **Takes:** the inventory of text controls that change with a text selection (EX-02), as a feature
  checklist.
- **Refuses:** a docked properties column with a title and close button, the opposite of a detached
  panel (EX-02).

### Acrobat Reader

- **Persistent.** Thin top bar with home or Done, undo, redo, reflow view, read aloud, search, share
  and more (AC-02 to AC-10, portrait composites).
- **Contextual.** A floating vertical tool rail inset from the left edge (select, comment, highlight,
  draw, text, sign). Picking the highlighter adds a colour swatch and eraser to the rail (AC-09). Edit
  mode shows a full-width formatting strip with a font picker (AC-10). A Text settings popover controls
  reading size and spacing in the reflow view (AC-08).
- **Comments.** Sticky-note pins and highlights on the page (AC-02, AC-09).
- **Takes:** a tool rail that grows the options of the active tool inline, and comment pins placed on
  the page (AC-09).
- **Refuses:** the full-width formatting strip in edit mode (AC-10).

### Photoshop Express, Scan, Capture, XD

- **Photoshop Express.** A labelled tab bar docked along the bottom with stacked option rows above it
  (PX-01 to PX-09). Portrait. Refuses: bottom tab bar as the main tool selector.
- **Adobe Scan.** A centred bottom row of ten labelled tools; each tool opens a focused screen with
  its own title bar and a check mark (SC-03 to SC-06). SC-06 shows a formatting strip attached above
  the software keyboard. SC-09 shows Acrobat chrome inside Scan's gallery. Takes: a focused tool
  screen with one commit button. Refuses: ten labelled tools in a row.
- **Adobe Capture.** Thin dark columns on both edges with a vertical text mode picker (CA-01 to
  CA-04); an older home-button iPad frame, so the chrome may be old. Refuses: text mode list as the
  main navigation.
- **Adobe XD.** A viewer with a bottom tab bar and a single-column document list (XD-01 to XD-04); the
  frame is an older home-button iPad. Takes: one centred column for a document list. Refuses: tab bar.

### Other Adobe iPad apps

These have no tools, so they add little to Quill's chrome. Recorded for completeness from the
observer notes.

| App | Chrome in gallery | Note |
| --- | --- | --- |
| Behance | Bottom tab bar; project viewer with floating corner buttons (BE-01 to BE-05) | Browsing app |
| Digital Editions | Top bar and bottom reading bar with position slider (DE-01 to DE-04) | Plain captures; no typography controls |
| Connect | Title bar, pod-type icon tabs, dark meeting bar at the bottom (CN-01 to CN-10) | Meeting app |
| Acrobat Sign | Split view for sending; modal sheet for signing (SG-01 to SG-04) | SG-05 shows a system widget |
| Account Access | Single-purpose screens with full-width buttons (AA-01 to AA-04) | No tools |
| Learning Manager | Top bar, overlay drawer on the left (LM-01 to LM-05) | Simulator captures |
| Presenter | Top bar, floating playbar, thumbnail overlay (PT-01 to PT-05) | 2015, 1024x768 images |
| DPS Learn | Nav bar, tab bar, cover grid (DL-01, DL-02) | Old iOS chrome |
| Scout | Grouped settings table (SO-01, SO-02) | Old iOS chrome |
| Summit EMEA 2019 | Hamburger bar and drawer (SU-01 to SU-03) | **iPhone screens upscaled into the iPad slot.** Not an iPad reference. |

## Microsoft Word for iPad (feature coverage only)

Word is listed so Quill covers the same document features. Its layout and chrome are not a source for
Quill, and no "takes" line is given for its interface.

Features visible in the iPad captures or stated on Microsoft support pages:

| Feature | Evidence |
| --- | --- |
| Threaded comments with mentions, replies and margin anchors | WD-06; adding and replying [H54] |
| Track changes, Display for Review, accept and reject from a review pane | WD-06 (Review commands); [H53], [H54] |
| Tables, table styles, insert and delete rows and columns, merge, shading | WD-04 |
| Styles: apply and view; custom styles not supported on iOS | [H53] |
| Character formatting, highlight, font colour, lists, indents | WD-02, WD-05 |
| Spelling suggestions on a misspelled word | WD-03 |
| Footnotes: view and add; endnotes not supported | [H53] |
| Table of contents: open yes, add or update no | [H53] |
| Ink: pens, highlighter, lasso, ink editing with an action pen; Pencil draws ink by default, which can be turned off | WD-05; [H55], [H56], [H57] |
| Co-author presence | WD-05, WD-06 |
| Columns, headers | WD-02 |

WD-01 is an angled render. WD-07 combines Mac, iPhone and iPad and is used only for the iPad device
in it. The Styles gallery visible in WD-07 belongs to the Mac build.

- **Takes (features only):** comments, track changes with accept and reject, tables, styles, footnotes,
  TOC and ink are the coverage list Quill should match through WordCraft commands.
- **Refuses:** all of Word's layout: the tab row, the command row under it, the docked Comments pane
  with a close button. None of it is a source for Quill.

## What these captures cannot show

- Any gesture, including the touch shortcuts in Affinity and Adobe apps and Procreate's four-finger
  tap. Only handbooks describe them.
- Pencil hover, squeeze, double-tap and barrel roll. Mockup, Procreate, Concepts, Fresco and
  Affinity document them [H0], [H16], [H30], [H37], [H49]; no still shows them working.
- Whether chrome auto-hides or how panels open and close.
- The device the screenshots were taken on. Every image except Presenter's is 2048x2732 or
  2064x2752 (or the landscape form), which is the App Store 13-inch upload slot. That proves the slot,
  not an 11-inch or 13-inch device. No 11-inch gallery exists to compare.
- The build version, because galleries carry over between releases.
- Whether panels were moved or enlarged for marketing. Concepts and Mockup clearly were.

## Sources

Fetched 2026-12-09 by the reference-capture lane. "V2" marks pages for an older Affinity release.

| Id | Page | Notes |
| --- | --- | --- |
| H0 | https://www.canva.com/newsroom/news/affinity-for-ipad/ | Canva launch post |
| H1 | https://www.affinity.studio/download | Affinity download page and FAQ |
| H2 | https://www.thurrott.com/mobile/ipados/343432/affinity-comes-to-ipad | Press hands-on |
| H3 | https://9to5mac.com/2026/11/02/affinity-for-ipad-all-in-one-design-app-now-available-free-for-individuals/ | Press |
| H4 | https://www.affinity.studio/blog/affinity-essentials-ipad-gestures-shortcuts-apple-pencil | Maker lesson outline |
| H5 | https://www.affinity.studio/ipad-app | NOT RUN: fetch timed out |
| H6 | https://apps.apple.com/us/app/affinity-by-canva/id6751323445 | Listing text and user reviews |
| H7 | https://help.affinity.studio/ | NOT RUN: fetch failed |
| H8 | https://affinity.help/ipad/ | Index lists only V1 and V2 iPad help |
| H9 | https://applescoop.org/story/affinity-ipad-free-canva-design-app-sketch-vector-photo-layout | Press |
| H10 | https://www.youtube.com/watch?v=moYUtnJmHvc | Reviewer walkthrough (not maker) |
| H11 | https://affinity.help/photo2ipad/en-US.lproj/pages/DesignAids/guides.html | V2 iPad help, guides |
| H12 | https://help.procreate.com/procreate/handbook/interface-gestures/interface | |
| H13 | https://help.procreate.com/procreate/handbook/interface-gestures/gestures | |
| H14 | https://help.procreate.com/procreate/handbook/guides/guide-create | |
| H15 | https://help.procreate.com/procreate/handbook/actions/actions-canvas | |
| H16 | https://help.procreate.com/procreate/handbook/interface-gestures/pencil | |
| H17 | https://help.procreate.com/procreate/handbook/interface-gestures/quickmenu | |
| H18 | https://help.procreate.com/procreate/handbook/guides/guides-drawing | NOT RUN: wrong URL, H14 is the right page |
| H19 | https://help.procreate.com/dreams/handbook/interface-and-gestures/interface | |
| H20 | https://help.procreate.com/dreams/handbook/interface-and-gestures/timeline | |
| H21 | https://help.procreate.com/dreams/handbook/interface-and-gestures/gestures | |
| H22 | https://help.sketchbook.com/docs/rulers-and-guides | Mobile section |
| H23 | https://help.sketchbook.com/docs/hiding-the-ui-while-you-draw | |
| H24 | https://help.sketchbook.com/docs/basic-ui-elements | |
| H25 | https://help.sketchbook.com/docs/perspective-guides | |
| H26 | https://help.sketchbook.com/docs/toolbars | |
| H27 | https://help.sketchbook.com/docs/customizing-your-ui | |
| H28 | https://concepts.app/en/manual/workspace | |
| H29 | https://concepts.app/en/manual/precision-tools | |
| H30 | https://concepts.app/en/manual/settings | |
| H31 | https://apps.apple.com/us/app/inkpad/id1057007769 | Listing text |
| H32 | https://inkpad.art/news/releases/inkpad-2-4/ | |
| H33 | https://inkpad.art/news/releases/inkpad-2-1/ | |
| H34 | https://inkpad.art/news/features/inkpad-rotate-tool/ | |
| H35 | https://github.com/sprang/Inkpad | Original source README |
| H36 | https://apps.apple.com/us/app/mockup-ui-ux-design/id1527554407 | Listing text |
| H37 | https://apprime.studio/2024/09/17/mockup-brings-apple-pencil-pro-and-full-ios-18-support-a-new-scribble-tool-select-objects-more/ | |
| H38 | https://apprime.studio/2023/07/21/mockup-3-4-6-incorporates-apple-pencil-hover-support-more-free-symbols-an-export-progress-bar-and-redesigned-selection-handles/ | Body partly unreadable; hover line from search excerpt |
| H39 | https://apprimestudio.notion.site/Mockup-User-Guide-e8233c2c50dd408f9f9e33037d0d6166?pvs=4 | Index only |
| H40 | https://apprime.studio/category/app-updates/ | |
| H41 | https://getmockup.app/ | |
| H42 | https://helpx.adobe.com/photoshop/ipad/get-started/overview-and-setup/workspace-ipad.html | |
| H43 | https://helpx.adobe.com/photoshop/ipad/get-started/shortcuts-and-gestures/touch-gesture-shortcuts-ipad.html | |
| H44 | https://helpx.adobe.com/photoshop/ipad/get-started/overview-and-setup/app-settings-ipad.html | |
| H45 | https://blog.adobe.com/en/publish/2019/11/04/creativity-is-everywhere-now-photoshop-is-too-begin-the-journey-of-photoshop-reimagined-for-the-ipad | 2019, old |
| H46 | https://helpx.adobe.com/illustrator/ipad/get-started/overview-and-setup/workspace-on-iPad.html | |
| H47 | https://helpx.adobe.com/ee/illustrator/how-to/draw-and-align-vector-artwork.html | |
| H48 | https://helpx.adobe.com/illustrator/ipad/get-started/shortcuts-and-gestures/touch-shortcuts-gestures.html | |
| H49 | https://helpx.adobe.com/fresco/using/getting-started-with-user-interface.html | |
| H50 | https://helpx.adobe.com/fresco/using/grids-alignment.html | |
| H51 | https://helpx.adobe.com/fresco/using/ruler.html | |
| H52 | https://community.adobe.com/questions-646/wheres-the-ruler-1560847 | User thread |
| H53 | https://support.microsoft.com/en-us/word/what-s-new-in-word-on-mobile-platforms | Undated feature table |
| H54 | https://support.microsoft.com/en-us/word/track-changes-and-view-add-or-edit-comments | |
| H55 | https://support.microsoft.com/en-us/office/draw-and-write-with-ink-in-office | |
| H56 | https://support.microsoft.com/en-us/office/meet-the-new-pen-toolbox | |
| H57 | https://support.microsoft.com/en-us/office/turn-off-automatic-inking | |
| H58 | https://office-watch.com/2014/word-for-ipad-a-tour/ | 2014, old |
| H59 | https://www.iphonejd.com/iphone_jd/2014/04/review-microsoft-word-ipad.html | 2014, old |
