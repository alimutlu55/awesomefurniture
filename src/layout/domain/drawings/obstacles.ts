import type { PlacedPiece } from '../../../furniture/domain/placed-piece';
import type { Studio } from '../../../design/domain/studio/studio';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import type { Collidable, HardKey, Mover, Solid } from '../../../room/domain/collidable';
import { kitchenSpans } from '../../../furniture/domain/kitchen/kitchen-runs';
import { freeRow } from '../pieces/cabinet-piece';
import { cabinetPiece } from '../pieces/pieces';
import { roomThings } from '../pieces/room-things';
import { RunSlab } from '../kitchen/run-slabs';

/** A solid part of a hard thing in a furnished room, and whose it is. */
export interface Obstacle extends Solid {
  readonly of: HardKey;
  /** What a person calls it: "wall", "bed". */
  readonly name: string;
  /** What it stands in a row with, itself where that is nothing: a wall and all that stands against it are one. */
  readonly group: string;
  /** The pieces it is a part of: a worktop has all the units under it. */
  readonly owners: readonly number[];
}

/** The row a placed piece stands in: along its wall, or with what stands free beside it. */
export const group = (p: PlacedPiece) => p.wall ?? freeRow({ ...p, state: p.design });

/** Every hard thing in a furnished room, and the pieces it is a part of: the room's own (room-things.ts), its furniture, and
 * the slabs over and under that. */
function hardThings(studioCtx: StudioContext, studio: Studio | undefined, pieces: readonly PlacedPiece[]): (readonly [Collidable, readonly number[]])[] {
  const units = pieces.map(p => ({ ...p, state: p.design }));
  return [
    ...units.map(unit => [cabinetPiece(studioCtx, unit), [unit.id]] as const),
    ...kitchenSpans(studioCtx, units).map(span => {
      const owners = span.units.map(Number), owner = pieces.find(p => p.id === owners[0])!;
      return [new RunSlab(span, { row: group(owner), endsAtWall: owner.wall !== null }), owners] as const;
    }),
    ...roomThings(studioCtx, studio).map(thing => [thing, []] as const),
  ];
}

/**
 * Everything in a furnished room that is in the way of `mover`, whatever it is. Who moves a front asks this (the 3D view, Make,
 * Design check), and who measures the floor a person walks on: none of them knows a wall from a ceiling.
 */
export const inTheWay = (studioCtx: StudioContext, mover: Mover, studio: Studio | undefined, pieces: readonly PlacedPiece[]): Obstacle[] =>
  hardThings(studioCtx, studio, pieces).flatMap(([thing, owners]) => thing.solids(mover, studio).map((solid): Obstacle =>
    ({ ...solid, of: thing.key, name: thing.noun, group: solid.row ?? thing.key.family + ':' + thing.key.id, owners })));
