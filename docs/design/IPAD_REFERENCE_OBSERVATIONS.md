# iPad reference observations

2026-11-07. Initial visual review of official App Store iPad gallery previews retrieved through Apple’s US `iPadSoftware` search results. This is a reference audit, not hands-on app testing.

The review uses touch-first workflow and native/platform truth as criteria. Named designers and engineers in the design pack are standards of review, not participants or endorsers. The private pack and downloaded images remain outside this public repository.

## Evidence limits

- 2026-11-07 round: inspected the first downloaded image for all 16 exact app matches, at 360 px preview size; additional images are identified below.
- 2026-12-09 round (Quill lane S1+S2): downloaded every image in the App Store iPad gallery, at source resolution, for Affinity, Procreate, Procreate Dreams, Sketchbook, Concepts, Inkpad, Inkpad Libre, Mockup, Microsoft Word and all 21 Adobe apps with an iPad gallery: 219 images. Each was read and described; the per-app teardown is in `docs/design/quill/TEARDOWN.md` and the hashes are in `reference-index.json` under `quillCapture20261209`. Logic Pro, Excel, PowerPoint and Figma were not re-captured in this round.
- The Adobe list comes from Adobe's App Store developer page, iPad view (https://apps.apple.com/us/developer/adobe-inc/id331646274?see-all=i-pad-apps), cross-checked against the App Store lookup API. Creative Cloud is not on that page.
- These are gallery images, almost all marketing composites with device frames and headlines. Some enlarge panels or place them outside the frame (Concepts, Mockup, Adobe Express). An image's outer orientation is not proof of the app viewport's orientation.
- Almost every image is 2048x2732 or 2064x2752 (or the landscape form). That is the App Store 13-inch iPad upload slot. It proves the slot, not the capture device. No 11-inch gallery exists, so the 11-inch rows of the capture matrix cannot be filled from galleries.
- The current listing version does not prove the screenshot's build version. No gallery states one.
- No gestures, menu behavior, accessibility, performance, persistence, processing result or physical Pencil capability was exercised. Pencil hover, squeeze, double-tap and barrel roll, auto-hiding chrome and panel open and close motion cannot be read from a still; where the teardown states them, it cites a maker handbook.
- Images that are not iPad screens, though they sit in an iPad gallery: Mockup slot 10 (Mac and iPhone builds), Microsoft Word slot 7 (Mac, iPhone and iPad together), Adobe Summit EMEA 2019 slots 1 to 3 (iPhone screens upscaled into the iPad slot). None of them is used for an iPad claim. Adobe Scan slot 9 shows Acrobat chrome.
- Adobe entries on the developer page with no iPad gallery, so no iPad reference exists: Adobe Firefly: AI Generator, Lightroom Photo Editor & Video, Adobe Life, Adobe Analytics dashboards, Adobe Advertising Cloud, Adobe 2027 Kickoff, Ultimate Success (iPhone only), plus the Mac-only and Vision Pro-only listings.
- The landscape/portrait by 11in/13in matrix remains incomplete. No iPhone image was substituted for an iPad reference.
- Mobbin: NOT RUN in the 2026-12-09 round. The Mobbin MCP refused with a paid-plan error; see `docs/design/quill/MOBBIN.md`.
- Handbook pages that could not be fetched: https://www.affinity.studio/ipad-app and https://help.affinity.studio/. No Affinity v3 iPad help page was found; v3 detail comes from press, the App Store listing and one reviewer video.
- The public `reference-index.json` identifies the reference set and its gaps. Source asset URLs and hashes are indexed publicly for provenance; downloaded image files remain outside the repository in the private local capture directory.

## Affinity by Canva

