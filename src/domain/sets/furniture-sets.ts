import type { FurnitureSet } from './furniture-set';
import { KITCHEN_AND_UTILITY_SETS } from './kitchen-utility-sets';
import { ROOM_STORAGE_SETS } from './room-storage-sets';

/**
 * The platform's furniture sets, kept in two files by room (kitchen-utility-sets.ts, room-storage-sets.ts). To add one,
 * append an entry to the file for its room, then state it in every profile
 * (`npm run profile -- adopt|decline furniture-sets.<id>`, B91). Each piece is a catalog item a business already offers
 * or declines, so a set shows only where every piece of it is offered (furniture-offer.ts). Widths left out are the
 * pieces' own starting widths; a flex piece takes a share of a longer leg.
 */
export const FURNITURE_SETS = [
  ...KITCHEN_AND_UTILITY_SETS,
  ...ROOM_STORAGE_SETS,
] as const satisfies readonly FurnitureSet[];

export type FurnitureSetId = typeof FURNITURE_SETS[number]['id'];

/** A platform set by id. */
export const furnitureSet = (id: string): FurnitureSet | undefined => (FURNITURE_SETS as readonly FurnitureSet[]).find(set => set.id === id);
