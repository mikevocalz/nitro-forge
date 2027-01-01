import type { Clip, EditAction, EditTarget } from '../../studio-workspace/office-web/contract';

type Execute = (id: string, params?: object) => Promise<unknown>;
type Selection = { anchor: { story?: unknown }; focus: object; text?: string };

export async function editTarget(execute: Execute): Promise<EditTarget> {
  const { anchor, focus, text } = await execute('document.selection') as Selection;
  const range = JSON.stringify(anchor) !== JSON.stringify(focus);
  const words = text?.trim().split(/\s+/).length ?? 0;
  return {
    label: !range ? 'Paragraph' : !text?.trim() ? 'Selected object' : words === 1 ? '1 word' : words.toLocaleString() + ' words',
    can: { cut: range, copy: range, paste: true, duplicate: true, delete: range, selectAll: true },
  };
}

export async function runEdit(execute: Execute, action: EditAction, clip?: Clip): Promise<Clip | undefined> {
  switch (action) {
    case 'cut': case 'copy': return await execute('edit.' + action) as Clip;
    case 'paste':
      if (clip?.image) await execute('insert.picture', { path: 'Pasted picture.' + clip.image.type.slice(6), data: clip.image.base64 });
      else await execute('edit.paste', clip ? { text: clip.text, ...(clip.html && { html: clip.html }) } : {});
      return;
    case 'duplicate': {
      const { anchor, focus } = await execute('document.selection') as Selection;
      // With only a caret, the paragraph around it is repeated below.
      const paragraph = JSON.stringify(anchor) === JSON.stringify(focus);
      if (paragraph) await execute('select.paragraph');
      await execute('edit.copy');
      await execute('select.collapse', { end: true });
      if (paragraph) await execute('text.newParagraph');
      await execute('edit.paste');
      return;
    }
    case 'delete': await execute('text.delete'); return;
    case 'selectAll': await execute('select.all');
  }
}
