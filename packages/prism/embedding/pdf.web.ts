import {
  LineCapStyle,
  LineJoinStyle,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFOperator,
  PDFOperatorNames,
  StandardFonts,
  TextRenderingMode,
  appendBezierCurve,
  beginText,
  clip,
  clipEvenOdd,
  closePath,
  endPath,
  endText,
  fill,
  lineTo,
  moveTo,
  popGraphicsState as pop,
  pushGraphicsState as push,
  rectangle,
  rgb,
  rotateDegrees,
  scale,
  setCharacterSpacing,
  setFillingRgbColor,
  setFontAndSize,
  setGraphicsState,
  setLineCap,
  setLineJoin,
  setLineWidth,
  setStrokingRgbColor,
  setTextMatrix,
  setTextRenderingMode,
  showText,
  stroke,
  translate,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from 'pdf-lib';
import { pageLayers, textFlow, type TextLine } from './layout.web.ts';
import { PRISM_STUDIO, type Layer, type Page, type Project, type RenderPage } from './model.ts';
import { gradientLine, pathNodes, walk } from './vector.web.ts';

// Project coordinates are CSS pixels. PDF boxes and printer's marks use points.
const pt = 72 / 96;
const blends: Partial<Record<GlobalCompositeOperation, string>> = {
  'source-over': 'Normal',
  multiply: 'Multiply',
  screen: 'Screen',
  overlay: 'Overlay',
  darken: 'Darken',
  lighten: 'Lighten',
  'color-dodge': 'ColorDodge',
  'color-burn': 'ColorBurn',
  'hard-light': 'HardLight',
  'soft-light': 'SoftLight',
  difference: 'Difference',
  exclusion: 'Exclusion',
  hue: 'Hue',
  saturation: 'Saturation',
  color: 'Color',
  luminosity: 'Luminosity',
};

function channels(color: string): [number, number, number] {
  const n = parseInt(color.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function cropMarks(out: PDFPage, inset: number) {
  const { width, height } = out.getSize();
  for (const x of [inset, width - inset]) {
    for (const y of [inset, height - inset]) {
      const left = x === inset,
        bottom = y === inset;
      out.drawLine({
        start: { x: left ? 2 : width - 2, y },
        end: { x: left ? 14 : width - 14, y },
        thickness: 0.25,
      });
      out.drawLine({
        start: { x, y: bottom ? 2 : height - 2 },
        end: { x, y: bottom ? 14 : height - 14 },
        thickness: 0.25,
      });
    }
  }
}

// Axial shading leaves even a large gradient as a resolution-independent PDF object.
function paintGradient(out: PDFPage, item: Layer) {
  const [a, b] = gradientLine(item);
  const ctx = out.doc.context;
  const resources = out.node.normalizedEntries().Resources;
  const key = PDFName.of('Shading');
  if (!resources.has(key)) resources.set(key, ctx.obj({}));
  const shadings = resources.lookup(key, PDFDict);
  const name = shadings.uniqueKey('Shading');
  shadings.set(
    name,
    ctx.register(
      ctx.obj({
        ShadingType: 2,
        ColorSpace: 'DeviceRGB',
        Coords: [a.x, a.y, b.x, b.y],
        Extend: [true, true],
        Function: {
          FunctionType: 2,
          Domain: [0, 1],
          C0: channels(item.fill),
          C1: channels(item.gradient!.end),
          N: 1,
        },
      })
    )
  );
  out.pushOperators(PDFOperator.of(PDFOperatorNames.ShadingFill, [name]));
}

function shape(out: PDFPage, item: Layer) {
  const nodes = pathNodes(item);
  const path = () =>
    walk(
      nodes,
      (node) => out.pushOperators(moveTo(node.x, node.y)),
      (a, b) => {
        const c = a.out ?? a,
          d = b.in ?? b;
        out.pushOperators(a.out || b.in ? appendBezierCurve(c.x, c.y, d.x, d.y, b.x, b.y) : lineTo(b.x, b.y));
      },
      () => out.pushOperators(closePath())
    );
  const evenOdd = item.fillRule === 'evenodd';
  if (item.fill !== 'none' && item.kind !== 'line') {
    out.pushOperators(push(), setFillingRgbColor(...channels(item.fill)));
    path();
    if (item.gradient && item.width > 0 && item.height > 0) {
      out.pushOperators(evenOdd ? clipEvenOdd() : clip(), endPath());
      paintGradient(out, item);
    } else out.pushOperators(evenOdd ? PDFOperator.of(PDFOperatorNames.FillEvenOdd) : fill());
    out.pushOperators(pop());
  }
  if (item.strokeWidth > 0 && item.stroke !== 'none') {
    out.pushOperators(
      setLineCap(LineCapStyle.Round),
      setLineJoin(LineJoinStyle.Round),
      setLineWidth(item.strokeWidth),
      setStrokingRgbColor(...channels(item.stroke))
    );
    path();
    out.pushOperators(stroke());
  }
}

function typeface(item: Layer): StandardFonts {
  const family = item.fontFamily ?? 'Arial';
  const bold = (item.fontWeight ?? 400) >= 600;
  if (/mono|courier/i.test(family))
    return item.italic
      ? bold
        ? StandardFonts.CourierBoldOblique
        : StandardFonts.CourierOblique
      : bold
        ? StandardFonts.CourierBold
        : StandardFonts.Courier;
  if (/times|georgia|garamond|^serif/i.test(family))
    return item.italic
      ? bold
        ? StandardFonts.TimesRomanBoldItalic
        : StandardFonts.TimesRomanItalic
      : bold
        ? StandardFonts.TimesRomanBold
        : StandardFonts.TimesRoman;
  return item.italic
    ? bold
      ? StandardFonts.HelveticaBoldOblique
      : StandardFonts.HelveticaOblique
    : bold
      ? StandardFonts.HelveticaBold
      : StandardFonts.Helvetica;
}

function text(out: PDFPage, item: Layer, font: PDFFont, lines: TextLine[]) {
  const size = Math.max(1, item.fontSize ?? 24),
    spacing = item.letterSpacing ?? 0;
  const filled = item.fill !== 'none',
    outlined = item.stroke !== 'none' && item.strokeWidth > 0;
  if (!filled && !outlined) return;
  const gradient = filled && item.gradient;
  const fontKey = out.node.newFontDictionary(font.name, font.ref);
  out.pushOperators(rectangle(0, 0, item.width, item.height), clip(), endPath());
  if (filled) out.pushOperators(setFillingRgbColor(...channels(item.fill)));
  if (outlined)
    out.pushOperators(
      setStrokingRgbColor(...channels(item.stroke)),
      setLineJoin(LineJoinStyle.Round),
      setLineWidth(item.strokeWidth)
    );
  if (item.underline && filled) {
    out.pushOperators(push());
    for (const line of lines)
      out.pushOperators(rectangle(line.x, line.y + size * 0.1, line.width, Math.max(1, size * 0.055)));
    if (gradient) {
      out.pushOperators(clip(), endPath());
      paintGradient(out, item);
    } else out.pushOperators(fill());
    out.pushOperators(pop());
  }
  const mode = gradient
    ? TextRenderingMode.Clip
    : !filled
      ? TextRenderingMode.Outline
      : outlined
        ? TextRenderingMode.FillAndOutline
        : TextRenderingMode.Fill;
  out.pushOperators(
    beginText(),
    setFontAndSize(fontKey, size),
    setCharacterSpacing(spacing),
    setTextRenderingMode(mode)
  );
  const widths = new Map<string, number>();
  for (const line of lines) {
    if (!line.text || line.width <= 0) continue;
    // PDF Tj advances glyphs without kerning. Match the canvas line's exact width and baseline.
    let width = spacing * (line.text.length - 1);
    for (const char of line.text) {
      if (!widths.has(char)) widths.set(char, font.widthOfTextAtSize(char, size));
      width += widths.get(char)!;
    }
    out.pushOperators(
      setTextMatrix(width > 0 ? line.width / width : 1, 0, 0, -1, line.x, line.y),
      showText(font.encodeText(line.text))
    );
  }
  out.pushOperators(endText());
  if (gradient) paintGradient(out, item);
}

async function png(pdf: PDFDocument, canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error('Could not encode the artwork.'))),
      'image/png'
    )
  );
  return pdf.embedPng(await blob.arrayBuffer());
}