Source: [Affinity by Canva iPad listing](https://apps.apple.com/us/app/affinity-by-canva/id6751323445?uo=4). Inspected gallery image(s): 1.

The first gallery image shows artwork between a narrow left tool rail and a right panel containing layer/property controls; a small command strip sits above the document. The active curve editor is part of the right-side workspace rather than a separate full-screen page. Adopt the division between persistent tools, contextual inspection and the document. Adapt the panel sizing to Forge’s actual pane geometry. Reject the assumption that a single landscape marketing image proves portrait, hinge behavior or a particular device size.

## Procreate

Source: [Procreate iPad listing](https://apps.apple.com/us/app/procreate/id425073498?uo=4). Inspected gallery image(s): 1.

The first image keeps a large painting surface visible beneath a slim upper toolbar. A narrow control strip sits on the left, while a compact floating color panel occupies only part of the right side. Adopt the restrained resting chrome and keep an opened instrument visibly related to the work. Adapt this to Forge’s exact numeric and keyboard paths. Reject the brief’s claim that the brush cursor is the only permanent interface element: this image visibly includes persistent controls.

## Procreate Dreams

Source: [Procreate Dreams iPad listing](https://apps.apple.com/us/app/procreate-dreams/id1595520602?uo=4). Inspected gallery image(s): 1.

The first image places a large visual preview above a short transport divider and a compact multitrack timeline. Clip thumbnails and colored strips distinguish temporal content without making every clip a separate card. Adopt the separation of preview, transport and editable time. Adapt the density to exact frame/timecode readouts and accessible trim targets. Reject treating this static promotional composition as proof of scrubbing, playback latency or clip-edit semantics.

## Logic Pro: Make Music

Source: [Logic Pro: Make Music iPad listing](https://apps.apple.com/us/app/logic-pro-make-music/id1615087040?uo=4). Inspected gallery image(s): 1.

The first image shows track headers and colored regions at the top, a horizontal effects strip in the middle and a large keyboard below. The document’s current musical task determines which working surface gets space. Adopt clear track alignment and a bounded instrument deck. Adapt the deck to the actual Cadence task rather than insisting that a visual canvas always dominates. Reject copying the effect-tile appearance or inferring mixer multitouch behavior from this arrangement.

## Adobe Photoshop: Photo Editor

Source: [Adobe Photoshop: Photo Editor iPad listing](https://apps.apple.com/us/app/adobe-photoshop-photo-editor/id1457771281?uo=4). Inspected gallery image(s): 1.

The first image shows a left icon tool rail, a narrow right-side icon strip and an expanded layer-thumbnail panel alongside the artwork. A selected object has visible bounds within the image. Adopt the distinction between tool choice, document selection and layer inspection. Adapt the selected-object actions to Forge’s engine state and explicit precision entry. Reject the promotional Pencil illustration as evidence that hover, squeeze, pressure or barrel roll has been implemented or measured.

## Adobe Illustrator: Graphic Art

Source: [Adobe Illustrator: Graphic Art iPad listing](https://apps.apple.com/us/app/adobe-illustrator-graphic-art/id1018784575?uo=4). Inspected gallery image(s): 1, 2.

The first image is primarily a drawing montage and provides little usable chrome evidence. The second shows a left tool rail and a dark right precision panel with separate snapping/grid-related rows over a large document. Adopt grouped, named precision options close to the working canvas. Adapt the controls to actual grid and snapping capabilities. Reject using the first montage to justify panel geometry or assuming an illustrated Pencil proves a native input path.

## Adobe Fresco: Draw & Paint App

Source: [Adobe Fresco: Draw & Paint App iPad listing](https://apps.apple.com/us/app/adobe-fresco-draw-paint-app/id1458660369?uo=4). Inspected gallery image(s): 1, 2.

Both inspected images are promotional composites of angled devices and artwork. The visible brush browser uses stroke previews, brush names and pixel-size values; a selected row is marked. Adopt preview-plus-name-plus-unit for brush selection. Adapt the group structure through Forge’s existing brush catalog and native popovers. Reject measuring target sizes, panel widths or portrait editing behavior from the outer marketing image’s portrait aspect ratio.

## Adobe Lightroom for iPad

Source: [Adobe Lightroom for iPad iPad listing](https://apps.apple.com/us/app/adobe-lightroom-for-ipad/id804177739?uo=4). Inspected gallery image(s): 1, 2.

The first image is a photo promotion without editor chrome. The second includes a compact right tool panel with several controls beside the photograph, plus a small inset image and explanatory marketing text. Adopt the broad principle of bounded contextual inspection beside source content. Adapt any actual inspector only after direct control-level reference and engine admission. Reject taking the advertised removal result as a verified tool capability or treating the photograph’s promotion as a color-management reference.

## Adobe Premiere AI Video Editor

Source: [Adobe Premiere AI Video Editor iPad listing](https://apps.apple.com/us/app/adobe-premiere-ai-video-editor/id6742757464?uo=4). Inspected gallery image(s): 1, 2.

The first image combines video artwork with an isolated transport and filmstrip illustration. The second shows a small audio-enhancement panel with two percentage sliders and a toggle over a video image. These are useful component-level visual cues, but they do not establish the full iPad editor’s layout. Adapt concise value-labelled audio controls only where the processing engine supplies their state. Reject reconstructing an entire Splice workspace from these floating marketing fragments.

## Behance – Creative Portfolios

Source: [Behance – Creative Portfolios iPad listing](https://apps.apple.com/us/app/behance-creative-portfolios/id489667151?uo=4). Inspected gallery image(s): 1, 2.

The first image shows a two-column feed with creator items across the top; the second shows a denser three-column discovery grid. Both retain a bottom navigation bar around the gallery. Adopt consistent image framing and concise creator/project metadata for asset discovery. Adapt this to an asset browser or project gallery. Reject using a browsing product’s card grid or bottom navigation as the template for an editing workbench or as an override of Forge’s hardware navigation policy.

## Microsoft Word

Feature coverage only. Word for iPad is not a source for Quill's layout or chrome.

Source: [Microsoft Word iPad listing](https://apps.apple.com/us/app/microsoft-word/id586447913). Inspected gallery images: 1 to 7 (2026-12-09). Slot 7 combines Mac, iPhone and iPad; slot 1 is an angled render.

Features visible in the gallery: threaded comments with mentions and replies (slot 6), co-author presence (slots 5 and 6), Review commands including Track Changes (slot 6), tables with table styles and row, column, merge and shading commands (slot 4), character formatting, highlight and lists (slots 2 and 5), spelling suggestions (slot 3), ink with pens and highlighter (slot 5), columns and headers (slot 2). Microsoft's iOS feature table adds: footnotes can be added (endnotes cannot), a table of contents can be opened but not added or updated, existing styles can be applied but not customized, and inking is available on tablets ([what's new in Word on mobile platforms](https://support.microsoft.com/en-us/word/what-s-new-in-word-on-mobile-platforms)). Quill should cover the same list through WordCraft commands. Reject inferring Dynamic Type, keyboard focus or any behavior from the stills.

## Microsoft Excel

Source: [Microsoft Excel iPad listing](https://apps.apple.com/us/app/microsoft-excel/id586683407?uo=4). Inspected gallery image(s): 1, 2.

The first image is an angled spreadsheet promotion. The second shows a chart and data grid under a compact ribbon, with sheet tabs along the bottom and ordinary row/column structure still visible. Adopt the continued visibility of worksheet context while charting. Adapt chart and table controls to Tally’s actual ranges and formulas. Reject counting promotional chart geometry as a measured density target or inferring recalculation, freeze-pane or selection behavior.

## Microsoft PowerPoint

Source: [Microsoft PowerPoint iPad listing](https://apps.apple.com/us/app/microsoft-powerpoint/id586449534?uo=4). Inspected gallery image(s): 1, 2.

The first image shows a slide editor with thumbnails on the left and a command ribbon above. The second switches to a presenter arrangement: a large slide, a bottom filmstrip and a separate notes column. Adopt task-specific composition while retaining the same document identity. Adapt presenter and authoring layouts through real state and host display routing. Reject treating the two still images as evidence that switching preserves notes, selection, timing or audience output.

## Figma

Source: [Figma iPad listing](https://apps.apple.com/us/app/figma/id1152747299?uo=4). Inspected gallery image(s): 1, 2.

The first image promotes file viewing and shows design content inside an iPad frame, with a thin upper navigation region. The second adds a feedback composer and the on-screen keyboard over that content. Adopt comments attached to source content and plan for keyboard occlusion. Adapt this to Forge’s existing comment/thread owners. Reject attributing a desktop UI3 inspector, full design-authoring tools or Pencil/touch editing parity to these viewing/feedback images.

## Sketchbook®

Source: [Sketchbook® iPad listing](https://apps.apple.com/us/app/sketchbook/id883738213?uo=4). Inspected gallery image(s): 1, 2.

The first image shows a painting surrounded by a slim upper strip and narrow side controls. The second opens a brush browser on the right with a current-brush preview and a grid of brush tips, leaving the artwork visible. Adopt an expandable brush browser that preserves working context. Adapt brush previews and grouping to actual available presets. Reject turning the gallery’s pricing/privacy statements or illustrated brush results into claims about Forge.

## Mockup - UI/UX Design

Source: [Mockup - UI/UX Design iPad listing](https://apps.apple.com/us/app/mockup-ui-ux-design/id1527554407?uo=4). Inspected gallery image(s): 1, 2.

The first image includes an element browser beside a sketched device design, with a small command strip above. The second is a collection of feature examples, including device-frame choices and grid/guide imagery. Adopt searchable reusable elements and an explicit distinction between the authored frame and the app window. Adapt frame presets to document objects. Reject treating the shown device-frame list as authority to change the native application’s established window size or orientation.

## Concepts

Source: [Concepts iPad listing](https://apps.apple.com/us/app/concepts/id560586497) (TopHatch, listing 6.38). Inspected gallery images: 1 to 10 (2026-12-09).

Small floating capsules sit along the top edge: gallery, document title, a grid/layers/shapes capsule, a zoom and rotation readout, and import, export and settings. Brushes live in a floating left rail or a radial tool wheel; the manual says the wheel becomes a bar when dragged to a screen edge ([workspace manual](https://concepts.app/en/manual/workspace)). When a shape is selected the readout switches to width and height and the shape shows its dimensions (slot 7). Precision (grid, snap, measure, guide) opens from the status bar without a title bar (slot 7). Library, Brushes and Export open as rounded cards with a close button and tabs, several drawn outside the device frame for marketing (slots 4, 5, 10). Adopt a readout that changes meaning with the selection and a single restore button for the hidden interface. Adapt the Precision panel's one-checkbox-per-aid model to guides in a document. Reject the in-card tabs and close buttons, and reject measuring panel size from slots where the card sits outside the device.

## Inkpad - Graphic Design

Source: [Inkpad iPad listing](https://apps.apple.com/app/id1057007769) (Envoza, listing 3.6.0). Inspected gallery images: 1 to 10 (2026-12-09).

Translucent pills float over a full-bleed canvas: Gallery top left, title and zoom top centre, settings and share top right, a narrow tool rail on the left, Edit, Arrange and Path bottom left, undo and redo bottom centre, style, fill and Layers bottom right. Every panel is a popover anchored to the pill that opened it, with no close box: Snapping (slot 2), Arrange (slot 3), Layers (slot 6), Font (slot 7), Fill (slot 8). Export is a separate full-screen mode (slot 10). Adopt corner pills that leave the canvas whole, and popovers anchored to their pill without a close box. How they dismiss cannot be seen in a still. Adapt the Font popover's size and alignment controls to Quill's real paragraph and character commands. Reject treating the 10-image gallery as proof of how pills behave in portrait or with a keyboard attached.

## Inkpad Libre

Source: [Inkpad Libre iPad listing](https://apps.apple.com/app/id1522113334) (Benjamin Burton, listing 2.1, last updated 2020). Original source: [sprang/Inkpad](https://github.com/sprang/Inkpad). Inspected gallery images: 1 to 6 (2026-12-09).

These are plain screen captures without captions. Docked top and bottom bars run edge to edge with a tool palette inset on the left; Layers, Fill and Swatches open as white popovers anchored to bottom-bar buttons (slots 1, 4, 6). Slot 3 is the iOS document browser. Adopt nothing beyond what the Envoza build already shows. Reject the docked bars, which the newer build dropped.

## Adobe Express: Create Anything

Source: [Adobe Express iPad listing](https://apps.apple.com/us/app/adobe-express-create-anything/id1051937863) (listing 31.3.0). Inspected gallery images: 1 to 10 (2026-12-09).

A dark top bar runs the full width and a labelled icon rail docks to the left edge. A properties panel docks between the rail and the canvas, about a fifth of the width, with a title, back arrow and close button; its content follows the selection. The Text panel (slot 2) lists font search, weight, size stepper, bold, italic, underline, alignment, lists, colour and layout presets. Adopt the Text panel's control list as a coverage checklist. Reject the docked panel with a title and close button, and the full-width top bar.

## Acrobat Reader: PDF Editor

Source: [Acrobat Reader iPad listing](https://apps.apple.com/us/app/acrobat-reader-pdf-editor/id469337564) (listing 26.11.00). Inspected gallery images: 1 to 10 (2026-12-09), portrait composites.

A thin top bar holds home, undo, redo, reflow view, read aloud, search and share. A floating tool rail inset from the left edge holds select, comment, highlight, draw, text and sign; choosing the highlighter adds a colour swatch and eraser to the rail (slot 9). Comment pins and highlights sit on the page (slots 2, 9). Edit mode shows a full-width formatting strip with a font picker (slot 10). Adopt a tool rail that grows the active tool's options in place, and comments pinned to the page. Reject the full-width formatting strip.

## Photoshop Express Photo Editor

Source: [Photoshop Express iPad listing](https://apps.apple.com/us/app/photoshop-express-photo-editor/id331975235) (listing 26.47.1). Inspected gallery images: 1 to 9 (2026-12-09), portrait.

A labelled tab bar docks along the bottom; sub-tabs, preset strips and sliders stack above it as a tool is chosen. Selected stickers show corner handles (slot 6). Reject the bottom tab bar as a tool selector for a document editor.

## Adobe Scan: PDF & Doc Scanner

Source: [Adobe Scan iPad listing](https://apps.apple.com/us/app/adobe-scan-pdf-doc-scanner/id1199564834) (listing 26.11.09). Inspected gallery images: 1 to 10 (2026-12-09). Slots 1 and 2 are text only; slot 9 shows Acrobat chrome.

A centred bottom row of ten labelled tools; each opens a focused screen with its own title bar and a check mark to commit. Slot 6 shows a formatting strip attached above the software keyboard. Adopt a focused tool screen with a single commit. Reject ten labelled tools in a row.

## Adobe Capture: Illustrator, Ps

Source: [Adobe Capture iPad listing](https://apps.apple.com/us/app/adobe-capture-illustrator-ps/id1040200189) (listing 9.1.3, updated 2023). Inspected gallery images: 1 to 10 (2026-12-09).

Thin dark columns dock to both edges with a vertical text list of capture modes; edit screens use a tab row and a slider inspector with numeric readouts. The device frame is an older home-button iPad, so the chrome may predate the current build. Reject the text mode list as main navigation.

## Adobe XD

Source: [Adobe XD iPad listing](https://apps.apple.com/us/app/adobe-xd/id1146597773) (listing 50.3, updated 2024). Inspected gallery images: 1 to 4 (2026-12-09).

A viewer with a bottom tab bar and a single centred column of documents; prototypes show no chrome. Older home-button iPad frame. Adopt a single centred document column for a list. Reject the tab bar.

## Other Adobe iPad apps

These carry no editing tools and add little to a document editor's chrome. Inspected on 2026-12-09; details are in `docs/design/quill/TEARDOWN.md`.

- [Adobe Digital Editions](https://apps.apple.com/us/app/adobe-digital-editions/id952977781) (4.5.11.2, 4 images): top bar and a bottom reading bar with a position slider; no typography controls.
- [Adobe Connect](https://apps.apple.com/us/app/adobe-connect/id1533425942) (4.6, 10 images): meeting app with a title bar, pod tabs and a bottom meeting bar.
- [Adobe Acrobat Sign](https://apps.apple.com/us/app/adobe-acrobat-sign/id481082197) (3.33.7, 5 images): split view for sending, modal sheet for signing; slot 5 is a system widget.
- [Adobe Account Access](https://apps.apple.com/us/app/adobe-account-access/id1514571935) (2.4, 4 images): single-purpose sign-in screens.
- [Adobe Learning Manager](https://apps.apple.com/us/app/adobe-learning-manager/id1029822614) (4.2.8, 5 images): top bar and an overlay drawer.
- [Adobe Presenter](https://apps.apple.com/us/app/adobe-presenter/id517955602) (1.2.2, 2015, 5 images at 1024x768 and 2048x1536): playback viewer with a floating playbar.
- [DPS Learn](https://apps.apple.com/us/app/dps-learn/id436199090) (v32.6, 2 images): older iOS nav bar, tab bar and cover grid.
- [Adobe Scout](https://apps.apple.com/us/app/adobe-scout/id562450748) (1.0.5, 2 images): grouped settings table.
- [Adobe Summit EMEA 2019](https://apps.apple.com/us/app/adobe-summit-emea-2019/id1100803049) (4.0.3, 3 images): iPhone screens upscaled into the iPad slot. Not an iPad reference.

## Creative Cloud

Creative Cloud does not appear on Adobe's App Store developer page on 2026-12-09, in either the iPad view or the full list of 33 entries. This does not prove it was removed in every region. Do not substitute Adobe Express for it without recording a deliberate change of reference.

## Consequences for the first Forge design round

Use one real Prism task across all three directions: select an artwork layer, enter an exact opacity, inspect color, undo, save and reopen. Keep document tools distinct from app navigation. Use actual Cadence tracks and a real Splice time ruler to check whether the same grammar survives different content.

The references support compact surrounding chrome, bounded contextual instruments and task-specific composition. They do not pick a Forge material treatment or certify a direction. Render the existing Workbench, Optics and Atelier choices on the same task before choosing or changing tokens.
