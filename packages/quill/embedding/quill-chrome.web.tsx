/**
 * Look and feel of Quill's floating chrome on the web: the colour roles for
 * light and dark, the depth recipe, the one authored motion (a panel sliding
 * in from the right edge), and Forge's own outline icons.
 *
 * Colours come from `workspaceThemes` plus two floating-chrome tokens S4 added
 * to `packages/studio-workspace/src/tokens.ts` (`color.floatEdge`,
 * `shadow.floatSm` / `shadow.floatMd`). That module is not exported from the
 * package, so the values are mirrored here.
 * ponytail: swap for S4's exported floatEdge/float shadow tokens when studio-workspace exports them.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { accentVar } from '@nitro-forge/studio-workspace/brand';
import { forgeRadius, workspaceThemes } from '@nitro-forge/studio-workspace/theme';

export type ChromeTheme = 'light' | 'dark';

/**
 * The few DOM members the chrome touches. The app compiles without the DOM
 * library (React Native types), so web-only files name what they use.
 */
export type FrameWindow = { wordcraft?: { execute(id: string, params: object): Promise<unknown> }; localStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void } };
export const frameWindow = (frame: unknown) => (frame as { contentWindow?: FrameWindow | null } | null)?.contentWindow ?? null;
export const inputValue = (target: unknown) => (target as { value: string }).value;
export const clearInput = (target: unknown) => { (target as { value: string }).value = ''; };
export const inputFile = (target: unknown) => (target as { files?: ArrayLike<Blob & { name: string }> | null }).files?.[0];
export const clickElement = (element: unknown) => (element as { click(): void } | null)?.click();

const floatEdge = { light: '#6E7280', dark: '#8A8D99' } as const;
const floatSm = '0 3px 12px #00000020';
const floatMd = '0 4px 16px #00000030';

/** Colour and depth roles for one scheme. */
export interface ChromePalette {
  /** Group and panel surface: `raised`, the grey every studio shares. */
  surface: string;
  /** Wells inside panels (steppers, segmented controls). */
  well: string;
  /** 1 px edge, 3:1 against the page and WordCraft's desk in both schemes. */
  edge: string;
  divider: string;
  text: string;
  muted: string;
  accent: string;
  onAccent: string;
  selected: string;
  error: string;
  /** Groups: a contact shadow under the float shadow, and a light inner top edge. */
  groupShadow: string;
  /** Panels sit higher than groups. */
  panelShadow: string;
  /** Behind the start screen. */
  desk: string;
  paper: string;
  paperInk: string;
  paperMuted: string;
}

export function chromePalette(theme: ChromeTheme): ChromePalette {
  const c = workspaceThemes[theme];
  if (theme === 'light') {
    return {
      surface: '#FCFCFD', well: c.deep, edge: floatEdge.light, divider: c.line, text: c.text, muted: c.muted,
      accent: 'var(--studio-accent, #3559C7)', onAccent: '#FFFFFF', selected: '#E3EAFC', error: c.error,
      groupShadow: `inset 0 1px 0 #FFFFFF, 0 1px 2px #1B1D2124, ${floatSm}`,
      panelShadow: `inset 0 1px 0 #FFFFFF, 0 1px 3px #1B1D2124, ${floatMd}, 0 18px 40px -16px #1B1D2140`,
      desk: '#E9EBF1', paper: c.paper, paperInk: c.paperInk, paperMuted: c.paperMuted,
    };
  }
  return {
    surface: '#2B2C31', well: '#1C1D20', edge: floatEdge.dark, divider: '#FFFFFF1F', text: '#F1F1F4', muted: '#B0B3BD',
    accent: accentVar('quill'), onAccent: '#16171A', selected: '#2E374F', error: c.error,
    groupShadow: `inset 0 1px 0 #FFFFFF12, 0 1px 2px #00000080, ${floatSm}, 0 8px 22px #00000059`,
    panelShadow: `inset 0 1px 0 #FFFFFF12, 0 1px 3px #00000080, ${floatMd}, 0 22px 48px -14px #000000A6`,
    desk: '#17181B', paper: c.paper, paperInk: c.paperInk, paperMuted: c.paperMuted,
  };
}

