import type { RoomListing } from './room-template';

/** Ready-made kitchens, one for each layout: part of ROOM_TEMPLATES (room-templates.ts). Each has
 * the sink under the window where the layout has one, and the door clear of every unit and its fronts. */
export const KITCHEN_ROOMS = [
  {
    id: 'kitchen-one-wall', name: 'One-wall kitchen', layout: 'One wall', room: 'kitchen',
    description: 'A tall fridge, the sink and the hob along one wall, wall cupboards and a hood above',
  },
  {
    id: 'kitchen-tall-units', name: 'One-wall kitchen with tall units', layout: 'One wall, tall units', room: 'kitchen',
    description: 'A fridge and an oven tower at one end of the wall, the sink and the hob along the worktop',
  },
  {
    id: 'kitchen-compact-room', name: 'Compact kitchen', layout: 'Compact', room: 'kitchen',
    description: 'An under-counter fridge, a sink, an oven and a hob on one short wall, for a flat or a studio',
  },
  {
    id: 'kitchen-corner', name: 'L-shaped kitchen', layout: 'L-shaped', room: 'kitchen',
    description: 'The sink under the window, the hob and the fridge round the corner',
  },
  {
    id: 'kitchen-corner-tall', name: 'L-shaped kitchen with a tall wall', layout: 'L-shaped, tall wall', room: 'kitchen',
    description: 'A fridge, an oven tower and a pantry on the long wall, the sink and the hob round the corner from each other',
  },
  {
    id: 'kitchen-u-room', name: 'U-shaped kitchen', layout: 'U-shaped', room: 'kitchen',
    description: 'Worktop on three walls, the sink under the window between the hob and the fridge',
  },
  {
    id: 'kitchen-galley-room', name: 'Galley kitchen', layout: 'Galley', room: 'kitchen',
    description: 'Two facing runs with an aisle to work in between them',
  },
  {
    id: 'kitchen-tall-wall', name: 'Kitchen tall wall with pantry', layout: 'Tall wall', room: 'kitchen',
    description: 'A fridge, a pantry, an oven tower and a tall cupboard on one wall, with a breakfast niche',
  },
  {
    id: 'kitchen-island-room', name: 'Kitchen with island', layout: 'Island', room: 'kitchen',
    description: 'Tall units and the hob on the back wall, an island with the sink',
  },
  {
    id: 'kitchen-peninsula-room', name: 'Kitchen with a peninsula', layout: 'Peninsula', room: 'kitchen',
    description: 'The hob and the sink along one wall, a peninsula out from the corner',
  },
] as const satisfies readonly RoomListing[];
