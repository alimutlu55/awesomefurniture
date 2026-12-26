import type { RoomListing } from './room-template';

/** Ready-made entrance halls, one for each layout: part of ROOM_TEMPLATES (room-templates.ts). The front
 * door and the door into the house stay clear, and the hall keeps a metre to walk through in front of the storage. */
export const HALLWAY_ROOMS = [
  {
    id: 'entrance-hall', name: 'Entrance hall with a bench', layout: 'Bench between cupboards', room: 'hallway',
    description: 'A storage bench between two tall cupboards',
  },
  {
    id: 'entrance-coats-shoes', name: 'Entrance hall with coats and shoes', layout: 'Coats and shoes', room: 'hallway',
    description: 'A coat cupboard beside a shoe cabinet',
  },
  {
    id: 'entrance-slim', name: 'Slim entrance hall', layout: 'Slim wall', room: 'hallway',
    description: 'Shallow cabinets along a narrow hall, leaving a metre or more to walk through',
  },
  {
    id: 'entrance-lockers', name: 'Entrance hall with lockers', layout: 'Lockers', room: 'hallway',
    description: 'Lockers for coats and bags, one for each of the family',
  },
  {
    id: 'entrance-drop-zone', name: 'Entrance hall with a drop zone', layout: 'Drop zone', room: 'hallway',
    description: 'A low cabinet for keys and post with a tall cupboard beside it',
  },
  {
    id: 'entrance-bench-cupboard', name: 'Entrance hall with a bench and coat cupboard', layout: 'Bench and coat cupboard', room: 'hallway',
    description: 'A coat cupboard and a storage bench',
  },
] as const satisfies readonly RoomListing[];
