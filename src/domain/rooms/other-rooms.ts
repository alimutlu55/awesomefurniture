import type { RoomTemplate } from './room-template';

export const OTHER_ROOMS = [
  {
    id: 'laundry-room', name: 'Laundry room', description: 'A washer and dryer tower, a laundry sink, baskets and a cleaning cupboard on one wall',
    room: 'laundry', layout: 'Stacked',
    spec: {
      specVersion: 1, name: 'Laundry room',
      room: { width: 280, depth: 200, openings: [{ wall: 3, kind: 'door', from: 180 }], paint: [{ color: '#eceeec' }] },
      sets: [{ set: 'laundry-wall', against: 1, from: 0, fill: true }],
    },
  },
  {
    id: 'dining-bar', name: 'Dining room with a bar', description: 'A home bar on one wall and a sideboard with a drinks cabinet on another',
    room: 'dining', layout: 'Bar wall',
    spec: {
      specVersion: 1, name: 'Dining room with a bar',
      room: { width: 420, depth: 380, openings: [{ wall: 3, kind: 'door', from: 300 }, { wall: 4, kind: 'window', width: 140 }], paint: [{ color: '#e7e0d6' }],
        furnishings: [{ kind: 'rug', type: 'large' }] },
      sets: [{ set: 'home-bar', against: 1, from: 30 }, { set: 'dining-drinks', against: 2, from: 40 }],
    },
  },
  {
    id: 'bathroom', name: 'Bathroom', description: 'A vanity basin with a mirror cabinet over it, a tall cabinet and a toilet',
    room: 'bathroom', layout: 'Vanity',
    spec: {
      specVersion: 1, name: 'Bathroom',
      room: { width: 260, depth: 220, openings: [{ wall: 3, kind: 'door', from: 150 }, { wall: 2, kind: 'window', width: 80 }], paint: [{ color: '#eef0f0' }],
        fixtures: [{ kind: 'basin', wall: 1, at: 90, type: 'vanity' }, { kind: 'toilet', wall: 4, at: 60 }] },
      sets: [{ set: 'bathroom-storage', against: 1, from: 10 }],
    },
  },
  {
    id: 'under-stairs-room', name: 'Under the stairs', description: 'A cupboard shaped to the stairs over it, in the space under a staircase',
    room: 'under-stairs', layout: 'Cupboards',
    spec: {
      specVersion: 1, name: 'Under the stairs',
      room: { template: 'under-stairs', height: 240 },
      sets: [{ set: 'under-stairs', against: 1, from: 0 }],
    },
  },
  {
    id: 'garage', name: 'Garage', description: 'Tall cupboards and a workbench on the back wall, lockers on the side',
    room: 'garage', layout: 'Workbench',
    spec: {
      specVersion: 1, name: 'Garage',
      room: { width: 520, depth: 560, openings: [{ wall: 3, kind: 'door', width: 240 }, { wall: 2, kind: 'door', from: 400 }], paint: [{ color: '#dcdcd8' }] },
      sets: [{ set: 'garage-workbench', against: 1, from: 0 }, { set: 'garage-lockers', against: 4, from: 0 }],
    },
  },
] as const satisfies readonly RoomTemplate[];
