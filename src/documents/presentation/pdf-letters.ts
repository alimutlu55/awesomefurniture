import { CARRIED, FIRST, widthsOf } from './helvetica-metrics';

/**
 * The letters a PDF carries when its text has Polish or Turkish ones, which the Helvetica of a PDF reader lacks: Liberation
 * Sans (SIL Open Font License), which has Helvetica's widths, cut down to WinAnsi and those letters and, as its licence
 * asks of a changed font, under another name. Only a PDF that needs them loads them (`withLetters`).
 */
/** An object of a PDF whose bytes go in as they are. */
export interface PdfStream { readonly head: string; readonly bytes: Uint8Array }
export interface PdfLetters { readonly regular: Uint8Array; readonly bold: Uint8Array }

const bytesOf = (base64: string) => Uint8Array.from(atob(base64), ch => ch.charCodeAt(0));
async function loadLetters(): Promise<PdfLetters> {
  const { regular, bold } = (await import('./drawing-letters.json')).default;
  return { regular: bytesOf(regular), bold: bytesOf(bold) };
}
/** A PDF has a Polish or Turkish letter and no letters were given to write it with. */
export class LettersMissing extends Error {}
/** The PDF `write` makes; it is written again with the carried letters where its text turns out to need them. */
export async function withLetters(write: (letters?: PdfLetters) => Uint8Array): Promise<Uint8Array> {
  try { return write(); } catch (missing) {
    if (!(missing instanceof LettersMissing)) throw missing;
    return write(await loadLetters());
  }
}

/** The PDF names of the carried letters, in the order of their codes. */
const NAMES: Record<string, string> = { Ą: 'Aogonek', Ć: 'Cacute', Ę: 'Eogonek', Ł: 'Lslash', Ń: 'Nacute', Ś: 'Sacute', Ź: 'Zacute', Ż: 'Zdotaccent',
  ą: 'aogonek', ć: 'cacute', ę: 'eogonek', ł: 'lslash', ń: 'nacute', ś: 'sacute', ź: 'zacute', ż: 'zdotaccent',
  Ğ: 'Gbreve', İ: 'Idotaccent', Ş: 'Scedilla', ğ: 'gbreve', ı: 'dotlessi', ş: 'scedilla' };
const ENCODING = `<< /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [${FIRST} ${[...CARRIED].map(ch => '/' + NAMES[ch]).join(' ')}] >>`;

/** The font objects a PDF's text is set in, regular and bold: the reader's own Helvetica, or the letters it carries. */
export function pdfFonts(letters: PdfLetters | undefined, add: (body: string | PdfStream) => number): readonly [number, number] {
  const font = (bold: boolean) => {
    if (!letters) return add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica${bold ? '-Bold' : ''} /Encoding /WinAnsiEncoding >>`);
    const name = `/FURNID+DrawingLetters-${bold ? 'Bold' : 'Regular'}`, bytes = bold ? letters.bold : letters.regular;
    const file = add({ head: `<< /Length ${bytes.length} /Length1 ${bytes.length} >>`, bytes });
    const descriptor = add(`<< /Type /FontDescriptor /FontName ${name} /Flags 32 /FontBBox [-203 -222 1000 897] /ItalicAngle 0`
      + ` /Ascent 905 /Descent -212 /CapHeight 688 /StemV ${bold ? 140 : 88} /FontFile2 ${file} 0 R >>`);
    return add(`<< /Type /Font /Subtype /TrueType /BaseFont ${name} /FirstChar ${FIRST} /LastChar 255 /Widths [${widthsOf(bold).join(' ')}]`
      + ` /FontDescriptor ${descriptor} 0 R /Encoding ${ENCODING} >>`);
  };
  return [font(false), font(true)];
}