/** The surface every floating group and panel shares. Passed as `style` so it wins over class defaults. */
export function groupSurface(p: ChromePalette, kind: 'group' | 'panel' = 'group') {
  return {
    backgroundColor: p.surface, borderColor: p.edge, borderWidth: 1,
    boxShadow: kind === 'panel' ? p.panelShadow : p.groupShadow,
  } as const;
}

/**
 * CSS for the DOM controls inside the chrome. Scoped under `.qf` and driven
 * by custom properties, so one stylesheet serves both schemes.
 * Motion: panels slide in from the right edge (220 ms, exponential ease-out);
 * the contextual bar rises 4 px into place. Reduce Motion drops both to an
 * instant change.
 */
export const chromeCss = `
.qf { --qf-ease: cubic-bezier(0.16, 1, 0.3, 1); font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Segoe UI", system-ui, sans-serif; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
.qf *, .qf *::before, .qf *::after { box-sizing: border-box; }
.qf ::selection { background: var(--qf-selected); color: var(--qf-text); }
.qf-btn { appearance: none; border: 0; margin: 0; padding: 0; background: transparent; color: var(--qf-text);
  min-width: 44px; height: 44px; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  font: inherit; font-size: 13px; cursor: pointer; flex: none; position: relative;
  transition-property: background-color, color, transform, box-shadow; transition-duration: 140ms; transition-timing-function: ease-out; }
.qf-btn svg { width: 20px; height: 20px; flex: none; }
.qf-btn:hover:not(:disabled) { background: var(--qf-hover); }
.qf-btn:active:not(:disabled) { transform: scale(0.96); }
.qf-btn:focus-visible { outline: 2px solid var(--qf-accent); outline-offset: 1px; }
.qf-btn:disabled { opacity: 0.4; cursor: default; }
.qf-btn[aria-pressed="true"], .qf-btn[aria-expanded="true"] { background: var(--qf-selected); color: var(--qf-accent); box-shadow: inset 0 0 0 1px var(--qf-accent); }
.qf-btn.qf-text { padding: 0 12px; font-weight: 600; }
.qf-btn.qf-primary { background: var(--qf-accent); color: var(--qf-on-accent); padding: 0 14px; font-weight: 600; }
.qf-btn.qf-primary:hover:not(:disabled) { background: var(--qf-accent); filter: brightness(1.08); }
.qf-glyph { font-size: 17px; font-weight: 700; line-height: 1; }
.qf-glyph-i { font-family: Georgia, "Times New Roman", serif; font-style: italic; font-weight: 400; font-size: 19px; }
.qf-glyph-u { text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1.5px; font-weight: 500; }
.qf-sep { width: 1px; align-self: stretch; margin: 8px 4px; background: var(--qf-divider); flex: none; }
.qf-sep-h { height: 1px; align-self: stretch; margin: 4px 8px; background: var(--qf-divider); flex: none; }
.qf-title { display: flex; flex-direction: column; justify-content: center; padding: 0 10px 0 4px; min-width: 0; max-width: 280px; }
.qf-title b { font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--qf-text); }
.qf-title span { font-size: 11px; color: var(--qf-muted); margin-top: 1px; font-variant-numeric: tabular-nums; display: flex; align-items: center; gap: 5px; }
/* Reserve the style name's space so a live format read cannot move the adjacent tools under the pointer. */
.qf-chip { width: 128px; height: 44px; justify-content: space-between; padding: 0 8px 0 12px; background: var(--qf-well); font-size: 13px; font-weight: 500; }
.qf-chip span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.qf-chip svg { width: 14px; height: 14px; color: var(--qf-muted); }
.qf-color-bar { position: absolute; left: 13px; right: 13px; bottom: 9px; height: 3px; }
.qf-swatch { width: 28px; height: 28px; box-shadow: inset 0 0 0 1px #00000026; }
.qf-field { height: 36px; border: 1px solid var(--qf-edge); background: var(--qf-surface); color: var(--qf-text);
  font: inherit; font-size: 14px; padding: 0 10px; min-width: 220px; outline: none; }
.qf-field:focus-visible { outline: 2px solid var(--qf-accent); outline-offset: 1px; }
.qf-label { font-size: 13px; color: var(--qf-muted); }
.qf-row { display: flex; align-items: center; gap: 8px; min-height: 44px; }
.qf-row-between { justify-content: space-between; }
.qf-stepper { display: inline-flex; align-items: center; background: var(--qf-well); height: 44px; }
.qf-stepper .qf-btn { min-width: 40px; color: var(--qf-muted); }
.qf-stepper .qf-btn svg { width: 16px; height: 16px; }
.qf-stepper output { min-width: 64px; text-align: center; font-size: 13px; font-weight: 500; font-variant-numeric: tabular-nums; color: var(--qf-text); }
.qf-seg { display: flex; background: var(--qf-well); padding: 2px; gap: 2px; }
.qf-seg .qf-btn { flex: 1; height: 40px; font-size: 13px; color: var(--qf-muted); }
.qf-seg .qf-btn[aria-pressed="true"] { background: var(--qf-surface); color: var(--qf-text); box-shadow: 0 1px 2px #252A3A26; }
.qf-list-btn { width: 100%; justify-content: flex-start; padding: 0 10px; text-align: left; gap: 10px; min-height: 44px; height: auto; }
.qf-list-btn[aria-current="true"] { background: var(--qf-selected); box-shadow: inset 2px 0 0 var(--qf-accent); }
.qf-tag { margin-left: auto; font-size: 11px; font-weight: 600; color: var(--qf-accent); white-space: nowrap; }
.qf-note { font-size: 12px; line-height: 1.45; color: var(--qf-muted); text-wrap: pretty; }
.qf-alert { font-size: 12px; line-height: 1.4; color: var(--qf-error); }
.qf-panel-slide { animation: qf-panel-in 220ms var(--qf-ease) both; }
.qf-bar-rise { animation: qf-bar-in 180ms var(--qf-ease) both; }
@keyframes qf-panel-in { from { transform: translateX(calc(100% + 72px)); opacity: 0.6; } to { transform: none; opacity: 1; } }
@keyframes qf-bar-in { from { transform: translateY(4px); opacity: 0; } to { transform: none; opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .qf-panel-slide, .qf-bar-rise { animation: none; }
  .qf-btn { transition-duration: 0ms; }
  .qf-btn:active:not(:disabled) { transform: none; }
}
.qf[data-reduce-motion="true"] .qf-panel-slide, .qf[data-reduce-motion="true"] .qf-bar-rise { animation: none; }
`;

