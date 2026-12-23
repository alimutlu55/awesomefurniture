import { cornerCabinetWidths, cornerLeastAt, cornerReturnJoints, cornerStrips, cornerStripWidth } from '../kitchen/corner-widths';
import { unitAxes } from '../kitchen/kitchen-runs';
import { wallStripsOf } from '../wardrobe/wall-strips';
import type { PlacedPiece } from '../../../layout/domain/room-pieces';

import { topReach } from '../wardrobe/top-reach';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
const pose = (q: PlacedPiece) => ({ ...q, state: q.design });
/** Installation stops from the cabinet's left edge, in model centimetres, shared with the editor rulers. */
export function cornerFaceWidths(studioCtx: StudioContext, p: PlacedPiece, pieces: readonly PlacedPiece[]) {
  return cornerCabinetWidths(studioCtx, pose(p), pieces.map(pose));
}

/** The corner strips on a piece's own front, as wide as they are built and as they have to be. */
export const cornerFaceStrips = (studioCtx: StudioContext, p: PlacedPiece, pieces: readonly PlacedPiece[]) => cornerStrips(studioCtx, pose(p), pieces.map(pose));
/** How wide a piece's corner strip is built among its neighbours, cm: its own setting, or more where a corner it makes needs it. */
export const cornerAllocation = (studioCtx: StudioContext, p: PlacedPiece, pieces: readonly PlacedPiece[]) => Math.max(cornerStripWidth(studioCtx, p.design), cornerLeastAt(studioCtx, pose(p), pieces.map(pose)));

export function cornerWidthStops(studioCtx: StudioContext, p: PlacedPiece, pieces: readonly PlacedPiece[]): number[] {
  return [0, ...cornerFaceWidths(studioCtx, p, pieces).map(s => s.to)];
}

/** Width stops from the piece's left edge with its filler strips outside them, centimetres: each strip and the carcass get
 * their figure, and together they are the space between the walls. */
export function withStripStops(p: PlacedPiece, widths: readonly number[]): number[] {
  const { left, right } = wallStripsOf(p.design);
  return [...(left === undefined ? [] : [-left]), ...widths, ...(right === undefined ? [] : [p.design.w + right])];
}

/** Recognise a corner installation part by its front and module-end contact, including explicit parts. */
export function installationCorner(studioCtx: StudioContext, p: PlacedPiece, pieces: readonly PlacedPiece[]) {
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
      const joints = cornerReturnJoints(studioCtx, { ...owner, state: owner.design }, pieces.map(q => ({ ...q, state: q.design })))
        .filter(j => j.side === side && j.blind);
      if (joints.length === 1) {
        return { side, joint: joints[0]!, owner };
      }
    }
  }
  return undefined;
}

/** The overview measures the complete corner interval between carcass and module, never the strip
 * cutting width. An unclosed interval retains its true endpoints and receives a required-value label. A piece's own filler
 * strips stand outside its width. */
export function installationWidthStops(studioCtx: StudioContext, p: PlacedPiece, pieces: readonly PlacedPiece[]): number[] {
  const corner = installationCorner(studioCtx, p, pieces);
  if (corner) {
    const gap = corner.joint.bodyGap;
    return corner.side < 0 ? [p.design.w - gap, p.design.w] : [0, gap];
  }
  // A top standing out past the sides is what a neighbour or a wall is set out from; a side it stands past has no strip.
  const widths = cornerWidthStops(studioCtx, p, pieces), { side } = topReach(studioCtx, p.design);
  return side ? [-side, ...widths, p.design.w + side] : withStripStops(p, widths);
}
