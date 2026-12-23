import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFString, StandardFontEmbedder, StandardFonts, degrees, rgb } from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';

type PdfJs = typeof import('pdfjs-dist');
let runtime: Promise<PdfJs> | undefined;

/** Use the locally shipped ESM distribution outside Metro, including its matching worker. */
export function loadPdf(base: string) {
  return runtime ??= new Promise<PdfJs>((resolve, reject) => {
    const script = document.createElement('script');
    script.type = 'module';
    script.src = base + 'folio/pdf.min.mjs';
    const failed = () => {
      runtime = undefined;
      reject(new Error('Could not load the PDF reader. Check your connection and reopen Folio.'));
    };
    script.onerror = failed;
    script.onload = () => {
      const lib = (globalThis as typeof globalThis & { pdfjsLib?: PdfJs }).pdfjsLib;
      if (!lib) return failed();
      lib.GlobalWorkerOptions.workerSrc = base + 'folio/pdf.worker.min.mjs';
      resolve(lib);
    };
    document.head.append(script);
  });
}

export async function openPdf(base: string, bytes: Uint8Array) {
  const lib = await loadPdf(base);
  return lib.getDocument({
    data: bytes.slice(), isEvalSupported: false,
    cMapUrl: base + 'folio/cmaps/', cMapPacked: true,
    standardFontDataUrl: base + 'folio/standard_fonts/', wasmUrl: base + 'folio/wasm/',
  }).promise;
}

export type Source = { pdf: PDFDocumentProxy; bytes: Uint8Array; name: string };
export type Point = { x: number; y: number };
export type Mark = { kind: 'Ink' | 'Highlight'; points: Point[]; width: number; color: string };
export type Label = Point & {
  kind: 'Text' | 'Watermark' | 'Signature' | 'Stamp';
  length?: number;
  text: string;
  size: number;
  color: string;
  angle: number;
};
export type Edit = { page: number } & (Mark | Label | { kind: 'Rotate' } | { kind: 'Move'; to: number });

// Erasures refer to earlier entries in the same immutable history prefix.
// Discarding a redo branch never renumbers the entries it retains.
export type HistoryEntry = Edit | { kind: 'Erase'; page: number; target: number };
export function visibleEdits(history: HistoryEntry[]): Edit[] {
  const removed = new Set<number>();
  history.forEach((entry, i) => {
    if (entry.kind !== 'Erase' || entry.target >= i) return;
    const mark = history[entry.target];
    if (mark?.page === entry.page && (mark.kind === 'Ink' || mark.kind === 'Highlight'))
      removed.add(entry.target);
  });
  return history.filter((entry, i): entry is Edit => entry.kind !== 'Erase' && !removed.has(i));
}

// Edits always address original sheet IDs, even after reordering or undo.
export function pageOrder(count: number, edits: Edit[]) {
  const order = Array.from({ length: count }, (_, i) => i + 1);
  for (const edit of edits) {
    if (edit.kind !== 'Move') continue;
    order.splice(order.indexOf(edit.page), 1);
    order.splice(edit.to, 0, edit.page);
  }
  return order;
}

