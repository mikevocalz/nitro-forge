# Prism compared with Affinity

Reviewed December 23, 2026: web Prism next to Affinity by Canva (December 2026, build 5118) on macOS. Affinity was read from its menus and an empty workspace only. No Affinity code, artwork or wording is used.

Both are one app with Vector, Pixel and Layout modes over one file. Prism keeps its own engine for that reason: ArtCraft's PhotoCraft, VectorCraft and DesignCraft are separate apps with separate files.

**Tested** means a Forge test or a check in other software covers the result. **Basic** means it works with less depth. **Missing** means Prism does not do it, and no button claims it does.

| Area | Prism | State | What Affinity adds |
| --- | --- | --- | --- |
| Adjustment layers | Levels, curves, exposure, white balance, HSL, vibrance, color balance, black & white, gradient map, posterize, threshold, invert | Tested | Per-channel curves, channel mixer, selective color, LUT, soft proof, OCIO and others |
| Live filter layers | Gaussian blur, sharpen, vignette | Tested | Many more, including distort, noise and lighting |
| Clipping | Any layer or adjustment inside the layer below | Tested | |
| Layer effects | Shadow, outer glow, outline | Tested | Inner shadow, bevel, overlays, saved styles |
| Shape geometry | Add, subtract, intersect, exclude, on curves and rotated shapes | Tested | Divide, live compounds, shape builder |
| Vector drawing | Pen, pencil, node, shapes, gradients | Basic | Contour, image trace, warp groups, symbols, vector brushes, blends |
| Painting | Brush library, eraser, clone, flood, gradient, magic and lasso fills, symmetry, smoothing, shape correction | Tested | Dodge, burn, smudge, healing, inpaint |
| Pixel selection | Rectangle, ellipse, lasso, wand, brush, grow, shrink, feather, invert | Tested | Object, color and tone range, refine edge |
| Masks | Clip to a shape, pixel masks on pixel and adjustment layers | Tested | Luminosity and live masks |
| Adjustment presets | 18 built in, and your own | Tested | LUT files |
| Groups, artboards, snapshots | Pages only | Missing | |
| RAW, HDR, panorama, focus merge, astrophotography, macros, batch | | Missing | |
| Type | Frames, columns, linked frames, page numbers | Basic | Paragraph styles, tables, footnotes, index, contents, text on a path |
| Layout | Pages, masters, bleed, guides, preflight | Basic | Spreads, sections, books, data merge, EPUB, tags |
| Export | PNG, JPEG, WebP, SVG, PDF, PSD | Tested | TIFF, EPS, EXR, slices, CMYK, ICC profiles |
| Color | RGB | Basic | CMYK, LAB, 16 and 32 bit |
| AI | | Missing | Canva AI |

In PDF, SVG and PSD, artwork under an adjustment and any clipped or effect layer becomes a picture. Layers above stay separate. PNG, JPEG and WebP are unaffected. Prism says so after such an export.

Adjustment layers, clipping, effects and geometry are in web Prism, including Safari on iPad, which has not been tested on a device. The native iOS and Android editor uses a different engine and does not have them yet.

## Build order

1. Color range, and painting directly on a mask.
2. Groups, then artboards.
3. Retouching: healing, dodge, burn, smudge.
4. Text on a path, paragraph styles.
5. More effects and saved styles.
6. Layout spreads, sections and data merge.
7. RAW and CMYK.
8. The same features in the native engine.

## Selections, drawing and presets

Added December 23, 2026, in web Prism. `apps/studio-preview/verify-prism-painting.mjs` runs each of these in Chromium and reads the exported pixels.

**Selections** are one page-sized mask with soft edges. Rectangle, ellipse, lasso (drag, or click corners), magic wand (tolerance, contiguous, one layer or all) and a selection brush share four modes: new, add (Shift), subtract (Alt), intersect (both). The mask can be grown, shrunk, feathered and inverted, and shown as an outline, in red, or in black and white. Undo covers selections. Brush, eraser, clone, fills, erase and Duplicate to new layer all stay inside it.

**Masks.** A pixel or adjustment layer can hold a mask, saved in the file as a PNG. An adjustment added while something is selected takes the selection as its mask, runs on into the bleed, and looks the same in every export. PDF, SVG and PSD turn a masked layer into a picture. Older `.prism` files open as before. Earlier builds of Prism reject a file that holds a mask.

**Drawing.** The brush engine is typed arrays: tip, grain, spacing, scatter, flow, pressure curves, taper and color variation. A stroke redraws only the rectangle it touched, at any page size. A clip, an effect, a blur, or a sharpen or vignette above the layer needs the full renderer, so strokes there follow more slowly. Smoothing trails the pointer and catches up at the end. Symmetry has two mirrors, four ways and radial, around an axis that can be dragged. Holding still for half a second at the end of a stroke replaces it with a line, circle, ellipse, rectangle, square or triangle; one undo returns the drawn line.

**Fills.** Magic fill turns a rough stroke into finished areas up to the lines, read from all layers or one, with a gap setting. It treats dark pixels as lines, or any paint when the chosen layer is mostly clear, so light lines on dark paper need their own layer. Lasso fill draws a shape and fills it solid, as a soft wash, as an outline, or with the brush's texture.

**Brushes** (27 built in, all original) and **presets** (18) are kept in the browser. Brushes can be exported and imported as JSON. Photoshop `.abr` files are not supported.

**While drawing.** Hold a tool key to borrow that tool. References keeps pictures beside the canvas, in this browser only. Check values shows the page in gray without changing it.

Limits: selections, masks and brushes are not in the native iOS and Android editor. Tests ran in Chromium with a mouse and emulated touch. Pen pressure is tested in the engine, and no iPad or Apple Pencil has been used.
