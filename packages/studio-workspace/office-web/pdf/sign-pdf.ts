import forge from 'node-forge';
import {
  PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRef, PDFStream, PDFString, StandardFonts,
  type PDFObject,
} from 'pdf-lib';

/** A person's private key and certificates. It is held in memory and never stored. */
export interface DigitalId { name: string; expires: Date; key: forge.pki.rsa.PrivateKey; chain: forge.pki.Certificate[] }
export interface SignOptions { reason?: string; location?: string; date?: Date; /** Zero-based page for a visible mark. */ page?: number }

const binary = (bytes: Uint8Array) => forge.util.binary.raw.encode(bytes);
const bytesOf = (value: string) => forge.util.binary.raw.decode(value);
const nameOf = (cert: forge.pki.Certificate) => String(cert.subject.getField('CN')?.value ?? 'Unnamed signer');

/** Reads a .p12 or .pfx file. */
export function openId(file: Uint8Array, password: string): DigitalId {
  let p12: forge.pkcs12.Pkcs12Pfx;
  try { p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(binary(file)), password); }
  catch { throw new Error('That password does not open this ID, or the file is not a .p12 or .pfx ID.'); }
  const bag = (type: string) => p12.getBags({ bagType: type })[type] ?? [];
  const { pkcs8ShroudedKeyBag, keyBag, certBag } = forge.pki.oids as Record<string, string>;
  const key = [...bag(pkcs8ShroudedKeyBag!), ...bag(keyBag!)].find(b => b.key)?.key as forge.pki.rsa.PrivateKey | undefined;
  const certs = bag(certBag!).flatMap(b => b.cert ? [b.cert] : []);
  if (!key?.n) throw new Error('This ID has no RSA key. Folio signs with RSA IDs.');
  const own = certs.find(c => (c.publicKey as forge.pki.rsa.PublicKey).n?.equals(key.n));
  if (!own) throw new Error('This ID has a key but no matching certificate.');
  return { name: nameOf(own), expires: own.validity.notAfter, key, chain: [own, ...certs.filter(c => c !== own)] };
}

/** Makes a self-signed ID that lasts five years, and the password-protected file that holds it. */
export async function createId(name: string, email: string, password: string) {
  const pair = await new Promise<forge.pki.rsa.KeyPair>((resolve, reject) =>
    forge.pki.rsa.generateKeyPair({ bits: 2048 }, (error, keys) => error ? reject(error) : resolve(keys)));
  const cert = forge.pki.createCertificate();
  cert.publicKey = pair.publicKey;
  cert.serialNumber = '00' + forge.util.bytesToHex(forge.random.getBytesSync(15));
  cert.validity.notBefore = new Date();
  cert.validity.notAfter = new Date();
  cert.validity.notAfter.setFullYear(cert.validity.notAfter.getFullYear() + 5);
  const subject = [
    { name: 'commonName', value: name, valueTagClass: forge.asn1.Type.UTF8 },
    ...email ? [{ name: 'emailAddress', value: email }] : [],
  ] as unknown as forge.pki.CertificateField[];
  cert.setSubject(subject);
  cert.setIssuer(subject);
  cert.setExtensions([
    { name: 'basicConstraints', cA: false },
    { name: 'keyUsage', critical: true, digitalSignature: true, nonRepudiation: true },
  ]);
  cert.sign(pair.privateKey, forge.md.sha256.create());
  const p12 = forge.pkcs12.toPkcs12Asn1(pair.privateKey, [cert], password, { algorithm: 'aes256', friendlyName: name });
  const id: DigitalId = { name, expires: cert.validity.notAfter, key: pair.privateKey, chain: [cert] };
  return { id, file: bytesOf(forge.asn1.toDer(p12).getBytes()) };
}

const text = (value: string) => PDFHexString.fromText(value);
const stamp = (d: Date) => PDFString.of('D:' + d.toISOString().replace(/[-:T]/g, '').slice(0, 14) + 'Z');
const RESERVED = 24_576; // Hex digits kept for the signature: room for a certificate chain.
const WIDE = 9_999_999_999;

/** True when a certifying signature forbids every later change. */
function locked(doc: PDFDocument) {
  const mdp = doc.catalog.lookupMaybe(PDFName.of('Perms'), PDFDict)?.lookupMaybe(PDFName.of('DocMDP'), PDFDict);
  const references = mdp?.lookupMaybe(PDFName.of('Reference'), PDFArray);
  for (let i = 0; i < (references?.size() ?? 0); i++) {
    const params = references!.lookupMaybe(i, PDFDict)?.lookupMaybe(PDFName.of('TransformParams'), PDFDict);
    if (params?.lookupMaybe(PDFName.of('P'), PDFNumber)?.asNumber() === 1) return true;
  }
  return false;
}

async function load(bytes: Uint8Array) {
  try { return await PDFDocument.load(bytes, { updateMetadata: false }); }
  catch (error) {
    if (/encrypted/i.test(String(error))) throw new Error('Remove the password from this PDF first, then sign it.');
    throw new Error('This PDF could not be read for signing.');
  }
}

