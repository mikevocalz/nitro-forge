import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFString, StandardFontEmbedder, StandardFonts } from 'pdf-lib';

const name = PDFName.of;
export type SignatureReport = { names: string[]; unreadable: boolean };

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
    return { names, unreadable: false };
  } catch {
    return { names: [], unreadable: true };
  }
}

// The low-level embedder uses a separate string enum for the same standard fonts.
const face = StandardFontEmbedder.for(String(StandardFonts.TimesRomanItalic) as Parameters<typeof StandardFontEmbedder.for>[0]);

// Position in displayed coordinates before converting to PDF space. A tap
// near an edge, even after rotation, must keep the whole name on the page.
export function signaturePlacement(text: string, size: number, x: number, y: number, width: number, height: number) {
  const ems = face.widthOfTextAtSize(text, 1);
  const fit = Math.min(size, width / (ems + 0.6), height / 1.5);
  return {
    size: fit,
    x: Math.max(0.3 * fit, Math.min(x, width - (ems + 0.3) * fit)),
    y: Math.max(fit, Math.min(y, height - 0.5 * fit)),
    length: ems * fit,
  };
}
