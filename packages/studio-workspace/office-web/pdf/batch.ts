import { zipSync } from 'fflate';
import { PDFDict, PDFDocument, PDFName, PDFRef, StandardFonts, degrees, rgb } from 'pdf-lib';
import { hasSignature } from './sign-pdf.ts';

export interface Recipe {
  name: string;
  recognize: boolean;
  watermark: string;
  numbers: boolean;
  flatten: boolean;
  clean: boolean;
  suffix: string;
  combine: boolean;
}
export const emptyRecipe: Recipe = {
  name: '', recognize: false, watermark: '', numbers: false, flatten: false, clean: false, suffix: ' edited', combine: false,
};
export interface PdfFile { name: string; bytes: Uint8Array }

async function load(bytes: Uint8Array) {
  let doc: PDFDocument;
  try { doc = await PDFDocument.load(bytes, { updateMetadata: false }); }
  catch (error) {
    throw new Error(/encrypted/i.test(String(error)) ? 'It has a password. Remove the password first.' : 'It is not a PDF Folio can read.');
  }
  if (hasSignature(doc)) throw new Error('It is digitally signed. Changing it would break the signature.');
  // pdf-lib drops the XFA part of a form without saying so.
  if (doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict)?.has(PDFName.of('XFA'))) throw new Error('It uses an XFA form, which a batch cannot keep.');
  return doc;
}

const western = (value: string) => {
  if (/[^\x20-\x7e\xa0-\xff]/.test(value)) throw new Error('The watermark can use Western letters only.');
  return value;
};

/** The steps that change pages. Recognizing text runs in the editor before these. */
export async function applySteps(bytes: Uint8Array, recipe: Recipe): Promise<Uint8Array> {
  const doc = await load(bytes);
  const font = recipe.watermark || recipe.numbers ? await doc.embedFont(StandardFonts.Helvetica) : undefined;
  // Copied pages leave their form behind, so combining flattens the answers in.
  if ((recipe.flatten || recipe.combine) && doc.catalog.has(PDFName.of('AcroForm'))) doc.getForm().flatten();
  const pages = doc.getPages();
  pages.forEach((page, index) => {
    const { x, y, width, height } = page.getCropBox();
    // Marks follow the page as people see it, not as it is stored.
    const turn = ((page.getRotation().angle % 360) + 360) % 360;
    const [wide, tall] = turn % 180 ? [height, width] : [width, height];
    const place = (u: number, v: number) => ({
      0: { x: x + u, y: y + v }, 90: { x: x + width - v, y: y + u },
      180: { x: x + width - u, y: y + height - v }, 270: { x: x + v, y: y + height - u },
    })[turn] ?? { x: x + u, y: y + v };
    if (recipe.watermark) {
      const text = western(recipe.watermark);
      const slope = Math.atan2(tall, wide);
      const size = Math.min(120, Math.hypot(wide, tall) * .7 / font!.widthOfTextAtSize(text, 1));
      const half = font!.widthOfTextAtSize(text, size) / 2;
      const down = size * .35;
      page.drawText(text, {
        ...place(wide / 2 - half * Math.cos(slope) + down * Math.sin(slope), tall / 2 - half * Math.sin(slope) - down * Math.cos(slope)),
        size, font: font!, color: rgb(.45, .45, .5), opacity: .28, rotate: degrees(slope * 180 / Math.PI + turn),
      });
    }
    if (recipe.numbers) {
      const label = `${index + 1} / ${pages.length}`;
      page.drawText(label, { ...place((wide - font!.widthOfTextAtSize(label, 10)) / 2, 20), size: 10, font: font!, color: rgb(.2, .2, .22), rotate: degrees(turn) });
    }
  });
  if (recipe.clean) {
    const { context } = doc;
    const info = context.trailerInfo.Info;
    if (info instanceof PDFRef) context.delete(info);
    delete context.trailerInfo.Info;
    for (const object of [doc.catalog, ...pages.map(page => page.node)]) {
      const metadata = object.get(PDFName.of('Metadata'));
      if (metadata instanceof PDFRef) context.delete(metadata);
      object.delete(PDFName.of('Metadata'));
    }
  }
  return doc.save({ updateFieldAppearances: false });
}

async function combine(files: PdfFile[]) {
  const doc = await PDFDocument.create({ updateMetadata: false });
  for (const file of files) {
    const from = await load(file.bytes);
    for (const page of await doc.copyPages(from, from.getPageIndices())) doc.addPage(page);
  }
  return doc.save();
}

/** One PDF, or a zip when there are several. */
export async function pack(files: PdfFile[], recipe: Recipe): Promise<PdfFile> {
  if (recipe.combine && files.length > 1) return { name: 'Combined.pdf', bytes: await combine(files) };
  if (files.length === 1) return files[0]!;
  const entries: Record<string, Uint8Array> = {};
  for (const file of files) {
    const stem = file.name.replace(/\.pdf$/i, '');
    let name = file.name;
    for (let copy = 2; name in entries; copy++) name = `${stem} (${copy}).pdf`;
    entries[name] = file.bytes;
  }
  return { name: 'Folio batch.zip', bytes: zipSync(entries, { level: 0 }) };
}

export const outputName = (name: string, suffix: string) =>
  name.replace(/\.pdf$/i, '').replace(/[/\\:*?"<>|]/g, '-') + suffix.replace(/[/\\:*?"<>|]/g, '-') + '.pdf';
