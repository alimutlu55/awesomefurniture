import type { EditorDesign } from '../wardrobe/editor-design';
import { outerWidthOf, topReach } from '../wardrobe/top-reach';
import { cabinetBoards } from './cabinet-boards';

import type { StudioContext } from '../catalog/studio-context';
/** A piece's overall size, cm: its own, and its top's reach where that stands out past its sides and its fronts
 * (wardrobe/top-reach.ts). What a size on paper, a doorway and a van are asked with. */
export function overallSize(studioCtx: StudioContext, design: EditorDesign): { readonly width: number; readonly height: number; readonly depth: number } {
  const depth = topReach(studioCtx, design).front === undefined ? design.d
    : Math.max(design.d, ...cabinetBoards(studioCtx, design).filter(b => b.role === 'top').map(b => b.z1));
  return { width: outerWidthOf(studioCtx, design), height: design.h, depth };
}
