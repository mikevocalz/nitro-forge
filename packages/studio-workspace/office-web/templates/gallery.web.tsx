/// <reference lib="dom" />
import { useEffect, useState } from 'react';
import { loadTemplates, type Template, type TemplateStudio } from './index';

type Entry = Omit<Template, 'make'> & Partial<Pick<Template, 'make'>>;
const nouns = { quill: 'document', tally: 'workbook', pitch: 'presentation' } as const;

/** Starter files with pictures of the files themselves, drawn by the engine that opens them. */
export function TemplateGallery({ studio, disabled, busy, extra = [], pick }: {
  studio: TemplateStudio; disabled: boolean;
  /** The one being opened. */
  busy?: string | null | undefined;
  /** Files the engine makes itself. They come last. */
  extra?: Entry[];
  pick(template: Entry): void;
}) {
  const [list, setList] = useState<Entry[]>([]);
  const [pictures, setPictures] = useState<Record<string, { src: string }>>({});
  useEffect(() => {
    let live = true;
    void Promise.all([loadTemplates(studio), import('./thumbs')]).then(([templates, { thumbs }]) => {
      if (!live) return;
      setList(templates);
      setPictures(thumbs);
    }, () => {});
    return () => { live = false; };
  }, [studio]);
  return <ul className="nf-templates" data-studio={studio}>{[...list, ...extra].map(template => {
    const picture = pictures[studio + '/' + template.id];
    return <li key={template.id}>
      <button type="button" className="rounded-sm" disabled={disabled} aria-label={`New ${template.name} ${nouns[studio]}`} onClick={() => pick(template)}>
        <span className="nf-cover rounded-sm">{picture && <img src={picture.src} alt="" />}</span>
        <strong>{busy === template.name ? 'Opening…' : template.name}</strong><small className="nf-about">{template.about}</small>
      </button>
    </li>;
  })}</ul>;
}

export const galleryCss = `
.nf-templates { list-style:none; margin:0; padding:0; display:grid; gap:20px 16px; grid-template-columns:repeat(auto-fill,minmax(168px,1fr)); }
.nf-templates[data-studio=quill] { grid-template-columns:repeat(auto-fill,minmax(148px,1fr)); }
.nf-templates button { display:flex; flex-direction:column; width:100%; padding:0; border:0; background:none; color:inherit; font:inherit; text-align:left; cursor:pointer; }
.nf-templates button:disabled { cursor:default; }
.nf-templates button:focus-visible { outline:2px solid var(--qs-color,var(--qf-accent)); outline-offset:4px; }
.nf-cover { display:block; width:100%; aspect-ratio:4/3; overflow:hidden; background:#fff; box-shadow:0 0 0 1px #0003,0 2px 8px #0003; }
[data-studio=quill] > li .nf-cover { aspect-ratio:17/22; }
[data-studio=pitch] > li .nf-cover { aspect-ratio:16/9; }
.nf-cover img { display:block; width:100%; height:100%; object-fit:cover; object-position:top left; }
.nf-templates strong { margin-top:9px; font-size:13px; font-weight:650; }
.nf-templates.nf-templates small.nf-about { margin:2px 0 0; font-size:12px; line-height:1.35; color:var(--qd-muted,var(--qf-muted)); }
@media (hover:hover) { .nf-templates button:hover:not(:disabled) .nf-cover { box-shadow:0 0 0 2px var(--qs-color,var(--qf-accent)); } }
@media (pointer:coarse) and (min-width:700px) and (min-height:560px) { .nf-templates strong { font-size:15px; } .nf-templates.nf-templates small.nf-about { font-size:13px; } }
`;