function needsRaster(item: Layer) {
  if (
    item.blur ||
    item.grayscale ||
    item.invert ||
    (item.saturation ?? 100) !== 100 ||
    (item.contrast ?? 100) !== 100 ||
    (item.brightness ?? 100) !== 100
  )
    return true;
  if (item.kind === 'image') return !item.src || !/^data:image\/(png|jpeg);base64,/.test(item.src);
  return item.kind === 'text' && !!item.gradient && item.stroke !== 'none' && item.strokeWidth > 0;
}

export async function exportPdf(
  project: Project,
  render: RenderPage,
  options: { bleed?: boolean; marks?: boolean; creator?: string; prepare?: (page: Page) => Promise<Page> } = {}
): Promise<Uint8Array> {
  if (!project.pages.length) throw new Error('Add a page before exporting.');
  const pdf = await PDFDocument.create();
  pdf.setTitle(project.title);
  pdf.setCreator(options.creator ?? PRISM_STUDIO.title);
  const fonts = new Map<StandardFonts, PDFFont>();
  const images = new Map<string, PDFImage>();

  for (const original of project.pages) {
    const page = (await options.prepare?.(original)) ?? original;
    const bleed = options.bleed ? page.bleed : 0;
    const marks = options.marks ? 18 : 0;
    const inset = bleed * pt + marks;
    const width = page.width * pt,
      height = page.height * pt;
    const fullW = page.width + 2 * bleed,
      fullH = page.height + 2 * bleed;
    const out = pdf.addPage([width + 2 * inset, height + 2 * inset]);
    out.setTrimBox(inset, inset, width, height);
    out.setBleedBox(marks, marks, fullW * pt, fullH * pt);
    if (marks) cropMarks(out, inset);
    out.pushOperators(
      push(),
      translate(inset, inset + height),
      scale(pt, -pt),
      rectangle(-bleed, -bleed, fullW, fullH),
      clip(),
      endPath()
    );

    const { masterId: _master, ...base } = page;
    const raster = async (layers: Layer[], background: string) => {
      const canvas = await render(project, { ...base, background, layers }, options.bleed);
      out.drawImage(await png(pdf, canvas), { x: -bleed, y: page.height + bleed, width: fullW, height: -fullH });
    };
    const layers = pageLayers(project, page).filter((layer) => layer.visible && layer.opacity > 0);
    // Porter-Duff operations require the underlying pixels. Keep the layers above them live.
    const flatten = layers.reduce((depth, layer, i) => (blends[layer.blend] ? depth : i + 1), 0);
    if (flatten) await raster(layers.splice(0, flatten), page.background);
    else if (page.background !== 'none') {
      out.drawRectangle({
        x: -bleed,
        y: -bleed,
        width: fullW,
        height: fullH,
        color: rgb(...channels(page.background)),
      });
    }
    const frames = layers.some((layer) => layer.kind === 'text') ? textFlow(project, page) : undefined;
    for (const item of layers) {
      let font: PDFFont | undefined;
      const lines = frames?.get(item.id)?.lines ?? [];
      if (item.kind === 'text' && !lines.some((line) => line.text && line.width > 0)) continue;
      if (item.kind === 'text' && !needsRaster(item)) {
        const face = typeface(item);
        if (!fonts.has(face)) fonts.set(face, pdf.embedStandardFont(face));
        font = fonts.get(face)!;
        try {
          for (const line of lines) font.encodeText(line.text);
        } catch {
          font = undefined;
        }
      }
      out.pushOperators(push());
      if (item.blend !== 'source-over' || item.opacity !== 1) {
        const state = pdf.context.obj({
          Type: 'ExtGState',
          ca: item.opacity,
          CA: item.opacity,
          BM: blends[item.blend],
        });
        out.pushOperators(setGraphicsState(out.node.newExtGState('GS', state)));
      }

      if (needsRaster(item) || (item.kind === 'text' && !font)) {
        await raster([{ ...item, opacity: 1, blend: 'source-over' }], 'none');
      } else {
        const x = item.width / 2,
          y = item.height / 2;
        out.pushOperators(
          translate(item.x + x, item.y + y),
          rotateDegrees(item.rotation),
          scale(item.flipX ? -1 : 1, item.flipY ? -1 : 1),
          translate(-x, -y)
        );
        if (item.kind === 'image' && item.src) {
          if (!images.has(item.src))
            images.set(
              item.src,
              item.src.startsWith('data:image/png') ? await pdf.embedPng(item.src) : await pdf.embedJpg(item.src)
            );
          out.drawImage(images.get(item.src)!, { x: 0, y: item.height, width: item.width, height: -item.height });
        } else if (item.kind === 'text' && font) {
          text(out, item, font, lines);
        } else shape(out, item);
      }
      out.pushOperators(pop());
    }
    out.pushOperators(pop());
  }
  return pdf.save();
}
