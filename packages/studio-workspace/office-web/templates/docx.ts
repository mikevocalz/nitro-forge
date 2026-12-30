import { pack, xml } from './package.ts';

/** Sizes in points, colours as RRGGBB. */
export interface Run { t: string; b?: boolean; i?: boolean; color?: string; size?: number; font?: string }
export interface Para {
  text?: string | (string | Run)[]; style?: string; align?: 'left' | 'center' | 'right'; before?: number; after?: number;
  line?: number; rule?: string; tab?: number; color?: string; size?: number; b?: boolean; keep?: boolean; list?: boolean; indent?: number;
}
export interface Cell { body: (Para | string)[]; fill?: string; span?: number; middle?: boolean }
export interface Table { widths: number[]; rows: (Cell | Para | string)[][]; lines?: string; head?: { fill: string; color: string }; pad?: number }
export type Block = Para | Table | string;
export interface Look { body: string; display: string; ink: string; accent: string; size?: number; margin?: number; titleSize?: number; footer?: string }

const tw = (points: number) => Math.round(points * 20);
const alt: Record<string, string> = { 'Source Serif 4': 'Georgia', 'Source Sans 3': 'Calibri', Inter: 'Arial' };

function run(value: string | Run, base: Para): string {
  const { t, b = base.b, i, color = base.color, size = base.size, font } = typeof value === 'string' ? { t: value } as Run : value;
  const props = (font ? `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>` : '') + (b ? '<w:b/>' : '') + (i ? '<w:i/>' : '')
    + (color ? `<w:color w:val="${color}"/>` : '') + (size ? `<w:sz w:val="${size * 2}"/><w:szCs w:val="${size * 2}"/>` : '');
  return t.split('\t').map((part, n) => `<w:r>${props && `<w:rPr>${props}</w:rPr>`}${n ? '<w:tab/>' : ''}<w:t xml:space="preserve">${xml(part)}</w:t></w:r>`).join('');
}

