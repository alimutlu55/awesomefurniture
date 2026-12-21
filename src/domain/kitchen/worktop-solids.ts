import { kitchenSpans, unitAxes, type UnitPose } from './kitchen-runs';

import type { StudioContext } from '../catalog/studio-context';
/** The worktop over each run of base units, as a solid: the slab the renderer draws, its thickness above the carcasses
 * and its overhang in front. Nothing else may stand inside it (a wall unit lowered onto the carcasses stops on the
 * worktop's top, not inside it). Worktops of two runs meet at a corner joint, so they never block each other. */
export function worktopSolids(studioCtx: StudioContext, poses: readonly UnitPose[]) {
  return kitchenSpans(studioCtx, poses).filter(s => s.kind === 'worktop').map(s => ({
    id: 'worktop:' + s.units.join('+'), units: s.units, x: s.x, y: s.y, z: s.z, angle: s.angle, worktop: true as const,
    state: { w: s.length, h: s.height, d: s.depth },
  }));
}

/** Where a sink or hob centred at `point` stands: the top of the highest worktop whose footprint (its length along the
 * run, its depth across it, overhang included) holds the point, or undefined when no worktop is under it. */
export function worktopTopAt(studioCtx: StudioContext, poses: readonly UnitPose[], point: { readonly x: number; readonly z: number }): number | undefined {
  const tops = kitchenSpans(studioCtx, poses).filter(s => s.kind === 'worktop').flatMap(s => {
    const { u, v } = unitAxes(s.angle), dx = point.x - s.x, dz = point.z - s.z;
    const along = dx * u.x + dz * u.z, across = dx * v.x + dz * v.z;
    return Math.abs(along) <= s.length / 2 + EPS && Math.abs(across) <= s.depth / 2 + EPS ? [s.y + s.height] : [];
  });
  return tops.length ? Math.max(...tops) : undefined;
}
/** A point on a worktop's edge is on it. */
const EPS = 1e-6;
