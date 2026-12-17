import type { RoomTemplate } from './room-template';

/** Ready-made bedrooms, one for each way a bedroom is fitted: part of ROOM_TEMPLATES (room-templates.ts). The bed always
 * stands clear of every wardrobe door's swing, with its bedside tables, and the door into the room clear of both. */
export const BEDROOM_ROOMS = [
  {
    id: 'bedroom-wardrobes', name: 'Bedroom with a wardrobe wall', layout: 'Wall to wall', room: 'bedroom',
    description: 'Fitted wardrobes wall to wall along the back of a 4.2 × 4.2 m bedroom, a double bed on the side wall',
    spec: {
      specVersion: 1, name: 'Bedroom with a wardrobe wall',
      room: { width: 420, depth: 420, openings: [{ wall: 4, kind: 'door', from: 300 }, { wall: 3, kind: 'window', width: 140 }], paint: [{ color: '#e9e4dc' }],
        furnishings: [{ kind: 'bed', type: 'double', wall: 2, at: 250 }, { kind: 'bedside', wall: 2, at: 355 }, { kind: 'rug', type: 'medium' }] },
      sets: [{ set: 'wardrobe-wall', against: 1, from: 0, fill: true }],
    },
  },
  {
    id: 'bedroom-corner', name: 'Bedroom with corner wardrobes', layout: 'Corner', room: 'bedroom',
    description: 'Wardrobes on two walls with the corner left open, a double bed on the third wall, in a 3.8 × 3.6 m room',
    spec: {
      specVersion: 1, name: 'Bedroom with corner wardrobes',
      room: { width: 380, depth: 360, openings: [{ wall: 3, kind: 'door', from: 40 }, { wall: 3, kind: 'window', from: 200, width: 120 }], paint: [{ color: '#e8e3db' }],
        furnishings: [{ kind: 'bed', type: 'double', wall: 2, at: 210 }, { kind: 'bedside', wall: 2, at: 315 }] },
      sets: [{ set: 'wardrobe-corner', against: 1, from: 0, lengths: [380, 200] }],
    },
  },
  {
    id: 'bedroom-bed-wall', name: 'Bedroom with wardrobes round the bed', layout: 'Around the bed', room: 'bedroom',
    description: 'A wardrobe either side of the double bed and its bedside tables, in a 4.6 × 3.8 m room',
    spec: {
      specVersion: 1, name: 'Bedroom with wardrobes round the bed',
      room: { width: 460, depth: 380, openings: [{ wall: 3, kind: 'door', from: 60 }, { wall: 2, kind: 'window', width: 140 }], paint: [{ color: '#e6e0d8' }],
        furnishings: [{ kind: 'bed', type: 'double', wall: 1, at: 230 }, { kind: 'bedside', wall: 1, at: 131 }, { kind: 'bedside', wall: 1, at: 329 },
          { kind: 'rug', type: 'medium' }] },
      sets: [{ set: 'wardrobes-bed', against: 1, from: 0, fill: true }],
    },
  },
  {
    id: 'bedroom-alcoves', name: 'Bedroom with alcove wardrobes', layout: 'Alcoves', room: 'bedroom',
    description: 'A wardrobe in each alcove either side of the chimney breast, the bed on the side wall, in a 3.8 × 3.6 m room',
    spec: {
      specVersion: 1, name: 'Bedroom with alcove wardrobes',
      room: { width: 380, depth: 360, openings: [{ wall: 3, kind: 'door', from: 40 }, { wall: 4, kind: 'window', width: 120 }], paint: [{ color: '#e9e5dd' }],
        furnishings: [{ kind: 'bed', type: 'double', wall: 2, at: 220 }, { kind: 'bedside', wall: 2, at: 325 }] },
      ceilings: [{ wall: 1, shape: 'pillar' }],
      sets: [{ set: 'wardrobes-alcoves', against: 1, from: 0, fill: true }],
    },
  },
  {
    id: 'bedroom-slope', name: 'Bedroom under a sloped ceiling', layout: 'Sloped ceiling', room: 'bedroom',
    description: 'Wardrobes along the back wall following the roof line down to the side wall, in a 3.8 × 3.4 m attic room',
    spec: {
      specVersion: 1, name: 'Bedroom under a sloped ceiling',
      room: { width: 380, depth: 340, height: 240, openings: [{ wall: 3, kind: 'door', from: 60 }, { wall: 2, kind: 'window', width: 100 }], paint: [{ color: '#ebe6de' }],
        furnishings: [{ kind: 'bed', type: 'double', wall: 4, at: 100 }, { kind: 'bedside', wall: 4, at: 200 }] },
      ceilings: [{ wall: 2, shape: 'slope' }],
      sets: [{ set: 'wardrobe-wall', against: 1, from: 0, fill: true }],
    },
  },
  {
    id: 'bedroom-dressing', name: 'Bedroom with a dressing table', layout: 'With a dressing table', room: 'bedroom',
    description: 'A dressing table with drawers between two wardrobes, the bed facing them, in a 3.8 × 4 m room',
    spec: {
      specVersion: 1, name: 'Bedroom with a dressing table',
      room: { width: 380, depth: 400, openings: [{ wall: 4, kind: 'door', from: 300 }, { wall: 2, kind: 'window', width: 120 }], paint: [{ color: '#ece6df' }],
        furnishings: [{ kind: 'bed', type: 'double', wall: 3, at: 190 }, { kind: 'bedside', wall: 3, at: 91 }, { kind: 'bedside', wall: 3, at: 289 }] },
      sets: [{ set: 'wardrobes-dressing', against: 1, from: 0, fill: true }],
    },
  },
  {
    id: 'bedroom-window', name: 'Bedroom with wardrobes round a window', layout: 'Around a window', room: 'bedroom',
    description: 'Two wardrobes framing the window on the back wall, the bed on the side wall, in a 4 × 3.6 m room',
    spec: {
      specVersion: 1, name: 'Bedroom with wardrobes round a window',
      room: { width: 400, depth: 360, openings: [{ wall: 1, kind: 'window', from: 145, width: 110 }, { wall: 3, kind: 'door', from: 40 }], paint: [{ color: '#e7e2da' }],
        furnishings: [{ kind: 'bed', type: 'double', wall: 2, at: 220 }, { kind: 'bedside', wall: 2, at: 325 }] },
      sets: [{ set: 'wardrobes-window', against: 1, from: 0, fill: true }],
    },
  },
] as const satisfies readonly RoomTemplate[];
