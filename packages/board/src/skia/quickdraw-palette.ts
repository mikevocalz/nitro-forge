/**
 * QuickDraw document palette. A board record stores a color name such as
 * `light-blue`; these tables turn that name into the exact value the Android
 * renderer draws (InkColor.kt), so a board looks the same on both renderers.
 * They are document format data, not app theme tokens: changing one changes
 * how saved boards render.
 */
/** Stroke color per QuickDraw color name (light theme). */
export const QUICKDRAW_STROKES: Readonly<Record<string, string>> = Object.freeze({
  black: "#1D1D1D", grey: "#9FA8B2", "light-violet": "#E085F4",
  violet: "#AE3EC9", blue: "#4263EB", "light-blue": "#4DABF7",
  yellow: "#F1AC4B", orange: "#E16919", green: "#099268",
  "light-green": "#4CB05E", "light-red": "#F87777", red: "#E03131",
});
/** Solid-fill color per QuickDraw color name (light theme). */
export const QUICKDRAW_FILLS: Readonly<Record<string, string>> = Object.freeze({
  black: "#E8E8E8", grey: "#ECEEF0", "light-violet": "#F9EBFC",
  violet: "#F0DCF5", blue: "#DFE5FB", "light-blue": "#E0F0FE",
  yellow: "#FCEFDC", orange: "#FAE5D5", green: "#D3EBE3",
  "light-green": "#DFF0E2", "light-red": "#FDE4E4", red: "#F9DCDC",
});
/** Fill of a `semi` shape, drawn at 0.85 alpha whatever the color name. */
export const QUICKDRAW_SEMI_FILL = "#F9F7F1";
/** Page color of a QuickDraw board when the host passes no background. */
export const QUICKDRAW_PAGE = "#FFFFFF";
