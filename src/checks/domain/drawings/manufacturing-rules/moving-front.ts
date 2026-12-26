import type { PlacedPiece } from '../../../../furniture/domain/placed-piece';
import { unitAxes } from '../../../../basics/domain/geometry/turned';
import type { Board } from '../../../../furniture/domain/boards/cabinet-boards';
import type { Front } from '../../../../furniture/domain/drawings/fronts';
import { handleProjection } from '../../../../furniture/domain/wardrobe/door-room';
import { doorHandleHeight } from '../../../../furniture/domain/wardrobe/front-values';
import { handleExtent, handlePlacement, resolveLeafHandle } from '../../../../catalogue/domain/wardrobe/handles';
import { resolveMaterials } from '../../../../catalogue/domain/materials/configured-materials';
import type { Motion } from '../../../../build/domain/front-motions';
import type { MovingFront } from '../../../../build/domain/wardrobe/front-travel';

import type { StudioContext } from '../../../../catalogue/domain/studio-context';
/** A front as it moves where its piece stands: its board, cut as it is, and a hinged leaf's handle on it, which is what
 * meets a wall first. */
export function frontAsItMoves(studioCtx: StudioContext, p: PlacedPiece, f: Front, b: Board, motion: Motion): MovingFront {
  const { design } = p, handle = resolveLeafHandle(studioCtx, resolveMaterials(design), f.handle), out = motion.kind === 'swing' ? handleProjection(studioCtx, design, f) : 0;
  const boxes: MovingFront['boxes'][number][] = [b];
  if (out) {
    const at = handlePlacement({ ...b, door: true, hinge: f.hinge }, handle, doorHandleHeight(design)), { along, across } = handleExtent(handle, b.y1 - b.y0);
    boxes.push({ x0: at.x - across / 2, x1: at.x + across / 2, y0: at.y - along / 2, y1: at.y + along / 2, z0: b.z1, z1: b.z1 + out });
  }
  // The boards are measured from the piece's back left corner, its place from its middle.
  const { u, v } = unitAxes(p.angle);
  return { boxes, motion, owner: p.id, pose: { x: p.x - (u.x * design.w + v.x * design.d) / 2, y: p.y, z: p.z - (u.z * design.w + v.z * design.d) / 2, angle: p.angle } };
}
