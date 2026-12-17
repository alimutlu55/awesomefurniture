import type { RoomTemplate } from './room-template';

/** Ready-made walk-in wardrobes, one for each walk-in set's layout: part of ROOM_TEMPLATES (room-templates.ts). Each
 * keeps an aisle of a metre or more to dress in, and its door clear of every unit. */
export const WALK_IN_ROOMS = [
  {
    id: 'walk-in-one-wall', name: 'One-wall walk-in', layout: 'One wall', room: 'dressing',
    description: 'Long hanging, drawers, double hanging and shoes along one wall of a 3.4 × 2 m dressing room',
    spec: {
      specVersion: 1, name: 'One-wall walk-in',
      room: { width: 340, depth: 200, openings: [{ wall: 3, kind: 'door' }], paint: [{ color: '#ece8e1' }], furnishings: [{ kind: 'rug', type: 'small' }] },
      sets: [{ set: 'walk-in-wall', against: 1, from: 10 }],
    },
  },
  {
    id: 'walk-in-l-room', name: 'L-shaped walk-in', layout: 'L-shaped', room: 'dressing',
    description: 'Open units on two walls of a 3.2 × 2.6 m dressing room, the corner left open to reach both',
    spec: {
      specVersion: 1, name: 'L-shaped walk-in',
      room: { width: 320, depth: 260, openings: [{ wall: 3, kind: 'door', from: 40 }], paint: [{ color: '#ebe7e0' }] },
      sets: [{ set: 'walk-in-l', against: 1, from: 0 }],
    },
  },
  {
    id: 'walk-in-u', name: 'U-shaped walk-in', layout: 'U-shaped', room: 'dressing',
    description: 'Open hanging, drawers and shoe units on three walls of a 2.2 × 2.4 m dressing room',
    spec: {
      specVersion: 1, name: 'U-shaped walk-in',
      room: { template: 'walk-in', paint: [{ color: '#ece8e1' }] },
      sets: [{ set: 'walk-in-u', against: 1, from: 0 }],
    },
  },
  {
    id: 'walk-in-galley-room', name: 'Galley walk-in', layout: 'Galley', room: 'dressing',
    description: 'Two facing runs of open units with a 1 m aisle, the door at one end, in a 2.8 × 2.2 m room',
    spec: {
      specVersion: 1, name: 'Galley walk-in',
      room: { width: 280, depth: 220, openings: [{ wall: 4, kind: 'door' }], paint: [{ color: '#eae6df' }] },
      sets: [{ set: 'walk-in-galley', against: 1, from: 10 }],
    },
  },
  {
    id: 'walk-in-dressing-room', name: 'Walk-in with a dressing table', layout: 'With a dressing table', room: 'dressing',
    description: 'Open units on the back wall and a dressing table round the corner, in a 3.4 × 3 m room',
    spec: {
      specVersion: 1, name: 'Walk-in with a dressing table',
      room: { width: 340, depth: 300, openings: [{ wall: 3, kind: 'door', from: 60 }, { wall: 2, kind: 'window', width: 100 }], paint: [{ color: '#ede8e0' }],
        furnishings: [{ kind: 'rug', type: 'small' }] },
      sets: [{ set: 'walk-in-dressing', against: 1, from: 0, lengths: [320, null] }],
    },
  },
  {
    id: 'walk-in-slope-room', name: 'Walk-in under a sloped ceiling', layout: 'Sloped ceiling', room: 'dressing',
    description: 'Two open wardrobes whose tops follow the roof line, in a 3 × 2.4 m attic room',
    spec: {
      specVersion: 1, name: 'Walk-in under a sloped ceiling',
      room: { width: 300, depth: 240, height: 240, openings: [{ wall: 3, kind: 'door', from: 60 }], paint: [{ color: '#ebe7e0' }] },
      ceilings: [{ wall: 2, shape: 'slope' }],
      sets: [{ set: 'walk-in-open-wardrobes', against: 1, from: 0, fill: true }],
    },
  },
] as const satisfies readonly RoomTemplate[];
