import { BOLT_ENTRY, CAM_ENTRY, CONFIRMAT_ENTRY, DOWEL_ENTRY, SCREW_ENTRY } from '../hardware/hardware-registry';
import {
  BISCUIT_DEPTH_MM, BISCUIT_ENTRY, BISCUIT_LEAST_WIDTH_MM, BISCUIT_MOUTH_MM, BISCUIT_WIDTH_MM,
  DOMINO_DEPTH_STOPS_MM, DOMINO_ENTRY, DOMINO_LEAST_BACKING_MM, DOMINO_TENON,
} from '../hardware/joiner-hardware';
import type { Board } from '../drawings/cabinet-boards';
import type { Axis, Fitting, Hole, Joint } from './make-joints';
import type { Vec3 } from './make-measures';

/**
 * The connectors a joint is made with, each set out at one place on its joint: the holes or slots it needs in both
 * boards and what goes in them. Centimetres in the piece's frame; hole sizes in millimetres, as hardware is sold.
 */

const CONFIRMAT_FACE = CONFIRMAT_ENTRY.drilling[0]!, CONFIRMAT_EDGE = CONFIRMAT_ENTRY.drilling[1]!;
const SCREW_FACE = SCREW_ENTRY.drilling[0]!, SCREW_EDGE = SCREW_ENTRY.drilling[1]!;
const DOWEL_FACE = DOWEL_ENTRY.drilling[0]!, DOWEL_EDGE = DOWEL_ENTRY.drilling[1]!;
const SHORT_DOWEL_FACE = DOWEL_ENTRY.drilling[2]!, SHORT_DOWEL_EDGE = DOWEL_ENTRY.drilling[3]!;
const BOLT_HOLE = BOLT_ENTRY.drilling[0]!;
const CAM_HOLE = CAM_ENTRY.drilling[0]!, CAM_EDGE = CAM_ENTRY.drilling[1]!;
const CAM_LINE_CM = (CAM_ENTRY.rules.systemLineMm ?? 34) / 10;

/** One connector set out at its place on a joint: where its line meets the joint (`at`), where the face board's outer face
 * is on that line (`outer`), the axis across the edge board's thickness, the axis the joint runs along, both boards, the
 * number its fittings start from, and whether a dowel is the short one used under a rising roof. */
export interface ConnectorAt {
  readonly joint: Joint;
  readonly at: Vec3;
  readonly outer: Vec3;
  readonly across: Axis;
  readonly run: Axis;
  readonly face: Board;
  readonly edge: Board;
  readonly first: number;
  readonly short: boolean;
}
export type ConnectorBuilder = (c: ConnectorAt) => { holes: Hole[]; fittings: Fitting[] };
/** A connector: what it sets out at a place on a joint, how far it reaches along the joint either side of its line (a
 * slot's half mouth, centimetres), and whether it can join these boards at all (a mortise needs board behind it, a
 * biscuit a joint as wide as its workpiece). Where it cannot, the joint takes what its method takes instead. */
export interface Connector {
  readonly build: ConnectorBuilder;
  readonly reach?: number;
  readonly fits?: (face: Board, edge: Board, length: number, axis: Axis) => boolean;
}

/** A screw driven through the face board into the edge board's end, on a pilot hole: a confirmat, or a plain screw. */
const driven = (kind: 'confirmat' | 'screw'): ConnectorBuilder => ({ joint: j, at: p, outer, first }) => {
  const screw = kind === 'screw', faceHole = screw ? SCREW_FACE : CONFIRMAT_FACE, edgeHole = screw ? SCREW_EDGE : CONFIRMAT_EDGE;
  const size = (screw ? SCREW_ENTRY : CONFIRMAT_ENTRY).display.listLine.defaultSpec, into = j.side as 1 | -1;
  return { holes: [{ board: j.face, kind: screw ? 'screw' : 'connector', at: outer, axis: j.axis, sign: into, d: faceHole.dMm, depth: faceHole.depthMm, of: first },
    { board: j.edge, kind: 'pilot', at: p, axis: j.axis, sign: into, d: edgeHole.dMm, depth: edgeHole.depthMm, of: first }],
    fittings: [{ kind, at: p, axis: j.axis, boards: [j.face, j.edge], size }] };
};

/** A board's thickness along `axis`, millimetres. */
const thickMm = (b: Board, axis: Axis) => Math.round(((axis === 0 ? b.x1 - b.x0 : axis === 1 ? b.y1 - b.y0 : b.z1 - b.z0)) * 100) / 10;

/** A loose tenon's two mortises (face, then end) in a face board this thick: half the tenon in each where the face board
 * leaves the backing behind its mortise, else the deepest stop that does and the next stop that takes the rest. */
export function dominoDepths(faceMm: number): { face: number; end: number } | null {
  const half = DOMINO_TENON.length / 2, face = Math.max(...DOMINO_DEPTH_STOPS_MM.filter(d => d <= Math.min(half, faceMm - DOMINO_LEAST_BACKING_MM)));
  const end = DOMINO_DEPTH_STOPS_MM.find(d => d >= DOMINO_TENON.length - face);
  return Number.isFinite(face) && end !== undefined ? { face, end } : null;
}

