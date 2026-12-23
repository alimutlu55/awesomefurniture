import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { outerWidthOf } from './top-reach';
import { topThickness } from './top-values';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** A piece as it stands in its room: enough of it to say where its top's ends are. */
interface StandingPiece { readonly id?: string | number; readonly x: number; readonly y?: number; readonly z: number; readonly angle: number; readonly state: object }

/**
 * The tops that stand out past their pieces' sides, as solids (cabinet-geometry.js): the board at its outer width, at the
 * height it is, so nothing is moved, sized or added into a top's end, and a chair still goes under it. A piece whose top
 * ends flush brings none: its box is its solid. What a top stands out in front is not one, as a door's or drawer front's
 * thickness is not on these pieces.
 */
export function topSolids(studioCtx: StudioContext, pieces: readonly StandingPiece[]) {
  return pieces.flatMap(p => {
    const design = p.state as EditorDesign;
    if (!design.construction) return [];
    const w = outerWidthOf(studioCtx, design), h = topThickness(studioCtx, design);
    return w > design.w ? [{ id: 'top:' + p.id, ownerId: p.id, x: p.x, y: (p.y || 0) + design.h - h, z: p.z, angle: p.angle, state: { w, d: design.d, h } }] : [];
  });
}