/**
 * Signs by adding to the end of the file. The original bytes stay as they were,
 * so signatures that are already there keep working.
 */
export async function signPdf(source: Uint8Array, id: DigitalId, options: SignOptions = {}): Promise<Uint8Array> {
  const date = options.date ?? new Date();
  if (date > id.expires) throw new Error('This ID expired on ' + id.expires.toLocaleDateString() + '.');
  const doc = await load(source);
  if (locked(doc)) throw new Error('The person who certified this PDF does not allow changes, including more signatures.');
  const { context } = doc;
  const section = lastSection(source);
  context.largestObjectNumber = Math.max(context.largestObjectNumber, section.size - 1);
  const changed = new Map<PDFRef, PDFObject>();
  const add = (object: PDFObject) => {
    const ref = context.register(object);
    changed.set(ref, object);
    return ref;
  };

  const signature = context.obj({
    Type: 'Sig', Filter: 'Adobe.PPKLite', SubFilter: 'adbe.pkcs7.detached',
    ByteRange: [0, WIDE, WIDE, WIDE], Contents: PDFHexString.of('0'.repeat(RESERVED)), Name: text(id.name), M: stamp(date),
    ...options.reason && { Reason: text(options.reason) }, ...options.location && { Location: text(options.location) },
  });
  const signatureRef = add(signature);

  const page = doc.getPage(options.page ?? 0);
  const visible = options.page !== undefined;
  const box = page.getCropBox();
  const width = Math.min(220, box.width - 48), height = 48;
  const acroform = doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict) ?? context.obj({ Fields: [] });
  const fields = acroform.lookupMaybe(PDFName.of('Fields'), PDFArray) ?? context.obj([]);
  const used = new Set(fields.asArray().map(f => {
    const field = context.lookup(f);
    const title = field instanceof PDFDict ? field.lookup(PDFName.of('T')) : undefined;
    return title instanceof PDFString || title instanceof PDFHexString ? title.decodeText() : '';
  }));
  let number = 1;
  while (used.has('Signature' + number)) number++;
  // Later signatures sit beside and then above the earlier ones.
  const columns = Math.max(1, Math.floor((box.width - 40) / (width + 8)));
  const left = box.x + 24 + (number - 1) % columns * (width + 8);
  const bottom = box.y + 24 + Math.floor((number - 1) / columns) * (height + 8);
  const rect = visible ? [left, bottom, left + width, bottom + height] : [0, 0, 0, 0];
  const widget = context.obj({
    Type: 'Annot', Subtype: 'Widget', FT: 'Sig', T: text('Signature' + number), V: signatureRef, P: page.ref, Rect: rect, F: 132,
  });
  if (visible) {
    const font = add(context.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: StandardFonts.Helvetica, Encoding: 'WinAnsiEncoding' }));
    const line = (value: string, size: number, y: number) =>
      `BT /F1 ${size} Tf 10 ${y} Td (${value.replace(/[^\x20-\x7e\xa0-\xff]/g, '?').replace(/[\\()]/g, '\\$&')}) Tj ET\n`;
    const fit = (value: string, size: number) => value.slice(0, Math.floor((width - 20) / (size * .52)));
    const drawing = `0.35 0.35 0.4 RG 0.75 w 0.5 0.5 ${width - 1} ${height - 1} re S 0.1 0.1 0.12 rg\n`
      + line(fit(id.name, 13), 13, 27) + line(fit('Digitally signed ' + date.toISOString().slice(0, 16).replace('T', ' ') + ' UTC', 8), 8, 12);
    const appearance = context.stream(drawing, {
      Type: 'XObject', Subtype: 'Form', BBox: [0, 0, width, height], Resources: { Font: { F1: font } },
    });
    widget.set(PDFName.of('AP'), context.obj({ N: add(appearance) }));
  }
  const widgetRef = add(widget);

  const annotations = page.node.Annots();
  page.node.set(PDFName.of('Annots'), context.obj([...annotations?.asArray() ?? [], widgetRef]));
  changed.set(page.ref, page.node);
  acroform.set(PDFName.of('Fields'), context.obj([...fields.asArray(), widgetRef]));
  acroform.set(PDFName.of('SigFlags'), PDFNumber.of(3));
  const formRef = doc.catalog.get(PDFName.of('AcroForm'));
  if (formRef instanceof PDFRef) changed.set(formRef, acroform);
  else {
    doc.catalog.set(PDFName.of('AcroForm'), acroform);
    changed.set(context.trailerInfo.Root as PDFRef, doc.catalog);
  }

  const output = append(source, doc, changed, section);
  return seal(output.bytes, output.offsets.get(signatureRef)!, id, date);
}