type SlotCut = { width: number; mouth: number; face: number; end: number };
/** A slot in the face board's face and one in the edge board's end, their mouths along the joint, and what goes in them. */
const slotted = (kind: 'domino' | 'biscuit', cut: (faceMm: number) => SlotCut | null, size: string): ConnectorBuilder =>
  ({ joint: j, at: p, run, face, first }) => {
    const made = cut(thickMm(face, j.axis))!, slot = { length: made.mouth, along: run };
    return { holes: [{ board: j.face, kind: 'slot', at: p, axis: j.axis, sign: -j.side as 1 | -1, d: made.width, depth: made.face, of: first, slot },
      { board: j.edge, kind: 'slot', at: p, axis: j.axis, sign: j.side as 1 | -1, d: made.width, depth: made.end, of: first, slot }],
      fittings: [{ kind, at: p, axis: j.axis, boards: [j.face, j.edge], size }] };
  };
const dominoCut = (faceMm: number) => {
  const depths = dominoDepths(faceMm);
  return depths && { width: DOMINO_TENON.thickness, mouth: DOMINO_TENON.width, ...depths };
};
const biscuitCut = (faceMm: number) => faceMm >= BISCUIT_ENTRY.rules.boardThicknessMm.min
  ? { width: BISCUIT_WIDTH_MM, mouth: BISCUIT_MOUTH_MM, face: BISCUIT_DEPTH_MM, end: BISCUIT_DEPTH_MM } : null;

/**
 * Every connector Make sets out a joint with, by key: a joint method's key (construction/joint-methods.ts) and the plain
 * screw a plinth is joined with. One entry per connector, so a new connector is an entry, never a branch.
 */
export const CONNECTORS: Readonly<Record<string, Connector>> = Object.freeze({
  confirmat: { build: driven('confirmat') },
  screw: { build: driven('screw') },
  /** Glued dowels in both boards (a short one from inside where a rising roof leaves no room for the full one). */
  dowel: { build: ({ joint: j, at: p, first, short }) => {
    const faceHole = short ? SHORT_DOWEL_FACE : DOWEL_FACE, edgeHole = short ? SHORT_DOWEL_EDGE : DOWEL_EDGE;
    const size = short ? (DOWEL_ENTRY.variants?.[1]?.sizeLabel ?? '6 × 30') : DOWEL_ENTRY.display.listLine.defaultSpec;
    return { holes: [{ board: j.face, kind: 'dowel', at: p, axis: j.axis, sign: -j.side as 1 | -1, d: faceHole.dMm, depth: faceHole.depthMm, of: first },
      { board: j.edge, kind: 'dowel', at: p, axis: j.axis, sign: j.side as 1 | -1, d: edgeHole.dMm, depth: edgeHole.depthMm, of: first }],
      fittings: [{ kind: 'dowel', at: p, axis: j.axis, boards: [j.face, j.edge], size }] };
  } },
  /** A glued loose tenon (Festool DOMINO) in a mortise in each board. */
  domino: { build: slotted('domino', dominoCut, DOMINO_ENTRY.display.listLine.defaultSpec), reach: DOMINO_TENON.width / 20,
    fits: (face, _edge, length, axis) => dominoCut(thickMm(face, axis)) !== null && length * 10 >= DOMINO_TENON.width },
  /** A glued biscuit (Lamello size 20) in a groove in each board. */
  biscuit: { build: slotted('biscuit', biscuitCut, BISCUIT_ENTRY.display.listLine.defaultSpec), reach: BISCUIT_MOUTH_MM / 20,
    fits: (face, _edge, length, axis) => biscuitCut(thickMm(face, axis)) !== null && length * 10 >= BISCUIT_LEAST_WIDTH_MM },
  /** The bolt is screwed into the face board; the edge board goes on over it (its head in a pilot hole 34 mm into the
   * board's end), and the cam, set in the edge board's inner face 34 mm from the joint, is turned to grip it. */
  cam: { build: ({ joint: j, at: p, across: tb, edge: B, first }) => {
    const cam = [...p] as [number, number, number];
    cam[j.axis] = j.plane + j.side * CAM_LINE_CM; cam[tb] = [B.x1, B.y1, B.z1][tb]!;
    return { holes: [{ board: j.face, kind: 'bolt', at: p, axis: j.axis, sign: -j.side as 1 | -1, d: BOLT_HOLE.dMm, depth: BOLT_HOLE.depthMm, of: first },
      { board: j.edge, kind: 'pilot', at: p, axis: j.axis, sign: j.side as 1 | -1, d: CAM_EDGE.dMm, depth: CAM_EDGE.depthMm, of: first + 1 },
      { board: j.edge, kind: 'cam', at: cam, axis: tb, sign: -1, d: CAM_HOLE.dMm, depth: CAM_HOLE.depthMm, of: first + 1 }],
      fittings: [{ kind: 'bolt', at: p, axis: j.axis, boards: [j.face, j.edge], size: BOLT_ENTRY.display.listLine.defaultSpec },
        { kind: 'cam', at: cam, axis: tb, boards: [j.face, j.edge], size: CAM_ENTRY.display.listLine.defaultSpec }] };
  } },
});

/** The connector that sets out `key`. */
export function connectorOf(key: string): Connector {
  const connector = Object.hasOwn(CONNECTORS, key) ? CONNECTORS[key] : undefined;
  if (!connector) throw new Error(`No connector sets out the ${key} joint`);
  return connector;
}
