import type { Fitting, Joint } from '../../furniture/domain/boards/joinery';
import type { Axis, Hole } from '../../catalogue/domain/hardware/placed-hardware';
import type { Vec3 } from '../../basics/domain/geometry/vec3';
import { BOLT_ENTRY, CAM_ENTRY, CONFIRMAT_ENTRY, DOWEL_ENTRY, SCREW_ENTRY } from '../../catalogue/domain/hardware/hardware-registry';
import {
  BISCUIT_DEPTH_MM, BISCUIT_ENTRY, BISCUIT_LEAST_WIDTH_MM, BISCUIT_MOUTH_MM, BISCUIT_WIDTH_MM,
  DOMINO_DEPTH_STOPS_MM, DOMINO_ENTRY, DOMINO_LEAST_BACKING_MM, DOMINO_TENON,
} from '../../catalogue/domain/hardware/joiner-hardware';
import {
  CABINEO_ENTRY, CABINEO_LEAST_MM, CABINEO_POCKET, CABINEO_SCREW_HOLE_MM, CABINEO_SCREW_LINE_MM,
  CLAMEX_ACCESS, CLAMEX_ENTRY, CLAMEX_GROOVE, CLAMEX_LEAST_BUTT_MM, CLAMEX_MOUTH_MM,
} from '../../catalogue/domain/hardware/knockdown-hardware';
import type { Board } from '../../furniture/domain/boards/cabinet-boards';

/**
 * The connectors a joint is made with, each set out at one place on its joint: the holes, slots or pockets it needs in
 * both boards and what goes in them. Centimetres in the piece's frame; hole sizes in millimetres, as hardware is sold.
 */

const CONFIRMAT_FACE = CONFIRMAT_ENTRY.drilling[0]!, CONFIRMAT_EDGE = CONFIRMAT_ENTRY.drilling[1]!;
const SCREW_FACE = SCREW_ENTRY.drilling[0]!, SCREW_EDGE = SCREW_ENTRY.drilling[1]!;
const DOWEL_FACE = DOWEL_ENTRY.drilling[0]!, DOWEL_EDGE = DOWEL_ENTRY.drilling[1]!;
const SHORT_DOWEL_FACE = DOWEL_ENTRY.drilling[2]!, SHORT_DOWEL_EDGE = DOWEL_ENTRY.drilling[3]!;
const BOLT_HOLE = BOLT_ENTRY.drilling[0]!;
const CAM_HOLE = CAM_ENTRY.drilling[0]!, CAM_EDGE = CAM_ENTRY.drilling[1]!;
const CAM_LINE_CM = (CAM_ENTRY.rules.systemLineMm ?? 34) / 10;

/** A joint as a connector sees it: the joint, the axis across the edge board's thickness, the axis the joint runs along,
 * both boards, and whether the face board is joined from both its faces (a centre panel). */
export interface ConnectorJoint {
  readonly joint: Joint;
  readonly across: Axis;
  readonly run: Axis;
  readonly face: Board;
  readonly edge: Board;
  readonly twoSided: boolean;
}
/** One connector set out at its place on a joint: where its line meets the joint (`at`), where the face board's outer face
 * is on that line (`outer`), the number its fittings start from, and whether a dowel is the short one used under a
 * rising roof. */
export interface ConnectorAt extends ConnectorJoint {
  readonly at: Vec3;
  readonly outer: Vec3;
  readonly first: number;
  readonly short: boolean;
}
export type ConnectorBuilder = (c: ConnectorAt) => { holes: Hole[]; fittings: Fitting[] };
/** A connector: what it sets out at a place on a joint; the least distance from its line to the joint's ends,
 * centimetres (a slot's half mouth, a maker's least distance from the end); and whether it can join these boards at all
 * (a mortise needs board behind it, a biscuit a joint as wide as its workpiece), the joint `length` centimetres long.
 * Where it cannot, the joint takes what its method takes instead. */
export interface Connector {
  readonly build: ConnectorBuilder;
  readonly fromEnd?: number;
  readonly fits?: (c: ConnectorJoint, length: number) => boolean;
}

