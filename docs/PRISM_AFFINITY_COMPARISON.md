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
| Painting | Brush, eraser, fill, clone | Basic | Brush library, dodge, burn, smudge, healing, inpaint |
| Pixel selection | Rectangle | Basic | Lasso, object, color and tone range, feather, refine edge |
| Masks | Clip to a shape | Basic | Painted, luminosity and live masks |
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

1. Selections: lasso, magic wand, color range, invert, grow and feather. Painted masks use the same work.
2. Groups, then artboards.
3. Retouching: healing, dodge, burn, smudge. A brush library.
4. Text on a path, paragraph styles.
5. More effects and saved styles.
6. Layout spreads, sections and data merge.
7. RAW and CMYK.
8. The same features in the native engine.
