import type { DesignSpec } from '../../../spec/domain/design-spec';
import type { RoomKey } from '../../../design/domain/furniture/furniture-taxonomy';

/** What a ready-made room is called and where it is listed, kept by room type (kitchen-rooms.ts...). */
export interface RoomListing {
  readonly id: string;
  readonly name: string;
  /** What stands in it and where, in a sentence, never how large: its size is the room's own (`spec.room`), said from there
   * wherever the description is shown. */
  readonly description: string;
  /** The room type it is listed under (`ROOMS`). */
  readonly room: RoomKey;
  /** How it is laid out, as its card names it beside the others of its room (One wall, L-shaped, Galley...): the rooms
   * of one type differ by layout, never by colour or finish alone. */
  readonly layout: string;
}

/**
 * A ready-made room, listed in ROOM_TEMPLATES (room-templates.ts): its listing and the one design spec
 * (spec/domain/design-spec.ts) it is built from wherever it is opened, by the same commands as everything else, so a
 * person gets a new design of their own and a later change to a template never changes a saved one. A platform room's spec
 * is its drawing (room-layouts.json), every cabinet at its size: the one its picture shows. A business's own
 * room may place furniture sets instead (`sets`, room-collections.ts).
 */
export interface RoomTemplate extends RoomListing {
  /** The room and what stands in it. Its name is the template's own (`name`, or the business's for it), given where it
   * is built, never written twice. */
  readonly spec: Omit<DesignSpec, 'name'>;
}
