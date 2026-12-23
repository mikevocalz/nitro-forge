import { pack, xml, type Part } from './package.ts';

export interface Style {
  b?: boolean; color?: string; size?: number; fill?: string; fmt?: string; align?: 'left' | 'center' | 'right'; font?: string;
  line?: string; wrap?: boolean; indent?: number;
}
/** A number, text, or a formula that starts with `=`. */
export type Value = string | number | null;
export interface Chart {
  kind: 'column' | 'line'; title: string; categories: string; series: { name: string; values: string; color: string }[];
  /** Zero-based corner cells. */
  from: [col: number, row: number]; to: [col: number, row: number]; format?: string;
}
export type Rule = { range: string } & (
  | { bar: string } | { formula: string; color?: string; fill?: string });
export interface Sheet {
  name: string; tab?: string;
  widths: number[];
  heights?: Record<number, number>;
  /** Rows keyed by their number. Each cell is a value, or a value with a style name. */
  rows: Record<number, (Value | [Value, string])[]>;
  merges?: string[]; freeze?: string; rules?: Rule[]; lists?: { range: string; options: string }[]; charts?: Chart[]; landscape?: boolean; active?: string;
}

const letters = (index: number): string => index < 26 ? String.fromCharCode(65 + index) : letters(Math.floor(index / 26) - 1) + letters(index % 26);
const main = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const rel = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

