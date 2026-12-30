import { pack, xml, type Part } from './package.ts';

type Box = [x: number, y: number, width: number, height: number];
export interface TextShape {
  at: Box; text: string | string[]; size: number; color: string; b?: boolean; display?: boolean; align?: 'l' | 'ctr' | 'r'; anchor?: 't' | 'ctr' | 'b';
  /** Makes this the slide's title or body, for the outline and screen readers. */
  as?: 'title' | 'body'; bullets?: boolean; line?: number; gap?: number; fill?: string; pad?: number;
}
export interface Mark { shape: 'rect' | 'ellipse' | 'roundRect' | 'triangle' | 'line'; at: Box; fill?: string; stroke?: string; width?: number }
export interface Grid { grid: string[][]; at: Box; widths: number[]; head: string; headText: string; line: string; color: string; size: number }
/** A JPEG. `crop` is the share cut from each side: left, top, right, bottom. */
export interface Picture { jpeg: Uint8Array; at: Box; alt: string; crop?: [number, number, number, number] }
export type Item = TextShape | Mark | Grid | Picture;
export interface Slide { bg: string; items: Item[]; notes: string }
export interface Deck { display: string; body: string; colors: [dark: string, light: string, ...accents: string[]]; slides: Slide[] }

const emu = (points: number) => Math.round(points * 12700);
const a = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const solid = (color: string) => `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>`;
const frame = ([x, y, w, h]: Box, tag = 'a') => `<${tag}:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></${tag}:xfrm>`;
const tree = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';

