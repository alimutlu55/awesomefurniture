import type { Fitting } from './joinery';
import type { Hole } from '../../../catalogue/domain/hardware/placed-hardware';
import type { Vec3 } from '../../../basics/domain/geometry/vec3';
import { DRAWER_BOX } from '../../../catalogue/domain/construction/drawer-box-methods';
import { pieceMethods, type MethodDesign } from '../construction/piece-methods';
import type { Board } from './cabinet-boards';
import { BOLT_ENTRY, CAM_ENTRY, DOWEL_ENTRY } from '../../../catalogue/domain/hardware/hardware-registry';

/**
 * One side of a drawer's box joined to its front and to its back, for each way of building one
 * (construction/drawer-box-methods.ts): the holes in the three boards and what goes in them. Centimetres in the piece's
 * frame; hole sizes in millimetres, as hardware is sold.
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

type BoxCorners = (side: BoxSide) => { holes: Hole[]; fittings: Fitting[] };

/** Cams at the front, expanding dowels hammered through the back. */
const knockDown: BoxCorners = ({ side, back, left, at: { side: s, front, back: b }, first }) => {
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
};

/** Glued dowels stand no further apart than this up a corner: two System 32 steps. To confirm with a workshop. */
const DOWELS_APART = 6.4;
/** The dowel for a wall: the thickest that says it joins one so thin (connectors-hardware.ts). */
const CORNER_DOWELS = DOWEL_ENTRY.variants!.flatMap(v => v.boxCorner ? [{ size: v.sizeLabel, ...v.boxCorner }] : []).sort((p, q) => q.wallMm.min - p.wallMm.min);
const dowelFor = (wall: number) => CORNER_DOWELS.find(v => v.wallMm.min <= wall * 10 + 1e-6) ?? CORNER_DOWELS.at(-1)!;

/** The same wooden dowels at the front and at the back, glued into the side's ends and then into the board they meet. */
const dowelled: BoxCorners = ({ side, back, at: { side: s, front, back: b }, first }) => {
  const holes: Hole[] = [], fittings: Fitting[] = [], { size, face, end } = dowelFor(side.x1 - side.x0), sx = (side.x0 + side.x1) / 2;
  const low = side.y0 + LOW, high = side.y1 - HIGH, gaps = Math.ceil((high - low) / DOWELS_APART - 1e-9);
  const stations = high - low >= 3 ? Array.from({ length: gaps + 1 }, (_, k) => low + (high - low) * k / gaps) : [(low + high) / 2];
  for (const { board, plane, sign, purpose } of [
    { board: front, plane: side.z1, sign: 1, purpose: 'box-sides' }, { board: b, plane: back.z1, sign: -1, purpose: 'box-back' },
  ] as const) for (const y of stations) {
    const at: Vec3 = [sx, y, plane], of = first + fittings.length;
    fittings.push({ kind: 'dowel', at, axis: 2, boards: [board, s], size, purpose });
    holes.push({ board: s, kind: 'dowel', at, axis: 2, sign: -sign as 1 | -1, d: end.dMm, depth: end.depthMm, of },
      { board, kind: 'dowel', at, axis: 2, sign, d: face.dMm, depth: face.depthMm, of });
  }
  return { holes, fittings };
};

/** The corners of a box built each way: one entry for each method of the family. */
export const BOX_CORNERS: Readonly<Record<string, BoxCorners>> = { 'knock-down': knockDown, dowelled };

/** How a piece's drawer boxes are built. */
export const drawerBoxMethod = (design: MethodDesign): string => pieceMethods(design)[DRAWER_BOX.key]!;
