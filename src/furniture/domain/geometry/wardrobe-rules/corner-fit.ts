import type { EditorDesign } from '../../../../design/domain/wardrobe/editor-design';
import { plinthOf, wardrobePanelThickness } from '../../wardrobe/carcass';
import { cornerCurve, leastCornerLeg } from '../../../../basics/domain/geometry/corners';
import { builtCorners } from '../../wardrobe/shape/corner-boards';
import { pieceSidesFrom } from '../../make/method-parts';
import { CARCASS_CORNERS, type CarcassCorner, type PieceCorners, hasRoundedCorner, shapeCornersOf } from '../../../../design/domain/wardrobe/shape/piece-corners';
import { partitionPositions, resolveShape } from '../../wardrobe/shape/wardrobe-shape';
import { setOnLegs } from '../../stand-choice';
import { slides } from '../../wardrobe/sliding-doors';
import { createWardrobeGeometry } from '../wardrobe-geometry.js';
import { doorTop, hingeEdge } from '../../wardrobe/door-leaf';
import { hasTrait } from '../../../../design/domain/wardrobe/fittings';
import { piecefronts } from '../../drawings/fronts';
import { frontHangsOn } from '../../wardrobe/front-types';
import { HINGE_ENTRY } from '../../../../catalogue/domain/hardware/hinges-hardware';
import { HINGE_LEAST_EDGE } from '../../wardrobe/hinge-rules';

import type { StudioContext } from '../../../../catalogue/domain/studio-context';
/**
 * Whether a piece's carcass corners can be rounded as asked, and if not why. A
 * corner that cannot be built is not built, and the reason is said where it is asked for. Centimetres.
 */

/** Why a piece's bottom corners stay square, or null where its sides start at the base's underside (on legs, on the floor,
 * on the wall). On a plinth frame the sides run to the floor past the base. */
export function bottomCornersStand(design: EditorDesign): string | null {
  return pieceSidesFrom(design) < plinthOf(design) - 1e-9
    ? 'On a plinth frame the sides run down to the floor past the base. Stand the piece on legs to round its bottom corners.' : null;
}

export const CORNER_NAMES: Readonly<Record<CarcassCorner, string>> = { topLeft: 'top left', topRight: 'top right', bottomLeft: 'bottom left', bottomRight: 'bottom right' };

/** Why the corner `at` of `design` cannot be rounded, whatever the rest of the piece holds; null when it can. */
export function cornerBlocked(studioCtx: StudioContext, design: EditorDesign, at: CarcassCorner): string | null {
  const shape = resolveShape(studioCtx, design), t = wardrobePanelThickness(studioCtx, design);
  if (shape.back) return 'A rounded corner needs the top\'s rear to match its front.';
  if (at === 'bottomLeft' || at === 'bottomRight') return bottomCornersStand(design);
  const side = at === 'topLeft' ? 'left' : 'right', asked = { ...shape, corners: { [side]: { r: design.corners?.r ?? 0, curve: design.corners?.curve ?? '' } } };
  return builtCorners(asked, t)[side] || !design.corners?.r ? null : 'The top beside that corner is not flat and long enough to leave a top board beside the curve.';
}

