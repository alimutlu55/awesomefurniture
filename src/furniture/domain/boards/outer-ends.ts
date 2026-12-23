import type { Board, MountedBoard } from './cabinet-boards';
import { bandingFromCode, edgeCodeFromBanding, type EdgeBandMap, type EdgeSide } from './part-edges';
import { carriesWorktop, hangsOnWall, type StandDesign } from '../../../design/domain/furniture/piece-stand';

type Axis = 'x' | 'y' | 'z';
/** An end of a board: the low (0) or high (1) side of its extent along an axis. */
type End = readonly ['x' | 'y', 0 | 1];
/** How far past an end a board standing against it is looked for, centimetres: less than any board is thick. */
const PAST = .05;
const EPS = 1e-6;

/** A board's extent along an axis; up at an end across the piece, a sloped top's is its own end's, not its whole rise. */
function extentAt(b: Board, axis: Axis, x?: number): readonly [number, number] {
  const there = axis === 'y' && x !== undefined ? b.outline?.filter(p => Math.abs(p.x - x) < PAST).map(p => p.y) ?? [] : [];
  return there.length ? [Math.min(...there), Math.max(...there)] : [b[`${axis}0`], b[`${axis}1`]];
}

/** Whether another board stands against an end of `b`, or lies over or under it. */
function covered(b: Board, [axis, side]: End, boards: readonly Board[]): boolean {
  const at = b[`${axis}${side}`], past = side ? [at, at + PAST] as const : [at - PAST, at] as const, x = axis === 'x' ? at : undefined;
  return boards.some(o => o !== b && (['x', 'y', 'z'] as const).every(k => {
    const own = k === axis ? past : extentAt(b, k, x), other = extentAt(o, k, x);
    return other[0] < own[1] - EPS && other[1] > own[0] + EPS;
  }));
}

/** A board banded at `ends` too, with the tape of its front edge. Its front edge is on `u` where its grain runs front to
 * back (`uprightFrontBand`), so its ends are the sides the other way. */
function banded(b: MountedBoard, ends: readonly End[]): MountedBoard {
  if (!ends.length) return b;
  const across = b.banding?.u1 ? 'v' : 'u', tape = bandingFromCode('L1', 0, b.decorId).v1!;
  const banding: EdgeBandMap = { ...b.banding, ...Object.fromEntries(ends.map(([, side]) => [`${across}${side}` as EdgeSide, tape])) };
  return { ...b, banding, edges: edgeCodeFromBanding(banding) };
}

/**
 * The ends of a piece's boards that are outer faces of it, banded as its front edges are: a top's end that runs over a
 * side or a step, a side's upper end with the top set between the sides, a hung piece's side seen from below, and a shelf
 * end that stands on no board. An end another board covers stays raw, and so does what a worktop lies on (a kitchen base
 * unit's top) and the foot of a side that stands on the floor, a plinth or legs.
 *
 * Read from the boards as they stand once the piece's methods have built them, so no construction method is named here.
 */
export function bandOuterEnds(design: StandDesign, boards: readonly MountedBoard[]): MountedBoard[] {
  const underWorktop = carriesWorktop(design), hung = hangsOnWall(design);
  const ends = (b: MountedBoard): End[] => {
    // A board bent round a corner runs from the top into the side: both its ends are joints.
    if (b.form) return [];
    if (b.role === 'shelf') return (b.openEnds ?? []).map(end => ['x', end === 'left' ? 0 : 1]);
    if (b.role === 'top') return underWorktop ? [] : [['x', 0], ['x', 1]];
    if (b.role === 'side') return [...hung ? [['y', 0] as const] : [], ...underWorktop ? [] : [['y', 1] as const]];
    return [];
  };
  return boards.map(b => banded(b, ends(b).filter(end => !covered(b, end, boards))));
}
