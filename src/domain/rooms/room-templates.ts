import type { DesignSpec } from '../spec/design-spec';
import type { RoomKey } from '../furniture/furniture-taxonomy';

/**
 * Ready-made rooms. THIS IS THE ONLY PLACE TO ADD ONE: append an entry, then state it in every profile
 * (`npm run profile -- adopt|decline room-templates.<id>`, B91).
 *
 * A room template is a design spec (domain/spec/design-spec.ts): the room itself (one of the built-in room shapes or a
 * width and depth, its doors and windows, paint, fixtures and loose furniture) and the furniture sets placed in it by
 * reference (`sets`: a set's id, the wall it stands on, how long its legs are). It never copies a set's pieces: they are
 * laid out from the set when the room is opened, by the same commands as everything else, so a person gets a new design
 * of their own and a later change to a set or a template never changes a saved one.
 */
export interface RoomTemplate {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** The room type it is listed under (`ROOMS`). */
  readonly room: RoomKey;
  readonly spec: DesignSpec;
}

export const ROOM_TEMPLATES = [
  {
    id: 'kitchen-corner', name: 'Corner kitchen', description: 'An L-shaped kitchen in a 3.6 × 3 m room, with a window over the sink',
    room: 'kitchen',
    spec: {
      specVersion: 1, name: 'Corner kitchen',
      room: { width: 360, depth: 300, openings: [{ wall: 3, kind: 'door', from: 250 }, { wall: 2, kind: 'window', from: 100 }],
        paint: [{ color: '#efebe3' }], furnishings: [{ kind: 'rug', type: 'small' }] },
      sets: [{ set: 'kitchen-l', against: 1, from: 0 }],
    },
  },
  {
    id: 'kitchen-galley-room', name: 'Galley kitchen', description: 'Two facing runs in a 3 × 2.4 m kitchen, a door at one end and a window at the other',
    room: 'kitchen',
    spec: {
      specVersion: 1, name: 'Galley kitchen',
      room: { width: 300, depth: 240, openings: [{ wall: 4, kind: 'door' }, { wall: 2, kind: 'window', width: 100 }], paint: [{ color: '#eef0ea' }] },
      sets: [{ set: 'kitchen-galley', against: 1, from: 0, lengths: [300, 300] }],
    },
  },
  {
    id: 'kitchen-island-room', name: 'Kitchen with island', description: 'Tall units and the hob on the back wall, an island with the sink, in a 4.4 × 4.2 m room',
    room: 'kitchen',
    spec: {
      specVersion: 1, name: 'Kitchen with island',
      room: { width: 440, depth: 420, openings: [{ wall: 3, kind: 'door', from: 320 }, { wall: 2, kind: 'window', from: 120, width: 140 }],
        paint: [{ color: '#f1ede6' }] },
      sets: [{ set: 'kitchen-island', against: 1, from: 30 }],
    },
  },
  {
    id: 'bedroom-wardrobes', name: 'Bedroom with a wardrobe wall', description: 'Fitted wardrobes along the back wall of a 4.2 × 4.2 m bedroom, a double bed facing the window',
    room: 'bedroom',
    spec: {
      specVersion: 1, name: 'Bedroom with a wardrobe wall',
      room: { width: 420, depth: 420, openings: [{ wall: 4, kind: 'door', from: 300 }, { wall: 3, kind: 'window', width: 140 }], paint: [{ color: '#e9e4dc' }],
        furnishings: [{ kind: 'bed', type: 'double', wall: 2, at: 250 }, { kind: 'bedside', wall: 2, at: 355 }, { kind: 'rug', type: 'medium' }] },
      sets: [{ set: 'wardrobe-wall', against: 1, from: 0, fill: true }],
    },
  },
  {
    id: 'living-media-wall', name: 'Living room with a media wall', description: 'A TV unit between bookcases on the long wall of a 4.8 × 4 m living room',
    room: 'living',
    spec: {
      specVersion: 1, name: 'Living room with a media wall',
      room: { width: 480, depth: 400, openings: [{ wall: 4, kind: 'door', from: 280 }, { wall: 3, kind: 'window', width: 180 }], paint: [{ color: '#e6e1d8' }],
        furnishings: [{ kind: 'armchair', wall: 3, at: 190 }, { kind: 'armchair', wall: 3, at: 290 }, { kind: 'rug', type: 'large' }] },
      sets: [{ set: 'media-wall', against: 1, from: 60 }],
    },
  },
  {
    id: 'walk-in-u', name: 'Walk-in wardrobe', description: 'Open hanging, drawers and shoe units on three walls of a 2.2 × 2.4 m dressing room',
    room: 'dressing',
    spec: {
      specVersion: 1, name: 'Walk-in wardrobe',
      room: { template: 'walk-in', paint: [{ color: '#ece8e1' }] },
      sets: [{ set: 'walk-in-u', against: 1, from: 0 }],
    },
  },
  {
    id: 'entrance-hall', name: 'Entrance hall', description: 'A bench between tall cupboards, coats and shoes by the front door',
    room: 'hallway',
    spec: {
      specVersion: 1, name: 'Entrance hall',
      room: { width: 320, depth: 220, openings: [{ wall: 3, kind: 'door', from: 200 }, { wall: 4, kind: 'door' }], paint: [{ color: '#ebe7df' }],
        furnishings: [{ kind: 'rug', type: 'small' }] },
      sets: [{ set: 'hallway-bench', against: 1, from: 20 }],
    },
  },
  {
    id: 'home-office', name: 'Home office', description: 'A desk between bookcases, shelves over it, in a 3.4 × 3 m room',
    room: 'office',
    spec: {
      specVersion: 1, name: 'Home office',
      room: { width: 340, depth: 300, openings: [{ wall: 3, kind: 'door', from: 240 }, { wall: 2, kind: 'window', width: 120 }], paint: [{ color: '#e8e6e0' }],
        furnishings: [{ kind: 'armchair', wall: 2, at: 220 }, { kind: 'rug', type: 'small' }] },
      sets: [{ set: 'office-desk-wall', against: 1, from: 20 }],
    },
  },
  {
    id: 'kids-room', name: 'Kids\' room', description: 'A wardrobe and toy cubbies, a study corner and a single bed in a 3.6 × 3.4 m room',
    room: 'kids',
    spec: {
      specVersion: 1, name: 'Kids\' room',
      room: { width: 360, depth: 340, openings: [{ wall: 3, kind: 'door', from: 260 }, { wall: 2, kind: 'window', width: 120 }], paint: [{ color: '#e4ebe8' }],
        furnishings: [{ kind: 'bed', type: 'single', wall: 4, at: 150 }, { kind: 'rug', type: 'small' }] },
      sets: [{ set: 'kids-wardrobe-toys', against: 1, from: 0 }, { set: 'kids-study', against: 3, from: 0 }],
    },
  },
  {
    id: 'laundry-room', name: 'Laundry room', description: 'A washer and dryer tower, a laundry sink, baskets and a cleaning cupboard on one wall',
    room: 'laundry',
    spec: {
      specVersion: 1, name: 'Laundry room',
      room: { width: 280, depth: 200, openings: [{ wall: 3, kind: 'door', from: 180 }], paint: [{ color: '#eceeec' }] },
      sets: [{ set: 'laundry-wall', against: 1, from: 0, fill: true }],
    },
  },
  {
    id: 'dining-bar', name: 'Dining room with a bar', description: 'A home bar on one wall and a sideboard with a drinks cabinet on another',
    room: 'dining',
    spec: {
      specVersion: 1, name: 'Dining room with a bar',
      room: { width: 420, depth: 380, openings: [{ wall: 3, kind: 'door', from: 300 }, { wall: 4, kind: 'window', width: 140 }], paint: [{ color: '#e7e0d6' }],
        furnishings: [{ kind: 'rug', type: 'large' }] },
      sets: [{ set: 'home-bar', against: 1, from: 30 }, { set: 'dining-drinks', against: 2, from: 40 }],
    },
  },
  {
    id: 'bathroom', name: 'Bathroom', description: 'A vanity basin with a mirror cabinet over it, a tall cabinet and a toilet',
    room: 'bathroom',
    spec: {
      specVersion: 1, name: 'Bathroom',
      room: { width: 260, depth: 220, openings: [{ wall: 3, kind: 'door', from: 150 }, { wall: 2, kind: 'window', width: 80 }], paint: [{ color: '#eef0f0' }],
        fixtures: [{ kind: 'basin', wall: 1, at: 90, type: 'vanity' }, { kind: 'toilet', wall: 4, at: 60 }] },
      sets: [{ set: 'bathroom-storage', against: 1, from: 10 }],
    },
  },
  {
    id: 'under-stairs-room', name: 'Under the stairs', description: 'A cupboard shaped to the stairs over it, in the space under a staircase',
    room: 'under-stairs',
    spec: {
      specVersion: 1, name: 'Under the stairs',
      room: { template: 'under-stairs', height: 240 },
      sets: [{ set: 'under-stairs', against: 1, from: 0 }],
    },
  },
  {
    id: 'garage', name: 'Garage', description: 'Tall cupboards and a workbench on the back wall, lockers on the side',
    room: 'garage',
    spec: {
      specVersion: 1, name: 'Garage',
      room: { width: 520, depth: 560, openings: [{ wall: 3, kind: 'door', width: 240 }, { wall: 2, kind: 'door', from: 400 }], paint: [{ color: '#dcdcd8' }] },
      sets: [{ set: 'garage-workbench', against: 1, from: 0 }, { set: 'garage-lockers', against: 4, from: 0 }],
    },
  },
] as const satisfies readonly RoomTemplate[];

export type RoomTemplateId = typeof ROOM_TEMPLATES[number]['id'];

/** A platform room template by id. */
export const roomTemplate = (id: string): RoomTemplate | undefined => (ROOM_TEMPLATES as readonly RoomTemplate[]).find(t => t.id === id);