function item(value: Item, id: number, body: string, picture: (jpeg: Uint8Array) => string): string {
  if ('jpeg' in value) {
    const { jpeg, at, alt, crop } = value;
    const cut = crop?.some(side => side > 0) ? `<a:srcRect${['l', 't', 'r', 'b'].map((side, i) => ` ${side}="${Math.round(crop[i]! * 1e5)}"`).join('')}/>` : '';
    return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Picture ${id}" descr="${xml(alt)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${picture(jpeg)}"/>${cut}<a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${frame(at)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
  }
  if ('grid' in value) {
    const { grid, at, widths, head, headText, line, color, size } = value;
    const height = at[3] / grid.length;
    const edge = (side: string, stroke?: string) => stroke ? `<a:${side} w="9525">${solid(stroke)}</a:${side}>` : `<a:${side} w="0"><a:noFill/></a:${side}>`;
    return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Table ${id}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>${frame(at, 'p')}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/><a:tblGrid>${widths.map(w => `<a:gridCol w="${emu(w)}"/>`).join('')}</a:tblGrid>`
      + grid.map((row, r) => `<a:tr h="${emu(height)}">${row.map(text => `<a:tc><a:txBody><a:bodyPr/><a:p><a:r><a:rPr lang="en-US" sz="${size * 100}" b="${r ? 0 : 1}">${solid(r ? color : headText)}<a:latin typeface="${body}"/></a:rPr><a:t>${xml(text)}</a:t></a:r></a:p></a:txBody><a:tcPr anchor="ctr">${edge('lnL')}${edge('lnR')}${edge('lnT')}${edge('lnB', line)}${r ? '<a:noFill/>' : solid(head)}</a:tcPr></a:tc>`).join('')}</a:tr>`).join('') + '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>';
  }
  if ('shape' in value) {
    const { shape, at, fill, stroke, width = 1 } = value;
    const look = `<p:spPr>${frame(at)}<a:prstGeom prst="${shape}"><a:avLst/></a:prstGeom>${fill ? solid(fill) : '<a:noFill/>'}<a:ln w="${emu(width)}">${stroke ? solid(stroke) : '<a:noFill/>'}</a:ln></p:spPr>`;
    return shape === 'line' ? `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${id}" name="Line ${id}"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr>${look}</p:cxnSp>`
      : `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Shape ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>${look}<p:txBody><a:bodyPr/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp>`;
  }
  const { at, text, size, color, b, display, align = 'l', anchor = 't', as, bullets, line = 1.1, gap = 6, fill, pad = 0 } = value;
  const lines = Array.isArray(text) ? text : [text];
  const role = as === 'title' ? '<p:ph type="title"/>' : as === 'body' ? '<p:ph type="body" idx="1"/>' : '';
  const inset = emu(pad);
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${as === 'title' ? 'Title' : as === 'body' ? 'Content' : 'Text'} ${id}"/><p:cNvSpPr${role ? '><a:spLocks noGrp="1"/></p:cNvSpPr>' : ' txBox="1"/>'}<p:nvPr>${role}</p:nvPr></p:nvSpPr><p:spPr>${frame(at)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill ? solid(fill) : '<a:noFill/>'}</p:spPr>`
    + `<p:txBody><a:bodyPr wrap="square" lIns="${inset}" tIns="${inset}" rIns="${inset}" bIns="${inset}" anchor="${anchor}"><a:noAutofit/></a:bodyPr><a:lstStyle/>${lines.map(words => `<a:p><a:pPr algn="${align}"${bullets ? ` marL="${emu(size * .9)}" indent="${emu(-size * .9)}"` : ' marL="0" indent="0"'}><a:lnSpc><a:spcPct val="${Math.round(line * 1e5)}"/></a:lnSpc><a:spcAft><a:spcPts val="${gap * 100}"/></a:spcAft>${bullets ? '<a:buFont typeface="Arial"/><a:buChar char="•"/>' : '<a:buNone/>'}</a:pPr><a:r><a:rPr lang="en-US" sz="${size * 100}" b="${Number(!!b)}">${solid(color)}<a:latin typeface="${display ? '+mj-lt' : '+mn-lt'}"/></a:rPr><a:t>${xml(words)}</a:t></a:r></a:p>`).join('')}</p:txBody></p:sp>`;
}

function theme({ display, body, colors: [dark, light, ...accents] }: Deck) {
  const slot = (name: string, color: string) => `<a:${name}><a:srgbClr val="${color}"/></a:${name}>`;
  const accent = (i: number) => accents[i % accents.length]!;
  const fills = solid('FFFFFF').replace('<a:srgbClr val="FFFFFF"/>', '<a:schemeClr val="phClr"/>');
  return `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office Theme"><a:themeElements><a:clrScheme name="Office">${slot('dk1', dark)}${slot('lt1', light)}${slot('dk2', accent(0))}${slot('lt2', light)}${[0, 1, 2, 3, 4, 5].map(i => slot('accent' + (i + 1), accent(i))).join('')}${slot('hlink', accent(0))}${slot('folHlink', accent(1))}</a:clrScheme>`
    + `<a:fontScheme name="Office"><a:majorFont><a:latin typeface="${display}"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="${body}"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>`
    + `<a:fmtScheme name="Office"><a:fillStyleLst>${fills.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${`<a:ln w="9525">${fills}</a:ln>`.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fills.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
}

/** A widescreen deck. Titles and body text are placeholders, and fonts and colours come from the theme. */
export function pptx(deck: Deck): Uint8Array {
  const { slides, colors: [dark, light], body } = deck;
  const place = (type: string, at: Box, prompt: string, idx = '') => `<p:sp><p:nvSpPr><p:cNvPr id="${type === 'title' ? 2 : 3}" name="${prompt}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="${type}"${idx}/></p:nvPr></p:nvSpPr><p:spPr>${frame(at)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr lIns="0" tIns="0" rIns="0" bIns="0"/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>${prompt}</a:t></a:r></a:p></p:txBody></p:sp>`;
  const title: Box = [56, 48, 848, 72], text: Box = [56, 140, 848, 344];
  const map = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
  const level = (size: number, font: string, bullet: string) => Array.from({ length: 5 }, (_, i) => `<a:lvl${i + 1}pPr marL="${bullet ? emu(18 + i * 18) : 0}" indent="${bullet ? emu(-16) : 0}" algn="l">${bullet || '<a:buNone/>'}<a:defRPr sz="${(size - i * 2) * 100}"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="${font}"/></a:defRPr></a:lvl${i + 1}pPr>`).join('');
  const layouts: [string, string, string][] = [
    ['titleOnly', 'Title Only', place('title', title, 'Click to add title')],
    ['obj', 'Title and Content', place('title', title, 'Click to add title') + place('body', text, 'Click to add text', ' idx="1"')],
    ['blank', 'Blank', '']];
  const media: Uint8Array[] = [];
  const layoutOf = (slide: Slide) => slide.items.some(i => 'as' in i && i.as === 'body') ? 2 : slide.items.some(i => 'as' in i && i.as === 'title') ? 1 : 3;
  const kind = (name: string) => `presentationml.${name}`;
  return pack([
    { path: 'ppt/presentation.xml', type: kind('presentation.main'),
      rels: [['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'notesMaster', 'notesMasters/notesMaster1.xml'], ['rId3', 'theme', 'theme/theme1.xml'], ...slides.map((_, i) => [`rId${i + 10}`, 'slide', `slides/slide${i + 1}.xml`] as [string, string, string])],
      body: `<p:presentation ${a}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 10}"/>`).join('')}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>` },
    { path: 'ppt/theme/theme1.xml', type: 'theme', body: theme(deck) },
    { path: 'ppt/theme/theme2.xml', type: 'theme', body: theme(deck) },
    { path: 'ppt/slideMasters/slideMaster1.xml', type: kind('slideMaster'), rels: [...layouts.map((_, i) => [`rId${i + 1}`, 'slideLayout', `../slideLayouts/slideLayout${i + 1}.xml`] as [string, string, string]), ['rId9', 'theme', '../theme/theme1.xml']],
      body: `<p:sldMaster ${a}><p:cSld><p:bg><p:bgPr>${solid(light)}<a:effectLst/></p:bgPr></p:bg><p:spTree>${tree}${place('title', title, 'Click to add title')}${place('body', text, 'Click to add text', ' idx="1"')}</p:spTree></p:cSld>${map}<p:sldLayoutIdLst>${layouts.map((_, i) => `<p:sldLayoutId id="${2147483649 + i}" r:id="rId${i + 1}"/>`).join('')}</p:sldLayoutIdLst><p:txStyles><p:titleStyle>${level(36, '+mj-lt', '').split('</a:lvl1pPr>')[0]}</a:lvl1pPr></p:titleStyle><p:bodyStyle>${level(20, '+mn-lt', '<a:buFont typeface="Arial"/><a:buChar char="•"/>')}</p:bodyStyle><p:otherStyle>${level(16, '+mn-lt', '')}</p:otherStyle></p:txStyles></p:sldMaster>` },
    ...layouts.map(([type, name, items], i): Part => ({ path: `ppt/slideLayouts/slideLayout${i + 1}.xml`, type: kind('slideLayout'), rels: [['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']],
      body: `<p:sldLayout ${a} type="${type}"><p:cSld name="${name}"><p:spTree>${tree}${items}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>` })),
    { path: 'ppt/notesMasters/notesMaster1.xml', type: kind('notesMaster'), rels: [['rId1', 'theme', '../theme/theme2.xml']],
      body: `<p:notesMaster ${a}><p:cSld><p:bg><p:bgPr>${solid('FFFFFF')}<a:effectLst/></p:bgPr></p:bg><p:spTree>${tree}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide image"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr>${frame([54, 54, 432, 243])}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr>${frame([54, 330, 432, 330])}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>Notes</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld>${map}</p:notesMaster>` },
    ...slides.flatMap((slide, i): Part[] => {
      const rels: [string, string, string][] = [];
      const picture = (jpeg: Uint8Array) => {
        const id = `rId${rels.length + 3}`;
        rels.push([id, 'image', `../media/image${media.push(jpeg)}.jpeg`]);
        return id;
      };
      const items = slide.items.map((value, n) => item(value, n + 2, body, picture)).join('');
      return [{ path: `ppt/slides/slide${i + 1}.xml`, type: kind('slide'), rels: [['rId1', 'slideLayout', `../slideLayouts/slideLayout${layoutOf(slide)}.xml`], ['rId2', 'notesSlide', `../notesSlides/notesSlide${i + 1}.xml`], ...rels],
        body: `<p:sld ${a}><p:cSld><p:bg><p:bgPr>${solid(slide.bg)}<a:effectLst/></p:bgPr></p:bg><p:spTree>${tree}${items}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>` },
      { path: `ppt/notesSlides/notesSlide${i + 1}.xml`, type: kind('notesSlide'), rels: [['rId1', 'notesMaster', '../notesMasters/notesMaster1.xml'], ['rId2', 'slide', `../slides/slide${i + 1}.xml`]],
        body: `<p:notes ${a}><p:cSld><p:spTree>${tree}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide image"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>${xml(slide.notes)}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>` }];
    }),
  ], media);
}