/** Why a piece cannot be built with `corners` (its leg, curve and flags), in one sentence; null when it can. */
export function cornerProblem(studioCtx: StudioContext, design: EditorDesign, corners: PieceCorners): string | null {
  const next: EditorDesign = { ...design, corners };
  if (!hasRoundedCorner(next)) return null;
  if (slides(design)) return 'Sliding doors run on a straight track: take them off to round a corner.';
  if ((corners.bottomLeft || corners.bottomRight) && setOnLegs(design)) return 'Legs need a flat floor board at each corner: stand the piece on a plinth to round a bottom corner.';
  const t = wardrobePanelThickness(studioCtx, design), r = corners.r ?? 0, curve = cornerCurve(corners.curve);
  const least = leastCornerLeg(curve.key, t);
  if (r < least - 1e-9) return `A ${curve.label.toLowerCase()} corner in a ${Math.round(t * 10)} mm board needs a size of at least ${least} cm.`;
  for (const at of CARCASS_CORNERS) {
    if (!corners[at]) continue;
    const blocked = cornerBlocked(studioCtx, next, at);
    if (blocked) return `The ${CORNER_NAMES[at]} corner: ${blocked}`;
  }
  // Two legs along one side leave a side between them.
  const lift = plinthOf(design), sideLength = design.h - (corners.bottomLeft || corners.bottomRight ? lift : 0);
  if ((corners.topLeft && corners.bottomLeft || corners.topRight && corners.bottomRight) && 2 * r + 5 > sideLength) return 'Two corners along one side need a side between them: make them smaller.';
  // No upright reaches the top or the base within a leg of the outer face.
  const within = partitionPositions(studioCtx, design).find(x => (corners.topLeft || corners.bottomLeft) && x < r + 1e-9 || (corners.topRight || corners.bottomRight) && x + t > design.w - r - 1e-9);
  if (within !== undefined) return 'A partition stands where the corner curves: move it further in, or make the corner smaller.';
  // Nothing inside reaches into the curve: every fitting under the corner's underside, every loose board clear of it.
  const geometry = createWardrobeGeometry(studioCtx, () => ({ ...next, sel: 0, item: -1, divider: -1, space: null }));
  const bays = geometry.widths().map((_, i) => i).filter(i => i === 0 || i === geometry.widths().length - 1);
  if (bays.some(i => !geometry.sectionLayoutValid(i))) return 'A fitting reaches into the corner: lower it, or make the corner smaller.';
  // What pulls out runs on both uprights (a drawer on its runners): it keeps its whole box, none of it cut to the curve.
  const cutPullout = (i: number) => (next.secs[i] ?? []).some((it, j) => hasTrait(it.k, 'pullout') && geometry.fittingFit(i, j)?.cut);
  if (bays.some(cutPullout)) return 'A drawer reaches into the corner: lower it, or make the corner smaller.';
  const shapeOf = shapeCornersOf(next), low = (corners.bottomLeft || corners.bottomRight) ? r - t : 0;
  for (const i of bays) for (const q of geometry.sectionDividers(i)) {
    const rect = geometry.visibleRect(q), atSide = i === 0 ? rect.x0 < .05 : rect.x1 > geometry.widths()[i]! - .05;
    if (q.orientation === 'horizontal' && atSide && (rect.y1 > geometry.ceilingTop(i, rect.x0, rect.x1) + 1e-6 || shapeOf && rect.y0 < low)) {
      return 'A shelf board reaches the side where the corner curves: move it, or make the corner smaller.';
    }
  }
  // A bottom corner's curve takes the foot of its end bay: no fitting stands in it.
  const bottom = (i: number) => i === 0 && corners.bottomLeft || i === geometry.widths().length - 1 && corners.bottomRight;
  for (const i of bays) {
    if (!bottom(i)) continue;
    const bay = geometry.widths()[i]!, curve = r - t;
    const inCurve = (q: { x0: number; x1: number; relY0: number }) => q.relY0 < curve - 1e-6 && (i === 0 ? q.x0 < curve : q.x1 > bay - curve);
    if (geometry.computeLayout(i).some(inCurve)) return 'A fitting stands where the bottom corner curves: raise it, or make the corner smaller.';
  }
  // A hinged door round a corner keeps a straight hinge edge long enough for its two hinges (D7).
  for (const leaf of piecefronts(studioCtx, next).fronts) {
    if (frontHangsOn(leaf.type, !!leaf.label) !== HINGE_ENTRY.key) continue;
    const run = hingeEdge(studioCtx, next, leaf), top = Math.min(leaf.y1, run.y1, Math.max(...doorTop(studioCtx, next, leaf.x0, leaf.x1).map(p => p.y)));
    if (top - run.y0 < HINGE_LEAST_EDGE - 1e-9) {
      return `A door's hinge edge would keep ${Math.round((top - run.y0) * 10) / 10} cm straight beside the corner: its two hinges need ${HINGE_LEAST_EDGE} cm. Make the corner smaller.`;
    }
  }
  return null;
}
