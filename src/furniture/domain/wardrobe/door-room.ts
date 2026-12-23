import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { resolveLeafHandle } from '../../../catalogue/domain/wardrobe/handles';
import { frontGrips, pieceFront } from './made-fronts';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
import type { Beside, SideRoom, HingeDesign, HingeLeaf } from './hinge-rules';
/**
 * The room a hinged door has beside it: what stands at the ends of its piece, and what its handle takes of it. Beside a
 * wall a maker leaves the door on its usual hinge and stops it square, and gives it a filler strip just wide enough for
 * the handle. `resolveHinge` (hinges.ts) reads this and is the one answer to how far a leaf opens where it stands.
 */

export const NOTHING_BESIDE: Beside = { piece: Infinity, wall: Infinity };

/** The room between a handle and the wall beside it, centimetres: a finger's, so nobody's hand is caught. To confirm with
 * a workshop. */
const FINGER_ROOM = 1;

/** A leaf as its handle is read: its box, and its own style, decor and handle. */
type HandledLeaf = Omit<HingeLeaf, 'leaf'>;

/** How far a leaf's handle stands out of its face, centimetres: nothing where it is pushed to open, is its own grip (a
 * handle rail) or has a pull let into it. */
export function handleProjection(studioCtx: StudioContext, design: HingeDesign, leaf: HandledLeaf): number {
  const piece = design as EditorDesign, handle = resolveLeafHandle(studioCtx, resolveMaterials(piece), leaf.handle), { y0, y1 } = leaf;
  if (handle.none || !handle.kind.projectionMm) return 0;
  const grips = y0 !== undefined && y1 !== undefined && frontGrips(studioCtx, piece, pieceFront(studioCtx, piece, { ...leaf, y0, y1, opens: 'side' }));
  return grips ? 0 : handle.kind.projectionMm / 10;
}

/** Whether a wall at a leaf's hinge side is nearer than it needs to open to `angle` degrees: what of its width stands past
 * its hinge once it is past square, and its handle standing out of it. It is then stopped square. */
export function wallStopsSquare(studioCtx: StudioContext, design: HingeDesign, leaf: HandledLeaf, angle: number, room: SideRoom): boolean {
  const gap = leaf.hinge === 'right' ? room.right.wall + design.w - leaf.x1 : room.left.wall + leaf.x0;
  const past = (leaf.x1 - leaf.x0) * Math.max(0, -Math.cos(angle * Math.PI / 180));
  return Number.isFinite(gap) && gap < past + handleProjection(studioCtx, design, leaf);
}

/** How wide a filler a leaf at the end of a piece needs between the piece and a wall to open square, centimetres: its
 * handle, and a finger's room. */
export const fillerBesideDoor = (studioCtx: StudioContext, design: HingeDesign, leaf: HandledLeaf): number =>
  handleProjection(studioCtx, design, leaf) + FINGER_ROOM;
