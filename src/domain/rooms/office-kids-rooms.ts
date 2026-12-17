import type { RoomTemplate } from './room-template';

/** Ready-made home offices and kids' rooms, one for each set's layout: part of ROOM_TEMPLATES (room-templates.ts). A bed
 * or a chair never stands in front of a drawer or a door, and the door into the room stays clear. */
export const OFFICE_KIDS_ROOMS = [
  {
    id: 'home-office', name: 'Home office with a desk wall', layout: 'Desk wall', room: 'office',
    description: 'A desk between bookcases, shelves over it, in a 3.4 × 3 m room',
    spec: {
      specVersion: 1, name: 'Home office with a desk wall',
      room: { width: 340, depth: 300, openings: [{ wall: 3, kind: 'door', from: 240 }, { wall: 2, kind: 'window', width: 120 }], paint: [{ color: '#e8e6e0' }],
        furnishings: [{ kind: 'armchair', wall: 3, at: 110 }, { kind: 'rug', type: 'small' }] },
      sets: [{ set: 'office-desk-wall', against: 1, from: 20 }],
    },
  },
  {
    id: 'office-window', name: 'Home office with a window desk', layout: 'Window desk', room: 'office',
    description: 'A desk under the window between two bookcases, in a 3.6 × 3 m room',
    spec: {
      specVersion: 1, name: 'Home office with a window desk',
      room: { width: 360, depth: 300, openings: [{ wall: 1, kind: 'window', from: 120, width: 120 }, { wall: 3, kind: 'door', from: 60 }], paint: [{ color: '#e6e4de' }] },
      sets: [{ set: 'office-window-desk', against: 1, from: 0, fill: true }],
    },
  },
  {
    id: 'office-for-two', name: 'Home office for two', layout: 'Desk for two', room: 'office',
    description: 'Two desks side by side with a chest of drawers between, shelves over both, in a 4 × 3.2 m room',
    spec: {
      specVersion: 1, name: 'Home office for two',
      room: { width: 400, depth: 320, openings: [{ wall: 3, kind: 'door', from: 60 }, { wall: 2, kind: 'window', width: 120 }], paint: [{ color: '#e7e5df' }] },
      sets: [{ set: 'office-two-desks', against: 1, from: 30, lengths: [340] }],
    },
  },
  {
    id: 'office-storage', name: 'Home office with tall cupboards', layout: 'Storage wall', room: 'office',
    description: 'A desk between two tall cupboards with a wall cupboard over it, in a 3.4 × 3 m room',
    spec: {
      specVersion: 1, name: 'Home office with tall cupboards',
      room: { width: 340, depth: 300, openings: [{ wall: 3, kind: 'door', from: 60 }, { wall: 2, kind: 'window', width: 120 }], paint: [{ color: '#e9e7e1' }],
        furnishings: [{ kind: 'armchair', wall: 3, at: 260 }] },
      sets: [{ set: 'office-desk-cupboards', against: 1, from: 50 }],
    },
  },
  {
    id: 'office-sideboard', name: 'Home office with a sideboard', layout: 'Desk and sideboard', room: 'office',
    description: 'A desk and a low sideboard for files along one wall, in a 3.6 × 3 m room',
    spec: {
      specVersion: 1, name: 'Home office with a sideboard',
      room: { width: 360, depth: 300, openings: [{ wall: 3, kind: 'door', from: 60 }, { wall: 4, kind: 'window', width: 120 }], paint: [{ color: '#e6e3dc' }],
        furnishings: [{ kind: 'armchair', wall: 3, at: 250 }] },
      sets: [{ set: 'office-desk-sideboard', against: 1, from: 20, lengths: [320] }],
    },
  },
  {
    id: 'kids-room', name: 'Kids\' room with a study corner', layout: 'Wardrobe and study corner', room: 'kids',
    description: 'A wardrobe and toy cubbies, a study corner and a single bed in a 3.6 × 3.4 m room',
    spec: {
      specVersion: 1, name: 'Kids\' room with a study corner',
      room: { width: 360, depth: 340, openings: [{ wall: 3, kind: 'door', from: 260 }, { wall: 2, kind: 'window', width: 120 }], paint: [{ color: '#e4ebe8' }],
        furnishings: [{ kind: 'bed', type: 'single', wall: 4, at: 150 }, { kind: 'rug', type: 'small' }] },
      sets: [{ set: 'kids-wardrobe-toys', against: 1, from: 0 }, { set: 'kids-study', against: 3, from: 0 }],
    },
  },
  {
    id: 'kids-desk-wall', name: 'Kids\' room with a desk wall', layout: 'Desk wall', room: 'kids',
    description: 'A wardrobe, a desk and a bookcase on one wall, a single bed on the side wall, in a 3.4 × 3.2 m room',
    spec: {
      specVersion: 1, name: 'Kids\' room with a desk wall',
      room: { width: 340, depth: 320, openings: [{ wall: 3, kind: 'door', from: 60 }, { wall: 4, kind: 'window', width: 100 }], paint: [{ color: '#e3eae6' }],
        furnishings: [{ kind: 'bed', type: 'single', wall: 2, at: 220 }, { kind: 'rug', type: 'small' }] },
      sets: [{ set: 'kids-wardrobe-desk', against: 1, from: 0, fill: true }],
    },
  },
  {
    id: 'kids-shared-room', name: 'Shared kids\' room', layout: 'Shared', room: 'kids',
    description: 'A wardrobe for each child with toy storage between, two single beds facing them, in a 3.8 × 3.6 m room',
    spec: {
      specVersion: 1, name: 'Shared kids\' room',
      room: { width: 380, depth: 360, openings: [{ wall: 4, kind: 'door', from: 120 }, { wall: 2, kind: 'window', width: 100 }], paint: [{ color: '#e6ece4' }],
        furnishings: [{ kind: 'bed', type: 'single', wall: 3, at: 100 }, { kind: 'bed', type: 'single', wall: 3, at: 280 }, { kind: 'rug', type: 'small' }] },
      sets: [{ set: 'kids-shared', against: 1, from: 0, fill: true }],
    },
  },
  {
    id: 'kids-toy-room', name: 'Kids\' room with a toy wall', layout: 'Toy wall', room: 'kids',
    description: 'A window seat with drawers under the window, toy cubbies either side, in a 3.6 × 3.2 m room',
    spec: {
      specVersion: 1, name: 'Kids\' room with a toy wall',
      room: { width: 360, depth: 320, openings: [{ wall: 1, kind: 'window', from: 120, width: 120 }, { wall: 3, kind: 'door', from: 60 }], paint: [{ color: '#e5ebe7' }],
        furnishings: [{ kind: 'bed', type: 'single', wall: 4, at: 160 }, { kind: 'rug', type: 'medium' }] },
      sets: [{ set: 'kids-toy-wall', against: 1, from: 0, fill: true }],
    },
  },
  {
    id: 'kids-corner-room', name: 'Kids\' room with a corner wardrobe', layout: 'Corner', room: 'kids',
    description: 'A wardrobe on one wall and a bookcase round the corner, a single bed on the side wall, in a 3.4 × 3.2 m room',
    spec: {
      specVersion: 1, name: 'Kids\' room with a corner wardrobe',
      room: { width: 340, depth: 320, openings: [{ wall: 3, kind: 'door', from: 60 }, { wall: 2, kind: 'window', from: 40, width: 100 }], paint: [{ color: '#e4e9e5' }],
        furnishings: [{ kind: 'bed', type: 'single', wall: 2, at: 220 }] },
      sets: [{ set: 'kids-corner', against: 1, from: 0, lengths: [260, null] }],
    },
  },
] as const satisfies readonly RoomTemplate[];
