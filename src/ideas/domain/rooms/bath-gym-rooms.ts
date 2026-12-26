import type { RoomListing } from './room-template';

/** Ready-made bathrooms, spaces under the stairs and home gyms, one for each layout: part of ROOM_TEMPLATES
 * (room-templates.ts). A bathroom keeps 70 cm in front of the basin and 60 in front of the toilet, its door clear. */
export const BATH_GYM_ROOMS = [
  {
    id: 'bathroom', name: 'Bathroom with a vanity', layout: 'Vanity', room: 'bathroom',
    description: 'A vanity basin with a tall cabinet beside it and a wall-hung toilet',
  },
  {
    id: 'bathroom-floating', name: 'Bathroom with a floating basin', layout: 'Floating basin', room: 'bathroom',
    description: 'A wall-hung basin, a wall-hung toilet and a cupboard beside the basin',
  },
  {
    id: 'bathroom-double', name: 'Bathroom with a double vanity', layout: 'Double vanity', room: 'bathroom',
    description: 'A wide vanity with a slim tall cabinet each side, the toilet on the side wall',
  },
  {
    id: 'bathroom-side', name: 'Bathroom with the basin on the side wall', layout: 'Side wall', room: 'bathroom',
    description: 'The toilet beside tall storage on the back wall, the basin on another wall',
  },
  {
    id: 'bathroom-slim', name: 'Slim bathroom', layout: 'Slim', room: 'bathroom',
    description: 'A basin beside a slim tall cabinet and a wall-hung toilet, in a narrow room',
  },
  {
    id: 'bathroom-laundry', name: 'Bathroom with a laundry', layout: 'With laundry', room: 'bathroom',
    description: 'A basin, a wall-hung toilet, and the washer and dryer stacked beside a cleaning cupboard',
  },
  {
    id: 'under-stairs-room', name: 'Under the stairs: cupboards', layout: 'Cupboards', room: 'under-stairs',
    description: 'A cupboard shaped to the stairs, closed with doors, for coats and folded things',
  },
  {
    id: 'under-stairs-drawers-room', name: 'Under the stairs: drawers', layout: 'Drawers', room: 'under-stairs',
    description: 'Drawers and shelves shaped to the stairs, for small things and folded clothes',
  },
  {
    id: 'under-stairs-shoes-room', name: 'Under the stairs: shoes', layout: 'Shoes', room: 'under-stairs',
    description: 'Open shoe shelves shaped to the stairs',
  },
  {
    id: 'under-stairs-coats-room', name: 'Under the stairs: coats', layout: 'Coats', room: 'under-stairs',
    description: 'Coats hung where it is tall and shoes under the low end, open to the hall',
  },
  {
    id: 'under-stairs-desk-room', name: 'Under the stairs: desk nook', layout: 'Desk nook', room: 'under-stairs',
    description: 'A desk under the landing, clear of the door, drawers and shelves shaped to the stairs at the low end',
  },
  {
    id: 'gym-mirror-room', name: 'Home gym with a mirror wall', layout: 'Mirror wall', room: 'gym',
    description: 'A mirror wall between tall cupboards for mats and weights, a mat on the floor',
  },
  {
    id: 'gym-low-room', name: 'Home gym with low storage', layout: 'Low storage', room: 'gym',
    description: 'A low storage bench with open shelves for weights, a mat on the floor',
  },
  {
    id: 'gym-corner-room', name: 'Home gym with corner shelves', layout: 'Corner shelves', room: 'gym',
    description: 'Storage round the corner for weights and towels, a mat on the floor',
  },
  {
    id: 'gym-hidden-room', name: 'Home gym hidden in cupboards', layout: 'Hidden', room: 'gym',
    description: 'A wall of cupboards that closes over the kit, so the room can be used for other things',
  },
  {
    id: 'gym-lockers-room', name: 'Home gym with lockers', layout: 'Lockers', room: 'gym',
    description: 'Lockers, a bench and drawers for towels on the back wall',
  },
] as const satisfies readonly RoomListing[];
