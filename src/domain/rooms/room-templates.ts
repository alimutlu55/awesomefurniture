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
] as const satisfies readonly RoomTemplate[];

export type RoomTemplateId = typeof ROOM_TEMPLATES[number]['id'];

/** A platform room template by id. */
export const roomTemplate = (id: string): RoomTemplate | undefined => (ROOM_TEMPLATES as readonly RoomTemplate[]).find(t => t.id === id);