function tint(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

export async function exportPdf(source: Source, edits: Edit[]) {
  if (!edits.length) return source.bytes;
  const doc = await PDFDocument.load(source.bytes);
  const pages = doc.getPages();
  const order = pageOrder(pages.length, []);
  const signatureFont = edits.some(edit => edit.kind === 'Signature') ? await doc.embedFont(StandardFonts.TimesRomanItalic) : undefined;
  const stampFont = edits.some(edit => edit.kind === 'Stamp') ? await doc.embedFont(StandardFonts.HelveticaBold) : undefined;
  const labelFont = edits.some(edit => edit.kind === 'Text' || edit.kind === 'Watermark') ? await doc.embedFont(StandardFonts.Helvetica) : undefined;
  for (const edit of edits) {
    const page = pages[edit.page - 1]!;
    if (edit.kind === 'Move') {
      const index = order.indexOf(edit.page);
      doc.removePage(index);
      doc.insertPage(edit.to, page);
      order.splice(index, 1);
      order.splice(edit.to, 0, edit.page);
      continue;
    }
    if (edit.kind === 'Rotate') {
      page.setRotation(degrees((page.getRotation().angle + 90) % 360));
    } else if ('text' in edit) {
      const centered = edit.kind === 'Watermark';
      const font = edit.kind === 'Signature' ? signatureFont! : edit.kind === 'Stamp' ? stampFont! : labelFont!;
      const offset = centered ? (edit.length ?? font.widthOfTextAtSize(edit.text, edit.size)) / 2 : 0;
      const radians = edit.angle * Math.PI / 180;
      if (edit.kind === 'Stamp') {
        const { x, y, width, height, borderWidth } = stampFrame(edit);
        page.drawRectangle({
          x: edit.x + x * Math.cos(radians) - y * Math.sin(radians),
          y: edit.y + x * Math.sin(radians) + y * Math.cos(radians),
          width, height, borderWidth, borderColor: tint(edit.color), rotate: degrees(edit.angle),
        });
      }
      page.drawText(edit.text, {
        x: edit.x - offset * Math.cos(radians), y: edit.y - offset * Math.sin(radians),
        font, color: tint(edit.color), size: edit.size,
        rotate: degrees(edit.angle), opacity: centered ? 0.32 : 1,
      });
    } else {
      // One path per stroke keeps translucent highlights even where segments join.
      const path = edit.points.map(({ x, y }, i) => (i ? 'L' : 'M') + x + ' ' + -y).join(' ');
      page.drawSvgPath(path, {
        x: 0, y: 0, borderColor: tint(edit.color), borderWidth: edit.width,
        borderOpacity: edit.kind === 'Ink' ? 1 : 0.38, borderLineCap: 1,
      });
    }
  }
  return doc.save();
}

// A generated copy is not considered saved until the same bounded parser can
// reopen it. Keep the editor dirty when serialization returns unusable bytes.
export async function validatePdfCopy(base: string, bytes: Uint8Array) {
  const pdf = await openPdf(base, bytes);
  try {
    if (!pdf.numPages) throw new Error('The exported PDF has no pages.');
    await pdf.getPage(1);
    return bytes;
  } finally {
    await pdf.destroy();
  }
}

export async function samplePdf() {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const ink = tint('#182a36');
  const paper = tint('#fff8e7');
  const chapters = [
    ['High Country', 'Dolomites, Italy', '46.41 N    11.84 E', '#ee5533', '#f8b578'],
    ['Blue Hour', 'Lofoten, Norway', '68.20 N    13.61 E', '#006883', '#75c5cb'],
    ['Last Light', 'Atlas, Morocco', '31.06 N    07.92 W', '#aa3856', '#f59879'],
  ] as const;
  chapters.forEach(([title, location, position, bright, pale], index) => {
    const page = doc.addPage([540, 720]);
    page.drawRectangle({ width: 540, height: 720, color: paper });
    const text = (str: string, x: number, y: number, size: number, font = bold, color = ink) =>
      page.drawText(str, { x, y, size, font, color });
    text('F I E L D    N O T E S     /     0' + (index + 1), 30, 678, 10);
    text('LANDSCAPE    SERIES', 407, 678, 10);
    page.drawLine({ start: { x: 30, y: 665 }, end: { x: 510, y: 665 }, thickness: 1, color: ink });
    text(title, 26, 597, 65);
    text(location, 31, 566, 17, regular);
    text(position, 408, 566, 12, regular);
    page.drawRectangle({ x: 30, y: 68, width: 480, height: 470, color: tint(pale) });
    page.drawCircle({ x: 373 - index * 85, y: 404, size: 90, color: paper });
    [bright, '#284856', '#102a36'].forEach((color, layer) => {
      const path = Array.from({ length: 161 }, (_, i) => {
        const t = i / 160;
        const h = 243 - layer * 76 + 71 * Math.sin(6 * t + index + layer * 2)
          + 19 * Math.cos(22 * t + layer) + 6 * Math.sin(80 * t) + 2 * Math.sin(i * 5);
        return 'L' + (i * 3) + ' ' + -h;
      });
      page.drawSvgPath('M0 0 ' + path.join(' ') + ' L480 0 Z', { x: 30, y: 68, color: tint(color) });
    });
    text('ATLAS   /   A photographic journal', 30, 33, 11, regular);
    text('0' + (index + 1) + '     /     03', 461, 33, 11);
  });
  return doc.save();
}

export function downloadPdf(bytes: Uint8Array, name: string, suffix: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }));
  link.download = name.replace(/\.pdf$/i, '') + '-' + suffix + '.pdf';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

