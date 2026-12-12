import { hasTrait } from '../wardrobe/fittings';

/**
 * The board a kitchen fitting stands on. A cupboard, an open shelf, an oven, a microwave: what is kept in it, or the
 * appliance itself, stands on a board (the `seated` trait). At the bottom of a unit that board is the unit's base. Over
 * another fitting it is a fixed shelf of the fitting's own: the lowest board thickness of its space, between the sides
 * like the base, so the space left for the appliance or for what is kept starts on top of it. A drawer, a basket or a
 * pull-out frame runs on the sides and takes none.
 *
 * One rule for the drawings (cabinetBoards, so Make, the engine and the cutting list), the appliance allocations and
 * the 3D view. Centimetres from the floor.
 */

/** Whether a fitting of `kind` whose space starts at `y0` takes a fixed shelf of its own: it stands on a board and
 * `floor`, the top face of the unit's base, is not under it. */
// A use of an open room (folded clothes, boxes, shoes: the `opening` trait) put in a kitchen unit stands on a board too, as
// its own bottom board does in a wardrobe (D4).
export const takesSeat = (kind: string | undefined, y0: number, floor: number): boolean => (hasTrait(kind, 'seated') || hasTrait(kind, 'opening')) && y0 > floor + .01;

/** How much of a fitting's space its own fixed shelf takes: the board's thickness, or nothing. */
export const seatHeight = (kind: string | undefined, y0: number, floor: number, thickness: number): number => takesSeat(kind, y0, floor) ? thickness : 0;