/** Radius of every control and inner view (`rounded-sm`); groups and panels take `forgeRadius.md`. */
export const controlRadius = { borderRadius: forgeRadius.sm } as const;

/** CSS custom properties for `.qf` in one scheme. */
export function chromeVars(p: ChromePalette, theme: ChromeTheme): CSSProperties {
  return {
    '--qf-surface': p.surface, '--qf-well': p.well, '--qf-edge': p.edge, '--qf-divider': p.divider,
    '--qf-text': p.text, '--qf-muted': p.muted, '--qf-accent': p.accent, '--qf-on-accent': p.onAccent,
    '--qf-selected': p.selected, '--qf-error': p.error,
    '--qf-hover': theme === 'light' ? '#252A3A0F' : '#FFFFFF14',
    color: p.text,
  } as CSSProperties;
}

/**
 * Forge outline icons: 24 pt grid, round caps, stroke 2.35 (2.9 for dot
 * marks). Drawn for Quill's direction studies (scratchpad directions,
 * `common.js`); nothing is copied from another product.
 */
const paths = {
  design: 'M4 20h5L20 9l-5-5L4 15zM12 7l5 5M4 15l5 5M3 5h5M5.5 2.5v5',
  layout: 'M3 4h18v16H3zM3 9h18M10 9v11',
  book: 'M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14',
  mail: 'M2 5h20v14H2zM2 6l10 8 10-8',
  view: 'M2 12Q12-3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  code: 'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
  quote: 'M4 6h6v6l-4 6H4l2-6H4zM14 6h6v6l-4 6h-2l2-6h-2z',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 4.6 2.5Q12 12.5 12 14M12 17h.01',
  find: 'M10 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 1 0 0-13M15 15l5.5 5.5',
  inspector: 'M3 4h18v16H3zM14 4v16M17 8h1M17 12h1',
  compact: 'M3 4h18v16H3zM3 10h18M7 7h.1M11 7h.1M15 7h.1',
  write: 'M4.5 6.5V4h11v2.5M10 4v16M7.5 20h5M19 9v11',
  lasso: 'M12 4c4.7 0 8 2.3 8 5.3s-3.3 5.2-8 5.2-8-2.3-8-5.2S7.3 4 12 4zM6.5 13.3c-1.6 1.4-1.3 3.7.9 4.4M7.4 17.7c.2 1.6-.6 2.6-1.9 2.8',
  ink: 'M3 19c1.9-1.9 3.5-1.9 4.7-.4 1.2 1.4 2.7 1.5 4.1-.2M11.2 13.6l8-8a1.7 1.7 0 0 0-2.4-2.4l-8 8-.8 3.2z',
  pencil: 'M14.5 4.5l5 5L9 20H4v-5zM12.5 6.5l5 5',
  highlighter: 'M14.5 3.5l6 6-7.5 7.5H7v-6zM4 20.5h10',
  eraser: 'M8.5 20h11M4.6 15.4l9.9-9.9a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8l-8.4 8.4a4 4 0 0 1-2.8 1.1H8.9z',
  comment: 'M4 4.5h16v11.5h-8.5L6.5 20v-4H4z',
  table: 'M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14',
  insert: 'M4.5 4.5h15v15h-15zM12 8.5v7M8.5 12h7',
  type: 'M2.5 19L7.5 5l5 14M4.4 14h6.2M15.5 13c.6-.8 1.4-1.2 2.4-1.2 1.5 0 2.4.9 2.4 2.5V19M20.3 16.1c-.7-.4-1.5-.6-2.4-.6-1.5 0-2.5.8-2.5 1.9s.9 1.8 2.1 1.8c1.3 0 2.3-.8 2.8-1.6',
  styles: 'M4 4.5h7v5.5H4zM14 5.5h6M14 9h4M4 14h16M4 18.5h11',
  outline: 'M5 6h.01M9 6h11M9 12h.01M13 12h7M9 18h.01M13 18h7',
  review: 'M6 3.5h8l4 4v13H6zM9 13.5l2.2 2.2 4.3-4.7',
  page: 'M5 3h14v18H5zM8.5 7h7M8.5 7v10M15.5 7v10M8.5 17h7',
  docs: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  undo: 'M9 6.5L5 10.5l4 4M5 10.5h9.5a5 5 0 0 1 0 10H12',
  redo: 'M15 6.5l4 4-4 4M19 10.5H9.5a5 5 0 0 0 0 10H12',
  export: 'M12 14.5V3.5M8 7.5l4-4 4 4M5 12v8h14v-8',
  chevron: 'M7 10l5 5 5-5',
  chevronLeft: 'M14.5 6l-6 6 6 6',
  chevronRight: 'M9.5 6l6 6-6 6',
  textColor: 'M7 15L12 4l5 11M8.8 11h6.4',
  link: 'M10.5 13.5a4 4 0 0 0 5.6 0l2.8-2.8a4 4 0 0 0-5.6-5.7l-1.2 1.2M13.5 10.5a4 4 0 0 0-5.6 0l-2.8 2.8a4 4 0 0 0 5.6 5.7l1.2-1.2',
  minus: 'M6 12h12',
  plus: 'M12 6v12M6 12h12',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  rowAbove: 'M4 12h16v8H4zM4 16h16M12 3v6M9 6h6',
  rowBelow: 'M4 4h16v8H4zM4 8h16M12 15v6M9 18h6',
  colLeft: 'M12 4h8v16h-8zM16 4v16M3 12h6M6 9v6',
  colRight: 'M4 4h8v16H4zM8 4v16M15 12h6M18 9v6',
  rowDelete: 'M4 4h16v6H4zM4 14h16v6H4zM9.5 7l5 0M10 15.5l4 3M14 15.5l-4 3',
  colDelete: 'M4 4h6v16H4zM14 4h6v16h-6zM15.5 10l3 4M18.5 10l-3 4',
  merge: 'M4 5h16v14H4zM9 12H4M20 12h-5M12 9l3 3-3 3M12 9l-3 3 3 3',
  split: 'M4 5h16v14H4zM12 5v14M7.5 10l-2 2 2 2M16.5 10l2 2-2 2',
  next: 'M6 6l6 6-6 6M13 6l6 6-6 6',
  reply: 'M9.5 7L4 12l5.5 5M4 12h9a7 7 0 0 1 7 7',
  resolve: 'M4 4.5h16v11.5h-8.5L6.5 20v-4H4zM8.5 10l2.5 2.5L16 7.5',
  folder: 'M3.5 6.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4',
  zoomIn: 'M10.5 4.5a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM15 15l5 5M10.5 8v5M8 10.5h5',
  zoomOut: 'M10.5 4.5a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM15 15l5 5M8 10.5h5',
  fitWidth: 'M3.5 12h17M7 8.5L3.5 12 7 15.5M17 8.5l3.5 3.5-3.5 3.5M3.5 4v3M20.5 4v3M3.5 17v3M20.5 17v3',
  promote: 'M10 12h10M14 6h6M14 18h6M7 8l-4 4 4 4',
  demote: 'M4 12h10M4 6h6M4 18h6M17 8l4 4-4 4',
  track: 'M4 19.5h16M6 16l9.5-9.5a2.1 2.1 0 0 1 3 3L9 19H6z',
  back: 'M10 6l-6 6 6 6M4 12h16',
  pageBreak: 'M5 3v5h14V3M5 21v-5h14v5M3 12h2.5M8 12h3M13 12h3M18.5 12H21',
  rule: 'M4 12h16M4 7h.01M4 17h.01',
  date: 'M4 6h16v14H4zM4 10h16M8.5 3.5V7M15.5 3.5V7',
  textBox: 'M4 5h16v14H4zM8 9h8M12 9v7',
  picture: 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9.2a.2.2 0 1 0 0 .01',
  alignLeft: 'M4 6h16M4 10h10M4 14h16M4 18h10',
  alignCenter: 'M4 6h16M7 10h10M4 14h16M7 18h10',
  alignRight: 'M4 6h16M10 10h10M4 14h16M10 18h10',
  justify: 'M4 6h16M4 10h16M4 14h16M4 18h16',
  bullets: 'M5 6.5h.01M5 12h.01M5 17.5h.01M9.5 6.5H20M9.5 12H20M9.5 17.5H20',
  numbering: 'M4 4.5h1.5V9M4 9h3M4 14.5c.4-.6 2.9-.7 2.9.6 0 1.2-2.9 2.2-2.9 3.9h3M10.5 6.5H20M10.5 12H20M10.5 17.5H20',
  marks: 'M13 4v16M17 4v16M19 4h-8.5a4 4 0 0 0 0 8H13',
  paste: 'M8 4.5h8v3H8zM6.5 6H5v14h14V6h-1.5M9 12h6M9 16h4',
  cut: 'M6.5 17.5a2.5 2.5 0 1 0 0 .01M17.5 17.5a2.5 2.5 0 1 0 0 .01M8.5 15.5L17 4M15.5 15.5L7 4',
  copy: 'M8 8h11v12H8zM5 16V4h11',
  duplicate: 'M9 9h11v11H9zM5.5 15H4V4h11v1.5M14.5 12v5M12 14.5h5',
  trash: 'M4.5 6.5h15M9 6.5V4h6v2.5M6.5 6.5L7.5 20h9l1-13.5M10.5 10.5v5.5M13.5 10.5v5.5',
  selectAll: 'M4 7V4h3M10.5 4h3M17 4h3v3M20 10.5v3M20 17v3h-3M13.5 20h-3M7 20H4v-3M4 13.5v-3M8.5 8.5h7v7h-7z',
  play: 'M7.5 4.5l11 7.5-11 7.5z',
  pause: 'M8.5 5v14M15.5 5v14',
  stop: 'M6.5 6.5h11v11h-11z',
  speak: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9.5a4 4 0 0 1 0 5M18 7a7.5 7.5 0 0 1 0 10',
  timer: 'M12 6.5a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM12 10v3.5l2.5 1.5M9.5 3.5h5M12 3.5v3',
  home: 'M4 11l8-6.5 8 6.5M6 9.5V20h12V9.5M10 20v-5.5h4V20',
  info: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM12 11v5.5M12 7.8v.01',
  recover: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4v4h4M12 8v4.5l3 2',
  save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
  saveAs: 'M5 4h11l3 3v6M8 4v5h7V4M5 4v16h6M14.5 20l5.5-5.5-2-2-5.5 5.5V20z',
  print: 'M7 9V4h10v5M7 17H4.5v-7.5h15V17H17M7 14h10v6H7z',
  options: 'M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM19.4 13.5l1.6 1.2-2 3.4-1.9-.7a7 7 0 0 1-2.1 1.2L14.7 21h-4l-.3-2.4a7 7 0 0 1-2.1-1.2l-1.9.7-2-3.4 1.6-1.2a7 7 0 0 1 0-2.4L4.4 9.9l2-3.4 1.9.7a7 7 0 0 1 2.1-1.2L10.7 3h4l.3 2.4a7 7 0 0 1 2.1 1.2l1.9-.7 2 3.4-1.6 1.2a7 7 0 0 1 0 2.4z',
} as const;

