import type { PlacedPiece } from '../../../furniture/domain/placed-piece';
import { backFaceOf } from '../../../furniture/domain/wardrobe/carcass';
import { drawerExtension, pullOutSlides } from '../../../furniture/domain/wardrobe/drawer-runners';
import type { P } from '../../../basics/domain/drawings/drawing';
import { local, swingArc } from '../../../basics/domain/drawings/plan-point';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { isPane } from '../../../catalogue/domain/materials/substrate';
import { resolveHinge } from '../../../furniture/domain/wardrobe/hinges';
import type { Front } from '../../../furniture/domain/drawings/fronts';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** The hinge a front hangs on where its piece stands, and with it how far it opens (resolveHinge). */
export const leafHinge = (studioCtx: StudioContext, p: Pick<PlacedPiece, 'design' | 'sides'>, f: Front) =>
  resolveHinge(studioCtx, f, p.design, f.glass ?? isPane(studioCtx, resolveMaterials(p.design).frontDecorId), p.sides);

/** A hinged front's swing in plan: from its hinge edge, as far as it opens there, in drawing millimetres. */
export function leafSwing(studioCtx: StudioContext, p: PlacedPiece, f: Front) {
  const d = p.design, at = (s: number, t: number) => local(p, s - d.w / 2, t + d.d / 2), right = f.hinge === 'right', hingeX = right ? f.x1 : f.x0;
  // An appliance's door opens on the appliance's own hinges: drawn square.
  const angle = f.label ? 90 : leafHinge(studioCtx, p, f).angle;
  const arc = swingArc(at, hingeX, 0, f.x1 - f.x0, right ? -1 : 1, angle), pivot = at(hingeX, 0);
  /** What it has swept once it is `degrees` open. */
  const swept = (degrees: number): readonly P[] => [pivot, ...swingArc(at, hingeX, 0, f.x1 - f.x0, right ? -1 : 1, degrees)];
  return { pivot, arc, angle, swept, points: [pivot, ...arc] as readonly P[] };
}

/** How far what pulls out of a piece comes out when it is wholly open: as far as its runners do, the piece's drawer runners
 * under a box, or a set's own slides. */
export function pullOutReach(studioCtx: StudioContext, d: PlacedPiece['design'], onBox: boolean): number {
  const slides = pullOutSlides(studioCtx, d, onBox);
  return drawerExtension(slides, d.d, backFaceOf(studioCtx, d)) * slides.opens;
}
