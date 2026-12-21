import { cornerCabinetWidths, cornerLeastAt, cornerReturnJoints, cornerStrips, cornerStripWidth } from '../kitchen/corner-widths';
import { unitAxes } from '../kitchen/kitchen-runs';
import type { PlacedPiece } from './room-pieces';

import type { KnownItems } from '../catalog/known-items';
const pose = (q: PlacedPiece) => ({ ...q, state: q.design });
/** Installation stops from the cabinet's left edge, in model centimetres, shared with the editor rulers. */
export function cornerFaceWidths(p: PlacedPiece, pieces: readonly PlacedPiece[], known: KnownItems) {
  return cornerCabinetWidths(pose(p), pieces.map(pose), known);
}

/** The corner strips on a piece's own front, as wide as they are built and as they have to be. */
export const cornerFaceStrips = (p: PlacedPiece, pieces: readonly PlacedPiece[], known: KnownItems) => cornerStrips(pose(p), pieces.map(pose), known);
/** How wide a piece's corner strip is built among its neighbours, cm: its own setting, or more where a corner it makes needs it. */
export const cornerAllocation = (p: PlacedPiece, pieces: readonly PlacedPiece[], known: KnownItems) => Math.max(cornerStripWidth(p.design, known), cornerLeastAt(pose(p), pieces.map(pose), known));

export function cornerWidthStops(p: PlacedPiece, pieces: readonly PlacedPiece[], known: KnownItems): number[] {
  return [0, ...cornerFaceWidths(p, pieces, known).map(s => s.to)];
}

/** Recognise a corner installation part by its front and module-end contact, including explicit parts. */
export function installationCorner(p: PlacedPiece, pieces: readonly PlacedPiece[], known: KnownItems) {
  if (p.design.unit === 'filler') {
    const owners = pieces.filter(q => q.id > 0 && q.id !== p.id && (p.attachedTo === undefined || q.id === p.attachedTo));
    for (const owner of owners) {
      const { u } = unitAxes(owner.angle), side = (p.x - owner.x) * u.x + (p.z - owner.z) * u.z < 0 ? -1 : 1;
      const { v } = unitAxes(owner.angle);
      const along = (p.x - owner.x) * u.x + (p.z - owner.z) * u.z;
      const across = (p.x - owner.x) * v.x + (p.z - owner.z) * v.z;
      if (Math.abs(along - side * (owner.design.w + p.design.w) / 2) > 1e-5
        || Math.abs(across - (p.design.d - owner.design.d) / 2) > 1e-5
        || Math.abs(p.y - owner.y) > 1e-5 || Math.abs(p.angle - owner.angle) > 1e-5) continue;
      const joints = cornerReturnJoints({ ...owner, state: owner.design }, pieces.map(q => ({ ...q, state: q.design })), known)
        .filter(j => j.side === side && j.blind);
      if (joints.length === 1) {
        return { side, joint: joints[0]!, owner };
      }
    }
  }
  return undefined;
}

/** The overview measures the complete corner interval between carcass and module, never the strip
 * cutting width. An unclosed interval retains its true endpoints and receives a required-value label. */
export function installationWidthStops(p: PlacedPiece, pieces: readonly PlacedPiece[], known: KnownItems): number[] {
  const corner = installationCorner(p, pieces, known);
  if (corner) {
    const gap = corner.joint.bodyGap;
    return corner.side < 0 ? [p.design.w - gap, p.design.w] : [0, gap];
  }
  return cornerWidthStops(p, pieces, known);
}
