import type { DesignSpec } from '../../../spec/domain/design-spec';
import type { RoomKey } from '../../../design/domain/furniture/furniture-taxonomy';

/**
 * A ready-made room, listed in ROOM_TEMPLATES (room-templates.ts).
 *
 * A room template is a design spec (spec/domain/design-spec.ts): the room itself (one of the built-in room shapes or a
 * width and depth, its doors and windows, paint, fixtures and loose furniture) and the furniture sets placed in it by
 * reference (`sets`: a set's id, the wall it stands on, how long its legs are). It never copies a set's pieces: they are
 * laid out from the set when the room is opened, by the same commands as everything else, so a person gets a new design
 * of their own and a later change to a set or a template never changes a saved one.
 */
export interface RoomTemplate {
  readonly id: string;
  readonly name: string;
  /** What stands in it and where, in a sentence, never how large: its size is the room's own (`spec.room`), said from there
   * wherever the description is shown. True of the room the gallery opens (built-in-layouts.json) and of this spec. */
  readonly description: string;
  /** The room type it is listed under (`ROOMS`). */
  readonly room: RoomKey;
  /** How it is laid out, as its card names it beside the others of its room (One wall, L-shaped, Galley...): the rooms
   * of one type differ by layout, never by colour or finish alone. */
  readonly layout: string;
  /** The room and what stands in it. Its name is the template's own (`name`, or the business's for it), given where it
   * is built, never written twice. */
  readonly spec: Omit<DesignSpec, 'name'>;
}

