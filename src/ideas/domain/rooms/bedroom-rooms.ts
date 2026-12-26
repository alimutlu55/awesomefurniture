import type { RoomListing } from './room-template';

/** Ready-made bedrooms, one for each way a bedroom is fitted: part of ROOM_TEMPLATES (room-templates.ts). The bed always
 * stands clear of every wardrobe door's swing, with room to walk past, and the door into the room clear of both. */
export const BEDROOM_ROOMS = [
  {
    id: 'bedroom-wardrobes', name: 'Bedroom with a wardrobe wall', layout: 'Wall to wall', room: 'bedroom',
    description: 'Fitted wardrobes wall to wall along the back wall, a double bed on the side wall',
  },
  {
    id: 'bedroom-corner', name: 'Bedroom with corner wardrobes', layout: 'Corner', room: 'bedroom',
    description: 'Wardrobes on two walls with the corner left open, a double bed on the third wall',
  },
  {
    id: 'bedroom-bed-wall', name: 'Bedroom with wardrobes round the bed', layout: 'Around the bed', room: 'bedroom',
    description: 'A wardrobe either side of the double bed',
  },
  {
    id: 'bedroom-alcoves', name: 'Bedroom with alcove wardrobes', layout: 'Alcoves', room: 'bedroom',
    description: 'A wardrobe in each alcove either side of the chimney breast, the bed on the side wall',
  },
  {
    id: 'bedroom-slope', name: 'Bedroom under a sloped ceiling', layout: 'Sloped ceiling', room: 'bedroom',
    description: 'Wardrobes along the back wall of an attic room, following the roof line down to the side wall',
  },
  {
    id: 'bedroom-dressing', name: 'Bedroom with a dressing table', layout: 'With a dressing table', room: 'bedroom',
    description: 'A dressing table with drawers between two wardrobes, the bed facing them',
  },
  {
    id: 'bedroom-window', name: 'Bedroom with wardrobes round a window', layout: 'Around a window', room: 'bedroom',
    description: 'Two wardrobes framing the window on the back wall, the bed on the side wall',
  },
] as const satisfies readonly RoomListing[];
