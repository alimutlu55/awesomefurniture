/**
 * Helvetica and Helvetica-Bold, two of the fonts every PDF reader has: their WinAnsi character codes and widths (1/1000
 * of the font size, from Adobe's font metrics), so text can be centred or set right exactly without embedding a font.
 * WinAnsi holds the letters of Western Europe. The Polish and Turkish ones it lacks have codes of their own here, below
 * the space, and a PDF that uses one of them carries its letters itself, of the same widths (pdf-letters.ts).
 */
/** The Polish and Turkish letters WinAnsi lacks, in the order of their codes from FIRST on. */
export const CARRIED = 'ĄĆĘŁŃŚŹŻąćęłńśźżĞİŞğış';
/** The code the widths begin with; the space, 32, follows the last carried letter. */
export const FIRST = 10;
const REGULAR = [
  667, 722, 667, 556, 722, 667, 611, 611, 556, 500, 556, 222, 556, 500, 500, 500, 778, 278, 667, 556, 278, 500, 278, 278, 355, 556, 556, 889, 667,
  191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722,
  722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333,
  556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334,
  584, 0, 556, 0, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0, 0, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333,
  944, 0, 500, 667, 278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 556, 537, 278, 333, 333,
  365, 556, 834, 834, 834, 611, 667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778,
  584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278, 556, 556, 556, 556,
  556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500];
const BOLD = [
  722, 722, 667, 611, 722, 667, 611, 611, 556, 556, 556, 278, 611, 556, 500, 500, 778, 278, 667, 611, 278, 556, 278, 333, 474, 556, 556, 889, 722,
  238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722,
  722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333,
  556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389,
  584, 0, 556, 0, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0, 0, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333,
  944, 0, 500, 667, 278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 611, 556, 278, 333, 333,
  365, 556, 834, 834, 834, 611, 722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778,
  584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278, 611, 611, 611, 611,
  611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556];
/** WinAnsi's codes 128 to 159, which stand elsewhere in Unicode; every other character's code is its Unicode number. */
const HIGH = '€\0‚ƒ„…†‡ˆ‰Š‹Œ\0Ž\0\0‘’“”•–—˜™š›œ\0žŸ';
const CODES = new Map([...[...CARRIED].map((ch, i) => [ch, FIRST + i] as const), ...[...HIGH].map((ch, i) => [ch, 128 + i] as const)]);
const QUESTION_MARK = 0x3f;

/** The widths of the codes from FIRST to 255, in their order. */
export const widthsOf = (bold: boolean): readonly number[] => bold ? BOLD : REGULAR;
/** A character's code; anything the drawings have no letter for becomes a question mark. */
function codeOf(ch: string): number {
  const unicode = ch.charCodeAt(0), code = CODES.get(ch) ?? (unicode >= 128 && unicode < 160 || unicode < 32 ? 0 : unicode);
  return REGULAR[code - FIRST] ? code : QUESTION_MARK;
}
/** Whether a text needs a letter that Helvetica in a PDF reader does not have. */
export const needsCarried = (text: string) => [...text].some(ch => CARRIED.includes(ch));
/** The width of a line of text, 1/1000 of the font size: whole numbers, so a line's is its characters' together. */
export function textUnits(text: string, bold = false): number {
  const widths = widthsOf(bold);
  let units = 0;
  for (const ch of text) units += widths[codeOf(ch) - FIRST]!;
  return units;
}
/** The width of a line of text at `size`. */
export const textWidth = (text: string, size: number, bold = false) => textUnits(text, bold) * size / 1000;
/** The text as a PDF hex string, a byte a character. */
export const pdfHex = (text: string) => '<' + [...text].map(ch => codeOf(ch).toString(16).padStart(2, '0')).join('') + '>';
