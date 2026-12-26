import type { RoomListing } from './room-template';

/** Ready-made walk-in wardrobes, one for each layout: part of ROOM_TEMPLATES (room-templates.ts). Each
 * keeps an aisle of a metre or more to dress in, and its door clear of every unit. */
export const WALK_IN_ROOMS = [
  {
    id: 'walk-in-one-wall', name: 'One-wall walk-in', layout: 'One wall', room: 'dressing',
    description: 'Long hanging, drawers, double hanging and shoes along one wall',
  },
  {
    id: 'walk-in-l-room', name: 'L-shaped walk-in', layout: 'L-shaped', room: 'dressing',
    description: 'Open units on two walls, the corner left open to reach both',
  },
  {
    id: 'walk-in-u', name: 'U-shaped walk-in', layout: 'U-shaped', room: 'dressing',
    description: 'Open hanging, drawers and shoe units on three walls',
  },
  {
    id: 'walk-in-galley-room', name: 'Galley walk-in', layout: 'Galley', room: 'dressing',
    description: 'Two facing runs of storage with an aisle to dress in between them',
  },
  {
    id: 'walk-in-dressing-room', name: 'Walk-in with a dressing table', layout: 'With a dressing table', room: 'dressing',
    description: 'Open units and a dressing table on two walls',
  },
  {
    id: 'walk-in-slope-room', name: 'Walk-in under a sloped ceiling', layout: 'Sloped ceiling', room: 'dressing',
    description: 'Open wardrobes in an attic room, their tops following the roof line',
  },
] as const satisfies readonly RoomListing[];
