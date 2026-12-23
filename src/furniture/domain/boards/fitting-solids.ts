import type { Board } from './cabinet-boards';
import { fittingsShowFronts } from '../../../design/domain/furniture/furniture-traits';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { installationKind } from '../../../design/domain/kitchen/kitchen-units';
import { backFaceOf, interiorFloorOf, wardrobePanelThickness } from '../wardrobe/carcass';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { FittingKind } from '../../../design/domain/wardrobe/fittings';
import { fittingBody, type BodyOpening } from '../fit/fitting-bodies';
import type { BodySolids } from '../fit/solid';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** The clear height between the boards under and over an opening, from `y0` to `y1` as laid out. */
function between(boards: readonly Board[], x0: number, x1: number, y0: number, y1: number): { y0: number; y1: number } {
  const mid = (y0 + y1) / 2, lying = boards.filter(b => b.stock === 'carcass' && !b.form && b.y1 - b.y0 < 5 && b.z1 - b.z0 > 10
    && b.x0 < (x0 + x1) / 2 && b.x1 > (x0 + x1) / 2 && b.y1 > y0 - .01 && b.y0 < y1 + .01);
  return { y0: Math.max(y0, ...lying.filter(b => b.y1 < mid).map(b => b.y1)), y1: Math.min(y1, ...lying.filter(b => b.y0 > mid).map(b => b.y0)) };
}

export interface FittingSolids {
  /** Its bay and place in it. */
  readonly item: string;
  readonly opening: BodyOpening;
  readonly body: BodySolids;
}

/** The body of every fitting of a piece, in the opening its boards really leave it (fitting-bodies.ts). What needs to keep
 * clear of a fitting (a door's hinges, the fit proof) reads it here. */
export function fittingSolids(studioCtx: StudioContext, design: EditorDesign, boards: readonly Board[]): FittingSolids[] {
  if (installationKind(design) || !design.secs?.length) return [];
  const geometry = createWardrobeGeometry(studioCtx, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null }) as never), stock = wardrobePanelThickness(studioCtx, design);
  const floor = interiorFloorOf(studioCtx, design), showsFront = fittingsShowFronts(design), out: FittingSolids[] = [];
  const front = Math.min(design.d + .2, ...boards.filter(b => b.stock === 'front' && b.z0 >= design.d - .01).map(b => b.z0));
  let left = stock;
  geometry.widths().forEach((width, i) => {
    geometry.computeLayout(i).forEach((pos, j) => {
      const item = design.secs[i]?.[j], fit = item && geometry.itemFit(i, pos, item);
      const body = item && fittingBody(item.k as FittingKind);
      if (!fit || !body || !('solids' in body) || !body.solids) return;
      const { core } = fit, mid = left + (core.x0 + core.x1) / 2, low = floor + core.y0, strips = boards.filter(b => b.name === 'Hinge spacer' && b.y0 < low + 3 && b.y1 > low + 3);
      // Between the strips it stands clear of a door's hinges by, where it has them (hinge-spacers.ts).
      const x0 = Math.max(left + core.x0, ...strips.filter(b => b.x1 < mid && b.x1 > left + core.x0).map(b => b.x1)), x1 = Math.min(left + core.x1, ...strips.filter(b => b.x0 > mid && b.x0 < left + core.x1).map(b => b.x0));
      // The room it really has: between the shelf it stands on and the one over it, where the piece has them.
      const { y0, y1 } = between(boards, x0, x1, floor + core.y0, floor + core.y1);
      const opening: BodyOpening = { x0, x1, y0, y1, depth: design.d, rear: backFaceOf(studioCtx, design), front, item, design, showsFront, studioCtx };
      out.push({ item: i + '.' + j, opening, body: body.solids(opening) });
    });
    left += width + stock;
  });
  return out;
}
