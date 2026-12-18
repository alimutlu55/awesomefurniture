import type { RoomTemplate } from './room-template';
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

/**
 * Every platform ready-made room, kept in files by room type (kitchen-rooms.ts...). To add one, append an entry to the
 * file for its room type, then state it in every profile (`npm run profile -- adopt|decline room-templates.<id>`, B91).
 */
export const ROOM_TEMPLATES = [
  ...KITCHEN_ROOMS,
  ...BEDROOM_ROOMS,
  ...WALK_IN_ROOMS,
  ...LIVING_ROOMS,
  ...HALLWAY_ROOMS,
  ...OFFICE_KIDS_ROOMS,
  ...UTILITY_ROOMS,
  ...DINING_ROOMS,
  ...BATH_GYM_ROOMS,
] as const satisfies readonly RoomTemplate[];

export type RoomTemplateId = typeof ROOM_TEMPLATES[number]['id'];

/** A platform room template by id. */
export const roomTemplate = (id: string): RoomTemplate | undefined => (ROOM_TEMPLATES as readonly RoomTemplate[]).find(t => t.id === id);
