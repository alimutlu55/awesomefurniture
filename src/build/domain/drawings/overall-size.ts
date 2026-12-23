import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { outerWidthOf, topReach } from '../../../furniture/domain/wardrobe/top-reach';
import { cabinetBoards } from '../../../furniture/domain/boards/cabinet-boards';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** A piece's overall size, cm: its own, and its top's reach where that stands out past its sides and its fronts
 * (wardrobe/top-reach.ts). What a size on paper, a doorway and a van are asked with. */
export function overallSize(studioCtx: StudioContext, design: EditorDesign): { readonly w: number; readonly h: number; readonly d: number } {
  const d = topReach(studioCtx, design).front === undefined ? design.d
    : Math.max(design.d, ...cabinetBoards(studioCtx, design).filter(b => b.role === 'top').map(b => b.z1));
  return { w: outerWidthOf(studioCtx, design), h: design.h, d };
}