/** A screw driven through the face board into the edge board's end, on a pilot hole: a confirmat, or a plain screw. */
const driven = (kind: 'confirmat' | 'screw'): ConnectorBuilder => ({ joint: j, at: p, outer, first }) => {
  const screw = kind === 'screw', faceHole = screw ? SCREW_FACE : CONFIRMAT_FACE, edgeHole = screw ? SCREW_EDGE : CONFIRMAT_EDGE;
  const size = (screw ? SCREW_ENTRY : CONFIRMAT_ENTRY).display.listLine.defaultSpec, into = j.side as 1 | -1;
  return { holes: [{ board: j.face, kind: screw ? 'screw' : 'connector', at: outer, axis: j.axis, sign: into, d: faceHole.dMm, depth: faceHole.depthMm, of: first },
    { board: j.edge, kind: 'pilot', at: p, axis: j.axis, sign: into, d: edgeHole.dMm, depth: edgeHole.depthMm, of: first }],
    fittings: [{ kind, at: p, axis: j.axis, boards: [j.face, j.edge], size }] };
};

const LO = (b: Board): Vec3 => [b.x0, b.y0, b.z0], HI = (b: Board): Vec3 => [b.x1, b.y1, b.z1];
/** A board's thickness along `axis`, millimetres. */
const thickMm = (b: Board, axis: Axis) => Math.round((HI(b)[axis] - LO(b)[axis]) * 100) / 10;
/** Whether a connector screw holds the board under this face board: not through a top of its own, thicker than the boards it
 * lies on and than the screw is made for, which leaves too little of the screw in them. */
export const confirmatHolds = (face: Board, edge: Board): boolean => face.name !== 'Top' || face.cut.thickness <= edge.cut.thickness + 1e-6
  || Math.round(face.cut.thickness * 100) / 10 <= CONFIRMAT_ENTRY.rules.boardThicknessMm.max;
/** The face of the edge board a pocket or an access hole goes in: the one turned towards the middle of the face board,
 * the inside of the piece (a base's top face, a partition's face towards the middle). Where it is, and the way into the board. */
function insideFace({ face, edge, across: tb }: ConnectorJoint): { at: number; sign: 1 | -1 } {
  const middle = (LO(face)[tb] + HI(face)[tb]) / 2, centre = (LO(edge)[tb] + HI(edge)[tb]) / 2;
  return centre <= middle ? { at: HI(edge)[tb], sign: -1 } : { at: LO(edge)[tb], sign: 1 };
}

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

/** A Cabineo: its pocket in the edge board's inside face by its end, its screw 5 mm under that face into a Ø5 mm hole in
 * the face board, 8 mm deep in a centre panel (Cabineo 8), else 12 mm (Cabineo 12). */
const cabineo: ConnectorBuilder = c => {
  const { joint: j, at: p, across: tb, first, twoSided } = c, inside = insideFace(c), P = CABINEO_POCKET;
  const pocket = [...p] as [number, number, number], screw = [...p] as [number, number, number];
  pocket[tb] = inside.at; pocket[j.axis] = j.plane + j.side * (P.firstMm + P.pitchMm) / 10;
  screw[tb] = inside.at + inside.sign * CABINEO_SCREW_LINE_MM / 10;
  const variant = twoSided ? '8' : '12', depth = CABINEO_ENTRY.variants!.find(v => v.key === variant)!.sizesMm![0]!;
  return { holes: [
    { board: j.edge, kind: 'pocket', at: pocket, axis: tb, sign: inside.sign, d: P.boreMm, depth: P.depthMm, of: first,
      slot: { length: 2 * P.pitchMm + P.boreMm, along: j.axis, bores: [-P.pitchMm, 0, P.pitchMm] } },
    { board: j.face, kind: 'pilot', at: screw, axis: j.axis, sign: -j.side as 1 | -1, d: CABINEO_SCREW_HOLE_MM, depth, of: first }],
    fittings: [{ kind: 'cabineo', at: screw, axis: j.axis, boards: [j.face, j.edge], size: variant }] };
};

