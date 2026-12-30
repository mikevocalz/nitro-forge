/** A starter file, made on demand as a genuine Word, Excel or PowerPoint file. */
export interface Template { id: string; name: string; about: string; make(): Uint8Array }
export type TemplateStudio = 'quill' | 'tally' | 'pitch';
export const templateFormat = { quill: 'docx', tally: 'xlsx', pitch: 'pptx' } as const;

export async function loadTemplates(studio: TemplateStudio): Promise<Template[]> {
  if (studio === 'quill') return (await import('./documents.ts')).documents;
  if (studio === 'tally') return (await import('./workbooks.ts')).workbooks;
  return (await import('./decks.ts')).decks;
}
