import type { DrawingInput, PlacedPiece } from '../../../furniture/domain/placed-piece';
import { group, type Obstacle, obstacles } from '../../../layout/domain/drawings/obstacles';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { type Clearance, clearance, floorNeeded, narrowWays, pieceAcross, stoodAt, thingsInRoom, walkedPast, workedBetween } from '../drawings/walking-space';
import { r1 } from '../../../room/domain/wall-place';

/**
 * The floor between the rows of a room, by the measure of the plan drawing and Design check (drawings/walking-space.ts): from
 * worktop to worktop, by who has to pass or work there. Centimetres.
 */
export interface NarrowWay {
  /** The piece it is measured from and the one across it, by their numbers; `across`: what is there where that is no piece. */
  readonly pieces: readonly number[]; readonly across?: string;
  readonly between: number; readonly needs: number;
  /** Two rows of cabinets that face each other: someone works there. */
  readonly worked: boolean;
  /** The two rows, whichever of their pieces is asked. */
  readonly pair: string;
}
export interface WayAhead { readonly between: number; readonly pair: string; readonly across: 'piece' | 'wall' | 'thing' }
export interface RoomWays { readonly narrow: readonly NarrowWay[]; /** The way in front of each piece a person stands at, by its scene id. */ readonly ahead: ReadonlyMap<number, WayAhead> }

/** One way, from either of its two rows. */
export const pairOf = (gap: Clearance): string => [group(gap.piece), gap.target.group].sort().join('|');
const kindOf = ({ owners, name }: Obstacle): WayAhead['across'] => owners.length ? 'piece' : name === 'wall' ? 'wall' : 'thing';

export function readWays(studioCtx: StudioContext, { studio }: DrawingInput, placed: readonly (PlacedPiece & { readonly n: number })[]): RoomWays {
  const solids = [...obstacles(studioCtx, studio, placed), ...thingsInRoom(studio)], number = new Map(placed.map(p => [p.id, p.n]));
  const ahead = placed.filter(stoodAt).flatMap((p): [number, WayAhead][] => { const gap = clearance(p, solids, walkedPast); return gap ? [[p.id, { between: r1(gap.distance / 10), pair: pairOf(gap), across: kindOf(gap.target) }]] : []; });
  const narrow = narrowWays(placed, solids).map((gap): NarrowWay => {
    const other = pieceAcross(placed, gap);
    return { pieces: [gap.piece, ...(other ? [other] : [])].map(p => number.get(p.id)!), ...(other ? {} : { across: gap.target.name ?? 'wall' }),
      between: r1(gap.distance / 10), needs: Math.round(floorNeeded(gap.piece, other).width / 10), worked: workedBetween(gap.piece, other), pair: pairOf(gap) };
  });
  return { narrow, ahead: new Map(ahead) };
}