/** A Clamex P-14: a half in a P-System groove in each board, its lever closed through a Ø6 mm hole in the edge board's
 * inside face, 7.5 mm from the joint, as deep as the groove in the middle of the board. */
const clamex: ConnectorBuilder = c => {
  const { joint: j, at: p, across: tb, run, edge, first } = c, inside = insideFace(c), slot = { length: CLAMEX_MOUTH_MM, along: run };
  const access = [...p] as [number, number, number];
  access[tb] = inside.at; access[j.axis] = j.plane + j.side * CLAMEX_ACCESS.fromJointMm / 10;
  return { holes: [
    { board: j.face, kind: 'slot', at: p, axis: j.axis, sign: -j.side as 1 | -1, d: CLAMEX_GROOVE.widthMm, depth: CLAMEX_GROOVE.depthMm, of: first, slot },
    { board: j.edge, kind: 'slot', at: p, axis: j.axis, sign: j.side as 1 | -1, d: CLAMEX_GROOVE.widthMm, depth: CLAMEX_GROOVE.depthMm, of: first, slot },
    { board: j.edge, kind: 'access', at: access, axis: tb, sign: inside.sign, d: CLAMEX_ACCESS.dMm, depth: thickMm(edge, tb) / 2, of: first }],
    fittings: [{ kind: 'clamex', at: p, axis: j.axis, boards: [j.face, j.edge], size: CLAMEX_ENTRY.display.listLine.defaultSpec }] };
};

/**
 * Every connector Make sets out a joint with, by key: a joint method's key (construction/joint-methods.ts) and the plain
 * screw a plinth is joined with. One entry per connector, so a new connector is an entry, never a branch.
 */
export const CONNECTORS: Readonly<Record<string, Connector>> = Object.freeze({
  confirmat: { build: driven('confirmat'), fits: ({ face, edge }) => confirmatHolds(face, edge) },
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
  domino: { build: slotted('domino', dominoCut, DOMINO_ENTRY.display.listLine.defaultSpec), fromEnd: DOMINO_TENON.width / 20,
    fits: ({ face, joint }, length) => dominoCut(thickMm(face, joint.axis)) !== null && length * 10 >= DOMINO_TENON.width },
  /** A glued biscuit (Lamello size 20) in a groove in each board. */
  biscuit: { build: slotted('biscuit', biscuitCut, BISCUIT_ENTRY.display.listLine.defaultSpec), fromEnd: BISCUIT_MOUTH_MM / 20,
    fits: ({ face, joint }, length) => biscuitCut(thickMm(face, joint.axis)) !== null && length * 10 >= BISCUIT_LEAST_WIDTH_MM },
  /** A Cabineo (Lamello), tightened from its pocket once the boards meet. */
  cabineo: { build: cabineo, fromEnd: CABINEO_ENTRY.rules.edgeInsetMm! / 10,
    fits: ({ face, edge, joint, across, twoSided }, length) => thickMm(edge, across) >= CABINEO_LEAST_MM.pocket
      && thickMm(face, joint.axis) >= (twoSided ? CABINEO_LEAST_MM.centre : CABINEO_LEAST_MM.corner) && length * 10 >= 2 * CABINEO_ENTRY.rules.edgeInsetMm! },
  /** A Clamex P-14 (Lamello), its lever closed once the boards meet. */
  clamex: { build: clamex, fromEnd: CLAMEX_ENTRY.rules.edgeInsetMm! / 10,
    fits: ({ face, edge, joint, across }, length) => Math.min(thickMm(face, joint.axis), thickMm(edge, across)) >= CLAMEX_LEAST_BUTT_MM
      && length * 10 >= 2 * CLAMEX_ENTRY.rules.edgeInsetMm! },
  /** The bolt is screwed into the face board; the edge board goes on over it (its head in a pilot hole 34 mm into the
   * board's end), and the cam, set in the edge board's inner face 34 mm from the joint, is turned to grip it. */
  cam: { build: ({ joint: j, at: p, across: tb, edge: B, first }) => {
    const cam = [...p] as [number, number, number];
    cam[j.axis] = j.plane + j.side * CAM_LINE_CM; cam[tb] = HI(B)[tb];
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
