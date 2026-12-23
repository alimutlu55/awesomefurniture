import type { FurnitureSet } from './furniture-set';
import { BEDROOM_SETS } from './bedroom-sets';
import { HALLWAY_SETS } from './hallway-sets';
import { KITCHEN_SETS } from './kitchen-sets';
import { LIVING_SETS } from './living-sets';
import { OFFICE_KIDS_SETS } from './office-kids-sets';
import { WALK_IN_SETS } from './walk-in-sets';
import { UTILITY_SETS } from './utility-sets';
import { DINING_SETS } from './dining-sets';
import { ROOM_STORAGE_SETS } from './room-storage-sets';

/**
 * The platform's furniture sets, kept in files by room (kitchen-sets.ts, bedroom-sets.ts, walk-in-sets.ts, living-sets.ts, hallway-sets.ts, office-kids-sets.ts,
 * utility-sets.ts,
 * dining-sets.ts, room-storage-sets.ts). To add one,
 * append an entry to the file for its room, then state it in every profile
 * (`npm run profile -- adopt|decline furniture-sets.<id>`, B91). Each piece is a catalog item a business already offers
 * or declines, so a set shows only where every piece of it is offered (furniture-offer.ts). Widths left out are the
 * pieces' own starting widths; a flex piece takes a share of a longer leg.
 */
export const FURNITURE_SETS = [
  ...KITCHEN_SETS,
  ...BEDROOM_SETS,
  ...WALK_IN_SETS,
  ...LIVING_SETS,
  ...HALLWAY_SETS,
  ...OFFICE_KIDS_SETS,
  ...UTILITY_SETS,
  ...DINING_SETS,
  ...ROOM_STORAGE_SETS,
] as const satisfies readonly FurnitureSet[];

export type FurnitureSetId = typeof FURNITURE_SETS[number]['id'];

/** A platform set by id. */
export const furnitureSet = (id: string): FurnitureSet | undefined => (FURNITURE_SETS as readonly FurnitureSet[]).find(set => set.id === id);
