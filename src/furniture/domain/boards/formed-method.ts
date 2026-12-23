import { CORNER_MAKING } from '../../../catalogue/domain/construction/corner-methods';
import { METHODS } from '../construction/methods';
import { pieceMethods } from '../construction/piece-methods';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';

/* Which rounded method a piece's corners are made by, apart from the formed part itself (formed-parts.ts), so the boards
 * (cabinet-boards.ts) read it without the parameter registry. */

/** The piece's rounded corner method, where it has one: its key, label and what it makes. */
export function formedMethod(design: EditorDesign) {
  const key = pieceMethods(design)['corner'];
  if (!key || !METHODS.isMethod('corner', key)) return undefined;
  const method = METHODS.method('corner', key), making = method.parts ? CORNER_MAKING[method.parts] : undefined;
  return making ? { key, label: method.label, parts: method.parts!, making } : undefined;
}

/** How far into the board the line it is cut to length on lies: a kerfed board's skin is its outer face; a laminated or
 * solid one bends about its middle. */
export const neutralInset = (design: EditorDesign, thickness: number): number => formedMethod(design)?.parts === 'kerfed' ? 0 : thickness / 2;
