import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { cabinetBoards } from './cabinet-boards';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { decorCode, findDecor, knownDecors } from '../../../catalogue/domain/materials/decor-catalog';
import { stocksOf } from '../../../catalogue/domain/materials/material-stocks';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';

/**
 * What to say when a new finish does not come in a thickness this piece has boards in, which the board it had is listed in
 * (25 mm shelves painted in a lacquered board). The finish is taken all the same, as it always was: this is only told. A
 * thickness the old board was not listed in either is nothing new, so it is not told again.
 */
export function unlistedThickness(studioCtx: StudioContext, before: EditorDesign, after: EditorDesign): string | undefined {
  const from = resolveMaterials(before).carcassDecorId, to = resolveMaterials(after).carcassDecorId;
  if (from === to) return undefined;
  const listed = (id: string) => new Set(stocksOf(knownDecors(studioCtx), id, 'carcass').map(sku => sku.thicknessMm));
  const kept = listed(to), lost = new Set([...listed(from)].filter(mm => !kept.has(mm)));
  if (!lost.size) return undefined;
  const mm = cabinetBoards(studioCtx, after).filter(b => !b.decorId && (b.stock === 'carcass' || b.stock === 'shelf'))
    .map(b => Math.round(b.cut.thickness * 10)).find(thickness => lost.has(thickness));
  const board = findDecor(studioCtx, to);
  // Its code too: one colour comes in several surfaces, and only some of them this thick (U702 ST9 and U702 PM).
  return mm === undefined ? undefined
    : `${board ? `${board.name} (${decorCode(board)})` : to} is not listed ${mm} mm thick, and this piece has boards that thick. Ask your supplier, or choose another finish.`;
}
