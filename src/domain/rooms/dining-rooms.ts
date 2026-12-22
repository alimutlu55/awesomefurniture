import type { RoomTemplate } from './room-template';

const TABLE = { kind: 'dining-table', finish: { wood: 'oak', fabric: 'oatmeal' } } as const;

/** Ready-made dining rooms, one for each way the bar or the storage is fitted: part of ROOM_TEMPLATES (room-templates.ts).
 * The table stands with room to pull its chairs out and to walk past the furniture, clear of every door and drawer. */
export const DINING_ROOMS = [
  {
    id: 'dining-bar', name: 'Dining room with a bar', layout: 'Bar wall', room: 'dining',
    description: 'A home bar on the back wall, a sideboard and a drinks cabinet on the side, a table for four',
    spec: {
      specVersion: 1,
      room: { width: 440, depth: 400, openings: [{ wall: 3, kind: 'door', from: 320 }, { wall: 4, kind: 'window', width: 140 }], paint: [{ color: '#e7e0d6' }],
        furnishings: [{ kind: 'rug', type: 'large' }, { ...TABLE, place: { x: 0, z: 216 } }] },
      sets: [{ set: 'home-bar', against: 1, from: 30 }, { set: 'dining-drinks', against: 2, from: 60 }],
    },
  },
  {
    id: 'dining-sideboard', name: 'Dining room with a sideboard', layout: 'Sideboard', room: 'dining',
    description: 'A long sideboard between two glass display cabinets, a table for six',
    spec: {
      specVersion: 1,
      room: { width: 420, depth: 400, openings: [{ wall: 3, kind: 'door', from: 330 }, { wall: 4, kind: 'window', width: 160 }], paint: [{ color: '#e9e2d8' }],
        furnishings: [{ kind: 'rug', type: 'large' }, { ...TABLE, type: 'six' }] },
      sets: [{ set: 'sideboard-hutch', against: 1, from: 50 }],
    },
  },
  {
    id: 'dining-alcove-bar', name: 'Dining room with an alcove bar', layout: 'Alcove bar', room: 'dining',
    description: 'A wine cooler and drawers in the alcove beside the chimney breast, glass shelves over them, a table for four',
    spec: {
      specVersion: 1,
      room: { width: 280, depth: 380, openings: [{ wall: 3, kind: 'door', from: 200 }, { wall: 2, kind: 'window', width: 120 }], paint: [{ color: '#e4ddd2' }],
        furnishings: [{ ...TABLE, place: { x: 0, z: 216 } }] },
      ceilings: [{ wall: 1, shape: 'pillar' }],
      // The alcove is 120 cm: the drawers take what the end panels at both walls leave.
      sets: [{ set: 'bar-alcove', against: 1, from: 0, lengths: [120] }],
    },
  },
  {
    id: 'dining-coffee', name: 'Dining room with a coffee station', layout: 'Coffee station', room: 'dining',
    description: 'A pantry, drawers and a cupboard with a wall cupboard and a shelf for cups, a table for four',
    spec: {
      specVersion: 1,
      room: { width: 380, depth: 380, openings: [{ wall: 3, kind: 'door', from: 300 }, { wall: 2, kind: 'window', width: 120 }], paint: [{ color: '#ebe5db' }],
        furnishings: [{ ...TABLE, place: { x: 0, z: 216 } }] },
      sets: [{ set: 'coffee-station', against: 1, from: 40, lengths: [200] }],
    },
  },
  {
    id: 'dining-drinks-wall', name: 'Dining room with a drinks wall', layout: 'Drinks wall', room: 'dining',
    description: 'A drinks cabinet between two glass display cabinets, a table for six',
    spec: {
      specVersion: 1,
      room: { width: 420, depth: 400, openings: [{ wall: 3, kind: 'door', from: 330 }, { wall: 2, kind: 'window', width: 160 }], paint: [{ color: '#e6dfd5' }],
        furnishings: [{ kind: 'rug', type: 'large' }, { ...TABLE, type: 'six' }] },
      sets: [{ set: 'drinks-wall', against: 1, from: 80 }],
    },
  },
  {
    id: 'dining-corner-bar', name: 'Dining room with a corner bar', layout: 'Corner bar', room: 'dining',
    description: 'A bar with a sink and a wine cooler, a bar-height counter round the corner to stand at, a table for four',
    spec: {
      specVersion: 1,
      room: { width: 420, depth: 400, openings: [{ wall: 3, kind: 'door', from: 330 }, { wall: 2, kind: 'window', width: 140 }], paint: [{ color: '#e8e1d6' }],
        furnishings: [{ ...TABLE, place: { x: 10, z: 216 } }] },
      sets: [{ set: 'bar-corner', against: 1, from: 0, lengths: [240, 180] }],
    },
  },
] as const satisfies readonly RoomTemplate[];
