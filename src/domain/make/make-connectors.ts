import { BOLT_ENTRY, CAM_ENTRY, CONFIRMAT_ENTRY, DOWEL_ENTRY, SCREW_ENTRY } from '../hardware/hardware-registry';
import type { Board } from '../drawings/cabinet-boards';
import type { Axis, Fitting, Hole, Joint } from './make-joints';
import type { Vec3 } from './make-measures';

/**
 * The connectors a joint is made with, each set out at one place on its joint: the holes it needs in both boards and
 * what goes in them. Centimetres in the piece's frame; hole sizes in millimetres, as hardware is sold.
 */

const CONFIRMAT_FACE = CONFIRMAT_ENTRY.drilling[0]!, CONFIRMAT_EDGE = CONFIRMAT_ENTRY.drilling[1]!;
const SCREW_FACE = SCREW_ENTRY.drilling[0]!, SCREW_EDGE = SCREW_ENTRY.drilling[1]!;
const DOWEL_FACE = DOWEL_ENTRY.drilling[0]!, DOWEL_EDGE = DOWEL_ENTRY.drilling[1]!;
const SHORT_DOWEL_FACE = DOWEL_ENTRY.drilling[2]!, SHORT_DOWEL_EDGE = DOWEL_ENTRY.drilling[3]!;
const BOLT_HOLE = BOLT_ENTRY.drilling[0]!;
const CAM_HOLE = CAM_ENTRY.drilling[0]!, CAM_EDGE = CAM_ENTRY.drilling[1]!;
const CAM_LINE_CM = (CAM_ENTRY.rules.systemLineMm ?? 34) / 10;

/** One connector set out at its place on a joint: where its line meets the joint (`at`), where the face board's outer face
 * is on that line (`outer`), the axis across the edge board's thickness, the edge board, the number its fittings start
 * from, and whether a dowel is the short one used under a rising roof. */
export interface ConnectorAt {
  readonly joint: Joint;
  readonly at: Vec3;
  readonly outer: Vec3;
  readonly across: Axis;
  readonly edge: Board;
  readonly first: number;
  readonly short: boolean;
}
export type ConnectorBuilder = (c: ConnectorAt) => { holes: Hole[]; fittings: Fitting[] };

/** A screw driven through the face board into the edge board's end, on a pilot hole: a confirmat, or a plain screw. */
const driven = (kind: 'confirmat' | 'screw'): ConnectorBuilder => ({ joint: j, at: p, outer, first }) => {
  const screw = kind === 'screw', faceHole = screw ? SCREW_FACE : CONFIRMAT_FACE, edgeHole = screw ? SCREW_EDGE : CONFIRMAT_EDGE;
  const size = (screw ? SCREW_ENTRY : CONFIRMAT_ENTRY).display.listLine.defaultSpec, into = j.side as 1 | -1;
  return { holes: [{ board: j.face, kind: screw ? 'screw' : 'connector', at: outer, axis: j.axis, sign: into, d: faceHole.dMm, depth: faceHole.depthMm, of: first },
    { board: j.edge, kind: 'pilot', at: p, axis: j.axis, sign: into, d: edgeHole.dMm, depth: edgeHole.depthMm, of: first }],
    fittings: [{ kind, at: p, axis: j.axis, boards: [j.face, j.edge], size }] };
};

/**
 * Every connector Make sets out a joint with, by key: a joint method's key (construction/joint-methods.ts) and the plain
 * screw a plinth is joined with. One entry per connector, so a new connector is an entry, never a branch.
 */
export const CONNECTORS: Readonly<Record<string, ConnectorBuilder>> = Object.freeze({
  confirmat: driven('confirmat'),
  screw: driven('screw'),
  /** Glued dowels in both boards (a short one from inside where a rising roof leaves no room for the full one). */
  dowel: ({ joint: j, at: p, first, short }) => {
    const faceHole = short ? SHORT_DOWEL_FACE : DOWEL_FACE, edgeHole = short ? SHORT_DOWEL_EDGE : DOWEL_EDGE;
    const size = short ? (DOWEL_ENTRY.variants?.[1]?.sizeLabel ?? '6 × 30') : DOWEL_ENTRY.display.listLine.defaultSpec;
    return { holes: [{ board: j.face, kind: 'dowel', at: p, axis: j.axis, sign: -j.side as 1 | -1, d: faceHole.dMm, depth: faceHole.depthMm, of: first },
      { board: j.edge, kind: 'dowel', at: p, axis: j.axis, sign: j.side as 1 | -1, d: edgeHole.dMm, depth: edgeHole.depthMm, of: first }],
      fittings: [{ kind: 'dowel', at: p, axis: j.axis, boards: [j.face, j.edge], size }] };
  },
  /** The bolt is screwed into the face board; the edge board goes on over it (its head in a pilot hole 34 mm into the
   * board's end), and the cam, set in the edge board's inner face 34 mm from the joint, is turned to grip it. */
  cam: ({ joint: j, at: p, across: tb, edge: B, first }) => {
    const cam = [...p] as [number, number, number];
    cam[j.axis] = j.plane + j.side * CAM_LINE_CM; cam[tb] = [B.x1, B.y1, B.z1][tb]!;
    return { holes: [{ board: j.face, kind: 'bolt', at: p, axis: j.axis, sign: -j.side as 1 | -1, d: BOLT_HOLE.dMm, depth: BOLT_HOLE.depthMm, of: first },
      { board: j.edge, kind: 'pilot', at: p, axis: j.axis, sign: j.side as 1 | -1, d: CAM_EDGE.dMm, depth: CAM_EDGE.depthMm, of: first + 1 },
      { board: j.edge, kind: 'cam', at: cam, axis: tb, sign: -1, d: CAM_HOLE.dMm, depth: CAM_HOLE.depthMm, of: first + 1 }],
      fittings: [{ kind: 'bolt', at: p, axis: j.axis, boards: [j.face, j.edge], size: BOLT_ENTRY.display.listLine.defaultSpec },
        { kind: 'cam', at: cam, axis: tb, boards: [j.face, j.edge], size: CAM_ENTRY.display.listLine.defaultSpec }] };
  },
});
