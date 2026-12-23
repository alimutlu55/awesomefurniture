import { boardStock } from '../../../catalogue/domain/materials/material-stocks';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { Board } from './cabinet-boards';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** The decor a board is cut from. A board of the carcass's material is cut from its stock in the board's own thickness: a
 * 25 mm shelf of an 18 mm piece is the same decor's 25 mm board (`boardStock`). */
export function decorOf(studioCtx: StudioContext, b: Board, design: EditorDesign): string {
  if (b.decorId) return b.decorId;
  const m = resolveMaterials(design);
  if (b.stock === 'door' || b.stock === 'front') return m.frontDecorId;
  if (b.stock === 'back' && m.backingDecorId) return m.backingDecorId;
  return boardStock(studioCtx, m.carcassDecorId, Math.round(b.cut.thickness * 10));
}
