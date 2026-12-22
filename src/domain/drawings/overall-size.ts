import type { EditorDesign } from '../wardrobe/editor-design';
import type { MakePiece } from '../make/make-parts';
import { outerWidthOf, topReach } from '../wardrobe/top-reach';
import { cabinetBoards } from './cabinet-boards';

import type { StudioContext } from '../catalog/studio-context';
/** A piece's overall size, cm: its own, and its top's reach where that stands out past its sides and its fronts
 * (wardrobe/top-reach.ts). What a size on paper, a doorway and a van are asked with. */
export function overallSize(studioCtx: StudioContext, design: EditorDesign): { readonly w: number; readonly h: number; readonly d: number } {
  const d = topReach(studioCtx, design).front === undefined ? design.d
    : Math.max(design.d, ...cabinetBoards(studioCtx, design).filter(b => b.role === 'top').map(b => b.z1));
  return { w: outerWidthOf(studioCtx, design), h: design.h, d };
}

/** The same of a piece taken apart, which keeps it where it is not its own size. */
export const overallOf = (mp: Pick<MakePiece, 'size' | 'overall'>): MakePiece['size'] => mp.overall ?? mp.size;
