import { kitchenUnit, unitHangsOnWall, type KitchenUnitDef } from '../kitchen/kitchen-units';

/**
 * How a piece stands (C5): on a plinth, on the floor with no plinth (its base board at the floor), or hung on a wall (it
 * moves along and up its wall, has no plinth, and hangs on cabinet hangers). The design says it (`stands`); absent, it
 * stands as its kind always has: a wardrobe or storage piece on its plinth, a kitchen unit as its unit does (a wall unit
 * or shelf hung, a base or tall unit on the run's plinth, an end panel, a sink or a hob without one).
 *
 * The plinth (plinth-values.ts `plinthOf`), the interior's floor, the room's rules for moving it (`pieceMobility`), its
 * fronts' lower edge (front-rect.ts) and Make's hangers read it here, never a kitchen unit's key.
 */
export type PieceStand = 'plinth' | 'floor' | 'wall';
/** Every way a piece can stand, in the order Legs & top offers them. */
export const PIECE_STANDS = ['plinth', 'floor', 'wall'] as const satisfies readonly PieceStand[];
export const STAND_LABELS: Readonly<Record<PieceStand, string>> = { plinth: 'On a plinth', floor: 'On the floor', wall: 'On the wall' };

export interface StandDesign {
  readonly unit?: string | undefined;
  readonly stands?: PieceStand | undefined;
}

/** How a kitchen unit stands: hung on the wall, on the run's plinth, else on the floor (an end panel) or the worktop (a sink
 * or hob: no plinth of its own). */
export const unitStand = (unit: KitchenUnitDef): PieceStand => unitHangsOnWall(unit) ? 'wall' : unit.plinth && !unit.fixture ? 'plinth' : 'floor';
/** How a piece stands when its design does not say: a piece of a kitchen unit as its unit does, any other on its plinth. */
export const kindStand = (design: StandDesign): PieceStand => design.unit === undefined ? 'plinth' : unitStand(kitchenUnit(design.unit));
/** How a piece stands: as its design says, else as its kind does. */
export const standOf = (design: StandDesign): PieceStand => design.stands ?? kindStand(design);
/** Whether the piece hangs on a wall. */
export const hangsOnWall = (design: StandDesign): boolean => standOf(design) === 'wall';
/** Whether the piece stands under a worktop it carries (a kitchen base unit along its run). */
export const carriesWorktop = (design: StandDesign): boolean => design.unit !== undefined && kitchenUnit(design.unit).worktop;
