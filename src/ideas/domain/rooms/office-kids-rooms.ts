import type { RoomListing } from './room-template';

/** Ready-made home offices and kids' rooms, one for each layout: part of ROOM_TEMPLATES (room-templates.ts). A bed
 * or a chair never stands in front of a drawer or a door, and the door into the room stays clear. */
export const OFFICE_KIDS_ROOMS = [
  {
    id: 'home-office', name: 'Home office with a desk wall', layout: 'Desk wall', room: 'office',
    description: 'A desk between bookcases, with storage over it',
  },
  {
    id: 'office-window', name: 'Home office with a window desk', layout: 'Window desk', room: 'office',
    description: 'A desk under the window between two bookcases',
  },
  {
    id: 'office-for-two', name: 'Home office for two', layout: 'Desk for two', room: 'office',
    description: 'Two desks with a chest of drawers between, storage over both',
  },
  {
    id: 'office-storage', name: 'Home office with tall cupboards', layout: 'Storage wall', room: 'office',
    description: 'A desk between two tall cupboards with a wall cupboard over it',
  },
  {
    id: 'office-sideboard', name: 'Home office with a sideboard', layout: 'Desk and sideboard', room: 'office',
    description: 'A desk and a low sideboard for files',
  },
  {
    id: 'kids-room', name: 'Kids\' room with a study corner', layout: 'Wardrobe and study corner', room: 'kids',
    description: 'A wardrobe and toy cubbies, a study corner and a single bed',
  },
  {
    id: 'kids-desk-wall', name: 'Kids\' room with a desk wall', layout: 'Desk wall', room: 'kids',
    description: 'A wardrobe, a desk and a bookcase on one wall, a single bed on the side wall',
  },
  {
    id: 'kids-shared-room', name: 'Shared kids\' room', layout: 'Shared', room: 'kids',
    description: 'A wardrobe for each child with toy storage between, two single beds facing them',
  },
  {
    id: 'kids-toy-room', name: 'Kids\' room with a toy wall', layout: 'Toy wall', room: 'kids',
    description: 'Toy storage under and beside the window, a single bed on the side wall',
  },
  {
    id: 'kids-corner-room', name: 'Kids\' room with a corner wardrobe', layout: 'Corner', room: 'kids',
    description: 'A wardrobe on one wall and a bookcase round the corner, a single bed on the side wall',
  },
] as const satisfies readonly RoomListing[];
