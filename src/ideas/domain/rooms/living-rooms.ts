import type { RoomListing } from './room-template';

/** Ready-made living rooms, one for each layout: part of ROOM_TEMPLATES (room-templates.ts). Seating faces
 * the furnished wall from across a rug, clear of every door and drawer. */
export const LIVING_ROOMS = [
  {
    id: 'living-media-wall', name: 'Living room with a media wall', layout: 'Storage wall round the TV', room: 'living',
    description: 'A TV unit between bookcases with cupboards, along one wall',
  },
  {
    id: 'living-tv-unit', name: 'Living room with a low TV unit', layout: 'Low TV unit', room: 'living',
    description: 'A low TV unit along the wall, with room for the screen over it',
  },
  {
    id: 'living-alcoves', name: 'Living room with alcove units', layout: 'Alcoves', room: 'living',
    description: 'Cupboards with shelves above in the alcoves either side of a chimney breast',
  },
  {
    id: 'living-bookcases', name: 'Living room with a bookcase wall', layout: 'Bookcase wall', room: 'living',
    description: 'Bookcases along one wall with closed cupboards in the middle, and a seat to read in',
  },
  {
    id: 'living-display', name: 'Living room with display cabinets', layout: 'Sideboard and display', room: 'living',
    description: 'A sideboard between two glass display cabinets',
  },
  {
    id: 'living-tv-sideboard', name: 'Living room with a TV unit and sideboard', layout: 'TV unit and sideboard', room: 'living',
    description: 'A long TV unit with a sideboard beside it',
  },
  {
    id: 'living-window-seat', name: 'Living room with a window seat', layout: 'Window seat', room: 'living',
    description: 'A seat with drawers under the window and a bookcase either side',
  },
] as const satisfies readonly RoomListing[];
