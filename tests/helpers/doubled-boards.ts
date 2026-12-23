import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import type { StudioContext } from '../../src/catalogue/domain/studio-context';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';

/** Nearer than this (cm) and two boards one over the other are one board too many: nothing goes between them. */
const NOTHING_GOES_BETWEEN = 2;

/**
 * The shelves of a piece that lie right under another board across it, each with the gap in millimetres: a fitting whose
 * height stops just short of the board over it brings a shelf of its own there. Under a sloped or stepped top a shelf ends
 * where the lowest point of the top lets it, so a piece with one is left out.
 */
export function doubledBoards(studioCtx: StudioContext, design: EditorDesign): string[] {
  if (design.shape) return [];
  const across = cabinetBoards(studioCtx, design).filter(b => !b.form && b.y1 - b.y0 < Math.min(b.x1 - b.x0, b.z1 - b.z0));
  const over = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0) > 1;
  return across.filter(b => b.name === 'Shelf').flatMap(shelf => across.flatMap(b => {
    const gap = b.y0 - shelf.y1;
    return b !== shelf && gap > -.1 && gap < NOTHING_GOES_BETWEEN && over(shelf.x0, shelf.x1, b.x0, b.x1) && over(shelf.z0, shelf.z1, b.z0, b.z1)
      ? [`a shelf ${(gap * 10).toFixed(1)} mm under the ${b.name.toLowerCase()}`] : [];
  }));
}