function styleSheet(names: string[], styles: Record<string, Style>, rules: Rule[], face: string) {
  const fonts = [`<font><sz val="11"/><color rgb="FF1F2430"/><name val="${face}"/></font>`], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  const borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'], formats: string[] = [], cells = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center"/></xf>'];
  const put = (list: string[], value: string) => { const at = list.indexOf(value); return at < 0 ? list.push(value) - 1 : at; };
  for (const name of names) {
    const s = styles[name] ?? {};
    const font = put(fonts, `<font>${s.b ? '<b/>' : ''}<sz val="${s.size ?? 11}"/><color rgb="FF${s.color ?? '1F2430'}"/><name val="${s.font ?? face}"/></font>`);
    const fill = s.fill ? put(fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${s.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
    const border = s.line ? put(borders, `<border><left/><right/><top/><bottom style="thin"><color rgb="FF${s.line}"/></bottom><diagonal/></border>`) : 0;
    const format = s.fmt ? 164 + put(formats, s.fmt) : 0;
    cells.push(`<xf numFmtId="${format}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${s.align ? ` horizontal="${s.align}"` : ''}${s.wrap ? ' wrapText="1"' : ''}${s.indent ? ` indent="${s.indent}"` : ''}/></xf>`);
  }
  const dxfs = rules.flatMap(rule => 'formula' in rule ? [`<dxf>${rule.color ? `<font><color rgb="FF${rule.color}"/></font>` : ''}${rule.fill ? `<fill><patternFill patternType="solid"><fgColor rgb="FF${rule.fill}"/><bgColor rgb="FF${rule.fill}"/></patternFill></fill>` : ''}</dxf>`] : []);
  return `<styleSheet ${main}>${formats.length ? `<numFmts count="${formats.length}">${formats.map((code, i) => `<numFmt numFmtId="${164 + i}" formatCode="${xml(code)}"/>`).join('')}</numFmts>` : ''}`
    + `<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders>`
    + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${cells.length}">${cells.join('')}</cellXfs>`
    + `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="${dxfs.length}">${dxfs.join('')}</dxfs></styleSheet>`;
}

function chartXml({ kind, title, categories, series, format = 'General' }: Chart) {
  const text = (size: number, color: string, bold = false) => `<a:defRPr sz="${size * 100}" b="${Number(bold)}"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></a:defRPr>`;
  const body = series.map((s, i) => `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:strRef><c:f>${xml(s.name)}</c:f></c:strRef></c:tx><c:spPr>${kind === 'column' ? `<a:solidFill><a:srgbClr val="${s.color}"/></a:solidFill>` : `<a:ln w="31750" cap="rnd"><a:solidFill><a:srgbClr val="${s.color}"/></a:solidFill><a:round/></a:ln>`}</c:spPr>`
    + `${kind === 'column' ? '<c:invertIfNegative val="0"/>' : '<c:marker><c:symbol val="none"/></c:marker>'}<c:cat><c:strRef><c:f>${xml(categories)}</c:f></c:strRef></c:cat><c:val><c:numRef><c:f>${xml(s.values)}</c:f></c:numRef></c:val>${kind === 'line' ? '<c:smooth val="0"/>' : ''}</c:ser>`).join('');
  const plot = kind === 'column' ? `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>${body}<c:gapWidth val="70"/><c:axId val="1"/><c:axId val="2"/></c:barChart>`
    : `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${body}<c:marker val="1"/><c:axId val="1"/><c:axId val="2"/></c:lineChart>`;
  const labels = `<c:txPr><a:bodyPr/><a:p><a:pPr>${text(9, '5B6472')}</a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr>`;
  return `<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ${rel}><c:roundedCorners val="0"/><c:chart>`
    + `<c:title><c:tx><c:rich><a:bodyPr/><a:p><a:pPr>${text(12, '1F2430', true)}</a:pPr><a:r><a:rPr lang="en-US" sz="1200" b="1"><a:solidFill><a:srgbClr val="1F2430"/></a:solidFill></a:rPr><a:t>${xml(title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${plot}`
    + `<c:catAx><c:axId val="1"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="C9CED6"/></a:solidFill></a:ln></c:spPr>${labels}<c:crossAx val="2"/></c:catAx>`
    + `<c:valAx><c:axId val="2"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="E6E9EE"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="${xml(format)}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${labels}<c:crossAx val="1"/></c:valAx></c:plotArea>`
    + `${series.length > 1 ? `<c:legend><c:legendPos val="b"/><c:overlay val="0"/>${labels}</c:legend>` : ''}<c:plotVisOnly val="1"/></c:chart><c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr></c:chartSpace>`;
}

/** A workbook whose formulas are real: the app works out every total when it opens. */
export function xlsx(sheets: Sheet[], styles: Record<string, Style>, face = 'Calibri'): Uint8Array {
  const names = Object.keys(styles);
  const every = sheets.flatMap(sheet => sheet.rules ?? []);
  let dxf = 0;
  const parts: Part[] = [];
  const pages: Part[] = sheets.map((sheet, s) => {
    const column = (index: number) => letters(index);
    const cells = Object.entries(sheet.rows).map(([row, values]) => `<row r="${row}"${sheet.heights?.[Number(row)] ? ` ht="${sheet.heights[Number(row)]}" customHeight="1"` : ''}>${values.map((entry, c) => {
      const [value, style] = Array.isArray(entry) ? entry : [entry, ''];
      if (value === null && !style) return '';
      const at = `r="${column(c)}${row}"${style ? ` s="${names.indexOf(style) + 1}"` : ''}`;
      if (value === null || value === '') return `<c ${at}/>`;
      if (typeof value === 'number') return `<c ${at}><v>${value}</v></c>`;
      if (value.startsWith('=')) return `<c ${at}><f>${xml(value.slice(1))}</f></c>`;
      return `<c ${at} t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
    }).join('')}</row>`).join('');
    const pane = sheet.freeze ? (() => {
      const [, col, row] = /^([A-Z]+)(\d+)$/.exec(sheet.freeze)!;
      const x = col!.charCodeAt(0) - 65, y = Number(row) - 1;
      return `<pane${x ? ` xSplit="${x}"` : ''}${y ? ` ySplit="${y}"` : ''} topLeftCell="${sheet.freeze}" activePane="${x && y ? 'bottomRight' : y ? 'bottomLeft' : 'topRight'}" state="frozen"/>`;
    })() : '';
    const rules = (sheet.rules ?? []).map((rule, i) => 'bar' in rule
      ? `<conditionalFormatting sqref="${rule.range}"><cfRule type="dataBar" priority="${i + 1}"><dataBar><cfvo type="num" val="0"/><cfvo type="num" val="1"/><color rgb="FF${rule.bar}"/></dataBar></cfRule></conditionalFormatting>`
      : `<conditionalFormatting sqref="${rule.range}"><cfRule type="expression" dxfId="${dxf++}" priority="${i + 1}"><formula>${xml(rule.formula)}</formula></cfRule></conditionalFormatting>`).join('');
    const charts = sheet.charts ?? [];
    if (charts.length) {
      parts.push({ path: `xl/drawings/drawing${s + 1}.xml`, type: 'drawing', rels: charts.map((_, i) => [`rId${i + 1}`, 'chart', `../charts/chart${s + 1}${i + 1}.xml`]),
        body: `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${charts.map(({ from, to, title }, i) => {
          const corner = (name: string, [col, row]: [number, number]) => `<xdr:${name}><xdr:col>${col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:${name}>`;
          return `<xdr:twoCellAnchor>${corner('from', from)}${corner('to', to)}<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Chart ${i + 1}" descr="${xml(title)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" ${rel} r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`;
        }).join('')}</xdr:wsDr>` });
      charts.forEach((chart, i) => parts.push({ path: `xl/charts/chart${s + 1}${i + 1}.xml`, type: 'drawingml.chart', body: chartXml(chart) }));
    }
    const { lists = [], merges = [], active = 'A1' } = sheet;
    return { path: `xl/worksheets/sheet${s + 1}.xml`, type: 'spreadsheetml.worksheet', ...(charts.length && { rels: [['rId1', 'drawing', `../drawings/drawing${s + 1}.xml`]] as Part['rels'] & object }),
      body: `<worksheet ${main} ${rel}><sheetPr>${sheet.tab ? `<tabColor rgb="FF${sheet.tab}"/>` : ''}<pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"${s ? '' : ' tabSelected="1"'}>${pane}<selection${pane ? ' pane="' + (/activePane="(\w+)"/.exec(pane)![1]) + '"' : ''} activeCell="${active}" sqref="${active}"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="20" customHeight="1"/>`
        + `<cols>${sheet.widths.map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join('')}</cols><sheetData>${cells}</sheetData>`
        + `${merges.length ? `<mergeCells count="${merges.length}">${merges.map(range => `<mergeCell ref="${range}"/>`).join('')}</mergeCells>` : ''}${rules}`
        + `${lists.length ? `<dataValidations count="${lists.length}">${lists.map(list => `<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="${list.range}"><formula1>"${xml(list.options)}"</formula1></dataValidation>`).join('')}</dataValidations>` : ''}`
        + `<pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="${sheet.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/>${charts.length ? '<drawing r:id="rId1"/>' : ''}</worksheet>` };
  });
  return pack([
    { path: 'xl/workbook.xml', type: 'spreadsheetml.sheet.main', rels: [...sheets.map((_, i) => [`rId${i + 1}`, 'worksheet', `worksheets/sheet${i + 1}.xml`] as [string, string, string]), [`rId${sheets.length + 1}`, 'styles', 'styles.xml']],
      body: `<workbook ${main} ${rel}><bookViews><workbookView/></bookViews><sheets>${sheets.map((sheet, i) => `<sheet name="${xml(sheet.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>` },
    { path: 'xl/styles.xml', type: 'spreadsheetml.styles', body: styleSheet(names, styles, every, face) },
    ...pages, ...parts,
  ]);
}
