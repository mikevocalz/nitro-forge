import { strToU8, zipSync, type Zippable } from 'fflate';

export const xml = (text: string | number) => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

export interface Part { path: string; type: string; body: string; rels?: [id: string, kind: string, target: string][] }

const relations = (rels: [string, string, string][]) => head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
  + rels.map(([id, kind, target]) => `<Relationship Id="${id}" Type="${office}/${kind}" Target="${target}"/>`).join('') + '</Relationships>';

/** An Office file from its parts. The first part is the main one. The same parts always give the same bytes. */
export function pack(parts: Part[], pictures: Uint8Array[] = []): Uint8Array {
  const files: Record<string, Uint8Array> = {};
  files['[Content_Types].xml'] = strToU8(head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' + (pictures.length ? '<Default Extension="jpeg" ContentType="image/jpeg"/>' : '')
    + parts.map(part => `<Override PartName="/${part.path}" ContentType="application/vnd.openxmlformats-officedocument.${part.type}+xml"/>`).join('') + '</Types>');
  files['_rels/.rels'] = strToU8(relations([['rId1', 'officeDocument', parts[0]!.path]]));
  for (const { path, body, rels } of parts) {
    files[path] = strToU8(head + body);
    if (rels?.length) files[path.replace(/([^/]+)$/, '_rels/$1.rels')] = strToU8(relations(rels));
  }
  const entries: Zippable = { ...files };
  // JPEGs do not get smaller, so they are stored as they are.
  pictures.forEach((bytes, i) => { entries[`ppt/media/image${i + 1}.jpeg`] = [bytes, { level: 0 }]; });
  return zipSync(entries, { level: 9, mtime: new Date(2026, 0, 1) });
}
