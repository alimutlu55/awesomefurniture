import type { RoomListing } from './room-template';

/** Ready-made dining rooms, one for each way the bar or the storage is fitted: part of ROOM_TEMPLATES (room-templates.ts).
 * The table stands with room to pull its chairs out and to walk past the furniture, clear of every door and drawer. */
export const DINING_ROOMS = [
  {
    id: 'dining-bar', name: 'Dining room with a bar', layout: 'Bar wall', room: 'dining',
    description: 'A home bar on the back wall, with cupboards over the counter',
  },
  {
    id: 'dining-sideboard', name: 'Dining room with a sideboard', layout: 'Sideboard', room: 'dining',
    description: 'A long sideboard for tableware along the back wall',
  },
  {
    id: 'dining-alcove-bar', name: 'Dining room with an alcove bar', layout: 'Alcove bar', room: 'dining',
    description: 'A bar with drawers in the alcove beside the chimney breast',
  },
  {
    id: 'dining-coffee', name: 'Dining room with a coffee station', layout: 'Coffee station', room: 'dining',
    description: 'A pantry and drawers with wall storage over them, for coffee and cups',
  },
  {
    id: 'dining-drinks-wall', name: 'Dining room with a drinks wall', layout: 'Drinks wall', room: 'dining',
    description: 'A drinks cabinet between two glass display cabinets',
  },
  {
    id: 'dining-corner-bar', name: 'Dining room with a corner bar', layout: 'Corner bar', room: 'dining',
    description: 'A bar with a sink and an under-counter fridge, its worktop running on round the corner',
  },
] as const satisfies readonly RoomListing[];
