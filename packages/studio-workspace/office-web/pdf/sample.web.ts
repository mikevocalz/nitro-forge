import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

function tint(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** The three-page example Folio opens with. */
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
