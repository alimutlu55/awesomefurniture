import type { PlacedPiece } from '../../../furniture/domain/placed-piece';
import { unitAxes } from '../../../basics/domain/geometry/turned';
import { cornerReturnJoints, type CornerReturnJoint } from '../../../furniture/domain/kitchen/corner-widths';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
export interface InstalledCorner extends CornerReturnJoint {
  readonly owner: PlacedPiece;
  readonly other: PlacedPiece;
}

/** One connection per pair of cabinets and returning end; independent of contents and input ordering. */
export function installedCorners(studioCtx: StudioContext, pieces: readonly PlacedPiece[]): InstalledCorner[] {
  const poses = pieces.map(p => ({ ...p, state: p.design }));
  return pieces.filter(p => p.id > 0).flatMap(owner =>
    cornerReturnJoints(studioCtx, { ...owner, state: owner.design }, poses).flatMap(j => {
      const other = pieces.find(p => p.id === j.otherId);
      if (!other) return [];
      return [{ ...j, owner, other }];
    })).sort((a, b) => a.owner.id - b.owner.id || a.other.id - b.other.id || a.side - b.side);
}

/** Include explicit strips: a manual narrow/short filler must not suppress the automatic part and
 * silently leave the joint open. Locate by actual front alignment, not a transient negative id. */
export function fittedStrip(j: InstalledCorner, pieces: readonly PlacedPiece[]) {
  const b = j.owner, { u, v } = unitAxes(b.angle);
  return pieces.find(p => {
    if (p.design.unit !== 'filler' || p.id === b.id) return false;
    const along = (p.x - b.x) * u.x + (p.z - b.z) * u.z;
    const across = (p.x - b.x) * v.x + (p.z - b.z) * v.z;
    const sameAngle = Math.cos((p.angle - b.angle) * Math.PI / 180) > 1 - 1e-7;
    return sameAngle && Math.abs(along - j.side * (b.design.w + p.design.w) / 2) < 1e-5
      && Math.abs(across - (p.design.d - b.design.d) / 2) < 1e-5;
  });
}

