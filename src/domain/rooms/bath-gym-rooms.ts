import type { RoomTemplate } from './room-template';

const TOILET = { kind: 'toilet', setup: 'wall-hung' } as const;
const STAIRS = { template: 'under-stairs', height: 240 } as const;
const MAT = { kind: 'rug', finish: { fabric: 'charcoal' } } as const;

/** Ready-made bathrooms, spaces under the stairs and home gyms, one for each layout: part of ROOM_TEMPLATES
 * (room-templates.ts). A bathroom keeps 70 cm in front of the basin and 60 in front of the toilet, its door clear. */
export const BATH_GYM_ROOMS = [
  {
    id: 'bathroom', name: 'Bathroom with a vanity', layout: 'Vanity', room: 'bathroom',
    description: 'A vanity basin with a mirror cabinet over it, a tall cabinet beside it and a wall-hung toilet',
    spec: {
      specVersion: 1, name: 'Bathroom with a vanity',
      room: { width: 260, depth: 240, openings: [{ wall: 3, kind: 'door', from: 170 }, { wall: 2, kind: 'window', width: 80 }], paint: [{ color: '#eef0f0' }],
        fixtures: [{ kind: 'basin', wall: 1, at: 90, type: 'vanity', width: 60, finish: { front: 'oak' } }, { ...TOILET, wall: 4, at: 60 }] },
      sets: [{ set: 'bathroom-storage', against: 1, from: 10 }],
    },
  },
  {
    id: 'bathroom-floating', name: 'Bathroom with a floating basin', layout: 'Floating basin', room: 'bathroom',
    description: 'A wall-hung basin under a mirror cabinet, a wall cupboard over the toilet beside it',
    spec: {
      specVersion: 1, name: 'Bathroom with a floating basin',
      room: { width: 260, depth: 240, openings: [{ wall: 3, kind: 'door', from: 170 }], paint: [{ color: '#edf0ef' }],
        fixtures: [{ kind: 'basin', wall: 1, at: 60, type: 'wall-hung' }, { ...TOILET, wall: 1, at: 160 }] },
      sets: [{ set: 'bathroom-over-toilet', against: 1, from: 20, lengths: [180] }],
    },
  },
  {
    id: 'bathroom-double', name: 'Bathroom with a double vanity', layout: 'Double vanity', room: 'bathroom',
    description: 'Two basins on one vanity under a wide mirror, a slim tall cabinet each side, the toilet on the side wall',
    spec: {
      specVersion: 1, name: 'Bathroom with a double vanity',
      room: { width: 300, depth: 260, openings: [{ wall: 3, kind: 'door', from: 220 }], paint: [{ color: '#eff0ee' }],
        fixtures: [{ kind: 'basin', wall: 1, at: 150, type: 'countertop', width: 140, finish: { front: 'walnut' } },
          { kind: 'mirror', wall: 1, at: 150, width: 130, height: 200 }, { ...TOILET, wall: 2, at: 160 }] },
      sets: [{ set: 'bathroom-towers', against: 1, from: 40, lengths: [220] }],
    },
  },
  {
    id: 'bathroom-side', name: 'Bathroom with the basin on the side wall', layout: 'Side wall', room: 'bathroom',
    description: 'The toilet between two slim tall cabinets on the back wall, the vanity and its mirror on the side wall',
    spec: {
      specVersion: 1, name: 'Bathroom with the basin on the side wall',
      room: { width: 260, depth: 260, openings: [{ wall: 3, kind: 'door', from: 60 }], paint: [{ color: '#ecefef' }],
        fixtures: [{ kind: 'toilet', setup: 'wall-hung-in-wall', wall: 1, at: 140 }, { kind: 'basin', wall: 4, at: 150, type: 'vanity', width: 70, finish: { front: 'sage' } },
          { kind: 'mirror', wall: 4, at: 150, width: 60 }] },
      sets: [{ set: 'bathroom-towers', against: 1, from: 60, lengths: [160] }],
    },
  },
  {
    id: 'bathroom-slim', name: 'Slim bathroom', layout: 'Slim', room: 'bathroom',
    description: 'A pedestal basin under a mirror cabinet, a slim tall cabinet and a wall-hung toilet on one wall of a narrow room',
    spec: {
      specVersion: 1, name: 'Slim bathroom',
      room: { width: 280, depth: 170, openings: [{ wall: 3, kind: 'door', from: 170 }], paint: [{ color: '#eef0ef' }],
        fixtures: [{ kind: 'basin', wall: 1, at: 100, type: 'pedestal' }, { ...TOILET, wall: 1, at: 190 }] },
      sets: [{ set: 'bathroom-storage', against: 1, from: 20 }],
    },
  },
  {
    id: 'bathroom-laundry', name: 'Bathroom with a laundry', layout: 'With laundry', room: 'bathroom',
    description: 'A vanity basin and the toilet on one wall, the washer and dryer tower and a cleaning cupboard on the other',
    spec: {
      specVersion: 1, name: 'Bathroom with a laundry',
      room: { width: 300, depth: 260, openings: [{ wall: 3, kind: 'door', from: 220 }], paint: [{ color: '#edefee' }],
        fixtures: [{ kind: 'basin', wall: 1, at: 70, type: 'vanity', finish: { front: 'oak' } }, { kind: 'mirror', wall: 1, at: 70 }, { ...TOILET, wall: 1, at: 170 }] },
      sets: [{ set: 'laundry-cupboard', against: 2, from: 20 }],
    },
  },
  {
    id: 'under-stairs-room', name: 'Under the stairs: cupboards', layout: 'Cupboards', room: 'under-stairs',
    description: 'A cupboard shaped to the stairs, closed with doors, for coats, shoes and folded things',
    spec: { specVersion: 1, name: 'Under the stairs: cupboards', room: STAIRS, sets: [{ set: 'under-stairs', against: 1, from: 0 }] },
  },
  {
    id: 'under-stairs-drawers-room', name: 'Under the stairs: drawers', layout: 'Drawers', room: 'under-stairs',
    description: 'Drawers and shelves shaped to the stairs, for small things and folded clothes',
    spec: { specVersion: 1, name: 'Under the stairs: drawers', room: STAIRS, sets: [{ set: 'under-stairs-drawers', against: 1, from: 0 }] },
  },
  {
    id: 'under-stairs-shoes-room', name: 'Under the stairs: shoes', layout: 'Shoes', room: 'under-stairs',
    description: 'Open shoe shelves shaped to the stairs',
    spec: { specVersion: 1, name: 'Under the stairs: shoes', room: STAIRS, sets: [{ set: 'under-stairs-shoes', against: 1, from: 0 }] },
  },
  {
    id: 'under-stairs-coats-room', name: 'Under the stairs: coats', layout: 'Coats', room: 'under-stairs',
    description: 'Coats hung where it is tall and shoes under the low end, open to the hall',
    spec: { specVersion: 1, name: 'Under the stairs: coats', room: STAIRS, sets: [{ set: 'under-stairs-coats', against: 1, from: 0 }] },
  },
  {
    id: 'under-stairs-desk-room', name: 'Under the stairs: desk nook', layout: 'Desk nook', room: 'under-stairs',
    description: 'A desk with drawers under the landing, clear of the door, drawers and shelves shaped to the stairs at the low end',
    spec: { specVersion: 1, name: 'Under the stairs: desk nook', room: STAIRS, sets: [{ set: 'under-stairs-desk', against: 1, from: 0 }] },
  },
  {
    id: 'gym-mirror-room', name: 'Home gym with a mirror wall', layout: 'Mirror wall', room: 'gym',
    description: 'A wall mirror between two tall cupboards for mats and weights, an exercise mat on the floor',
    spec: {
      specVersion: 1, name: 'Home gym with a mirror wall',
      room: { width: 360, depth: 340, openings: [{ wall: 3, kind: 'door', from: 250 }, { wall: 2, kind: 'window', width: 140 }], paint: [{ color: '#e4e6e4' }],
        furnishings: [MAT], fixtures: [{ kind: 'mirror', type: 'wall', wall: 1, at: 180, width: 180, height: 210 }] },
      sets: [{ set: 'gym-mirror-wall', against: 1, from: 0, fill: true }],
    },
  },
  {
    id: 'gym-low-room', name: 'Home gym with low storage', layout: 'Low storage', room: 'gym',
    description: 'A storage bench and open shelves for weights under a wall mirror, an exercise mat on the floor',
    spec: {
      specVersion: 1, name: 'Home gym with low storage',
      room: { width: 360, depth: 320, openings: [{ wall: 3, kind: 'door', from: 250 }, { wall: 4, kind: 'window', width: 120 }], paint: [{ color: '#e6e6e2' }],
        furnishings: [MAT], fixtures: [{ kind: 'mirror', type: 'wall', wall: 2, at: 160, width: 160, height: 210 }] },
      sets: [{ set: 'gym-low', against: 1, from: 30, lengths: [300] }],
    },
  },
  {
    id: 'gym-corner-room', name: 'Home gym with corner shelves', layout: 'Corner shelves', room: 'gym',
    description: 'Open shelves round the corner for weights and towels, a wall mirror opposite, an exercise mat',
    spec: {
      specVersion: 1, name: 'Home gym with corner shelves',
      room: { width: 360, depth: 320, openings: [{ wall: 3, kind: 'door', from: 250 }, { wall: 3, kind: 'window', from: 40, width: 120 }], paint: [{ color: '#e3e5e3' }],
        furnishings: [MAT], fixtures: [{ kind: 'mirror', type: 'wall', wall: 2, at: 160, width: 160, height: 210 }] },
      sets: [{ set: 'gym-corner', against: 1, from: 0, lengths: [200, 100] }],
    },
  },
  {
    id: 'gym-hidden-room', name: 'Home gym hidden in cupboards', layout: 'Hidden', room: 'gym',
    description: 'A wall of cupboards that closes over the kit, so the room can be used for other things',
    spec: {
      specVersion: 1, name: 'Home gym hidden in cupboards',
      room: { width: 360, depth: 320, openings: [{ wall: 3, kind: 'door', from: 250 }, { wall: 2, kind: 'window', width: 140 }], paint: [{ color: '#e8e8e4' }],
        furnishings: [MAT], fixtures: [{ kind: 'mirror', type: 'full-length', wall: 4, at: 160 }] },
      sets: [{ set: 'gym-hidden', against: 1, from: 30 }],
    },
  },
  {
    id: 'gym-lockers-room', name: 'Home gym with lockers', layout: 'Lockers', room: 'gym',
    description: 'Lockers, a bench and a chest of drawers for towels on the back wall, a wall mirror on the side',
    spec: {
      specVersion: 1, name: 'Home gym with lockers',
      room: { width: 360, depth: 320, openings: [{ wall: 3, kind: 'door', from: 250 }, { wall: 4, kind: 'window', width: 120 }], paint: [{ color: '#e5e6e3' }],
        furnishings: [MAT], fixtures: [{ kind: 'mirror', type: 'wall', wall: 2, at: 160, width: 160, height: 210 }] },
      sets: [{ set: 'gym-lockers', against: 1, from: 20, lengths: [320] }],
    },
  },
] as const satisfies readonly RoomTemplate[];