const name = PDFName.of;
export type SignatureReport = {
  names: string[];
  unreadable: boolean;
  created?: string | undefined;
  modified?: string | undefined;
  title?: string | undefined;
  author?: string | undefined;
};

// Metadata belongs to the original PDF. Bad dates must never prevent opening
// or override a signature detection result.
function metadata(read: () => string | undefined) {
  try { return read()?.trim().slice(0, 500); } catch { return undefined; }
}

// Signature values may be direct dictionaries, unattached to a page, or
// embedded in object streams. Do not rely on the visible widget list or
// interpret a PDF's self-reported signer name as proof of identity.
export async function inspectSignatures(bytes: Uint8Array): Promise<SignatureReport> {
  try {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    const pending = doc.context.enumerateIndirectObjects().map(([, value]) => value);
    const signatures = new Set<PDFDict>();
    while (pending.length) {
      const object = pending.pop();
      // Follow direct children only. References are already enumerated above.
      if (object instanceof PDFArray) {
        for (const child of object.asArray()) pending.push(child);
      }
      if (!(object instanceof PDFDict)) continue;
      for (const child of object.values()) pending.push(child);
      const type = object.lookup(name('Type'));
      if (type === name('Sig') || type === name('DocTimeStamp') || object.has(name('ByteRange'))) {
        signatures.add(object);
      }
      if (object.lookup(name('FT')) === name('Sig') && object.get(name('V'))) {
        // Empty signature fields with no value are still editable.
        signatures.add(object.lookup(name('V'), PDFDict));
      }
    }
    const names = Array.from(signatures, dict => {
      const signer = dict.lookup(name('Name'));
      return (signer instanceof PDFString || signer instanceof PDFHexString) && signer.decodeText().trim()
        ? signer.decodeText().slice(0, 200) : 'Name unavailable';
    });
    return {
      names, unreadable: false,
      title: metadata(() => doc.getTitle()),
      author: metadata(() => doc.getAuthor()),
      created: metadata(() => doc.getCreationDate()?.toISOString()),
      modified: metadata(() => doc.getModificationDate()?.toISOString()),
    };
  } catch {
    return { names: [], unreadable: true };
  }
}

// Standard fonts are drawn without pair kerning by PDF's Tj operator.
const embed = (font: StandardFonts) =>
  StandardFontEmbedder.for(String(font) as Parameters<typeof StandardFontEmbedder.for>[0]);
const regular = embed(StandardFonts.Helvetica);
const bold = embed(StandardFonts.HelveticaBold);
const italic = embed(StandardFonts.TimesRomanItalic);

export function stampFrame(mark: Label) {
  return { x: -0.24 * mark.size, y: -0.22 * mark.size, width: (mark.length ?? 0) + 0.48 * mark.size,
    height: 1.16 * mark.size, borderWidth: 0.07 * mark.size };
}

// Fit in the displayed crop box so /Rotate, user rotation and UserUnit
// affect placement identically in the editor and the exported copy.
export function labelPlacement(kind: Label['kind'], text: string, size: number,
  x: number, y: number, width: number, height: number, angle: number) {
  const face = kind === 'Signature' ? italic : kind === 'Stamp' ? bold : regular;
  const ems = Array.from(text).reduce((w, char) => w + face.widthOfTextAtSize(char, 1), 0);
  if (kind === 'Watermark') {
    const radians = angle * Math.PI / 180;
    const cos = Math.abs(Math.cos(radians)), sin = Math.abs(Math.sin(radians));
    const fit = Math.min(size, width / ((ems + 0.6) * cos + 2 * sin),
      height / ((ems + 0.6) * sin + 2 * cos));
    return { x: width / 2, y: height / 2, size: fit, length: ems * fit };
  }
  const fit = Math.min(size, width / (ems + 0.6), height / 1.5);
  const left = kind === 'Stamp' ? x - ems * fit / 2 : x;
  return {
    size: fit,
    x: Math.max(0.3 * fit, Math.min(left, width - (ems + 0.3) * fit)),
    y: Math.max(fit, Math.min(y, height - 0.5 * fit)),
    length: ems * fit,
  };
}
