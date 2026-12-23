import type { Studio } from '@nitro-forge/studio-layout';

export const APP_MANIFESTS: Record<Studio, { task: string; detail: string; glyph: string; category: string }> = {
  quill: { task: 'Write a document', detail: 'Type an essay, work on a draft, or open a Word document.', glyph: 'text', category: 'Writing' },
  prism: { task: 'Design an artwork', detail: 'Illustrate, paint and compose layouts.', glyph: 'brush', category: 'Vector, pixel & layout' },
  tally: { task: 'Open a spreadsheet', detail: 'Organize figures, formulas and sheets.', glyph: 'table', category: 'Spreadsheets' },
  pitch: { task: 'Build a presentation', detail: 'Arrange slides, text and visual elements.', glyph: 'slide', category: 'Presentations' },
  folio: { task: 'Work with a PDF', detail: 'Inspect pages, rotate and annotate a document.', glyph: 'pdf', category: 'PDF documents' },
  splice: { task: 'Edit a video timeline', detail: 'Arrange sources, clips and timing.', glyph: 'scissors', category: 'Video' },
  cadence: { task: 'Make an audio project', detail: 'Work with tracks, notes and arrangements.', glyph: 'music', category: 'Audio' },
  photo: { task: 'Organize a photo catalog', detail: 'Rate originals, manage versions and preview develop recipes.', glyph: 'image', category: 'Photography' },
  motion: { task: 'Build a motion composition', detail: 'Animate layers, evaluate frames and render previews.', glyph: 'play', category: 'Motion' },
  design: { task: 'Design an interface', detail: 'Arrange frames, text and components on a canvas.', glyph: 'color-wheel', category: 'Design' },
  draft: { task: 'Draw a CAD document', detail: 'Draft geometry, constraints and paper-space sheets.', glyph: 'pencil', category: 'CAD drafting' },
};


/** Steel detail every mark shares, and the graphite tile behind it. */
const steel = '#E6E8EC';
export const MARK_GROUND = { top: '#2A2E36', bottom: '#14161A' } as const;
const bar = (x: number, y: number, w: number, h: number, fill: string, r = 16) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const shape = (points: string, fill: string) =>
  `<polygon points="${points}" fill="${fill}" stroke="${fill}" stroke-width="16" stroke-linejoin="round"/>`;

/**
 * Launcher icon family as in-app marks: colour and glyph match
 * `tooling/brand/icon-family.mjs` (1024 grid); `app-manifest.test.ts` compares them.
 * `accent` is the same hue lifted until it reaches 4.5:1 on Forge's dark chrome.
 */
export const APP_MARKS = {
  suite: { colour: '#F3E7D3', accent: '#F3E7D3', glyph: shape('280,680 344,424 680,424 744,680', '#F3E7D3') + shape('352,344 672,344 672,392 352,392', steel) },
  prism: { colour: '#9C5FE6', accent: '#B98CF2', glyph: shape('512,280 736,668 288,668', '#9C5FE6') + bar(232, 496, 150, 48, steel, 8) },
  quill: { colour: '#4F77E8', accent: '#86A3F5', glyph: bar(288, 368, 448, 64, '#4F77E8') + bar(288, 480, 448, 64, '#4F77E8') + bar(288, 592, 256, 64, '#4F77E8') + bar(584, 568, 48, 112, steel, 8) },
  tally: { colour: '#33B38B', accent: '#4FCBA4', glyph: [320, 459, 597].map((y, row) => [320, 459, 597].map((x, col) => bar(x, y, 107, 107, row === 1 && col === 2 ? steel : '#33B38B', 12)).join('')).join('') },
  pitch: { colour: '#F07C2F', accent: '#F59555', glyph: bar(272, 336, 480, 272, '#F07C2F') + bar(488, 600, 48, 96, steel, 0) + bar(400, 688, 224, 48, steel, 8) },
  folio: { colour: '#DE4339', accent: '#F58278', glyph: shape('336,304 584,304 688,408 688,720 336,720', '#DE4339') + shape('584,304 584,408 688,408', steel) },
  splice: { colour: '#E3B23D', accent: '#E9BE57', glyph: bar(272, 400, 320, 96, '#E3B23D') + bar(432, 528, 320, 96, '#E3B23D') + bar(488, 344, 48, 336, steel, 8) + bar(464, 320, 96, 56, steel, 12) },
  cadence: { colour: '#40B5DB', accent: '#5FC6E8', glyph: ([[272, 160], [376, 320], [480, 448], [584, 272], [688, 192]] as const).map(([x, h], i) => bar(x, 512 - h / 2, 64, h, i === 2 ? steel : '#40B5DB', 32)).join('') },
} as const;
export type AppMarkId = keyof typeof APP_MARKS;