export type IconName = keyof typeof paths;
const dotted = new Set<IconName>(['outline', 'rule']);

/** An outline icon, hidden from assistive tech (the control carries the label). */
export function Icon({ name, size }: { name: IconName; size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor"
    strokeWidth={dotted.has(name) ? 2.9 : 2.35} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d={paths[name]} />
  </svg>;
}

/** A 44 pt icon or text button. */
export function ChromeButton({ label, icon, children, onPress, disabled, pressed, expanded, className, title, describedBy }: {
  label: string; icon?: IconName | undefined; children?: ReactNode; onPress?: (() => void) | undefined; disabled?: boolean | undefined;
  pressed?: boolean | undefined; expanded?: boolean | undefined; className?: string | undefined; title?: string | undefined; describedBy?: string | undefined;
}) {
  return <button type="button" className={'qf-btn' + (className ? ' ' + className : '')} aria-label={label}
    style={{ borderRadius: forgeRadius.sm }}
    title={title ?? label} disabled={disabled} aria-pressed={pressed} aria-expanded={expanded}
    aria-describedby={describedBy}
    onClick={onPress}>
    {icon && <Icon name={icon} />}
    {children}
  </button>;
}

type ToolStrip = {
  clientWidth: number;
  scrollLeft: number;
  scrollWidth: number;
  parentElement: { clientWidth: number };
  firstElementChild: { offsetWidth: number };
  scrollBy(options: { left: number }): void;
  querySelectorAll(selector: string): ArrayLike<{ focus(): void }>;
};

/** Preserve native swiping and reveal paging buttons only when the tools cannot fit. */
export function FormatToolbar({ children }: { children: ReactNode }) {
  const strip = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ earlier: false, later: false });
  const measure = () => {
    const node = strip.current as unknown as ToolStrip | null;
    if (!node) return;
    // Measure against the space before the paging buttons take their share.
    const overflow = node.firstElementChild.offsetWidth > node.parentElement.clientWidth;
    const earlier = overflow && node.scrollLeft > 0.5;
    const later = overflow && node.scrollWidth - node.clientWidth - node.scrollLeft > 0.5;
    setEdges(prev => prev.earlier === earlier && prev.later === later ? prev : { earlier, later });
  };
  useLayoutEffect(() => {
    const node = strip.current as unknown as ToolStrip;
    measure();
    const Resize = (globalThis as unknown as {
      ResizeObserver?: new (handler: () => void) => { observe(element: unknown): void; disconnect(): void };
    }).ResizeObserver;
    if (!Resize) return;
    const observer = new Resize(measure);
    observer.observe(node.parentElement);
    observer.observe(node.firstElementChild);
    return () => observer.disconnect();
  }, []);
  const page = (direction: number) => {
    const node = strip.current as unknown as ToolStrip;
    node.scrollBy({ left: direction * Math.max(44, node.clientWidth - 48) });
  };
  const paged = edges.earlier || edges.later;
  return <div className="qe-format-frame">
    {paged && <ChromeButton label="Previous formatting tools" icon="chevronLeft" disabled={!edges.earlier} onPress={() => page(-1)} />}
    <div className="qe-format" ref={strip} role="toolbar" aria-label="Formatting" onScroll={measure} onKeyDown={event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      const buttons = Array.from((event.currentTarget as unknown as ToolStrip).querySelectorAll('button:enabled'));
      const index = buttons.findIndex(button => button === (event.target as unknown));
      if (index < 0) return; // Keep native cursor movement in the link and comment fields.
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
        : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
      event.preventDefault();
      buttons[next]?.focus();
    }}>
      <div className="qe-format-track">{children}</div>
    </div>
    {paged && <ChromeButton label="Next formatting tools" icon="chevronRight" disabled={!edges.later} onPress={() => page(1)} />}
  </div>;
}
