import type { RoomTemplate } from './room-template';

/** Ready-made laundries and garages, one for each layout: part of ROOM_TEMPLATES (room-templates.ts). Each keeps its
 * doors clear and a metre in front of the machines to load them; a garage keeps the car's space clear. */
export const UTILITY_ROOMS = [
  {
    id: 'laundry-room', name: 'Laundry room', layout: 'Stacked', room: 'laundry',
    description: 'The washer and dryer stacked in a tower, a laundry sink, baskets and a cleaning cupboard, in a 2.8 × 2 m room',
    spec: {
      specVersion: 1, name: 'Laundry room',
      room: { width: 280, depth: 200, openings: [{ wall: 3, kind: 'door', from: 180 }], paint: [{ color: '#eceeec' }] },
      sets: [{ set: 'laundry-wall', against: 1, from: 0, fill: true }],
    },
  },
  {
    id: 'laundry-side-room', name: 'Side-by-side laundry', layout: 'Side by side', room: 'laundry',
    description: 'The washer and dryer side by side under a worktop, baskets and a cleaning cupboard, cupboards over them',
    spec: {
      specVersion: 1, name: 'Side-by-side laundry',
      room: { width: 300, depth: 220, openings: [{ wall: 3, kind: 'door', from: 200 }, { wall: 2, kind: 'window', width: 80 }], paint: [{ color: '#edeeea' }] },
      sets: [{ set: 'laundry-side', against: 1, from: 0, lengths: [270] }],
    },
  },
  {
    id: 'laundry-l-room', name: 'L-shaped laundry', layout: 'L-shaped', room: 'laundry',
    description: 'Washer, dryer, a sink and baskets on the back wall, the tower and a cleaning cupboard on the side wall',
    spec: {
      specVersion: 1, name: 'L-shaped laundry',
      room: { width: 320, depth: 260, openings: [{ wall: 2, kind: 'door', from: 150 }, { wall: 1, kind: 'window', from: 170, width: 80 }], paint: [{ color: '#eef0ec' }] },
      sets: [{ set: 'laundry-l', against: 1, from: 0, lengths: [320] }],
    },
  },
  {
    id: 'laundry-cupboard-room', name: 'Laundry cupboard', layout: 'Cupboard', room: 'laundry',
    description: 'The washer and dryer stacked beside a cleaning cupboard, in a 1.6 m cupboard off the hall',
    spec: {
      specVersion: 1, name: 'Laundry cupboard',
      room: { width: 160, depth: 130, openings: [{ wall: 3, kind: 'archway', width: 140 }], paint: [{ color: '#eceeec' }] },
      sets: [{ set: 'laundry-cupboard', against: 1, from: 20 }],
    },
  },
  {
    id: 'laundry-mudroom-room', name: 'Laundry with coats', layout: 'With coats', room: 'laundry',
    description: 'Washer, dryer and a sink under a worktop beside a coat cupboard, hooks by the back door',
    spec: {
      specVersion: 1, name: 'Laundry with coats',
      room: { width: 360, depth: 240, openings: [{ wall: 3, kind: 'door', from: 260 }, { wall: 4, kind: 'door', from: 120 }], paint: [{ color: '#e9ebe6' }],
        fixtures: [{ kind: 'coat-hooks', wall: 2, at: 140 }] },
      sets: [{ set: 'laundry-mudroom', against: 1, from: 0, lengths: [320] }],
    },
  },
  {
    id: 'garage', name: 'Garage workshop', layout: 'Workbench', room: 'garage',
    description: 'Tall cupboards and a workbench on the back wall, lockers on the side, room for one car',
    spec: {
      specVersion: 1, name: 'Garage workshop',
      room: { width: 520, depth: 560, openings: [{ wall: 3, kind: 'door', width: 240 }, { wall: 2, kind: 'door', from: 400 }], paint: [{ color: '#dcdcd8' }] },
      sets: [{ set: 'garage-workbench', against: 1, from: 0 }, { set: 'garage-lockers', against: 4, from: 0 }],
    },
  },
  {
    id: 'garage-tall-room', name: 'Garage with a tall cupboard wall', layout: 'Tall wall', room: 'garage',
    description: 'Four tall cupboards across the back wall of a one-car garage',
    spec: {
      specVersion: 1, name: 'Garage with a tall cupboard wall',
      room: { width: 340, depth: 560, openings: [{ wall: 3, kind: 'door', width: 240 }, { wall: 2, kind: 'door', from: 420 }], paint: [{ color: '#dcdcd8' }] },
      sets: [{ set: 'garage-tall', against: 1, from: 20, lengths: [300] }],
    },
  },
  {
    id: 'garage-high-room', name: 'Garage with high cupboards', layout: 'High cupboards', room: 'garage',
    description: 'Cupboards hung high on the back wall, over the bonnet of the car',
    spec: {
      specVersion: 1, name: 'Garage with high cupboards',
      room: { width: 340, depth: 560, openings: [{ wall: 3, kind: 'door', width: 240 }, { wall: 2, kind: 'door', from: 420 }], paint: [{ color: '#dcdcd8' }] },
      sets: [{ set: 'garage-high', against: 1, from: 50 }],
    },
  },
  {
    id: 'garage-drop-room', name: 'Garage with a drop zone', layout: 'Drop zone', room: 'garage',
    description: 'Lockers, a bench and a tall cupboard by the door into the house',
    spec: {
      specVersion: 1, name: 'Garage with a drop zone',
      room: { width: 340, depth: 560, openings: [{ wall: 3, kind: 'door', width: 240 }, { wall: 2, kind: 'door', from: 40 }], paint: [{ color: '#dcdcd8' }],
        fixtures: [{ kind: 'coat-hooks', wall: 4, at: 300 }] },
      sets: [{ set: 'garage-drop', against: 1, from: 20, lengths: [280] }],
    },
  },
  {
    id: 'garage-sports-room', name: 'Garage with a sports wall', layout: 'Sports wall', room: 'garage',
    description: 'Open shelves for boxes, balls and boots between two tall cupboards on the back wall',
    spec: {
      specVersion: 1, name: 'Garage with a sports wall',
      room: { width: 340, depth: 560, openings: [{ wall: 3, kind: 'door', width: 240 }, { wall: 2, kind: 'door', from: 420 }], paint: [{ color: '#dcdcd8' }] },
      sets: [{ set: 'garage-sports', against: 1, from: 20, lengths: [300] }],
    },
  },
] as const satisfies readonly RoomTemplate[];
