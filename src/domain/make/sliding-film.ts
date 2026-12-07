import { benchRoom, blend, shifted, type DrawerPose } from './drawer-film';
import type { MakePiece } from './make-parts';
import type { Vec3 } from './make-measures';
import { leafGroups } from './make-sliding';
import type { Playhead, Timeline } from './make-timeline';

/**
 * The sliding doors in the assembly film, as a fitter hangs them:
 *
 * 1. Each leaf is built lying face up on the floor in front of the piece (on a blanket), its top towards it: the infill set into its
 *    rails and transoms, the handle profiles slid on and screwed through the rails, its rollers or hangers fitted.
 * 2. In its turn, the leaves on the back track first, it is lifted off the mat and stood upright in front of its place,
 *    its top put up into the head track with its bottom held out, its bottom swung in over the bottom track, and let down
 *    onto it.
 *
 * Poses are drawer-film.ts's: a turn about the x axis round a point, then where that point goes. Centimetres in the
 * piece's frame (x from its left face, y up from its floor line, z from its back); radians.
 */

/** The leaves lie this far beyond the drawers' mat (or the piece), this far apart; the floor beyond them is kept this
 * deep for the parts still waiting. */
const FROM = 35, APART = 12, BEYOND = 15;
/** Stood in front of its place this far out and lifted this high on the way; its top goes this far up into the head
 * track with its bottom held out this much (radians) before it is swung in and let down. */
const STAND_OUT = 30, CARRY_LIFT = 25, INTO_HEAD = 1.2, TILT = .1;

const unit = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => { const t = unit(v); return t * t * (3 - 2 * t); };

interface Leaf { readonly boards: readonly number[]; readonly lo: Vec3; readonly hi: Vec3 }
function leaves(piece: MakePiece): Leaf[] {
  return leafGroups(piece.boards).map(g => {
    const bs = g.map(i => piece.boards[i]!);
    return { boards: g, lo: [Math.min(...bs.map(b => b.x0)), Math.min(...bs.map(b => b.y0)), Math.min(...bs.map(b => b.z0))],
      hi: [Math.max(...bs.map(b => b.x1)), Math.max(...bs.map(b => b.y1)), Math.max(...bs.map(b => b.z1))] };
  });
}
const middle = (l: Leaf): Vec3 => [(l.lo[0] + l.hi[0]) / 2, (l.lo[1] + l.hi[1]) / 2, (l.lo[2] + l.hi[2]) / 2];

/** Where each leaf's middle lies on the mat: side by side across the front, face up, its top towards the piece. */
export function leafSpots(piece: MakePiece, floor = 0): Vec3[] {
  const all = leaves(piece), widths = all.map(l => l.hi[0] - l.lo[0]), span = widths.reduce((a, b) => a + b, 0) + APART * Math.max(0, all.length - 1);
  const z0 = piece.size.d + (benchRoom(piece) || 0) + FROM;
  let x = piece.size.w / 2 - span / 2;
  return all.map((l, k) => {
    const at: Vec3 = [x + widths[k]! / 2, floor + (l.hi[2] - l.lo[2]) / 2, z0 + (l.hi[1] - l.lo[1]) / 2];
    x += widths[k]! + APART;
    return at;
  });
}
/** How much deeper the floor in front of the piece is kept for the leaves on their mat. */
export function leafRoom(piece: MakePiece): number {
  const all = leaves(piece);
  return all.length ? FROM + Math.max(...all.map(l => l.hi[1] - l.lo[1])) + BEYOND : 0;
}

/** When leaf `k` (in hanging order) is hung: [start, end] seconds, or null with no `sliding-hang` chapter. */
export function hangWindow(piece: MakePiece, tl: Timeline, k: number): readonly [number, number] | null {
  const step = piece.steps.findIndex(s => s.stage === 'sliding-hang');
  if (step < 0) return null;
  const s = tl.steps[step]!, n = Math.max(1, leaves(piece).length), each = (s.place[1] - s.place[0]) / n;
  return [s.place[0] + each * k, s.place[0] + each * (k + 1)];
}
/** The boards of leaf `k`, in hanging order, for framing it. */
export const hangingLeaf = (piece: MakePiece, k: number): readonly number[] => leaves(piece)[k]?.boards ?? [];
export const leafCount = (piece: MakePiece) => leaves(piece).length;

/**
 * Where a sliding leaf's board is at the playhead: on the mat (face up) from when it is built until its turn to be hung,
 * lifted, stood up and hung in its turn, then on its tracks. Null for any other board.
 */
export function slidingPose(piece: MakePiece, tl: Timeline, ph: Playhead, board: number, floor = 0): DrawerPose | null {
  const all = leaves(piece), k = all.findIndex(l => l.boards.includes(board));
  if (k < 0) return null;
  const leaf = all[k]!, mid = middle(leaf), onMat: DrawerPose = { angle: -Math.PI / 2, ref: mid, at: leafSpots(piece, floor)[k]! };
  const window = hangWindow(piece, tl, k);
  if (!window || ph.t < window[0]) return onMat;
  if (ph.t >= window[1]) return shifted([0, 0, 0]);
  const u = (ph.t - window[0]) / (window[1] - window[0]), top: Vec3 = [mid[0], leaf.hi[1], mid[2]];
  const standing: DrawerPose = { angle: 0, ref: mid, at: [mid[0], mid[1] + INTO_HEAD, piece.size.d + STAND_OUT] };
  // Its top up in the head track, its bottom held out in front of the bottom track (turned about its top edge).
  const inHead: DrawerPose = { angle: -TILT, ref: top, at: [top[0], top[1] + INTO_HEAD, top[2]] };
  const over: DrawerPose = { angle: 0, ref: top, at: [top[0], top[1] + INTO_HEAD, top[2]] };
  if (u < .4) return blend(onMat, standing, ease(u / .4), mid, CARRY_LIFT);
  if (u < .65) return blend(standing, inHead, ease((u - .4) / .25), top);
  if (u < .85) return blend(inHead, over, ease((u - .65) / .2), top);
  return blend(over, shifted([0, 0, 0]), ease((u - .85) / .15), top);
}
