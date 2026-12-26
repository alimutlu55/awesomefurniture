import type { DrawingInput, PlacedPiece } from '../../../../furniture/domain/placed-piece';
import type { Studio } from '../../../../design/domain/studio/studio';
import { inTheWay, type Obstacle } from '../../../../layout/domain/drawings/obstacles';
import { toldBy } from '../told-by';
import { pieceBoards } from '../../../../furniture/domain/boards/piece-boards';
import { frontOf } from '../../../../furniture/domain/boards/board-measures';
import { cornerFaceWidths } from '../../../../furniture/domain/boards/corner-widths';
import { piecefronts, type Front } from '../../../../furniture/domain/drawings/fronts';
import { doorTop } from '../../../../furniture/domain/wardrobe/door-leaf';
import { frontMotions, type Motion } from '../../../../build/domain/front-motions';
import { solveFrontTravel } from '../../../../build/domain/wardrobe/front-travel';
import { mm } from '../../../../basics/domain/drawings/drawing';
import { frontAsItMoves } from './moving-front';
import type { ManufacturingFinding } from '../manufacturing-validation';
import type { Rule } from './index';

import type { StudioContext } from '../../../../catalogue/domain/studio-context';
/**
 * What is over the room (its ceiling, a slope, a staircase, a beam) and what comes down to the floor from there (a pillar):
 * every front opens clear of it, a door, a flap and a drawer alike. Moved by the solver that opens it in the 3D view and in
 * Make (front-travel.ts), so the check says what a person sees there. A warning, as beside a wall: the piece can be built,
 * but this front cannot be used where it stands.
 */
export const overhead: Rule = (studioCtx: StudioContext, input: DrawingInput, pieces) => {
  const over = overRoom(studioCtx, input.studio, pieces);
  return pieces.flatMap(p => meetsOver(studioCtx, over, p, pieces));
};
/** The same of one piece among the others. */
export const overheadOf = (studioCtx: StudioContext, studio: Studio | undefined, p: PlacedPiece, pieces: readonly PlacedPiece[]) => meetsOver(studioCtx, overRoom(studioCtx, studio, pieces), p, pieces);
const overRoom = (studioCtx: StudioContext, studio: Studio | undefined, pieces: readonly PlacedPiece[]) => toldBy('overhead', inTheWay(studioCtx, 'front', studio, pieces));

/** A front opened this share of its way is open. */
const OPEN = .999;
/** How far a corner moves between two places it is looked at, mm: a door is said in whole degrees. */
const STEP = 1;
/** A top that rises less than this over a door is level, cm. */
const LEVEL = .1;
/** A front that meets what is over the room, and how much of its way it opens before. */
interface Stopped { readonly board: number; readonly front: Front; readonly motion: Exclude<Motion, { kind: 'glide' }>; readonly opens: number; readonly meets: Obstacle }

function stoppedUnder(studioCtx: StudioContext, over: readonly Obstacle[], p: PlacedPiece, pieces: readonly PlacedPiece[]): Stopped[] {
  if (p.fixture || !over.length) return [];
  const boards = pieceBoards(studioCtx, p, pieces), motions = frontMotions(studioCtx, p, pieces, boards), { fronts } = piecefronts(studioCtx, p.design, cornerFaceWidths(studioCtx, p, pieces));
  const shapes = [...new Set(over.map(o => o.group))].map(shape => over.filter(o => o.group === shape));
  return boards.flatMap((b, board): Stopped[] => {
    const motion = motions[board], front = motion && frontOf(fronts, b);
    if (!front || motion.kind === 'glide') return [];
    // What is over all of its way, or under it, is so wherever it goes: only a flap goes higher than it stands, and none lower.
    const bottom = p.y + b.y0, top = p.y + b.y1 + (motion.kind === 'tilt' && motion.edge === 'top' ? b.y1 - b.y0 : 0), part = frontAsItMoves(studioCtx, p, front, b, motion);
    return shapes.flatMap((shape): Stopped[] => {
      const near = shape.filter(o => o.bottom < top && o.top > bottom), opens = near.length ? solveFrontTravel([part], [], near, [1], [0], STEP)(1)[0]! : 1;
      return opens < OPEN ? [{ board, front, motion, opens, meets: near[0]! }] : [];
    }).sort((a, q) => a.opens - q.opens).slice(0, 1);
  });
}

/** How far a front opens before it meets something, in the measure it opens by. */
function said({ motion, opens }: Stopped): string {
  if (motion.kind === 'slide') return `drawer opens ${mm(motion.by * opens)} mm of ${mm(motion.by)} mm`;
  const whole = Math.round(motion.angle * 180 / Math.PI);
  return `${motion.kind === 'tilt' && motion.edge === 'top' ? 'flap' : 'door'} opens ${degrees(motion, opens)}° of ${whole}°`;
}
const degrees = (motion: { readonly angle: number }, share: number) => Math.floor(motion.angle * share * 180 / Math.PI + 1e-6);

/** The other side of a single door, where hung there it opens; undefined where it does not, or cannot be hung there. */
function otherSide(studioCtx: StudioContext, over: readonly Obstacle[], p: PlacedPiece, pieces: readonly PlacedPiece[], { front, motion }: Stopped): { leaf: string; side: 'left' | 'right' } | undefined {
  const { leaf, of = 1 } = front;
  if (motion.kind !== 'swing' || !leaf || of > 1) return undefined;
  const side = front.hinge === 'right' ? 'left' : 'right', { fronts } = p.design;
  const turned = { ...p, design: { ...p.design, fronts: { ...fronts, leaves: { ...fronts?.leaves, [leaf]: { ...fronts?.leaves?.[leaf], hinge: side } } } } } as PlacedPiece;
  return stoppedUnder(studioCtx, over, turned, pieces.map(q => q === p ? turned : q)).some(s => s.front.leaf === leaf) ? undefined : { leaf, side };
}

/** Whether the piece's own top is level over a door. */
function levelOver(studioCtx: StudioContext, { design }: PlacedPiece, { x0, x1 }: Front): boolean {
  const heights = doorTop(studioCtx, design, x0, x1).map(q => q.y);
  return Math.max(...heights) - Math.min(...heights) < LEVEL;
}

function meetsOver(studioCtx: StudioContext, over: readonly Obstacle[], p: PlacedPiece, pieces: readonly PlacedPiece[]): ManufacturingFinding[] {
  return stoppedUnder(studioCtx, over, p, pieces).map((s): ManufacturingFinding => {
    const { front, motion, board, meets } = s, hang = otherSide(studioCtx, over, p, pieces, s);
    // A leaf that hangs on the low side with another beside it, or under a top that falls to both sides, has no side to
    // open on: a partition gives it one.
    const parted = !hang && motion.kind === 'swing' && !!front.leaf && !levelOver(studioCtx, p, front);
    return { id: `overhead:${p.mark}:${board}:${meets.group}`, severity: 'warning', area: 'geometry', marks: [p.mark],
      message: `${p.mark} ${said(s)}, then meets the ${meets.name}`, rule: 'A front opens clear of the ceiling and of what comes down from it',
      ...(motion.kind === 'slide' ? {} : { opens: degrees(motion, s.opens) }),
      ...(hang ? { hang, fix: `Hang it on the ${hang.side}` } : parted ? { partition: { clears: 'overhead', only: true } as const, fix: 'Add a partition' } : { fix: 'Move the piece, or make it lower' }),
      at: { mark: p.mark, board } };
  });
}
