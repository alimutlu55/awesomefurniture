import type { RoomTemplate } from './room-template';

/** Ready-made kitchens, one for each kitchen set's layout: part of ROOM_TEMPLATES (room-templates.ts). Each room is sized
 * for its set, the sink under the window where the layout has one, and the door clear of every unit and its fronts. */
export const KITCHEN_ROOMS = [
  {
    id: 'kitchen-one-wall', name: 'One-wall kitchen', layout: 'One wall', room: 'kitchen',
    description: 'A tall fridge, the sink and the hob along one 3.6 m wall, wall cupboards and a hood above',
    spec: {
      specVersion: 1, name: 'One-wall kitchen',
      room: { width: 360, depth: 300, openings: [{ wall: 3, kind: 'door', from: 220 }, { wall: 2, kind: 'window', width: 100 }], paint: [{ color: '#efebe3' }] },
      sets: [{ set: 'kitchen-straight', against: 1, from: 0, fill: true }],
    },
  },
  {
    id: 'kitchen-tall-units', name: 'One-wall kitchen with tall units', layout: 'One wall, tall units', room: 'kitchen',
    description: 'A fridge and an oven tower at one end of a 4.2 m wall, the sink and the hob along the worktop',
    spec: {
      specVersion: 1, name: 'One-wall kitchen with tall units',
      room: { width: 420, depth: 300, openings: [{ wall: 3, kind: 'door', from: 300 }, { wall: 2, kind: 'window', width: 100 }], paint: [{ color: '#eceae4' }] },
      sets: [{ set: 'kitchen-straight-tall', against: 1, from: 0, fill: true }],
    },
  },
  {
    id: 'kitchen-compact-room', name: 'Compact kitchen', layout: 'Compact', room: 'kitchen',
    description: 'An under-counter fridge, a sink, an oven and a hob on a 2.6 m wall, for a flat or a studio',
    spec: {
      specVersion: 1, name: 'Compact kitchen',
      room: { width: 260, depth: 240, openings: [{ wall: 3, kind: 'archway', width: 120 }], paint: [{ color: '#f0ede6' }] },
      sets: [{ set: 'kitchen-compact', against: 1, from: 0, fill: true }],
    },
  },
  {
    id: 'kitchen-corner', name: 'L-shaped kitchen', layout: 'L-shaped', room: 'kitchen',
    description: 'The sink under the window, the hob and the fridge round the corner, in a 3.6 × 3.2 m room',
    spec: {
      specVersion: 1, name: 'L-shaped kitchen',
      room: { width: 360, depth: 320, openings: [{ wall: 1, kind: 'window', from: 150, width: 100 }, { wall: 3, kind: 'door', from: 40 }], paint: [{ color: '#efebe3' }] },
      sets: [{ set: 'kitchen-l', against: 1, from: 0, lengths: [360, 240] }],
    },
  },
  {
    id: 'kitchen-corner-tall', name: 'L-shaped kitchen with a tall wall', layout: 'L-shaped, tall wall', room: 'kitchen',
    description: 'A fridge, an oven tower and a pantry by the sink, the hob round the corner, in a 4.6 × 3.2 m room',
    spec: {
      specVersion: 1, name: 'L-shaped kitchen with a tall wall',
      room: { width: 460, depth: 320, openings: [{ wall: 3, kind: 'door', from: 40 }, { wall: 4, kind: 'window', width: 100 }], paint: [{ color: '#ebe8e1' }] },
      sets: [{ set: 'kitchen-l-tall', against: 1, from: 0, lengths: [460, 200] }],
    },
  },
  {
    id: 'kitchen-u-room', name: 'U-shaped kitchen', layout: 'U-shaped', room: 'kitchen',
    description: 'Worktop on three walls of a 4 × 3.2 m kitchen, the sink under the window between the hob and the fridge',
    spec: {
      specVersion: 1, name: 'U-shaped kitchen',
      room: { width: 400, depth: 320, openings: [{ wall: 1, kind: 'window', from: 150, width: 100 }, { wall: 3, kind: 'door' }], paint: [{ color: '#eeebe4' }] },
      sets: [{ set: 'kitchen-u', against: 1, from: 0, lengths: [400, 180, 120] }],
    },
  },
  {
    id: 'kitchen-galley-room', name: 'Galley kitchen', layout: 'Galley', room: 'kitchen',
    description: 'Two facing runs in a 3 × 2.4 m kitchen with a 1.2 m aisle, a door at one end and a window at the other',
    spec: {
      specVersion: 1, name: 'Galley kitchen',
      room: { width: 300, depth: 240, openings: [{ wall: 4, kind: 'door' }, { wall: 2, kind: 'window', width: 100 }], paint: [{ color: '#eef0ea' }] },
      sets: [{ set: 'kitchen-galley', against: 1, from: 0, lengths: [300, 300] }],
    },
  },
  {
    id: 'kitchen-tall-wall', name: 'Kitchen tall wall with pantry', layout: 'Tall wall', room: 'kitchen',
    description: 'A fridge, a pantry, an oven tower and a tall cupboard with a breakfast niche, on a 3.6 m wall',
    spec: {
      specVersion: 1, name: 'Kitchen tall wall with pantry',
      room: { width: 360, depth: 300, openings: [{ wall: 3, kind: 'door', from: 240 }], paint: [{ color: '#ece9e2' }] },
      sets: [{ set: 'pantry-wall', against: 1, from: 30, lengths: [300] }],
    },
  },
  {
    id: 'kitchen-island-room', name: 'Kitchen with island', layout: 'Island', room: 'kitchen',
    description: 'Tall units and the hob on the back wall, an island with the sink, in a 4.4 × 4.2 m room',
    spec: {
      specVersion: 1, name: 'Kitchen with island',
      room: { width: 440, depth: 420, openings: [{ wall: 3, kind: 'door', from: 320 }, { wall: 2, kind: 'window', from: 120, width: 140 }],
        paint: [{ color: '#f1ede6' }] },
      sets: [{ set: 'kitchen-island', against: 1, from: 30, lengths: [380, null] }],
    },
  },
  {
    id: 'kitchen-peninsula-room', name: 'Kitchen with a peninsula', layout: 'Peninsula', room: 'kitchen',
    description: 'The hob and the sink along a 4.6 m wall, a peninsula out from the corner, in a 4.6 × 3.6 m room',
    spec: {
      specVersion: 1, name: 'Kitchen with a peninsula',
      room: { width: 460, depth: 360, openings: [{ wall: 1, kind: 'window', from: 210, width: 100 }, { wall: 3, kind: 'door', from: 60 }],
        paint: [{ color: '#efece5' }] },
      sets: [{ set: 'kitchen-peninsula', against: 1, from: 0, fill: true }],
    },
  },
] as const satisfies readonly RoomTemplate[];
