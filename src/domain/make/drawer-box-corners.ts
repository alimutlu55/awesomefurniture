import type { Board } from '../drawings/cabinet-boards';
import { BOLT_ENTRY, CAM_ENTRY, DOWEL_ENTRY } from '../hardware/hardware-registry';
import type { Fitting, Hole } from './make-joints';
import type { Vec3 } from './make-measures';

/**
 * One side of a drawer's box joined to its front and to its back: the holes in the three boards and what goes in them.
 * Centimetres in the piece's frame; hole sizes in millimetres, as hardware is sold.
 */

/** Joint stations on a box corner: this far from the side's lower and upper edges. */
const LOW = 3.2, HIGH = 2.5;
const BOLT_HOLE = BOLT_ENTRY.drilling[0]!, CAM_HOLE = CAM_ENTRY.drilling[0]!, CAM_EDGE = CAM_ENTRY.drilling[1]!;
const CAM_LINE = (CAM_ENTRY.rules.systemLineMm ?? 34) / 10;
const DOWEL_FACE = DOWEL_ENTRY.drilling[0]!, DOWEL_EDGE = DOWEL_ENTRY.drilling[1]!;
const EXPANDING_THROUGH = DOWEL_ENTRY.drilling[4]!, EXPANDING_END = DOWEL_ENTRY.drilling[5]!;
const EXPANDING = DOWEL_ENTRY.variants?.find(v => v.key === 'expanding')?.sizeLabel ?? '8 × 30 expanding';

/** A side, the back it meets, each by its place in the board list, and the box front's; the number its fittings start from. */
export interface BoxSide {
  readonly side: Board; readonly back: Board; readonly left: boolean;
  readonly at: { readonly side: number; readonly front: number; readonly back: number };
  readonly first: number;
}

/** Cams at the front, expanding dowels hammered through the back. */
export function knockDownCorners({ side, back, left, at: { side: s, front, back: b }, first }: BoxSide): { holes: Hole[]; fittings: Fitting[] } {
  const holes: Hole[] = [], fittings: Fitting[] = [], next = () => first + fittings.length;
  const sx = (side.x0 + side.x1) / 2, plane = side.z1, inner = left ? side.x1 : side.x0, into = left ? -1 : 1;
  const low = side.y0 + LOW, high = side.y1 - HIGH, stations = high - low >= 3 ? [low, high] : [(low + high) / 2];
  // Front corner: cam bolts into the front's inner face; the side goes on over them and its cams are turned.
  for (const y of stations) {
    const bolt = next();
    fittings.push({ kind: 'bolt', at: [sx, y, plane], axis: 2, boards: [front, s], size: BOLT_ENTRY.display.listLine.defaultSpec, purpose: 'box-front' });
    holes.push({ board: front, kind: 'bolt', at: [sx, y, plane], axis: 2, sign: 1, d: BOLT_HOLE.dMm, depth: BOLT_HOLE.depthMm, of: bolt },
      { board: s, kind: 'pilot', at: [sx, y, plane], axis: 2, sign: -1, d: CAM_EDGE.dMm, depth: CAM_EDGE.depthMm, of: bolt + 1 });
    const cam: Vec3 = [inner, y, plane - CAM_LINE];
    fittings.push({ kind: 'cam', at: cam, axis: 0, boards: [front, s], size: CAM_ENTRY.display.listLine.defaultSpec, purpose: 'box-sides' });
    holes.push({ board: s, kind: 'cam', at: cam, axis: 0, sign: into, d: CAM_HOLE.dMm, depth: CAM_HOLE.depthMm, of: bolt + 1 });
  }
  // A wooden dowel between the bolts keeps the side in line with the front.
  if (stations.length > 1) {
    const at: Vec3 = [sx, (low + high) / 2, plane], dowel = next();
    fittings.push({ kind: 'dowel', at, axis: 2, boards: [front, s], size: DOWEL_ENTRY.display.listLine.defaultSpec, purpose: 'box-sides' });
    holes.push({ board: front, kind: 'dowel', at, axis: 2, sign: 1, d: DOWEL_FACE.dMm, depth: DOWEL_FACE.depthMm, of: dowel },
      { board: s, kind: 'dowel', at, axis: 2, sign: -1, d: DOWEL_EDGE.dMm, depth: DOWEL_EDGE.depthMm, of: dowel });
  }
  // Back corner: expanding dowels hammered through the back into the side's end.
  for (const y of stations) {
    const at: Vec3 = [sx, y, back.z0], dowel = next();
    fittings.push({ kind: 'dowel', at, axis: 2, boards: [b, s], size: EXPANDING, purpose: 'box-back' });
    holes.push({ board: b, kind: 'dowel', at, axis: 2, sign: 1, d: EXPANDING_THROUGH.dMm, depth: EXPANDING_THROUGH.depthMm, of: dowel },
      { board: s, kind: 'dowel', at: [sx, y, back.z1], axis: 2, sign: 1, d: EXPANDING_END.dMm, depth: EXPANDING_END.depthMm, of: dowel });
  }
  return { holes, fittings };
}
