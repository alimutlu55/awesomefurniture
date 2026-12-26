import type { RoomListing, RoomTemplate } from './room-template';
import layouts from './room-layouts.json' with { type: 'json' };
import { BEDROOM_ROOMS } from './bedroom-rooms';
import { HALLWAY_ROOMS } from './hallway-rooms';
import { KITCHEN_ROOMS } from './kitchen-rooms';
import { LIVING_ROOMS } from './living-rooms';
import { OFFICE_KIDS_ROOMS } from './office-kids-rooms';
import { WALK_IN_ROOMS } from './walk-in-rooms';
import { UTILITY_ROOMS } from './utility-rooms';
import { DINING_ROOMS } from './dining-rooms';
import { BATH_GYM_ROOMS } from './bath-gym-rooms';

export type { RoomTemplate } from './room-template';

const LISTINGS = [
  ...KITCHEN_ROOMS,
  ...BEDROOM_ROOMS,
  ...WALK_IN_ROOMS,
  ...LIVING_ROOMS,
  ...HALLWAY_ROOMS,
  ...OFFICE_KIDS_ROOMS,
  ...UTILITY_ROOMS,
  ...DINING_ROOMS,
  ...BATH_GYM_ROOMS,
] as const satisfies readonly RoomListing[];

export type RoomTemplateId = typeof LISTINGS[number]['id'];

const LAYOUTS = (layouts satisfies Record<RoomTemplateId, unknown>) as unknown as Readonly<Record<RoomTemplateId, RoomTemplate['spec']>>;

/**
 * Every platform ready-made room, listed in files by room type (kitchen-rooms.ts...) and drawn once in room-layouts.json.
 * To add one, append its listing to the file for its room type, write its drawing under the same id, make its picture
 * (scripts/render-room-pictures.cjs), then state it in every profile (`npm run profile -- adopt|decline
 * room-templates.<id>`, B91): a business offers only rooms it can build as drawn (starter-rooms.test.ts).
 */
export const ROOM_TEMPLATES: readonly (RoomTemplate & { readonly id: RoomTemplateId })[] =
  LISTINGS.map(listing => ({ ...listing, spec: LAYOUTS[listing.id] }));

/** A platform room template by id. */
export const roomTemplate = (id: string) => ROOM_TEMPLATES.find(t => t.id === id);