/** Where the last cross-reference section is, its kind, and the first object number that is free. */
function lastSection(source: Uint8Array) {
  const damaged = () => new Error('This PDF is damaged. Save a copy in Folio, then sign that.');
  const tail = binary(source.subarray(Math.max(0, source.length - 2048)));
  const previous = Number(/startxref\s+(\d+)\s+%%EOF\s*$/.exec(tail)?.[1] ?? NaN);
  if (!Number.isInteger(previous) || previous >= source.length) throw damaged();
  const rest = binary(source.subarray(previous));
  const classic = rest.trimStart().startsWith('xref');
  // pdf-lib does not count the containers of compressed objects, so the file's own count decides.
  const size = Number(/\/Size\s+(\d+)/.exec(classic ? rest.slice(rest.indexOf('trailer')) : rest)?.[1] ?? NaN);
  if (!Number.isInteger(size)) throw damaged();
  return { previous, classic, size };
}

function append(source: Uint8Array, doc: PDFDocument, changed: Map<PDFRef, PDFObject>, { previous, classic }: ReturnType<typeof lastSection>) {
  const { context } = doc;
  const parts: Uint8Array[] = [source];
  let length = source.length;
  const write = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? bytesOf(part) : part;
    parts.push(bytes);
    length += bytes.length;
  };
  write('\n');
  const offsets = new Map<PDFRef, number>();
  for (const [ref, object] of changed) {
    offsets.set(ref, length);
    write(`${ref.objectNumber} ${ref.generationNumber} obj\n`);
    const body = new Uint8Array(object.sizeInBytes());
    object.copyBytesInto(body, 0);
    write(body);
    write('\nendobj\n');
  }
  const { Root, Info, ID } = context.trailerInfo;
  const start = length;
  const entries = [...offsets].map(([ref, offset]) => ({ number: ref.objectNumber, generation: ref.generationNumber, offset }))
    .sort((a, b) => a.number - b.number);
  const trailer = (extra: string, size: number) => `<<${extra}/Size ${size}/Root ${Root}${Info ? '/Info ' + Info : ''}${ID ? '/ID ' + ID : ''}/Prev ${previous}`;
  if (classic) {
    write('xref\n' + entries.map(e =>
      `${e.number} 1\n${String(e.offset).padStart(10, '0')} ${String(e.generation).padStart(5, '0')} n \n`).join(''));
    write('trailer\n' + trailer('', context.largestObjectNumber + 1) + '>>\n');
  } else {
    const self = context.largestObjectNumber + 1;
    entries.push({ number: self, generation: 0, offset: start });
    const table = new DataView(new ArrayBuffer(entries.length * 7));
    entries.forEach((e, i) => {
      table.setUint8(i * 7, 1);
      table.setUint32(i * 7 + 1, e.offset);
      table.setUint16(i * 7 + 5, e.generation);
    });
    write(`${self} 0 obj\n` + trailer(`/Type/XRef/W[1 4 2]/Index[${entries.map(e => e.number + ' 1').join(' ')}]/Length ${table.byteLength}`, self + 1)
      + '>>\nstream\n');
    write(new Uint8Array(table.buffer));
    write('\nendstream\nendobj\n');
  }
  write(`startxref\n${start}\n%%EOF\n`);
  const bytes = new Uint8Array(length);
  let at = 0;
  for (const part of parts) { bytes.set(part, at); at += part.length; }
  return { bytes, offsets };
}

function seal(bytes: Uint8Array, offset: number, id: DigitalId, date: Date) {
  const object = binary(bytes.subarray(offset, offset + RESERVED + 2048));
  const contents = offset + object.indexOf('/Contents') + object.slice(object.indexOf('/Contents')).indexOf('<');
  const end = contents + RESERVED + 2;
  const range = object.indexOf('[', object.indexOf('/ByteRange')) + offset;
  const slot = object.indexOf(']', range - offset) + offset - range;
  const patch = (value: string, at: number) => bytes.set(bytesOf(value), at);
  patch(('[0 ' + contents + ' ' + end + ' ' + (bytes.length - end)).padEnd(slot), range);

  const covered = new Uint8Array(contents + bytes.length - end);
  covered.set(bytes.subarray(0, contents));
  covered.set(bytes.subarray(end), contents);
  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(binary(covered));
  for (const cert of id.chain) p7.addCertificate(cert);
  const oids = forge.pki.oids as Record<string, string>;
  p7.addSigner({
    key: id.key, certificate: id.chain[0]!, digestAlgorithm: oids.sha256!,
    authenticatedAttributes: [
      { type: oids.contentType!, value: oids.data! }, { type: oids.messageDigest! },
      { type: oids.signingTime!, value: date as unknown as string },
    ],
  });
  p7.sign({ detached: true });
  const hex = forge.util.bytesToHex(forge.asn1.toDer(p7.toAsn1()).getBytes());
  if (hex.length > RESERVED) throw new Error('This ID has too many certificates to fit in the signature.');
  patch(hex, contents + 1);
  return bytes;
}

/** Changing a signed PDF breaks its signatures, so callers check before they rewrite one. */
export function hasSignature(doc: PDFDocument) {
  return doc.context.enumerateIndirectObjects().some(([, object]) => {
    const dict = object instanceof PDFStream ? object.dict : object;
    return dict instanceof PDFDict && dict.has(PDFName.of('ByteRange'));
  });
}