function para(value: Para | string): string {
  const p = typeof value === 'string' ? { text: value } : value;
  const spacing = p.before !== undefined || p.after !== undefined || p.line
    ? `<w:spacing${p.before !== undefined ? ` w:before="${tw(p.before)}"` : ''}${p.after !== undefined ? ` w:after="${tw(p.after)}"` : ''}${p.line ? ` w:line="${Math.round(p.line * 240)}" w:lineRule="auto"` : ''}/>` : '';
  const props = (p.style ? `<w:pStyle w:val="${p.style}"/>` : '') + (p.keep ? '<w:keepNext/>' : '')
    + (p.list ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' : '')
    + (p.rule ? `<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="6" w:color="${p.rule}"/></w:pBdr>` : '')
    + (p.tab ? `<w:tabs><w:tab w:val="right" w:pos="${tw(p.tab)}"/></w:tabs>` : '') + spacing
    + (p.indent ? `<w:ind w:left="${tw(p.indent)}"/>` : '') + (p.align ? `<w:jc w:val="${p.align}"/>` : '');
  const { text = '' } = p;
  return `<w:p>${props && `<w:pPr>${props}</w:pPr>`}${(Array.isArray(text) ? text : [text]).filter(part => part !== '').map(part => run(part, p)).join('')}</w:p>`;
}

const isCell = (value: Cell | Para | string): value is Cell => typeof value === 'object' && 'body' in value;
function table({ widths, rows, lines, head, pad = 5 }: Table): string {
  const line = (side: string) => lines ? `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="${lines}"/>` : `<w:${side} w:val="nil"/>`;
  const cell = (value: Cell | Para | string, column: number, row: number) => {
    const { body, fill, span = 1, middle } = isCell(value) ? value : { body: [value] } as Cell;
    const top = head && row === 0;
    const shade = top ? head.fill : fill;
    const width = widths.slice(column, column + span).reduce((a, b) => a + b, 0);
    return `<w:tc><w:tcPr><w:tcW w:w="${tw(width)}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${shade}"/>` : ''}${middle || top ? '<w:vAlign w:val="center"/>' : ''}</w:tcPr>`
      + body.map(item => para({ after: 0, before: 0, ...(typeof item === 'string' ? { text: item } : item), ...(top && { color: head.color, b: true }) })).join('') + '</w:tc>';
  };
  // Coloured tables line up with the text column at their edge, plain ones at their text.
  const filled = head || rows.some(row => row.some(value => isCell(value) && value.fill));
  return `<w:tbl><w:tblPr><w:tblW w:w="${tw(widths.reduce((a, b) => a + b, 0))}" w:type="dxa"/><w:tblInd w:w="${filled ? tw(pad * 1.4) : 0}" w:type="dxa"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/>${line('bottom')}<w:right w:val="nil"/>${line('insideH')}<w:insideV w:val="nil"/></w:tblBorders><w:tblLayout w:type="fixed"/>`
    + `<w:tblCellMar><w:top w:w="${tw(pad)}" w:type="dxa"/><w:left w:w="${tw(pad * 1.4)}" w:type="dxa"/><w:bottom w:w="${tw(pad)}" w:type="dxa"/><w:right w:w="${tw(pad * 1.4)}" w:type="dxa"/></w:tblCellMar></w:tblPr>`
    + `<w:tblGrid>${widths.map(w => `<w:gridCol w:w="${tw(w)}"/>`).join('')}</w:tblGrid>`
    + rows.map((cells, r) => {
      let column = 0;
      return `<w:tr><w:trPr><w:cantSplit/>${head && r === 0 ? '<w:tblHeader/>' : ''}</w:trPr>${cells.map(value => { const out = cell(value, column, r); column += isCell(value) ? value.span ?? 1 : 1; return out; }).join('')}</w:tr>`;
    }).join('') + '</w:tbl>';
}

const ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

/** A US Letter document. Headings, title and list are real styles, so the outline and later edits work. */
export function docx(look: Look, blocks: Block[]): Uint8Array {
  const { body, display, ink, accent, size = 10.5, margin = 72, titleSize = 30, footer } = look;
  const face = (name: string) => `<w:rFonts w:ascii="${name}" w:hAnsi="${name}" w:cs="${name}"/>`;
  const style = (id: string, name: string, props: string, runs: string, extra = '') =>
    `<w:style w:type="paragraph" w:styleId="${id}"${id === 'Normal' ? ' w:default="1"' : ''}><w:name w:val="${name}"/>${id === 'Normal' ? '' : '<w:basedOn w:val="Normal"/><w:next w:val="Normal"/>'}<w:qFormat/>${props && `<w:pPr>${props}</w:pPr>`}<w:rPr>${runs}</w:rPr>${extra}</w:style>`;
  const pt = (n: number) => `<w:sz w:val="${n * 2}"/><w:szCs w:val="${n * 2}"/>`;
  const styles = `<w:styles ${ns}><w:docDefaults><w:rPrDefault><w:rPr>${face(body)}<w:color w:val="${ink}"/>${pt(size)}<w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="${tw(8)}" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`
    + style('Normal', 'Normal', '', '')
    + style('Title', 'Title', `<w:keepNext/><w:spacing w:before="0" w:after="${tw(6)}" w:line="240" w:lineRule="auto"/>`, face(display) + `<w:color w:val="${ink}"/>` + pt(titleSize))
    + style('Subtitle', 'Subtitle', `<w:spacing w:after="${tw(18)}"/>`, `<w:color w:val="${accent}"/>` + pt(size + 2))
    + style('Heading1', 'heading 1', `<w:keepNext/><w:spacing w:before="${tw(18)}" w:after="${tw(4)}" w:line="264" w:lineRule="auto"/><w:outlineLvl w:val="0"/>`, face(display) + `<w:color w:val="${accent}"/>` + pt(16))
    + style('Heading2', 'heading 2', `<w:keepNext/><w:spacing w:before="${tw(12)}" w:after="${tw(2)}"/><w:outlineLvl w:val="1"/>`, '<w:b/>' + `<w:color w:val="${ink}"/>` + pt(size + 1))
    + style('ListBullet', 'List Bullet', `<w:numPr><w:numId w:val="1"/></w:numPr><w:spacing w:after="${tw(4)}"/>`, '')
    + '</w:styles>';
  const sect = `<w:sectPr>${footer ? '<w:footerReference w:type="default" r:id="rId4"/>' : ''}<w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="${tw(margin)}" w:right="${tw(margin)}" w:bottom="${tw(margin)}" w:left="${tw(margin)}" w:header="${tw(36)}" w:footer="${tw(36)}" w:gutter="0"/></w:sectPr>`;
  const content = blocks.map((block, i) => typeof block === 'object' && 'rows' in block
    // Word needs a paragraph between two tables and after the last one.
    ? table(block) + (typeof blocks[i + 1] === 'object' && !('rows' in (blocks[i + 1] as object)) || typeof blocks[i + 1] === 'string' ? '' : para({ after: 0, size: 6 }))
    : para(block)).join('');
  return pack([
    { path: 'word/document.xml', type: 'wordprocessingml.document.main', body: `<w:document ${ns}><w:body>${content}${sect}</w:body></w:document>`,
      rels: [['rId1', 'styles', 'styles.xml'], ['rId2', 'numbering', 'numbering.xml'], ['rId3', 'fontTable', 'fontTable.xml'], ...(footer ? [['rId4', 'footer', 'footer1.xml'] as [string, string, string]] : [])] },
    { path: 'word/styles.xml', type: 'wordprocessingml.styles', body: styles },
    { path: 'word/numbering.xml', type: 'wordprocessingml.numbering', body: `<w:numbering ${ns}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${tw(18)}" w:hanging="${tw(14)}"/></w:pPr><w:rPr><w:color w:val="${accent}"/></w:rPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>` },
    // Word takes the alternative when the font is not installed.
    { path: 'word/fontTable.xml', type: 'wordprocessingml.fontTable', body: `<w:fonts ${ns}>${[...new Set([body, display])].map(name => `<w:font w:name="${name}">${alt[name] ? `<w:altName w:val="${alt[name]}"/>` : ''}</w:font>`).join('')}</w:fonts>` },
    ...(footer ? [{ path: 'word/footer1.xml', type: 'wordprocessingml.footer', body: `<w:ftr ${ns}><w:p><w:pPr><w:tabs><w:tab w:val="right" w:pos="${tw(612 - margin * 2)}"/></w:tabs></w:pPr>${run({ t: footer + '\t', color: accent, size: 8.5 }, {})}<w:r><w:rPr><w:color w:val="${accent}"/><w:sz w:val="17"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:color w:val="${accent}"/><w:sz w:val="17"/></w:rPr><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>` }] : []),
  ]);
}
