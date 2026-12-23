import { kitchenSpans, type UnitPose } from '../../../furniture/domain/kitchen/kitchen-runs';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** The worktop over each run of base units, as a solid: the slab the renderer draws, its thickness above the carcasses
 * and its overhang in front. Nothing else may stand inside it (a wall unit lowered onto the carcasses stops on the
 * worktop's top, not inside it). Worktops of two runs meet at a corner joint, so they never block each other. */
export function worktopSolids(studioCtx: StudioContext, poses: readonly UnitPose[]) {
  return kitchenSpans(studioCtx, poses).filter(s => s.kind === 'worktop').map(s => ({
    id: 'worktop:' + s.units.join('+'), units: s.units, x: s.x, y: s.y, z: s.z, angle: s.angle, worktop: true as const,
    state: { w: s.length, h: s.height, d: s.depth },
  }));
}
