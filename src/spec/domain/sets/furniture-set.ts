import type { SpecKitchenUnit, SpecStorage, SpecWardrobe } from '../design-spec';
import type { FurnitureCategoryId, RoomKey } from '../../../design/domain/furniture/furniture-taxonomy';

/**
 * A furniture set: built pieces laid out together, with no room (an L-shaped kitchen, a laundry wall, a wardrobe wall).
 * It is data only. Every piece in it is an item the catalog already has (a kitchen preset, a storage preset, a
 * wardrobe), written in the design spec's own terms without a place: the set places it. A set is never a new kind of
 * piece, so a business's offer, size limits and defaults apply to each piece unchanged.
 *
 * Its layout is in its own frame (set-layout.ts), so it stands in any room or on an open floor; a room template or a
 * spec's `sets` entry gives it a place. Centimetres.
 */

/** What stands in a slot, as the spec describes it, with no place: the set gives it one. */
export type SetPiece =
  | { readonly kitchen: Omit<SpecKitchenUnit, 'against' | 'from' | 'place'> }
  | { readonly storage: Omit<SpecStorage, 'against' | 'from' | 'place'> }
  | { readonly wardrobe: Omit<SpecWardrobe, 'against' | 'from' | 'fill' | 'place'> };

/** What stands along a leg, in order from the leg's start: a piece, or open floor between two (where a bed, a window or a
 * dressing table goes). */
export type SetSlot = SetPieceSlot | SetOpenSlot;

/** One piece standing on the floor (or a tall unit) along a leg. */
export interface SetPieceSlot {
  readonly piece: SetPiece;
  /** Takes a share of the room the leg is given beyond its pieces' own widths, within the piece's limits. */
  readonly flex?: true | undefined;
}

/** Floor left open along a leg, between pieces: `open[0]` cm wide, or with `flex` a share of the leg within `open`. Wall
 * pieces may hang over it (a bridge of cupboards over a bed); nothing stands on it. */
export interface SetOpenSlot {
  readonly open: readonly [number, number];
  readonly flex?: true | undefined;
}

/** Whether a floor slot is a piece (not open floor). */
export const isPieceSlot = (slot: SetSlot): slot is SetPieceSlot => 'piece' in slot;

/** A piece standing on a floor slot's worktop (a sink, a hob), centred on it. */
export interface SetTop {
  readonly piece: { readonly kitchen: Omit<SpecKitchenUnit, 'against' | 'from' | 'place'> };
  /** The floor slot it stands on, by its index in the leg's `floor`. */
  readonly on: number;
}

/** A piece hung on the wall above the leg (a wall cupboard, a hood, a shelf). */
export interface SetWallSlot {
  readonly piece: SetPiece;
  /** Over a floor slot, by index: its left side in line with that slot's, and as wide unless the piece says otherwise. */
  readonly over?: number | undefined;
  /** Else from the leg's start to its left side, cm. */
  readonly at?: number | undefined;
}

/**
 * How a leg stands to the first one. `left` / `right`: turned a quarter at the first leg's left or right end, running
 * out of the corner (an L, a U), its pieces listed from the corner outwards. `facing`: parallel to the first leg and
 * facing it across `aisle` (a galley's second row, an island), its pieces listed left to right as you face the first.
 */
export type LegTurn = 'left' | 'right' | 'facing';

export interface SetLeg {
  /** Absent on the first leg, which stands with its back on the set's back line, left to right. */
  readonly turn?: LegTurn | undefined;
  /** `facing` only: the clear floor between the two legs' fronts, cm. */
  readonly aisle?: number | undefined;
  /** Floor left open before its first piece and after its last, cm: an open corner, where units with no doors (a walk-in's)
   * meet another leg without one standing in front of the other. A leg turned at an open end starts in line with the
   * first leg's front. Absent: none, and a turned leg starts the corner gap beyond the end piece's front (a blind corner). */
  readonly clear?: readonly [number, number] | undefined;
  readonly floor: readonly SetSlot[];
  readonly tops?: readonly SetTop[] | undefined;
  readonly wall?: readonly SetWallSlot[] | undefined;
}

/** The set's outline, for its card and Add furniture's filters only: nothing reads it to build. */
export const SET_SHAPES = [
  { key: 'straight', label: 'Straight' }, { key: 'l', label: 'L-shaped' }, { key: 'u', label: 'U-shaped' },
  { key: 'galley', label: 'Galley' }, { key: 'island', label: 'With an island' }, { key: 'group', label: 'A group' },
] as const;
export type SetShape = typeof SET_SHAPES[number]['key'];

export interface FurnitureSet {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** Where Add furniture files it (furniture-taxonomy.ts). */
  readonly category: FurnitureCategoryId;
  /** The room types it suits (`ROOMS`). */
  readonly rooms: readonly RoomKey[];
  readonly shape: SetShape;
  readonly legs: readonly SetLeg[];
}

/** The pieces of a set, each once, with where it is in the set (`legs[0].floor[2]`). */
export function setPieces(set: FurnitureSet): { readonly path: string; readonly piece: SetPiece }[] {
  return set.legs.flatMap((leg, l) => [
    ...leg.floor.flatMap((slot, k) => isPieceSlot(slot) ? [{ path: `legs[${l}].floor[${k}]`, piece: slot.piece }] : []),
    ...(leg.tops ?? []).map((top, k) => ({ path: `legs[${l}].tops[${k}]`, piece: top.piece as SetPiece })),
    ...(leg.wall ?? []).map((slot, k) => ({ path: `legs[${l}].wall[${k}]`, piece: slot.piece })),
  ]);
}

/** Which catalog item a piece is: its collection and id, or the wardrobe kind. */
export function setPieceItem(piece: SetPiece): { readonly collection: 'kitchen-presets' | 'piece-presets'; readonly id: string } | { readonly wardrobe: true } {
  if ('kitchen' in piece) return { collection: 'kitchen-presets', id: piece.kitchen.unit };
  if ('storage' in piece) return { collection: 'piece-presets', id: piece.storage.piece };
  return { wardrobe: true };
}
