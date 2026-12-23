import type { RoomTemplate } from './room-template';

/** Ready-made entrance halls, one for each hallway set's layout: part of ROOM_TEMPLATES (room-templates.ts). The front
 * door and the door into the house stay clear, and the hall keeps a metre to walk through in front of the storage. */
export const HALLWAY_ROOMS = [
  {
    id: 'entrance-hall', name: 'Entrance hall with a bench', layout: 'Bench between cupboards', room: 'hallway',
    description: 'A storage bench between two tall cupboards',
    spec: {
      specVersion: 1,
      room: { width: 320, depth: 220, openings: [{ wall: 3, kind: 'door', from: 200 }, { wall: 4, kind: 'door' }], paint: [{ color: '#ebe7df' }],
        furnishings: [{ kind: 'rug', type: 'small' }], fixtures: [{ kind: 'coat-hooks', wall: 1, at: 140, width: 80 }] },
      sets: [{ set: 'hallway-bench', against: 1, from: 20 }],
    },
  },
  {
    id: 'entrance-coats-shoes', name: 'Entrance hall with coats and shoes', layout: 'Coats and shoes', room: 'hallway',
    description: 'A coat cupboard beside a shoe cabinet',
    spec: {
      specVersion: 1,
      room: { width: 320, depth: 200, openings: [{ wall: 3, kind: 'door', from: 40 }, { wall: 2, kind: 'door' }], paint: [{ color: '#e9e6df' }],
        fixtures: [{ kind: 'coat-hooks', wall: 1, at: 270 }] },
      sets: [{ set: 'hallway-coats-shoes', against: 1, from: 20, lengths: [200] }],
    },
  },
  {
    id: 'entrance-slim', name: 'Slim entrance hall', layout: 'Slim wall', room: 'hallway',
    description: 'Shallow cabinets along a narrow hall, leaving a metre or more to walk through',
    spec: {
      specVersion: 1,
      room: { width: 340, depth: 160, openings: [{ wall: 4, kind: 'door' }, { wall: 2, kind: 'door' }], paint: [{ color: '#ecebe5' }],
        fixtures: [{ kind: 'mirror', type: 'full-length', wall: 3, at: 170 }] },
      sets: [{ set: 'hallway-slim', against: 1, from: 80, lengths: [180] }],
    },
  },
  {
    id: 'entrance-lockers', name: 'Entrance hall with lockers', layout: 'Lockers', room: 'hallway',
    description: 'Lockers for coats and bags, one for each of the family',
    spec: {
      specVersion: 1,
      room: { width: 300, depth: 220, openings: [{ wall: 3, kind: 'door', from: 40 }, { wall: 4, kind: 'door' }], paint: [{ color: '#e8e5de' }],
        fixtures: [{ kind: 'mirror', type: 'full-length', wall: 2, at: 110 }] },
      sets: [{ set: 'hallway-lockers', against: 1, from: 40, lengths: [220] }],
    },
  },
  {
    id: 'entrance-drop-zone', name: 'Entrance hall with a drop zone', layout: 'Drop zone', room: 'hallway',
    description: 'A low cabinet for keys and post with a tall cupboard beside it',
    spec: {
      specVersion: 1,
      room: { width: 340, depth: 220, openings: [{ wall: 3, kind: 'door', from: 40 }, { wall: 4, kind: 'door' }], paint: [{ color: '#eae6de' }],
        fixtures: [{ kind: 'coat-hooks', wall: 2, at: 110 }] },
      sets: [{ set: 'hallway-drop', against: 1, from: 60, lengths: [220] }],
    },
  },
  {
    id: 'entrance-bench-cupboard', name: 'Entrance hall with a bench and coat cupboard', layout: 'Bench and coat cupboard', room: 'hallway',
    description: 'A coat cupboard and a storage bench',
    spec: {
      specVersion: 1,
      room: { width: 320, depth: 220, openings: [{ wall: 3, kind: 'door', from: 40 }, { wall: 2, kind: 'door' }], paint: [{ color: '#ebe8e1' }] },
      sets: [{ set: 'hallway-bench-cupboard', against: 1, from: 20, lengths: [240] }],
    },
  },
] as const satisfies readonly RoomTemplate[];
