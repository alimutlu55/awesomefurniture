import { carcassMaking } from '../../../catalogue/domain/construction/carcass-methods';
import { builtMethodKeys } from '../construction/piece-methods';
import { fitsStock, stockSheetOf } from '../make/stock-sheet';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { hasOwnTop, savedTop } from './top-values';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * How far a piece's top stands out. In front it is measured from the outer face of the fronts, 0 being level with them, so
 * the fronts end under it; on a piece with no front over its carcass (open, inset or sliding fronts) from the carcass's
 * front edge, which is the furthest thing there. At the sides it is measured from the sides' outer faces, both ends alike.
 * The piece's width and depth stay its carcass's. The one place that says what a top may do: its board (drawings/top-board.ts),
 * the fronts under it (door-fit.ts `DoorFit.underTop`), its footprint in the room and Size all read it.
 */
export interface TopReach {
  /** Past the fronts, cm; absent where the top ends flush with the carcass's front edge, behind or level with the fronts. */
  readonly front?: number | undefined;
  /** Past each side, cm. */
  readonly side: number;
}

const FLUSH: TopReach = Object.freeze({ side: 0 });
export const SIDES_BESIDE_TOP = 'The sides stand up beside the top here, so it cannot stand out: lay the top over the sides first.';
export const TOP_IN_TWO = 'The top is longer than a sheet and cut in two, so its joint would show: it can stand out on a narrower piece.';

/** Why the piece's top cannot stand out, else null. A saved reach is kept, and built again once it can be. */
export function topReachRefusal(studioCtx: StudioContext, design: EditorDesign, sideMm = savedTop(design, 'topSideReachMm') ?? 0): string | null {
  if (!hasOwnTop(design)) return 'Only a level top can stand out.';
  if (!carcassMaking(builtMethodKeys(design)['carcass']!).topOverSides) return SIDES_BESIDE_TOP;
  // Standing out, the upright its halves meet at would leave a notch in its front edge.
  return topInTwo(studioCtx, design, sideMm) ? TOP_IN_TWO : null;
}
/** Whether the piece's top is longer than its sheet: it is cut over an upright that runs through it (split-boards.ts). */
export const topInTwo = (studioCtx: StudioContext, design: EditorDesign, sideMm = 0): boolean =>
  design.n > 1 && !fitsStock(studioCtx, Math.round(design.w * 10) + 2 * sideMm, Math.round(design.d * 10), resolveMaterials(design).carcassDecorId, stockSheetOf(design));

/** Whether the top ends past the piece's sides: what stands beside a side there, a filler strip, would run into it. */
export const topPastSides = (design: EditorDesign): boolean =>
  !!savedTop(design, 'topSideReachMm') && carcassMaking(builtMethodKeys(design)['carcass']!).topOverSides;

/** How far the piece's top stands out, as built. */
export function topReach(studioCtx: StudioContext, design: EditorDesign): TopReach {
  const front = savedTop(design, 'topFrontReachMm'), side = savedTop(design, 'topSideReachMm') ?? 0;
  if (front === undefined && !side || topReachRefusal(studioCtx, design, side)) return FLUSH;
  return { ...(front === undefined ? {} : { front: front / 10 }), side: side / 10 };
}

/** The piece's outer width with its top's ends, cm. */
export const outerWidthOf = (studioCtx: StudioContext, design: EditorDesign): number => design.w + 2 * topReach(studioCtx, design).side;
