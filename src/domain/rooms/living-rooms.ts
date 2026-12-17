import type { RoomTemplate } from './room-template';

/** Ready-made living rooms, one for each living set's layout: part of ROOM_TEMPLATES (room-templates.ts). Seating faces
 * the furnished wall from across a rug, clear of every door and drawer. */
/** A three-seat sofa facing the storage across the room, at the middle of the wall opposite, on a large rug. */
const seats = (width: number) => [{ kind: 'sofa', wall: 3, at: width / 2 }, { kind: 'rug', type: 'large' }] as const;

export const LIVING_ROOMS = [
  {
    id: 'living-media-wall', name: 'Living room with a media wall', layout: 'Storage wall round the TV', room: 'living',
    description: 'A TV unit between bookcases with cupboards on the long wall of a 4.8 × 4 m living room',
    spec: {
      specVersion: 1, name: 'Living room with a media wall',
      room: { width: 480, depth: 400, openings: [{ wall: 4, kind: 'door', from: 280 }, { wall: 3, kind: 'window', width: 180 }], paint: [{ color: '#e6e1d8' }],
        furnishings: [{ kind: 'sofa', wall: 3, at: 240 }, { kind: 'armchair', wall: 2, at: 120, turn: 270 }, { kind: 'rug', type: 'large' }] },
      sets: [{ set: 'media-wall', against: 1, from: 60 }],
    },
  },
  {
    id: 'living-tv-unit', name: 'Living room with a low TV unit', layout: 'Low TV unit', room: 'living',
    description: 'A 2 m low TV unit with shelves hung either side of the screen, in a 4.2 × 3.6 m room',
    spec: {
      specVersion: 1, name: 'Living room with a low TV unit',
      room: { width: 420, depth: 360, openings: [{ wall: 4, kind: 'door', from: 260 }, { wall: 2, kind: 'window', width: 160 }], paint: [{ color: '#e8e3da' }],
        furnishings: [...seats(420)] },
      sets: [{ set: 'tv-unit-shelves', against: 1, from: 110 }],
    },
  },
  {
    id: 'living-alcoves', name: 'Living room with alcove units', layout: 'Alcoves', room: 'living',
    description: 'Cupboards with shelves above in the alcoves either side of a chimney breast, in a 2.8 × 3.6 m snug',
    spec: {
      specVersion: 1, name: 'Living room with alcove units',
      room: { width: 280, depth: 360, openings: [{ wall: 4, kind: 'door', from: 260 }, { wall: 3, kind: 'window', width: 140 }], paint: [{ color: '#e7e2d9' }],
        furnishings: [{ kind: 'sofa', type: 'two', wall: 3, at: 140 }, { kind: 'rug', type: 'medium' }] },
      ceilings: [{ wall: 1, shape: 'pillar' }],
      sets: [{ set: 'alcove-units', against: 1, from: 0, fill: true }],
    },
  },
  {
    id: 'living-bookcases', name: 'Living room with a bookcase wall', layout: 'Bookcase wall', room: 'living',
    description: 'Three bookcases along one wall, cupboards in the middle one, armchairs to read in, in a 4 × 3.6 m room',
    spec: {
      specVersion: 1, name: 'Living room with a bookcase wall',
      room: { width: 400, depth: 360, openings: [{ wall: 4, kind: 'door', from: 260 }, { wall: 2, kind: 'window', width: 140 }], paint: [{ color: '#e5e0d6' }],
        furnishings: [...seats(400)] },
      sets: [{ set: 'bookcase-wall', against: 1, from: 50, lengths: [300] }],
    },
  },
  {
    id: 'living-display', name: 'Living room with display cabinets', layout: 'Sideboard and display', room: 'living',
    description: 'A sideboard between two glass display cabinets, in a 4.2 × 3.6 m room',
    spec: {
      specVersion: 1, name: 'Living room with display cabinets',
      room: { width: 420, depth: 360, openings: [{ wall: 4, kind: 'door', from: 260 }, { wall: 2, kind: 'window', width: 160 }], paint: [{ color: '#e9e4dc' }],
        furnishings: [...seats(420)] },
      sets: [{ set: 'sideboard-display', against: 1, from: 40, lengths: [340] }],
    },
  },
  {
    id: 'living-tv-sideboard', name: 'Living room with a TV unit and sideboard', layout: 'TV unit and sideboard', room: 'living',
    description: 'A long TV unit with a sideboard beside it and shelves over, in a 4.2 × 3.6 m room',
    spec: {
      specVersion: 1, name: 'Living room with a TV unit and sideboard',
      room: { width: 420, depth: 360, openings: [{ wall: 4, kind: 'door', from: 260 }, { wall: 2, kind: 'window', width: 160 }], paint: [{ color: '#e6e2da' }],
        furnishings: [...seats(420)] },
      sets: [{ set: 'tv-sideboard', against: 1, from: 40, lengths: [340] }],
    },
  },
  {
    id: 'living-window-seat', name: 'Living room with a window seat', layout: 'Window seat', room: 'living',
    description: 'A seat with drawers under the window and a bookcase either side, in a 4 × 3.6 m room',
    spec: {
      specVersion: 1, name: 'Living room with a window seat',
      room: { width: 400, depth: 360, openings: [{ wall: 1, kind: 'window', from: 130, width: 140 }, { wall: 4, kind: 'door', from: 260 }], paint: [{ color: '#e8e4dc' }],
        furnishings: [{ kind: 'sofa', wall: 3, at: 200 }, { kind: 'armchair', wall: 2, at: 150 }, { kind: 'rug', type: 'medium' }] },
      sets: [{ set: 'window-seat-bookcases', against: 1, from: 40, lengths: [320] }],
    },
  },
] as const satisfies readonly RoomTemplate[];
