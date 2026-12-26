import type { RoomListing } from './room-template';

/** Ready-made laundries and garages, one for each layout: part of ROOM_TEMPLATES (room-templates.ts). Each keeps its
 * doors clear and a metre in front of the machines to load them; a garage keeps the car's space clear. */
export const UTILITY_ROOMS = [
  {
    id: 'laundry-room', name: 'Laundry room', layout: 'Stacked', room: 'laundry',
    description: 'The washer and dryer stacked in a tower, a laundry sink, baskets and a cleaning cupboard',
  },
  {
    id: 'laundry-side-room', name: 'Side-by-side laundry', layout: 'Side by side', room: 'laundry',
    description: 'The washer and dryer side by side under a worktop, baskets and a cleaning cupboard, cupboards over them',
  },
  {
    id: 'laundry-l-room', name: 'L-shaped laundry', layout: 'L-shaped', room: 'laundry',
    description: 'Washer, dryer, a sink, baskets and a cleaning cupboard on two walls',
  },
  {
    id: 'laundry-cupboard-room', name: 'Laundry cupboard', layout: 'Cupboard', room: 'laundry',
    description: 'The washer and dryer stacked beside a cleaning cupboard, in a recess off the hall',
  },
  {
    id: 'laundry-mudroom-room', name: 'Laundry with coats', layout: 'With coats', room: 'laundry',
    description: 'Washer and dryer under a worktop beside a coat cupboard',
  },
  {
    id: 'garage', name: 'Garage workshop', layout: 'Workbench', room: 'garage',
    description: 'Tall cupboards and a workbench on the back wall',
  },
  {
    id: 'garage-tall-room', name: 'Garage with a tall cupboard wall', layout: 'Tall wall', room: 'garage',
    description: 'Four tall cupboards across the back wall',
  },
  {
    id: 'garage-high-room', name: 'Garage with high cupboards', layout: 'High cupboards', room: 'garage',
    description: 'Cupboards hung high on the back wall, over the bonnet of the car',
  },
  {
    id: 'garage-drop-room', name: 'Garage with a drop zone', layout: 'Drop zone', room: 'garage',
    description: 'Lockers, a bench and a tall cupboard for what comes off on the way into the house',
  },
  {
    id: 'garage-sports-room', name: 'Garage with a sports wall', layout: 'Sports wall', room: 'garage',
    description: 'Open shelves for boxes, balls and boots between two tall cupboards on the back wall',
  },
] as const satisfies readonly RoomListing[];
